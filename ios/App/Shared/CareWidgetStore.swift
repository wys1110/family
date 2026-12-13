import Foundation
import Security
import Darwin

enum CareWidgetKind: String, Codable { case feed, stool }

struct CareWidgetSnapshot {
    var scope = ""
    var revision = ""
    var babyName = ""
    var feedingMl = 120
    var lastFeedAt: Date?
    var lastStoolAt: Date?
    var undoID: String?
    var undoExpiresAt: Date?
    var clock: Data?
    var sleepTicket: String?
    var sleeping = false
    var status: String?
    static let empty = CareWidgetSnapshot()
}

enum CareWidgetError: LocalizedError {
    case unavailable, contextChanged, invalidAmount, expiredUndo, full, rejected, deferred, changed
    var errorDescription: String? {
        switch self {
        case .unavailable: return "가족 앱을 열어 아이를 선택해 주세요."
        case .contextChanged: return "아이 정보가 바뀌었어요. 새 위젯에서 다시 눌러 주세요."
        case .invalidAmount: return "수유량은 1~3000mL로 입력해 주세요."
        case .expiredUndo: return "이 기록의 되돌리기 시간이 지났어요."
        case .full: return "전송 대기 중인 기록이 많아요. 가족 앱을 열어 주세요."
        case .rejected: return "가족 앱을 열어 로그인과 아이 정보를 확인해 주세요."
        case .deferred: return "이 iPhone에 저장했어요. 가족 기록에 전송 대기 중이에요."
        case .changed: return "가족이 수정한 기록은 그대로 두었어요."
        }
    }
}

private struct CareOwner: Codable, Equatable {
    let user, household, baby: UUID
}

private struct CareProfile: Codable {
    let owner: CareOwner
    let scope: String
    var revision: String
    var name: String
    var amount: Int
    var feed: Date?
    var stool: Date?
    var clock: Data?
    var sleepTicket: String?
    var sleeping: Bool?
    var notice: String?
    var needsRefresh = false
}

private struct CareEntry: Codable {
    enum Phase: String, Codable { case insert, saved, undo }
    let id: String
    let owner: CareOwner
    let kind: CareWidgetKind
    let sourceRevision: String
    let amount: Int
    let at: Date
    let prior: Date?
    // Capture the local calendar date and time at the tap, including on an offline trip.
    let day, time: String
    var phase = Phase.insert
    var attempted = false
    var authRequired = false
    var reflectedByApp = false
    var expires: Date { at.addingTimeInterval(300) }

    var payload: [String: Any] {
        var body: [String: Any] = ["id": id, "household_id": owner.household.uuidString,
            "baby_id": owner.baby.uuidString, "created_by": owner.user.uuidString,
            "entry_date": day, "entry_time": time, "category": kind == .feed ? "수유·이유식" : "기저귀",
            "title": kind == .feed ? "젖병 수유" : "기저귀 교체"]
        if kind == .feed { body["feeding_type"] = "젖병"; body["feeding_ml"] = amount }
        else { body["diaper_kind"] = "대변" }
        return body
    }

    var scopedID: [URLQueryItem] {
        ["id": id, "household_id": owner.household.uuidString, "baby_id": owner.baby.uuidString,
         "created_by": owner.user.uuidString].map { URLQueryItem(name: $0.key, value: "eq." + $0.value) }
    }

    static let fields = ["id", "household_id", "baby_id", "created_by", "entry_date", "entry_time",
                         "category", "title", "note", "height_cm", "weight_kg", "head_cm", "temperature_c",
                         "feeding_type", "feeding_ml", "feeding_side", "feeding_minutes", "sleep_minutes",
                         "diaper_kind", "photo_paths"]

    func matches(_ row: [String: Any]) -> Bool {
        let original = payload
        return Self.fields.allSatisfy { field in
            guard let actual = row[field] else { return false }
            switch field {
            case "id", "household_id", "baby_id", "created_by":
                return (actual as? String)?.lowercased() == (original[field] as? String)?.lowercased()
            case "photo_paths": return (actual as? [String])?.isEmpty == true
            case "entry_time": return actual as? String == time + ":00" || actual as? String == time
            default:
                if let string = original[field] as? String { return actual as? String == string }
                if let number = original[field] as? Int { return actual as? Int == number }
                return actual is NSNull
            }
        }
    }
}

