import Foundation
import Darwin

// Standalone Swift test executable. The URL protocol and keychain substitute are used
// only in builds with -D CARE_WIDGET_TEST. No real accounts, Keychain entries or HTTP.
final class CareMockProtocol: URLProtocol, @unchecked Sendable {
    typealias Reply = (Int, Any)
    static var handler: (URLRequest) throws -> Reply = { _ in (500, []) }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        do {
            let (status, rows) = try Self.handler(request)
            let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: "HTTP/1.1", headerFields: nil)!
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            let body = try JSONSerialization.data(withJSONObject: rows)
            client?.urlProtocol(self, didLoad: body)
            client?.urlProtocolDidFinishLoading(self)
        } catch { client?.urlProtocol(self, didFailWithError: error) }
    }
    override func stopLoading() {}
}

@main
struct CareWidgetTests {
    static let origin = "https://ljutcgmgtqfkwkxdbiyb.supabase.co"
    static let user = UUID().uuidString, household = UUID().uuidString, baby = UUID().uuidString
    static let alternateUser = UUID().uuidString

    static func token(_ userId: String) -> String {
        let data = try! JSONSerialization.data(withJSONObject: ["sub": userId, "role": "authenticated"], options: .sortedKeys)
        let part = data.base64EncodedString().replacingOccurrences(of: "=", with: "").replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
        return "mock." + part + ".signature"
    }

    static func publish(userId: String = user, babyId: String = baby, amount: Int = 120) throws {
        try CareWidgetStore.publish(userId: userId, householdId: household, babyId: babyId, babyName: "Test",
            feedingMl: amount, lastFeedAt: nil, lastStoolAt: nil, apiURL: origin, apiKey: "sb_publishable_mock",
            accessToken: token(userId))
    }

    static func body(_ req: URLRequest) -> [String: Any] {
        var data = req.httpBody ?? Data()
        if data.isEmpty, let stream = req.httpBodyStream {
            stream.open()
            defer { stream.close() }
            var buffer = [UInt8](repeating: 0, count: 4096)
            while true {
                let n = stream.read(&buffer, maxLength: buffer.count)
                if n <= 0 { break }
                data.append(contentsOf: buffer.prefix(n))
            }
        }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
    }

    static func returnedRow(_ input: [String: Any]) -> [String: Any] {
        var row = input
        for column in ["note", "height_cm", "weight_kg", "head_cm", "temperature_c", "feeding_type", "feeding_ml",
                       "feeding_side", "feeding_minutes", "sleep_minutes", "diaper_kind"] where row[column] == nil {
            row[column] = NSNull()
        }
        row["photo_paths"] = [String]()
        row["xmin"] = "738"
        return row
    }

