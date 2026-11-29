import Foundation
import Darwin

// Standalone Swift test executable. The URL protocol and keychain substitute are used
// only in builds with -D CARE_WIDGET_TEST. No real accounts, Keychain entries or HTTP.
final class CareMockProtocol: URLProtocol, @unchecked Sendable {
    typealias Reply = (Int, [[String: Any]])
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
        print("Passed care widget contract, writes, duplicate taps, conditional undo, pending retry and account isolation.")
    }
}