private struct CareLedger: Codable {
    var profile: CareProfile?
    var entries: [CareEntry] = []

    func snapshot(at now: Date = Date()) -> CareWidgetSnapshot {
        guard let p = profile else { return .empty }
        let own = entries.filter { $0.owner == p.owner }
        let newest = own.last
        var result = CareWidgetSnapshot(scope: p.scope, revision: p.revision, babyName: p.name,
                                        feedingMl: p.amount, lastFeedAt: p.feed, lastStoolAt: p.stool)
        result.clock = p.clock
        result.sleepTicket = p.sleepTicket
        result.sleeping = p.sleeping ?? false
        for entry in own where entry.phase != .undo && !entry.reflectedByApp {
            if entry.kind == .feed { result.lastFeedAt = max(entry.at, result.lastFeedAt ?? entry.at) }
            else { result.lastStoolAt = max(entry.at, result.lastStoolAt ?? entry.at) }
        }
        if let entry = newest, entry.expires > now, entry.phase != .undo {
            result.undoID = entry.id
            result.undoExpiresAt = entry.expires
        }
        if own.contains(where: { $0.authRequired }) { result.status = "전송 대기 · 가족 앱을 열어 주세요" }
        else if own.contains(where: { $0.phase == .undo }) { result.status = "되돌리기 전송 대기" }
        else if own.contains(where: { $0.phase == .insert }) { result.status = "이 iPhone에 저장 · 전송 대기" }
        else { result.status = p.notice }
        return result
    }
}

private struct CareCredentials: Codable {
    let scope, token, key: String
}

