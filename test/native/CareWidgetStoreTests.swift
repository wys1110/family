import Foundation
import ImageIO
import Darwin

// Standalone Swift test executable. The URL protocol and keychain substitute are used
// only in builds with -D CARE_WIDGET_TEST. No real accounts, Keychain entries or HTTP.
final class CareMockProtocol: URLProtocol, @unchecked Sendable {
    typealias Reply = (Int, Any)
    static var consent: (URLRequest) throws -> Reply = { _ in (200, "approved") }
    static var handler: (URLRequest) throws -> Reply = { _ in (500, []) }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        do {
            let isConsent = request.url?.path == "/rest/v1/rpc/family_ios_consent_status"
            let (status, rows) = try (isConsent ? Self.consent : Self.handler)(request)
            let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: "HTTP/1.1", headerFields: nil)!
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            let body = try JSONSerialization.data(withJSONObject: rows, options: .fragmentsAllowed)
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
        try await feedingActions()
        try await summaryActions()
        try profileSummary(url)
        try await milkTotals(url)
        try await mealRecency(url)
        try await consentGate(url)
        print("Passed pattern actions, feeding amount, diaper kinds, sleep retries, stale taps and scope isolation.")
        print("Passed care widget contract, writes, duplicate taps, conditional undo, pending retry and account isolation.")
    }

    static func consentGate(_ directory: URL) async throws {
        let child = UUID().uuidString
        try publish(babyId: child)
        let old = CareWidgetStore.snapshot()
        var writes = 0
        CareMockProtocol.handler = { req in
            writes += 1
            return (201, [["id": body(req)["id"]!]])
        }
        CareMockProtocol.consent = { _ in throw URLError(.notConnectedToInternet) }
        try await CareWidgetStore.record(kind: .feed, scope: old.scope, revision: old.revision, amount: 125)
        precondition(writes == 0 && CareWidgetStore.snapshot().scope == old.scope)
        let file = directory.appendingPathComponent("care-widget-v1.json")
        var ledger = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
        var profile = ledger["profile"] as! [String: Any]
        profile.removeValue(forKey: "consentChecked")
        ledger["profile"] = profile
        try JSONSerialization.data(withJSONObject: ledger).write(to: file)
        precondition(CareWidgetStore.snapshot().scope.isEmpty)
        CareMockProtocol.consent = { _ in preconditionFailure("Legacy profile made a request") }
        try await CareWidgetStore.retryPending()
        for status in ["none", "pending"] {
            try publish(babyId: child)
            CareMockProtocol.consent = { request in
                precondition(request.httpMethod == "POST")
                precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer " + token(user))
                precondition(body(request)["p_household_id"] as? String == household)
                return (200, status)
            }
            try await CareWidgetStore.retryPending()
            precondition(writes == 0 && CareWidgetStore.snapshot().scope.isEmpty)
            precondition(!FileManager.default.fileExists(atPath: directory.appendingPathComponent("mock-keychain").path))
        }
        try publish(babyId: child)
        CareMockProtocol.consent = { _ in
            try publish(userId: alternateUser, babyId: child)
            return (200, "approved")
        }
        try await CareWidgetStore.retryPending()
        precondition(writes == 0 && !CareWidgetStore.snapshot().scope.isEmpty)
        try publish(babyId: child)
        CareMockProtocol.consent = { _ in (200, "approved") }
        try await CareWidgetStore.retryPending()
        try await CareWidgetStore.retryPending()
        precondition(writes == 1)
        print("Passed legacy cache isolation, consent denial, account switch and deferred retry.")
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
        try await tap(.formula)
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
        try await tap(.formula)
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
        try await tap(.formula)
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
        try await tap(.formula)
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
        precondition(finished.lastSleepAt == sleeping.sleepStartedAt)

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

    static func feedingActions() async throws {
        let child = UUID().uuidString
        try publish(babyId: child)
        var records = [[String: Any]]()
        CareMockProtocol.handler = { req in
            precondition(req.httpMethod == "POST" && req.url?.path == "/rest/v1/growth_entries")
            let row = body(req)
            precondition(row["baby_id"] as? String == child && row["household_id"] as? String == household)
            precondition(row["created_by"] as? String == user)
            records.append(row)
            return (201, [["id": row["id"]!]])
        }
        try await tap(.feed)
        precondition(CareWidgetStore.snapshot().panel == .feedMenu)
        try await tap(.medicine)
        precondition(CareWidgetStore.snapshot().draftMedicine == nil)
        do {
            try await tap(.save)
            fatalError("medicine without a selection was recorded")
        } catch CareWidgetError.contextChanged {}
        try await tap(.iron)
        let stale = CareWidgetStore.snapshot()
        try await tap(.back)
        precondition(CareWidgetStore.snapshot().panel == .feedMenu && CareWidgetStore.snapshot().draftMedicine == nil)
        try await tap(.cancel)
        precondition(records.isEmpty && CareWidgetStore.snapshot().panel == nil)
        for (action, medicine) in [(PatternAction.antidiarrheal, "지사제"), (.fever, "해열제"),
                                   (.diarrhea, "설사약"), (.iron, "철분제")] {
            let count = records.count
            try await tap(.feed)
            try await tap(.medicine)
            try await tap(.iron)
            try await tap(action)
            do {
                try await tap(.save, from: stale)
                fatalError("previous medicine draft was accepted")
            } catch CareWidgetError.contextChanged {}
            precondition(records.count == count)
            try await tap(.save)
            let row = records.last!
            precondition(records.count == count + 1 && row["category"] as? String == "건강·병원")
            precondition(row["title"] as? String == "약 복용 · " + medicine && row["note"] as? String == "약 이름: " + medicine)
            precondition(row["feeding_ml"] == nil && row["feeding_type"] == nil && row["feeding_minutes"] == nil)
        }
        try await tap(.feed)
        try await tap(.solid)
        precondition(CareWidgetStore.snapshot().draftFood == .rice && CareWidgetStore.snapshot().draftMl == 100)
        try await tap(.less)
        try await tap(.beef)
        try await tap(.save)
        let solid = records.last!
        precondition(solid["title"] as? String == "소고기 쌀죽" && solid["feeding_ml"] as? Int == 90)
        precondition(solid["feeding_type"] as? String == "이유식" && solid["note"] as? String == "소고기 쌀죽 · 90cc")
        precondition(CareWidgetStore.snapshot().lastFeedAt == nil && CareWidgetStore.snapshot().lastStoolAt == nil)
        precondition(CareWidgetStore.snapshot().lastFormulaAt == nil && CareWidgetStore.snapshot().lastDiaperAt == nil)
        try await tap(.feed)
        try await tap(.breast)
        precondition(CareWidgetStore.snapshot().draftSide == .left && CareWidgetStore.snapshot().draftMinutes == 10)
        for _ in 0..<3 { try await tap(.less) }
        precondition(CareWidgetStore.snapshot().draftMinutes == 5)
        for _ in 0..<25 { try await tap(.more) }
        precondition(CareWidgetStore.snapshot().draftMinutes == 120)
        try await tap(.right)
        precondition(CareWidgetStore.snapshot().draftSide == .right)
        try await tap(.both)
        try await tap(.save)
        let breast = records.last!
        precondition(breast["title"] as? String == "모유 수유" && breast["feeding_type"] as? String == "모유")
        precondition(breast["feeding_side"] as? String == "양쪽" && breast["feeding_minutes"] as? Int == 120)
        precondition(breast["feeding_ml"] == nil && CareWidgetStore.snapshot().lastFeedAt != nil)
        precondition(CareWidgetStore.snapshot().lastFormulaAt == nil && CareWidgetStore.snapshot().formulaTodayMl == 0)
        for (action, title) in [(PatternAction.pumped, "유축모유 수유"), (.formula, "분유 수유")] {
            try await tap(.feed)
            try await tap(action)
            precondition(CareWidgetStore.snapshot().draftMl == 100)
            try await tap(.preset80)
            try await tap(.more)
            try await tap(.save)
            let row = records.last!
            precondition(row["title"] as? String == title && row["feeding_type"] as? String == "젖병")
            precondition(row["feeding_ml"] as? Int == 90 && row["feeding_side"] == nil && row["feeding_minutes"] == nil)
        }
        precondition(records.count == 8 && Set(records.map { $0["id"] as! String }).count == 8)
        precondition(CareWidgetStore.snapshot().formulaTodayMl == 90 && CareWidgetStore.snapshot().lastFormulaAt != nil)
        precondition(CareWidgetStore.snapshot().breastTodayMinutes == 120 && CareWidgetStore.snapshot().pumpedTodayMl == 90)
        precondition(records.suffix(4).allSatisfy { $0["category"] as? String == "수유·이유식" })

        // The first reply is lost after commit. An identical retry must reuse the UUID.
        var attempted = [[String: Any]]()
        var deleted = false
        CareMockProtocol.handler = { req in
            if req.httpMethod == "POST" {
                attempted.append(body(req))
                if attempted.count == 1 { throw URLError(.networkConnectionLost) }
                return (201, [])
            }
            if req.httpMethod == "GET" { return (200, [returnedRow(attempted[0])]) }
            precondition(req.httpMethod == "DELETE" && req.url?.absoluteString.contains("xmin=eq.738") == true)
            deleted = true
            return (200, [["id": attempted[0]["id"]!]])
        }
        try await tap(.feed)
        try await tap(.medicine)
        try await tap(.fever)
        try await tap(.save)
        precondition(CareWidgetStore.snapshot().status?.contains("대기") == true)
        try await CareWidgetStore.retryPending()
        precondition(attempted.count == 2 && NSDictionary(dictionary: attempted[0]).isEqual(to: attempted[1]))
        let saved = CareWidgetStore.snapshot()
        try await CareWidgetStore.undo(scope: saved.scope, id: saved.undoID!)
        precondition(deleted && CareWidgetStore.snapshot().lastStoolAt == nil)
        print("Passed feeding menu, five record types, medicine selection, date-independent retry UUID and undo.")
    }

    static func summaryActions() async throws {
        let child = UUID().uuidString
        let now = Date()
        let firstFeed = now.addingTimeInterval(-6000)
        let firstSleep = now.addingTimeInterval(-1320)
        let firstDiaper = now.addingTimeInterval(-7380)
        func sendSummary(_ formula: Date?, _ ml: Int) throws {
            try CareWidgetStore.publish(userId: user, householdId: household, babyId: child, babyName: "Test",
                feedingMl: 120, lastFeedAt: now, lastStoolAt: nil, apiURL: origin, apiKey: "sb_publishable_mock",
                accessToken: token(user), lastFormulaAt: formula, lastSleepAt: firstSleep,
                lastDiaperAt: firstDiaper, formulaTodayMl: ml, summaryDay: CareWidgetSnapshot.dayKey(now))
        }
        try sendSummary(firstFeed, 240)
        let before = CareWidgetStore.snapshot()
        precondition(before.lastFormulaAt == firstFeed && before.lastSleepAt == firstSleep)
        precondition(before.lastDiaperAt == firstDiaper && before.formulaTodayMl == 240)
        var row = [String: Any]()
        var tries = 0
        CareMockProtocol.handler = { req in
            if req.httpMethod == "GET" { return (200, [returnedRow(row)]) }
            if req.httpMethod == "DELETE" { return (200, [["id": row["id"]!]]) }
            tries += 1
            if tries == 1 {
                row = body(req)
                throw URLError(.networkConnectionLost)
            }
            if tries == 2 {
                precondition(body(req)["id"] as? String == row["id"] as? String)
                return (201, [])
            }
            row = body(req)
            return (201, [["id": row["id"]!]])
        }
        try await tap(.feed)
        try await tap(.formula)
        try await tap(.save)
        precondition(CareWidgetStore.snapshot().formulaTodayMl == 240 && CareWidgetStore.snapshot().lastFormulaAt == firstFeed)
        try sendSummary(now, 340)
        try await CareWidgetStore.retryPending()
        let saved = CareWidgetStore.snapshot()
        precondition(saved.formulaTodayMl == 340 && saved.lastFormulaAt! > firstFeed)
        precondition(saved.lastSleepAt == firstSleep && saved.lastDiaperAt == firstDiaper)
        try sendSummary(firstFeed, 240)
        precondition(CareWidgetStore.snapshot().formulaTodayMl == 340)
        _ = try await CareWidgetStore.sync(scope: saved.scope)
        try sendSummary(saved.lastFormulaAt, 340)
        precondition(CareWidgetStore.snapshot().formulaTodayMl == 340)
        let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: now)!
        precondition(CareWidgetStore.snapshot(at: tomorrow).formulaTodayMl == 0)
        try await CareWidgetStore.undo(scope: saved.scope, id: saved.undoID!)
        let undone = CareWidgetStore.snapshot()
        precondition(undone.formulaTodayMl == 240 && undone.lastFormulaAt == firstFeed)
        try await tap(.diaper)
        try await tap(.save)
        let diaper = CareWidgetStore.snapshot()
        precondition(diaper.lastDiaperAt! > firstDiaper && diaper.lastStoolAt == nil && diaper.lastFormulaAt == firstFeed)
        try await CareWidgetStore.undo(scope: diaper.scope, id: diaper.undoID!)
        precondition(CareWidgetStore.snapshot().lastDiaperAt == firstDiaper)
        try publish(userId: alternateUser, babyId: child)
        let other = CareWidgetStore.snapshot()
        precondition(other.lastDiaperAt == nil && other.lastFormulaAt == nil && other.lastSleepAt == nil && other.formulaTodayMl == 0)
        print("Passed confirmed formula, sleep and diaper summaries, retry, day rollover, undo and account switch.")
    }

    static func profileSummary(_ directory: URL) throws {
        let now = Date()
        let day = CareWidgetSnapshot.dayKey(now)
        let next = Calendar(identifier: .gregorian).date(byAdding: .day, value: 1, to: now)!
        let onePixel = CGContext(data: nil, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                                 space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        let jpeg = NSMutableData()
        let writer = CGImageDestinationCreateWithData(jpeg, "public.jpeg" as CFString, 1, nil)!
        CGImageDestinationAddImage(writer, onePixel.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(writer))
        func send(_ bytes: Data?, age: Int? = 158) throws {
            try CareWidgetStore.publish(userId: user, householdId: household, babyId: baby, babyName: "Test",
                feedingMl: 120, lastFeedAt: nil, lastStoolAt: nil, apiURL: origin, apiKey: "sb_publishable_mock",
                accessToken: token(user), formulaTodayMl: 665, summaryDay: day, babyAgeDays: age, babyPhoto: bytes)
        }
        try send(jpeg as Data)
        let current = CareWidgetStore.snapshot(at: now)
        precondition(current.babyPhoto == jpeg as Data && current.babyAgeDays == 158)
        precondition(current.formulaTodayMl == 665 && current.onDay(of: next).formulaTodayMl == 0)
        precondition(current.onDay(of: next).babyAgeDays == 159 && CareWidgetStore.snapshot(at: next).babyAgeDays == 159)
        precondition(CareWidgetSnapshot.elapsed(since: now.addingTimeInterval(-6000), at: now) == "1시간 40분 전")
        precondition(CareWidgetSnapshot.elapsed(since: now.addingTimeInterval(-1320), at: now, ongoing: true) == "22분")
        precondition(CareWidgetSnapshot.elapsed(since: now.addingTimeInterval(-7380), at: now) == "2시간 3분 전")
        precondition(CareWidgetSnapshot.elapsed(since: nil, at: now) == "기록 없음")
        try send(Data([0x89, 0x50, 0x4e, 0x47]), age: 0)
        precondition(CareWidgetStore.snapshot().babyPhoto == nil && CareWidgetStore.snapshot().babyAgeDays == 0)
        let file = directory.appendingPathComponent("care-widget-v1.json")
        var ledger = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
        var profile = ledger["profile"] as! [String: Any]
        profile["clock"] = jpeg.base64EncodedString()
        ledger["profile"] = profile
        try JSONSerialization.data(withJSONObject: ledger).write(to: file)
        precondition(CareWidgetStore.snapshot().babyPhoto == nil)
        try send(nil, age: nil)
        let saved = try String(contentsOf: file, encoding: .utf8)
        precondition(!saved.contains(#""clock""#) && CareWidgetStore.snapshot().babyAgeDays == nil)
        try send(jpeg as Data)
        try publish(userId: alternateUser, babyId: baby)
        let other = CareWidgetStore.snapshot()
        precondition(other.babyPhoto == nil && other.babyAgeDays == nil && other.formulaTodayMl == 0)
        print("Passed small JPEG, legacy clock removal, elapsed time, D+0, midnight rollover and profile isolation.")
    }

    static func mealRecency(_ directory: URL) async throws {
        let child = UUID().uuidString
        let milk = Date().addingTimeInterval(-7200)
        let solid = milk.addingTimeInterval(3600)
        func summary(_ meal: Date?, family: String = household) throws {
            try CareWidgetStore.publish(userId: user, householdId: family, babyId: child, babyName: "Test",
                feedingMl: 120, lastFeedAt: milk, lastStoolAt: nil, apiURL: origin, apiKey: "sb_publishable_mock",
                accessToken: token(user), lastFormulaAt: milk, lastMealAt: meal)
        }
        try summary(solid)
        let file = directory.appendingPathComponent("care-widget-v1.json")
        var ledger = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
        var profile = ledger["profile"] as! [String: Any]
        profile.removeValue(forKey: "meal")
        ledger["profile"] = profile
        try JSONSerialization.data(withJSONObject: ledger).write(to: file)
        precondition(CareWidgetStore.snapshot().lastMealAt == milk)
        try summary(nil)
        precondition(CareWidgetStore.snapshot().lastMealAt == nil)
        try summary(solid)
        precondition(CareWidgetStore.snapshot().lastFeedAt == milk && CareWidgetStore.snapshot().lastMealAt == solid)

        for action in [PatternAction.solid, .breast, .pumped, .formula] {
            var posted = [[String: Any]]()
            var offline = true
            CareMockProtocol.handler = { req in
                if req.httpMethod == "GET" { return (200, [returnedRow(posted[0])]) }
                if req.httpMethod == "DELETE" {
                    if offline { throw URLError(.networkConnectionLost) }
                    return (200, [["id": posted[0]["id"]!]])
                }
                posted.append(body(req))
                if offline { throw URLError(.networkConnectionLost) }
                return (201, [])
            }
            try await tap(.feed)
            try await tap(action)
            try await tap(.save)
            let pending = CareWidgetStore.snapshot()
            let at = pending.lastMealAt!
            precondition(at > solid && pending.status?.contains("대기") == true)
            if action == .solid { precondition(pending.lastFeedAt == milk) }
            try summary(solid)
            precondition(CareWidgetStore.snapshot().lastMealAt == at)
            offline = false
            try await CareWidgetStore.retryPending()
            precondition(posted.count == 2 && NSDictionary(dictionary: posted[0]).isEqual(to: posted[1]))
            precondition(CareWidgetStore.snapshot().lastMealAt == at)
            _ = try await CareWidgetStore.sync(scope: pending.scope)
            let rounded = Date(timeIntervalSince1970: floor(at.timeIntervalSince1970 / 60) * 60)
            try summary(rounded)
            offline = true
            try await CareWidgetStore.undo(scope: pending.scope, id: pending.undoID!)
            try summary(rounded)
            precondition(CareWidgetStore.snapshot().lastMealAt == solid)
            offline = false
            _ = try await CareWidgetStore.sync(scope: pending.scope)
            precondition(CareWidgetStore.snapshot().lastMealAt == solid)
            try summary(solid)
        }
        var row = [String: Any]()
        CareMockProtocol.handler = { req in
            if req.httpMethod == "GET" { return (200, [returnedRow(row)]) }
            if req.httpMethod == "POST" { row = body(req) }
            return (200, [["id": row["id"]!]])
        }
        try await tap(.feed)
        try await tap(.medicine)
        try await tap(.iron)
        try await tap(.save)
        precondition(CareWidgetStore.snapshot().lastMealAt == solid)
        try await tap(.feed)
        try await tap(.solid)
        try await tap(.save)
        let saved = CareWidgetStore.snapshot()
        _ = try await CareWidgetStore.sync(scope: saved.scope)
        let newer = saved.lastMealAt!.addingTimeInterval(60)
        try summary(newer)
        try await CareWidgetStore.undo(scope: saved.scope, id: saved.undoID!)
        precondition(CareWidgetStore.snapshot().lastMealAt == newer)
        try summary(nil, family: UUID().uuidString)
        precondition(CareWidgetStore.snapshot().lastMealAt == nil)
        try CareWidgetStore.clear()
        precondition(CareWidgetStore.snapshot().lastMealAt == nil)
        print("Passed meal recency, legacy cache, offline retries, undo, newer meals and family isolation.")
    }

    static func milkTotals(_ directory: URL) async throws {
        let child = UUID().uuidString
        let now = Date()
        let today = CareWidgetSnapshot.dayKey(now)
        let tomorrow = Calendar(identifier: .gregorian).date(byAdding: .day, value: 1, to: now)!
        let lastFormula = now.addingTimeInterval(-6000)
        func summary(_ minutes: Int, _ pumped: Int, on day: String) throws {
            try CareWidgetStore.publish(userId: user, householdId: household, babyId: child, babyName: "Test",
                feedingMl: 120, lastFeedAt: nil, lastStoolAt: nil, apiURL: origin, apiKey: "sb_publishable_mock",
                accessToken: token(user), lastFormulaAt: lastFormula, formulaTodayMl: 665,
                breastTodayMinutes: minutes, pumpedTodayMl: pumped, summaryDay: day)
        }
        func check(_ formula: Int, _ minutes: Int, _ pumped: Int, _ state: CareWidgetSnapshot = CareWidgetStore.snapshot()) {
            precondition(state.formulaTodayMl == formula && state.breastTodayMinutes == minutes && state.pumpedTodayMl == pumped)
        }
        try summary(35, 80, on: today)
        check(665, 35, 80)
        check(0, 0, 0, CareWidgetStore.snapshot().onDay(of: tomorrow))
        check(0, 0, 0, CareWidgetStore.snapshot(at: tomorrow))

        let file = directory.appendingPathComponent("care-widget-v1.json")
        var ledger = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
        var profile = ledger["profile"] as! [String: Any]
        profile.removeValue(forKey: "breastTodayMinutes")
        profile.removeValue(forKey: "pumpedTodayMl")
        ledger["profile"] = profile
        try JSONSerialization.data(withJSONObject: ledger).write(to: file)
        check(665, 0, 0)
        try summary(35, 80, on: today)
        for action in [PatternAction.breast, .pumped, .formula] {
            let minutes = action == .breast ? 45 : 35
            let pumped = action == .pumped ? 180 : 80
            let formula = action == .formula ? 765 : 665
            var posts = [[String: Any]]()
            CareMockProtocol.handler = { req in
                if req.httpMethod == "GET" { return (200, [returnedRow(posts[0])]) }
                if req.httpMethod == "DELETE" { return (200, [["id": posts[0]["id"]!]]) }
                posts.append(body(req))
                if posts.count == 1 { throw URLError(.networkConnectionLost) }
                return (201, [])
            }
            try await tap(.feed)
            try await tap(action)
            try await tap(.save)
            check(665, 35, 80)
            try summary(minutes, pumped, on: today)
            try await CareWidgetStore.retryPending()
            let saved = CareWidgetStore.snapshot()
            check(formula, minutes, pumped)
            precondition(posts.count == 2 && NSDictionary(dictionary: posts[0]).isEqual(to: posts[1]))
            if action != .formula { precondition(saved.lastFormulaAt == lastFormula) }
            try await CareWidgetStore.undo(scope: saved.scope, id: saved.undoID!)
            check(665, 35, 80)
            _ = try await CareWidgetStore.sync(scope: saved.scope)
        }
        try summary(35, 80, on: CareWidgetSnapshot.dayKey(now.addingTimeInterval(-90000)))
        check(0, 0, 0)
        CareMockProtocol.handler = { req in (201, [["id": body(req)["id"]!]]) }
        try await tap(.feed)
        try await tap(.pumped)
        try await tap(.preset80)
        try await tap(.save)
        check(0, 0, 80)
        try CareWidgetStore.clear()
        check(0, 0, 0)
        try publish(userId: alternateUser, babyId: child)
        check(0, 0, 0)
        print("Passed separate milk totals, legacy state, retry, undo, midnight and logout.")
    }
}