    static func main() async throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("care-widget-test-" + UUID().uuidString)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: false)
        setenv("CARE_WIDGET_TEST_DIR", url.path, 1)
        defer { try? FileManager.default.removeItem(at: url) }
        precondition(CareWidgetStore.snapshot().scope == "")
        try publish()
        let start = CareWidgetStore.snapshot()
        precondition(start.scope != "" && start.feedingMl == 120)

        var received = [[String:Any]]()
        CareMockProtocol.handler = { req in
            precondition(req.httpMethod == "POST")
            precondition(req.url?.host == "ljutcgmgtqfkwkxdbiyb.supabase.co")
            precondition(req.value(forHTTPHeaderField: "Authorization") == "Bearer " + token(user))
            precondition(req.value(forHTTPHeaderField: "Prefer")?.contains("ignore-duplicates") == true)
            let row = body(req)
            received.append(row)
            return (201, [["id":row["id"] as! String]])
        }
        try await CareWidgetStore.record(kind: .feed, scope: start.scope, revision: start.revision, amount: 120)
        let saved = CareWidgetStore.snapshot()
        precondition(saved.revision != start.revision && saved.lastFeedAt != nil && saved.undoID != nil)
        precondition(received.count == 1 && received[0]["feeding_ml"] as? Int == 120)
        precondition(received[0]["baby_id"] as? String == baby && received[0]["created_by"] as? String == user)
        let dirty = try await CareWidgetStore.sync(scope: start.scope)
        let clean = try await CareWidgetStore.sync(scope: start.scope)
        precondition(dirty && !clean)
        async let a: Void = CareWidgetStore.record(kind: .feed, scope: start.scope, revision: start.revision, amount: 120)
        async let b: Void = CareWidgetStore.record(kind: .feed, scope: saved.scope, revision: saved.revision, amount: 120)
        _ = try await (a,b)
        precondition(received.count == 1)

        var filters = [String: String]()
        CareMockProtocol.handler = { req in
            if req.httpMethod == "GET" { return (200,[returnedRow(received[0])]) }
            precondition(req.httpMethod == "DELETE")
            filters = Dictionary(uniqueKeysWithValues: URLComponents(url: req.url!, resolvingAgainstBaseURL: false)!.queryItems!.map { ($0.name,$0.value!) })
            return (200, [["id": saved.undoID!]])
        }
        try await CareWidgetStore.undo(scope: saved.scope, id: saved.undoID!)
        precondition(filters["id"] == "eq." + saved.undoID!)
        precondition(filters["xmin"] == "eq.738" && filters["feeding_ml"] == nil && filters["diaper_kind"] == nil && filters["entry_time"] == nil)
        precondition(CareWidgetStore.snapshot().lastFeedAt == nil && CareWidgetStore.snapshot().undoID == nil)

        var attempted = [String]()
        var stoolRow = [String: Any]()
        CareMockProtocol.handler = { req in
            let row = body(req)
            stoolRow = row
            precondition(row["diaper_kind"] as? String == "대변")
            attempted.append(row["id"] as! String)
            return (401, [])
        }
        let next = CareWidgetStore.snapshot()
        try await CareWidgetStore.record(kind: .stool, scope: next.scope, revision: next.revision, amount: 0)
        precondition(CareWidgetStore.snapshot().status?.contains("가족 앱") == true)
        precondition(CareWidgetStore.snapshot().lastStoolAt != nil)
        let persisted = try String(contentsOf: url.appendingPathComponent("care-widget-v1.json"), encoding: .utf8)
        precondition(!persisted.contains(".signature") && !persisted.contains("sb_publishable_mock"))
        try CareWidgetStore.restrictUser(user)
        precondition(CareWidgetStore.snapshot().scope == next.scope)
        try CareWidgetStore.restrictUser(alternateUser)
        precondition(CareWidgetStore.snapshot().scope.isEmpty)
        try publish(userId: alternateUser)
        let other = CareWidgetStore.snapshot()
        precondition(other.scope != next.scope && other.lastStoolAt == nil)
        try await CareWidgetStore.retryPending()
        precondition(attempted.count == 1)
        do {
            try await CareWidgetStore.record(kind: .stool, scope: next.scope, revision: next.revision, amount: 0)
            fatalError("stale account tap was accepted")
        } catch CareWidgetError.contextChanged {}
        try publish()
        CareMockProtocol.handler = { req in
            let id = body(req)["id"] as! String
            attempted.append(id)
            return (201, [["id":id]])
        }
        try await CareWidgetStore.retryPending()
        precondition(attempted.count == 2 && Set(attempted).count == 1)

        // A co-parent's amended record stays intact when the compare-and-delete matched zero rows.
        var compared = false
        CareMockProtocol.handler = { req in
            if req.httpMethod == "DELETE" {
                precondition(compared)
                return (200,[])
            }
            precondition(req.httpMethod == "GET")
            var row = returnedRow(stoolRow)
            if compared { row["note"] = "caregiver edit"; row["xmin"] = "739" }
            compared = true
            return (200,[row])
        }
        let current = CareWidgetStore.snapshot()
        try await CareWidgetStore.undo(scope: current.scope,id: current.undoID!)
        precondition(CareWidgetStore.snapshot().undoID == nil)
        precondition(CareWidgetStore.snapshot().status?.contains("수정") == true)
        try await patternActions()
        print("Passed pattern actions, feeding amount, diaper kinds, sleep retries, stale taps and scope isolation.")
        print("Passed care widget contract, writes, duplicate taps, conditional undo, pending retry and account isolation.")
    }

    static func tap(_ action: PatternAction, from value: CareWidgetSnapshot = CareWidgetStore.snapshot()) async throws {
        try await CareWidgetStore.perform(action, scope: value.scope, revision: value.revision)
    }

    static func patternActions() async throws {
        let child = UUID().uuidString
        let ticket = UUID().uuidString
        func publishChild() throws {
            try CareWidgetStore.publish(userId: user, householdId: household, babyId: child, babyName: "Test",
                feedingMl: 120, lastFeedAt: nil, lastStoolAt: nil, apiURL: origin, apiKey: "sb_publishable_mock",
                accessToken: token(user), sleepTicket: ticket)
        }
        try publishChild()
        var records = [[String: Any]]()
        CareMockProtocol.handler = { req in
            let row = body(req)
            precondition(row["baby_id"] as? String == child && row["household_id"] as? String == household)
            records.append(row)
            return (201, [["id": row["id"]!]])
        }
        try await tap(.feed)
        precondition(CareWidgetStore.snapshot().draftMl == 100) // Published amount is 120.
        try await tap(.less)
        precondition(CareWidgetStore.snapshot().draftMl == 90)
        for _ in 0..<10 { try await tap(.less) }
        precondition(CareWidgetStore.snapshot().draftMl == 10)
        for _ in 0..<31 { try await tap(.more) }
        precondition(CareWidgetStore.snapshot().draftMl == 300)
        let cancelled = CareWidgetStore.snapshot()
        try await tap(.cancel)
        try await tap(.feed)
        precondition(CareWidgetStore.snapshot().draftMl == 100)
        do {
            try await tap(.save, from: cancelled)
            fatalError("cancelled editor saved in a new session")
        } catch CareWidgetError.contextChanged {}
        for (action, amount) in [(PatternAction.preset80, 80), (.preset100, 100), (.preset120, 120)] {
            try await tap(action)
            precondition(CareWidgetStore.snapshot().draftMl == amount && records.isEmpty)
        }
        try await tap(.more)
        let draft = CareWidgetStore.snapshot()
        precondition(records.isEmpty && draft.draftMl == 130)
        try await tap(.save)
        do {
            try await tap(.save, from: draft)
            fatalError("stale save accepted")
        } catch CareWidgetError.contextChanged {}
        precondition(records.count == 1 && records[0]["feeding_ml"] as? Int == 130)
        precondition(records[0]["title"] as? String == "분유 수유" && records[0]["feeding_type"] as? String == "젖병")
        try await tap(.diaper)
        try await tap(.both)
        let oldDiaper = CareWidgetStore.snapshot()
        try await tap(.cancel)
        precondition(records.count == 1 && CareWidgetStore.snapshot().panel == nil)
        for (action, kind) in [(PatternAction.urine, "소변"), (.stool, "대변"), (.both, "소변·대변")] {
            let count = records.count
            try await tap(.diaper)
            precondition(CareWidgetStore.snapshot().diaper == .urine)
            if action != .urine {
                try await tap(.urine)
                try await tap(action)
            }
            let selected = CareWidgetStore.snapshot()
            precondition(records.count == count && selected.panel == .diaper)
            do {
                try await tap(.save, from: oldDiaper)
                fatalError("old diaper selection accepted")
            } catch CareWidgetError.contextChanged {}
            try await tap(.save)
            precondition(records.count == count + 1 && records.last?["diaper_kind"] as? String == kind)
            precondition((CareWidgetStore.snapshot().lastStoolAt == nil) == (action == .urine))
            do {
                try await tap(.save, from: selected)
                fatalError("diaper recorded twice")
            } catch CareWidgetError.contextChanged {}
        }
        precondition(records.count == 4 && CareWidgetStore.snapshot().panel == nil)
        try await tap(.feed)
        try await tap(.preset80)
        let previousChild = CareWidgetStore.snapshot()
        try publish()
        do {
            try await tap(.save, from: previousChild)
            fatalError("draft saved on a different child")
        } catch CareWidgetError.contextChanged {}
        try publishChild()
        precondition(CareWidgetStore.snapshot().panel == nil && records.count == 4)
        var attempts = [String]()
        CareMockProtocol.handler = { req in
            let row = body(req)
            precondition(row["feeding_ml"] as? Int == 100)
            attempts.append(row["id"] as! String)
            if attempts.count == 1 { throw URLError(.networkConnectionLost) }
            return (201, [["id": row["id"]!]])
        }
        try await tap(.feed)
        try await tap(.save)
        precondition(CareWidgetStore.snapshot().status?.contains("대기") == true)
        try await CareWidgetStore.retryPending()
        precondition(attempts.count == 2 && attempts[0] == attempts[1])
        print("Passed 100 mL default, limits, presets, diaper confirmation, cancel, stale editor and retry.")
        let awake = CareWidgetStore.snapshot()
        let active = UUID().uuidString // A co-parent already started this session.
        var posts = [[String: String]]()
        CareMockProtocol.handler = { req in
            precondition(req.url?.path == "/rest/v1/rpc/change_family_sleep" && req.httpMethod == "POST")
            let payload = body(req) as! [String: String]
            precondition(payload["p_baby_id"] == child && payload["p_household_id"] == household)
            posts.append(payload)
            if posts.count == 1 || posts.count == 3 { throw URLError(.networkConnectionLost) }
            let starting = payload["p_action"] == "start"
            var row: [String: Any] = ["id": active, "baby_id": child, "household_id": household,
                "started_at": "2026-12-12T23:59:01.123456+00:00", "ended_at": NSNull(), "cancelled_at": NSNull()]
            if !starting { row["ended_at"] = payload["p_ended_at"]! }
            return (200, ["session": row, "entry": ["sleep_minutes": 30]])
        }
        try await tap(.sleep)
        precondition(CareWidgetStore.snapshot().pendingSleep)
        try publish()
        try await CareWidgetStore.retryPending()
        precondition(posts.count == 1 && !CareWidgetStore.snapshot().pendingSleep)
        try publishChild()
        try await tap(.sleep)
        let sleeping = CareWidgetStore.snapshot()
        precondition(posts[0] == posts[1] && posts[0]["p_action"] == "start")
        precondition(sleeping.sleeping && !sleeping.pendingSleep && sleeping.sleepStartedAt != nil)
        do {
            try await tap(.sleep, from: awake)
            fatalError("stale sleep accepted")
        } catch CareWidgetError.contextChanged {}
        try await tap(.sleep)
        precondition(CareWidgetStore.snapshot().pendingSleep)
        try await CareWidgetStore.retryPending()
        precondition(posts.count == 4 && posts[2] == posts[3])
        precondition(posts[2]["p_action"] == "stop" && posts[2]["p_session_id"] == active)
        let finished = CareWidgetStore.snapshot()
        precondition(!finished.pendingSleep && !finished.sleeping && finished.sleepStartedAt == nil)
        precondition(finished.status?.contains("저장") == true)

        // A second caregiver starts a new session. A delayed read cannot override a later app publish.
        let later = Date().addingTimeInterval(600)
        CareMockProtocol.handler = { req in
            precondition(req.httpMethod == "GET" && req.url?.path == "/rest/v1/family_sleep_sessions")
            let filters = Dictionary(uniqueKeysWithValues: URLComponents(url: req.url!, resolvingAgainstBaseURL: false)!.queryItems!.map { ($0.name, $0.value!) })
            precondition(filters["baby_id"] == "eq." + child && filters["household_id"] == "eq." + household)
            precondition(filters["ended_at"] == "is.null" && filters["cancelled_at"] == "is.null")
            return (200, [["id": UUID().uuidString, "started_at": "2026-12-13T06:00:00Z"]])
        }
        try await CareWidgetStore.refreshSleep(now: later)
        let updated = CareWidgetStore.snapshot()
        precondition(updated.sleeping && updated.revision != finished.revision && updated.sleepStartedAt != nil)
        _ = try await CareWidgetStore.sync(scope: updated.scope)
        CareMockProtocol.handler = { _ in
            try publishChild()
            return (200, [["id": UUID().uuidString, "started_at": "2026-12-13T06:00:00Z"]])
        }
        try await CareWidgetStore.refreshSleep(now: later.addingTimeInterval(600))
        precondition(!CareWidgetStore.snapshot().sleeping)

        // Start committed, then the app published the end before the old start reply arrived.
        var rechecked = false
        CareMockProtocol.handler = { req in
            if req.httpMethod == "GET" {
                rechecked = true
                return (200, [])
            }
            let payload = body(req) as! [String: String]
            precondition(payload["p_action"] == "start")
            try publishChild()
            let row: [String: Any] = ["id": payload["p_session_id"]!, "household_id": household,
                "baby_id": child, "started_at": payload["p_started_at"]!, "ended_at": NSNull(), "cancelled_at": NSNull()]
            return (200, ["session": row])
        }
        try await tap(.sleep)
        let afterLateReply = CareWidgetStore.snapshot()
        precondition(!afterLateReply.sleeping && !afterLateReply.pendingSleep && afterLateReply.sleepStartedAt == nil)
        precondition(rechecked && afterLateReply.status != "수면을 시작했어요")

        try await tap(.info)
        try await tap(.lullaby)
        let menu = CareWidgetStore.snapshot()
        precondition(menu.panel == .lullaby)
        try CareWidgetStore.updateLullaby(scope: menu.scope, revision: menu.revision, notice: "빗소리 반복 재생")
        do {
            try CareWidgetStore.updateLullaby(scope: menu.scope, revision: menu.revision, notice: "stale")
            fatalError("stale audio control accepted")
        } catch CareWidgetError.contextChanged {}
        precondition(CareWidgetStore.snapshot().status == "빗소리 반복 재생")
        try await tap(.cancel)
        precondition(CareWidgetStore.snapshot().panel == nil)
    }
}