private final class CareTransport: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum CareWidgetStore {
    private static let group = "group.com.wys1110.family"
    private static let origin = "https://ljutcgmgtqfkwkxdbiyb.supabase.co"
    private static let endpoint = URL(string: origin + "/rest/v1/growth_entries")!
    private static let transport = CareTransport()
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = 5
        config.timeoutIntervalForResource = 8
        #if CARE_WIDGET_TEST
        config.protocolClasses = [CareMockProtocol.self]
        #endif
        return URLSession(configuration: config, delegate: transport, delegateQueue: nil)
    }()

    private static func directory() throws -> URL {
        #if CARE_WIDGET_TEST
        guard let path = ProcessInfo.processInfo.environment["CARE_WIDGET_TEST_DIR"] else { throw CareWidgetError.unavailable }
        return URL(fileURLWithPath: path, isDirectory: true)
        #else
        guard let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { throw CareWidgetError.unavailable }
        return url
        #endif
    }

    // A separate nonblocking lease serializes HTTP work across the extension and host app.
    // The state-file lock is held only for short synchronous read/modify/write operations.
    private static func lock(_ name: String, wait: Bool) throws -> Int32 {
        let path = try directory().appendingPathComponent(name).path
        let flags = O_CREAT | O_RDWR | O_CLOEXEC | O_EXLOCK | (wait ? 0 : O_NONBLOCK)
        while true {
            let fd = Darwin.open(path, flags, S_IRUSR | S_IWUSR)
            if fd >= 0 { return fd }
            if errno == EINTR { continue }
            if !wait && errno == EWOULDBLOCK { return -1 }
            throw CareWidgetError.unavailable
        }
    }

    private static func access<T>(write: Bool = true, _ body: (inout CareLedger) throws -> T) throws -> T {
        let fd = try lock("care-state.lock", wait: true)
        defer { Darwin.close(fd) }
        let url = try directory().appendingPathComponent("care-widget-v1.json")
        var state: CareLedger
        do { state = try JSONDecoder().decode(CareLedger.self, from: Data(contentsOf: url)) }
        catch let error as NSError where error.domain == NSCocoaErrorDomain && error.code == NSFileReadNoSuchFileError { state = CareLedger() }
        let result = try body(&state)
        if write {
            let bytes = try JSONEncoder().encode(state)
            #if os(iOS)
            try bytes.write(to: url, options: [.atomic, .completeFileProtection])
            #else
            try bytes.write(to: url, options: .atomic)
            #endif
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            var dataURL = url
            try dataURL.setResourceValues(values)
        }
        return result
    }

    private static func keychainQuery() throws -> [String: Any] {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "CareWidgetKeychainGroup") as? String,
              !group.isEmpty, !group.contains("$") else { throw CareWidgetError.unavailable }
        return [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "FamilyCareWidgetSession",
                kSecAttrAccount as String: "active", kSecAttrAccessGroup as String: group,
                kSecAttrSynchronizable as String: false]
    }

    private static func credentials() throws -> CareCredentials {
        #if CARE_WIDGET_TEST
        let bytes = try Data(contentsOf: directory().appendingPathComponent("mock-keychain"))
        #else
        var query = try keychainQuery()
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let bytes = result as? Data else { throw CareWidgetError.rejected }
        #endif
        return try JSONDecoder().decode(CareCredentials.self, from: bytes)
    }

    private static func setCredentials(_ value: CareCredentials?) throws {
        #if CARE_WIDGET_TEST
        let url = try directory().appendingPathComponent("mock-keychain")
        if let value { try JSONEncoder().encode(value).write(to: url, options: .atomic) }
        else if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
        #else
        let query = try keychainQuery()
        guard let value else {
            let status = SecItemDelete(query as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw CareWidgetError.unavailable }
            return
        }
        let data = try JSONEncoder().encode(value)
        let attributes: [String: Any] = [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(query.merging(attributes) { _, new in new } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw CareWidgetError.unavailable }
        #endif
    }

    static func snapshot() -> CareWidgetSnapshot {
        (try? access(write: false) { $0.snapshot() }) ?? .empty
    }

    // Only the server authenticates a token. Locally reject a mismatched session to avoid
    // crossing accounts during a web auth transition, including between co-parents.
    private static func tokenUser(_ token: String) -> UUID? {
        let pieces = token.split(separator: ".")
        guard pieces.count == 3 else { return nil }
        var encoded = String(pieces[1]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        encoded += String(repeating: "=", count: (4 - encoded.count % 4) % 4)
        guard let bytes = Data(base64Encoded: encoded),
              let claims = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any],
              claims["role"] as? String == "authenticated", let subject = claims["sub"] as? String else { return nil }
        return UUID(uuidString: subject)
    }

    static func publish(userId: String, householdId: String, babyId: String, babyName: String,
                        feedingMl: Int, lastFeedAt: Date?, lastStoolAt: Date?,
                        apiURL: String, apiKey: String, accessToken: String,
                        clock: Data? = nil, sleepTicket: String? = nil, sleeping: Bool = false) throws {
        guard apiURL == origin || apiURL == origin + "/",
              let user = UUID(uuidString: userId), let household = UUID(uuidString: householdId),
              let baby = UUID(uuidString: babyId), apiKey.hasPrefix("sb_publishable_"), tokenUser(accessToken) == user else {
            throw CareWidgetError.unavailable
        }
        let owner = CareOwner(user: user, household: household, baby: baby)
        try access { state in
            let sameOwner = state.profile?.owner == owner
            var p = sameOwner ? state.profile! : CareProfile(owner: owner, scope: UUID().uuidString,
                revision: UUID().uuidString, name: "", amount: 120)
            p.name = String(babyName.prefix(64))
            let amount = (1...3000).contains(feedingMl) ? feedingMl : 120
            if p.amount != amount { p.revision = UUID().uuidString }
            p.amount = amount
            p.feed = lastFeedAt
            p.stool = lastStoolAt
            p.clock = clock
            p.sleepTicket = sleepTicket.flatMap { UUID(uuidString: $0)?.uuidString.lowercased() }
            p.sleeping = sleeping
            state.entries.removeAll { $0.phase == .saved && ($0.owner != owner || ($0.expires < Date() && !p.needsRefresh)) }
            // A fresh app read is authoritative if a co-parent subsequently changed or removed a record.
            if !p.needsRefresh {
                for i in state.entries.indices where state.entries[i].owner == owner && state.entries[i].phase == .saved {
                    state.entries[i].reflectedByApp = true
                }
            }
            try setCredentials(CareCredentials(scope: p.scope, token: accessToken, key: apiKey))
            state.profile = p
        }
    }

    static func clear() throws { try restrictUser(nil) }

    static func restrictUser(_ userId: String?) throws {
        try access { state in
            if let userId, let user = UUID(uuidString: userId), state.profile?.owner.user == user { return }
            state.profile = nil
            state.entries.removeAll { $0.phase == .saved }
            try setCredentials(nil)
        }
    }

    static func record(kind: CareWidgetKind, scope: String, revision: String, amount: Int) async throws {
        try access { state in
            guard var p = state.profile, p.scope == scope else { throw CareWidgetError.contextChanged }
            guard revision == p.revision else {
                // AppIntents may deliver the same button press twice. A different stale button must not log a record.
                if state.entries.contains(where: {
                    $0.owner == p.owner && $0.sourceRevision == revision && $0.kind == kind && (kind == .stool || $0.amount == amount)
                }) { return }
                throw CareWidgetError.contextChanged
            }
            if let prior = state.entries.last(where: { $0.owner == p.owner && $0.kind == kind }),
               prior.phase != .undo, (kind == .stool || prior.amount == amount),
               Date().timeIntervalSince(prior.at) < 2 { return }
            guard kind != .feed || (1...3000).contains(amount) else { throw CareWidgetError.invalidAmount }
            guard state.entries.filter({ $0.owner == p.owner && $0.phase != .saved }).count < 100 else { throw CareWidgetError.full }
            let now = Date()
            let formatter = DateFormatter()
            formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.calendar = Calendar(identifier: .gregorian)
            formatter.timeZone = .current
            formatter.dateFormat = "yyyy-MM-dd"
            let day = formatter.string(from: now)
            formatter.dateFormat = "HH:mm"
            let previous = state.snapshot()
            state.entries.append(CareEntry(id: UUID().uuidString.lowercased(), owner: p.owner, kind: kind, sourceRevision: revision,
                amount: amount, at: now, prior: kind == .feed ? previous.lastFeedAt : previous.lastStoolAt,
                day: day, time: formatter.string(from: now)))
            p.revision = UUID().uuidString
            p.notice = nil
            state.profile = p
        }
        try await retryPending()
    }

    static func undo(scope: String, id: String) async throws {
        try access { state in
            guard var p = state.profile, p.scope == scope else { throw CareWidgetError.contextChanged }
            guard let index = state.entries.lastIndex(where: { $0.owner == p.owner }),
                  state.entries[index].id == id, state.entries[index].expires > Date() else { throw CareWidgetError.expiredUndo }
            let entry = state.entries[index]
            if !entry.attempted { state.entries.remove(at: index) }
            else { state.entries[index].phase = .undo }
            if let latest = entry.kind == .feed ? p.feed : p.stool, Int(latest.timeIntervalSince1970 / 60) == Int(entry.at.timeIntervalSince1970 / 60) {
                if entry.kind == .feed { p.feed = entry.prior } else { p.stool = entry.prior }
            }
            p.revision = UUID().uuidString
            p.notice = "되돌렸어요"
            state.profile = p
        }
        try await retryPending()
    }

    private static func request(_ method: String, entry: CareEntry, auth: CareCredentials,
                                filters: [URLQueryItem] = [], select: String = "id") async throws -> [[String: Any]] {
        var url = URLComponents(url: endpoint, resolvingAgainstBaseURL: false)!
        url.queryItems = filters + [URLQueryItem(name: "select", value: select)]
        var req = URLRequest(url: url.url!)
        req.httpMethod = method
        req.setValue(auth.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer " + auth.token, forHTTPHeaderField: "Authorization")
        req.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if method == "POST" {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            // A retry cannot overwrite a record another family member has since edited.
            req.setValue("resolution=ignore-duplicates,return=representation", forHTTPHeaderField: "Prefer")
            req.httpBody = try JSONSerialization.data(withJSONObject: entry.payload)
        } else if method == "DELETE" {
            req.setValue("return=representation", forHTTPHeaderField: "Prefer")
        }
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw CareWidgetError.deferred }
        guard (200..<300).contains(http.statusCode) else {
            if (400..<500).contains(http.statusCode) && http.statusCode != 408 && http.statusCode != 429 { throw CareWidgetError.rejected }
            throw CareWidgetError.deferred
        }
        guard let rows = try JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { throw CareWidgetError.deferred }
        return rows
    }

    private static func currentRow(_ entry: CareEntry, auth: CareCredentials) async throws -> [String: Any]? {
        try await request("GET", entry: entry, auth: auth, filters: entry.scopedID,
                          select: (CareEntry.fields + ["xmin"]).joined(separator: ",")).first
    }

    private static func deliver(_ e: CareEntry, auth: CareCredentials) async throws {
        if e.phase == .undo {
            guard let row = try await currentRow(e, auth: auth) else { return }
            guard e.matches(row) else { throw CareWidgetError.changed }
            // xmin changes on every PostgreSQL update, even if the web client did not update a timestamp.
            // Compare the private fields in memory. No feeding/stool values are transmitted in the URL.
            let version: String?
            if let text = row["xmin"] as? String { version = UInt32(text).map(String.init) }
            else { version = (row["xmin"] as? UInt32).map(String.init) }
            guard let version else { throw CareWidgetError.rejected }
            let deleted = try await request("DELETE", entry: e, auth: auth,
                                            filters: e.scopedID + [URLQueryItem(name: "xmin", value: "eq." + version)])
            if deleted.isEmpty, try await currentRow(e, auth: auth) != nil { throw CareWidgetError.changed }
        } else {
            let inserted = try await request("POST", entry: e, auth: auth, filters: [URLQueryItem(name: "on_conflict", value: "id")])
            if inserted.isEmpty {
                guard let row = try await currentRow(e, auth: auth), e.matches(row) else { throw CareWidgetError.changed }
            }
        }
    }

    static func retryPending() async throws {
        let lease = try lock("care-transfer.lock", wait: false)
        guard lease >= 0 else { return }
        defer { Darwin.close(lease) }
        // Keep intent latency bounded even when several offline records are waiting.
        for _ in 0..<6 {
            let job = try access { state -> (CareEntry, CareCredentials)? in
                guard let p = state.profile, let i = state.entries.firstIndex(where: {
                    $0.owner == p.owner && $0.phase != .saved
                }) else { return nil }
                let auth = try credentials()
                guard auth.scope == p.scope else { throw CareWidgetError.contextChanged }
                state.entries[i].attempted = true
                return (state.entries[i], auth)
            }
            guard let (entry, auth) = job else { return }
            do {
                try await deliver(entry, auth: auth)
            } catch CareWidgetError.changed {
                try access { state in
                    state.entries.removeAll { $0.id == entry.id }
                    if state.profile?.scope == auth.scope {
                        state.profile?.notice = CareWidgetError.changed.errorDescription
                        state.profile?.needsRefresh = true
                    }
                }
                return
            } catch {
                try access { state in
                    if let i = state.entries.firstIndex(where: { $0.id == entry.id }) {
                        state.entries[i].authRequired = (error as? CareWidgetError) == .rejected
                    }
                }
                // The protected outbox is durable. A subsequent app/timeline refresh will retry.
                return
            }
            try access { state in
                guard let i = state.entries.firstIndex(where: { $0.id == entry.id }) else { return }
                if entry.phase == .undo { state.entries.remove(at: i) }
                else if state.entries[i].phase == .insert { state.entries[i].phase = .saved; state.entries[i].authRequired = false }
                if state.profile?.scope == auth.scope {
                    state.profile?.needsRefresh = true
                    state.profile?.notice = entry.phase == .undo ? "되돌렸어요" : "가족 기록에 저장했어요"
                }
            }
        }
    }

    static func sync(scope: String) async throws -> Bool {
        guard !scope.isEmpty, snapshot().scope == scope else { return false }
        try await retryPending()
        return try access { state in
            guard state.profile?.scope == scope else { return false }
            let changed = state.profile?.needsRefresh ?? false
            state.profile?.needsRefresh = false
            return changed
        }
    }
}
