import Foundation
import ImageIO
import Security
import Darwin
#if os(iOS) && !CARE_WIDGET_TEST
import ActivityKit
#endif

enum CareWidgetKind: String, Codable {
    case feed, stool, urine, both, pumped, breast, solid, medicine
    var isMilk: Bool { self == .feed || self == .pumped || self == .breast }
    var isMeal: Bool { isMilk || self == .solid }
    var hasStool: Bool { self == .stool || self == .both }
    var isDiaper: Bool { hasStool || self == .urine }
}
enum FeedingSide: String, Codable { case left = "왼쪽", right = "오른쪽", both = "양쪽" }
enum SolidFood: String, Codable { case rice = "미음", beef = "소고기 쌀죽" }
enum MedicineChoice: String, Codable {
    case antidiarrheal = "지사제", fever = "해열제", diarrhea = "설사약", iron = "철분제"
}
enum CarePanel: String, Codable {
    case feed, diaper, lullaby, feedMenu, breast, pumped, solid, medicine
    var maxMl: Int { self == .solid ? 3000 : 300 }
}
enum LullabyAction: String { case rain, waves, stop }
enum PatternAction: String {
    case breast, pumped, formula, solid, medicine, back, left, right, rice, beef, antidiarrheal, fever, diarrhea, iron
    case feed, diaper, less, more, preset80, preset100, preset120, save, urine, stool, both, cancel, sleep, lullaby, info
}
enum DiaperChoice: String, Codable {
    case urine = "소변", stool = "대변", both = "둘 다"
    var kind: CareWidgetKind {
        switch self {
        case .urine: return .urine
        case .stool: return .stool
        case .both: return .both
        }
    }
}

struct CareWidgetSnapshot {
    var scope = ""
    var revision = ""
    var babyName = ""
    var feedingMl = 120
    var lastFeedAt: Date?
    var lastStoolAt: Date?
    var lastFormulaAt: Date?
    var lastMealAt: Date?
    var lastSleepAt: Date?
    var lastDiaperAt: Date?
    var formulaTodayMl = 0
    var breastTodayMinutes = 0
    var pumpedTodayMl = 0
    var summaryDay = ""

    static func dayKey(_ date: Date) -> String {
        let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func age(_ days: Int?, since day: String?, at date: Date) -> Int? {
        guard let days, (0...100000).contains(days), let day, day.utf8.count == 10 else { return nil }
        let parts = day.split(separator: "-").compactMap { Int($0) }
        let calendar = Calendar(identifier: .gregorian)
        guard parts.count == 3,
              let base = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])),
              dayKey(base) == day else { return nil }
        let delta = calendar.dateComponents([.day], from: base, to: calendar.startOfDay(for: date)).day ?? 0
        return max(0, days + delta)
    }

    func onDay(of date: Date) -> Self {
        let day = Self.dayKey(date)
        guard day != summaryDay else { return self }
        var copy = self
        copy.babyAgeDays = Self.age(babyAgeDays, since: summaryDay, at: date)
        copy.formulaTodayMl = 0
        copy.breastTodayMinutes = 0
        copy.pumpedTodayMl = 0
        copy.summaryDay = day
        return copy
    }

    static func elapsed(since start: Date?, at now: Date, ongoing: Bool = false) -> String {
        guard let start else { return "기록 없음" }
        let minutes = Int(max(0, now.timeIntervalSince(start)) / 60)
        let hours = minutes / 60, rest = minutes % 60
        if minutes == 0 { return ongoing ? "1분 미만" : "방금" }
        var text = hours > 0 ? "\(hours)시간" : ""
        if rest > 0 { text += (hours > 0 ? " " : "") + "\(rest)분" }
        return text + (ongoing ? "" : " 전")
    }

    var undoID: String?
    var undoExpiresAt: Date?
    var babyPhoto: Data?
    var babyAgeDays: Int?
    var sleepTicket: String?
    var sleeping = false
    var sleepStartedAt: Date?
    var pendingSleep = false
    var panel: CarePanel?
    var draftMl = 100
    var draftSide: FeedingSide = .left
    var draftMinutes = 10
    var draftFood: SolidFood = .rice
    var draftMedicine: MedicineChoice?
    var diaper: DiaperChoice = .urine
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
    var consentChecked: Bool?
    var feed: Date?
    var stool: Date?
    // Older caches have only milk times. An explicit empty meal from the app supersedes them.
    struct Meal: Codable { let at: Date? }
    var meal: Meal?
    var lastMealAt: Date? {
        if let meal { return meal.at }
        return [feed, lastFormulaAt].compactMap { $0 }.max()
    }
    var lastFormulaAt: Date?
    var lastSleepAt: Date?
    var lastDiaperAt: Date?
    var formulaTodayMl: Int?
    var breastTodayMinutes: Int?
    var pumpedTodayMl: Int?
    var summaryDay: String?
    var babyPhoto: Data?
    var babyAgeDays: Int?
    var ageDay: String?
    var sleepTicket: String?
    var sleeping: Bool?
    var sleepSession: UUID?
    var sleepCheckedAt: Date?
    var needsSleepRefresh: Bool?
    var sleepStartedAt: Date?
    var panel: CarePanel?
    var draftMl: Int?
    var draftSide: FeedingSide?
    var draftMinutes: Int?
    var draftFood: SolidFood?
    var draftMedicine: MedicineChoice?
    mutating func resetDraft(_ next: CarePanel? = nil) {
        panel = next
        draftMl = nil
        draftMinutes = nil
        draftSide = nil
        draftFood = nil
        draftMedicine = nil
        diaper = nil
    }
    var diaper: DiaperChoice?
    // Discard amounts from older widget versions outside this editor's 10 mL steps.
    var volumeMl: Int {
        guard let draftMl, (10...(panel?.maxMl ?? 300)).contains(draftMl), draftMl.isMultiple(of: 10) else { return 100 }
        return draftMl
    }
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
    var formula: Bool?
    var detail: String?
    var priorSummaryAt: Date?
    var priorMealAt: Date?
    var summaryApplied: Bool?
    var phase = Phase.insert
    var attempted = false
    var authRequired = false
    var reflectedByApp = false
    var expires: Date { at.addingTimeInterval(300) }

    // Bridge timestamps have minute precision. Do not undo a later meal from another caregiver.
    func removingMeal(from latest: Date?) -> Date? {
        guard kind.isMeal, let latest,
              latest == at || latest.timeIntervalSince1970 == floor(at.timeIntervalSince1970 / 60) * 60
        else { return latest }
        return priorMealAt
    }

    var payload: [String: Any] {
        var body: [String: Any] = ["id": id, "household_id": owner.household.uuidString,
            "baby_id": owner.baby.uuidString, "created_by": owner.user.uuidString,
            "entry_date": day, "entry_time": time, "category": "수유·이유식"]
        switch kind {
        case .feed, .pumped:
            body["title"] = kind == .pumped ? "유축모유 수유" : formula == true ? "분유 수유" : "젖병 수유"
            body["feeding_type"] = "젖병"
            body["feeding_ml"] = amount
        case .breast:
            body["title"] = "모유 수유"
            body["feeding_type"] = "모유"
            body["feeding_side"] = detail
            body["feeding_minutes"] = amount
        case .solid:
            body["feeding_type"] = "이유식"
            body["title"] = detail
            body["feeding_ml"] = amount
            body["note"] = (detail ?? "") + " · \(amount)cc"
        case .medicine:
            body["category"] = "건강·병원"
            body["title"] = "약 복용 · " + (detail ?? "")
            body["note"] = "약 이름: " + (detail ?? "")
        case .stool, .both, .urine:
            body["category"] = "기저귀"
            body["title"] = "기저귀 교체"
            body["diaper_kind"] = kind == .both ? "소변·대변" : kind == .urine ? "소변" : "대변"
        }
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

private struct SleepRequest: Codable, Equatable {
    let owner: CareOwner
    let id: UUID
    let start: Bool
    let at: Date
    var authRequired = false
}

private struct CareLedger: Codable {
    var sleepRequests: [SleepRequest]?
    var profile: CareProfile?
    var entries: [CareEntry] = []

    // Called only after the server confirms a write or conditional undo.
    mutating func applySummary(at index: Int) {
        let entry = entries[index]
        guard var p = profile, entry.owner == p.owner, entry.kind.isMilk || entry.kind.isDiaper else { return }
        let undo = entry.phase == .undo
        if undo && entry.summaryApplied != true { return }
        entries[index].summaryApplied = !undo
        if entry.kind == .feed || entry.kind.isDiaper {
            var latest = entry.kind == .feed ? p.lastFormulaAt : p.lastDiaperAt
            if undo {
                if let at = latest, Int(at.timeIntervalSince1970 / 60) == Int(entry.at.timeIntervalSince1970 / 60) {
                    latest = entry.priorSummaryAt
                }
            } else {
                entries[index].priorSummaryAt = latest
                latest = max(entry.at, latest ?? entry.at)
            }
            if entry.kind == .feed { p.lastFormulaAt = latest }
            else { p.lastDiaperAt = latest }
        }
        let today = CareWidgetSnapshot.dayKey(Date())
        if entry.kind.isMilk && entry.day == today {
            if p.summaryDay != today {
                p.formulaTodayMl = 0
                p.breastTodayMinutes = 0
                p.pumpedTodayMl = 0
                p.summaryDay = today
            }
            let change = undo ? -entry.amount : entry.amount
            switch entry.kind {
            case .feed: p.formulaTodayMl = max(0, (p.formulaTodayMl ?? 0) + change)
            case .breast: p.breastTodayMinutes = max(0, (p.breastTodayMinutes ?? 0) + change)
            case .pumped: p.pumpedTodayMl = max(0, (p.pumpedTodayMl ?? 0) + change)
            default: break
            }
        }
        profile = p
    }

    func snapshot(at now: Date = Date()) -> CareWidgetSnapshot {
        guard let p = profile else { return .empty }
        let own = entries.filter { $0.owner == p.owner }
        let newest = own.last
        var result = CareWidgetSnapshot(scope: p.scope, revision: p.revision, babyName: p.name,
                                        feedingMl: p.amount, lastFeedAt: p.feed, lastStoolAt: p.stool)
        result.lastFormulaAt = p.lastFormulaAt
        result.lastMealAt = p.lastMealAt
        result.lastSleepAt = p.lastSleepAt
        result.lastDiaperAt = p.lastDiaperAt
        result.summaryDay = CareWidgetSnapshot.dayKey(now)
        if result.summaryDay == p.summaryDay {
            result.formulaTodayMl = p.formulaTodayMl ?? 0
            result.breastTodayMinutes = p.breastTodayMinutes ?? 0
            result.pumpedTodayMl = p.pumpedTodayMl ?? 0
        }
        result.babyPhoto = p.babyPhoto
        result.babyAgeDays = CareWidgetSnapshot.age(p.babyAgeDays, since: p.ageDay, at: now)
        result.sleepTicket = p.sleepTicket
        result.sleeping = p.sleeping ?? false
        result.sleepStartedAt = p.sleepStartedAt
        result.panel = p.panel
        result.draftMl = p.volumeMl
        result.draftSide = p.draftSide ?? .left
        result.draftMinutes = p.draftMinutes ?? 10
        result.draftFood = p.draftFood ?? .rice
        result.draftMedicine = p.draftMedicine
        result.diaper = p.diaper ?? .urine
        for entry in own where entry.phase != .undo && !entry.reflectedByApp {
            if entry.kind.isMeal { result.lastMealAt = max(entry.at, result.lastMealAt ?? entry.at) }
            if entry.kind.isMilk { result.lastFeedAt = max(entry.at, result.lastFeedAt ?? entry.at) }
            else if entry.kind.hasStool { result.lastStoolAt = max(entry.at, result.lastStoolAt ?? entry.at) }
        }
        if let entry = newest, entry.expires > now, entry.phase != .undo {
            result.undoID = entry.id
            result.undoExpiresAt = entry.expires
        }
        if own.contains(where: { $0.authRequired }) { result.status = "전송 대기 · 가족 앱을 열어 주세요" }
        else if own.contains(where: { $0.phase == .undo }) { result.status = "되돌리기 전송 대기" }
        else if own.contains(where: { $0.phase == .insert }) { result.status = "이 iPhone에 저장 · 전송 대기" }
        else { result.status = p.notice }
        if let job = sleepRequests?.first(where: { $0.owner == p.owner }) {
            result.pendingSleep = true
            result.status = job.authRequired ? "수면 전송 대기 · 가족 앱을 열어 주세요" : "수면 전송 대기 · 다시 시도해 주세요"
        }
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
    private static let sleepRecheckNotice = "가족 수면 상태를 다시 확인해 주세요"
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
        // Pre-consent profiles must not appear or answer old AppIntents before the app republishes.
        // Keep the owner-scoped outbox, including pending sleep and undo operations.
        if state.profile?.consentChecked != true { state.profile = nil }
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

    static func snapshot(at date: Date = Date()) -> CareWidgetSnapshot {
        (try? access(write: false) { $0.snapshot(at: date) }) ?? .empty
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

    private static func validatedPhoto(_ data: Data?) -> Data? {
        guard let data, data.count <= 32768, data.starts(with: [0xff, 0xd8]),
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let width = props[kCGImagePropertyPixelWidth] as? Int, (1...96).contains(width),
              let height = props[kCGImagePropertyPixelHeight] as? Int, (1...96).contains(height) else { return nil }
        return data
    }

    static func publish(userId: String, householdId: String, babyId: String, babyName: String,
                        feedingMl: Int, lastFeedAt: Date?, lastStoolAt: Date?,
                        apiURL: String, apiKey: String, accessToken: String,
                        sleepTicket: String? = nil, sleeping: Bool = false,
                        sleepSessionId: String? = nil, sleepStartedAt: Date? = nil,
                        lastFormulaAt: Date? = nil, lastMealAt: Date? = nil, lastSleepAt: Date? = nil, lastDiaperAt: Date? = nil,
                        formulaTodayMl: Int = 0, breastTodayMinutes: Int = 0, pumpedTodayMl: Int = 0,
                        summaryDay: String? = nil,
                        babyAgeDays: Int? = nil, babyPhoto: Data? = nil) throws {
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
            p.consentChecked = true // The app publishes only after the household consent check.
            p.name = String(babyName.prefix(64))
            let amount = (1...3000).contains(feedingMl) ? feedingMl : 120
            if p.amount != amount { p.revision = UUID().uuidString }
            p.amount = amount
            p.feed = lastFeedAt
            p.stool = lastStoolAt
            // Keep confirmed widget results until the app has reconciled the outbox.
            if !p.needsRefresh {
                p.lastSleepAt = lastSleepAt
                var latest = lastMealAt
                for entry in state.entries.reversed() where entry.owner == owner && entry.phase == .undo {
                    latest = entry.removingMeal(from: latest)
                }
                p.meal = CareProfile.Meal(at: latest)
                if !sameOwner || !state.entries.contains(where: {
                    $0.owner == owner && $0.phase != .saved && ($0.kind.isMilk || $0.kind.isDiaper)
                }) {
                    p.lastFormulaAt = lastFormulaAt
                    p.lastDiaperAt = lastDiaperAt
                    p.summaryDay = summaryDay
                    p.formulaTodayMl = min(Int(Int32.max), max(0, formulaTodayMl))
                    p.breastTodayMinutes = min(Int(Int32.max), max(0, breastTodayMinutes))
                    p.pumpedTodayMl = min(Int(Int32.max), max(0, pumpedTodayMl))
                }
            }
            p.babyAgeDays = babyAgeDays
            p.ageDay = summaryDay
            p.babyPhoto = validatedPhoto(babyPhoto)
            let ticket = sleepTicket.flatMap { UUID(uuidString: $0)?.uuidString.lowercased() }
            let sessionId = sleeping ? sleepSessionId.flatMap(UUID.init(uuidString:)) : nil
            // An app publish can precede the foreground read of our just-completed RPC.
            if p.needsSleepRefresh != true || ticket != p.sleepTicket || p.sleepSession == sessionId {
                if p.sleepTicket != ticket || p.sleepSession != sessionId || p.sleeping != sleeping {
                    p.revision = UUID().uuidString
                }
                p.sleepTicket = ticket
                p.sleeping = sleeping
                p.sleepSession = sessionId
                p.sleepCheckedAt = Date()
                p.needsSleepRefresh = false
                p.sleepStartedAt = sleeping ? sleepStartedAt : nil
            }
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

    private static func disconnect(_ state: inout CareLedger) throws {
        try setCredentials(nil)
        state.profile = nil
        state.entries.removeAll { $0.phase == .saved }
    }

    static func restrictUser(_ userId: String?) throws {
        try access { state in
            if let userId, let user = UUID(uuidString: userId), state.profile?.owner.user == user { return }
            try disconnect(&state)
        }
    }

    static func perform(_ action: PatternAction, scope: String, revision: String) async throws {
        let selection = try access { state -> (CareWidgetKind, Int, String?)? in
            guard var p = state.profile, p.scope == scope, p.revision == revision else {
                throw CareWidgetError.contextChanged
            }
            switch (p.panel, action) {
            case (nil, .feed): p.resetDraft(.feedMenu)
            case (.feedMenu, .formula): p.resetDraft(.feed)
            case (.feedMenu, .pumped): p.resetDraft(.pumped)
            case (.feedMenu, .breast): p.resetDraft(.breast)
            case (.feedMenu, .solid): p.resetDraft(.solid)
            case (.feedMenu, .medicine): p.resetDraft(.medicine)
            case (.feed, .back), (.pumped, .back), (.breast, .back), (.solid, .back), (.medicine, .back):
                p.resetDraft(.feedMenu)
            case (nil, .diaper):
                p.panel = .diaper
                p.diaper = .urine
            case (nil, .lullaby): p.panel = .lullaby
            case (_, .info):
                p.notice = p.sleepTicket == nil ? "수면 연결을 확인해 주세요" :
                    p.sleeping == true ? "수면 중 버튼을 누르면 수면을 종료해요" : "수면 시작 · 수유 · 기저귀 · 자장가"
            case (.feed, .less), (.feed, .more), (.pumped, .less), (.pumped, .more), (.solid, .less), (.solid, .more):
                p.draftMl = min(p.panel?.maxMl ?? 300, max(10, p.volumeMl + (action == .less ? -10 : 10)))
            case (.feed, .preset80), (.pumped, .preset80): p.draftMl = 80
            case (.feed, .preset100), (.pumped, .preset100): p.draftMl = 100
            case (.feed, .preset120), (.pumped, .preset120): p.draftMl = 120
            case (.feed, .save): return (.feed, p.volumeMl, nil)
            case (.pumped, .save): return (.pumped, p.volumeMl, nil)
            case (.breast, .less), (.breast, .more):
                p.draftMinutes = min(120, max(5, (p.draftMinutes ?? 10) + (action == .less ? -5 : 5)))
            case (.breast, .left): p.draftSide = .left
            case (.breast, .right): p.draftSide = .right
            case (.breast, .both): p.draftSide = .both
            case (.breast, .save): return (.breast, p.draftMinutes ?? 10, (p.draftSide ?? .left).rawValue)
            case (.solid, .rice): p.draftFood = .rice
            case (.solid, .beef): p.draftFood = .beef
            case (.solid, .save): return (.solid, p.volumeMl, (p.draftFood ?? .rice).rawValue)
            case (.medicine, .antidiarrheal): p.draftMedicine = .antidiarrheal
            case (.medicine, .fever): p.draftMedicine = .fever
            case (.medicine, .diarrhea): p.draftMedicine = .diarrhea
            case (.medicine, .iron): p.draftMedicine = .iron
            case (.medicine, .save):
                guard let medicine = p.draftMedicine else { throw CareWidgetError.contextChanged }
                return (.medicine, 0, medicine.rawValue)
            case (.diaper, .urine): p.diaper = .urine
            case (.diaper, .stool): p.diaper = .stool
            case (.diaper, .both): p.diaper = .both
            case (.diaper, .save): return ((p.diaper ?? .urine).kind, 0, nil)
            case (_, .cancel):
                p.resetDraft()
            case (nil, .sleep):
                if state.sleepRequests?.contains(where: { $0.owner == p.owner }) != true {
                    let start = p.sleeping != true
                    guard p.sleepTicket != nil, start || p.sleepSession != nil else { throw CareWidgetError.unavailable }
                    let job = SleepRequest(owner: p.owner, id: p.sleepSession ?? UUID(), start: start, at: Date())
                    state.sleepRequests = (state.sleepRequests ?? []) + [job]
                }
            default: throw CareWidgetError.contextChanged
            }
            p.revision = UUID().uuidString
            state.profile = p
            return nil
        }
        if let (kind, amount, detail) = selection {
            try await record(kind: kind, scope: scope, revision: revision, amount: amount, formula: kind == .feed, detail: detail)
        } else if action == .sleep {
            try await retryPending()
        }
    }

    static func updateLullaby(scope: String, revision: String, notice: String) throws {
        try access { state in
            guard var p = state.profile, p.scope == scope, p.revision == revision, p.panel == .lullaby else {
                throw CareWidgetError.contextChanged
            }
            p.notice = notice
            p.revision = UUID().uuidString
            state.profile = p
        }
    }

    // WidgetKit can run independently of app launch. Check each outbound care request,
    // including retries and both steps of conditional undo, with this user's JWT.
    private static func authorizedData(for request: URLRequest, owner: CareOwner,
                                       auth: CareCredentials) async throws -> (Data, URLResponse) {
        var check = URLRequest(url: URL(string: origin + "/rest/v1/rpc/family_ios_consent_status")!)
        check.httpMethod = "POST"
        check.setValue(auth.key, forHTTPHeaderField: "apikey")
        check.setValue("Bearer " + auth.token, forHTTPHeaderField: "Authorization")
        check.setValue("application/json", forHTTPHeaderField: "Content-Type")
        check.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        check.httpBody = try JSONEncoder().encode(["p_household_id": owner.household.uuidString])
        let (data, response) = try await session.data(for: check)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let status = try? JSONDecoder().decode(String.self, from: data) else { throw CareWidgetError.deferred }
        let approved = status == "approved"
        try access(write: !approved) { state in
            guard state.profile?.owner == owner, state.profile?.scope == auth.scope,
                  try credentials().token == auth.token, tokenUser(auth.token) == owner.user else {
                throw CareWidgetError.contextChanged
            }
            if !approved { try disconnect(&state) }
        }
        guard approved else { throw CareWidgetError.rejected }
        return try await session.data(for: request)
    }

    // WidgetKit schedules these reads. Panel edits and recent app/intent updates stay local.
    static func refreshSleep(now: Date = Date()) async throws {
        let target = try access(write: false) { state -> (CareProfile, CareCredentials)? in
            guard let p = state.profile, p.sleepTicket != nil, p.panel == nil,
                  now.timeIntervalSince(p.sleepCheckedAt ?? .distantPast) >= 300,
                  state.sleepRequests?.contains(where: { $0.owner == p.owner }) != true else { return nil }
            let auth = try credentials()
            guard auth.scope == p.scope else { throw CareWidgetError.contextChanged }
            return (p, auth)
        }
        guard let (before, auth) = target else { return }
        var url = URLComponents(string: origin + "/rest/v1/family_sleep_sessions")!
        url.queryItems = [
            URLQueryItem(name: "select", value: "id,started_at"),
            URLQueryItem(name: "household_id", value: "eq." + before.owner.household.uuidString),
            URLQueryItem(name: "baby_id", value: "eq." + before.owner.baby.uuidString),
            URLQueryItem(name: "ended_at", value: "is.null"),
            URLQueryItem(name: "cancelled_at", value: "is.null")
        ]
        var req = URLRequest(url: url.url!)
        req.setValue(auth.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer " + auth.token, forHTTPHeaderField: "Authorization")
        req.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        let (data, response) = try await authorizedData(for: req, owner: before.owner, auth: auth)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let rows = try JSONSerialization.jsonObject(with: data) as? [[String: Any]], rows.count <= 1 else { return }
        var id: UUID?, started: Date?
        if let row = rows.first {
            id = UUID(uuidString: row["id"] as? String ?? "")
            started = sleepDate(row["started_at"])
            guard id != nil, started != nil else { return }
        }
        try access { state in
            guard var p = state.profile, p.scope == before.scope, p.revision == before.revision,
                  p.sleepCheckedAt == before.sleepCheckedAt else { return }
            if p.sleepSession != id || p.sleeping != (id != nil) {
                p.revision = UUID().uuidString
                p.sleepSession = id
                p.sleeping = id != nil
                p.needsRefresh = true
                p.needsSleepRefresh = true
                p.notice = id == nil ? "수면이 종료됐어요" : "가족과 수면을 공유 중이에요"
            } else if p.notice == sleepRecheckNotice {
                p.notice = nil
            }
            p.sleepStartedAt = started
            p.sleepCheckedAt = now
            state.profile = p
        }
    }

    private static func sleepDate(_ value: Any?) -> Date? {
        guard let stamp = value as? String else { return nil }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return iso.date(from: stamp) ?? ISO8601DateFormatter().date(from: stamp)
    }

    // Persist before sending. The RPC deduplicates starts by request UUID and stops by session UUID.
    private static func sendSleep() async throws {
        let pending = try access(write: false) { state -> (SleepRequest, CareCredentials, Date?)? in
            guard let p = state.profile, let job = state.sleepRequests?.first(where: { $0.owner == p.owner }) else { return nil }
            let auth = try credentials()
            guard p.scope == auth.scope else { throw CareWidgetError.contextChanged }
            return (job, auth, p.sleepCheckedAt)
        }
        guard let (job, auth, checkedAt) = pending else { return }
        var req = URLRequest(url: URL(string: origin + "/rest/v1/rpc/change_family_sleep")!)
        req.httpMethod = "POST"
        req.setValue(auth.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer " + auth.token, forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "p_household_id": job.owner.household.uuidString, "p_baby_id": job.owner.baby.uuidString,
            "p_session_id": job.id.uuidString, "p_action": job.start ? "start" : "stop",
            job.start ? "p_started_at" : "p_ended_at": iso.string(from: job.at)
        ])
        guard let (bytes, response) = try? await authorizedData(for: req, owner: job.owner, auth: auth),
              let http = response as? HTTPURLResponse else { return }
        let data = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any]
        if !(200..<300).contains(http.statusCode) {
            try access { state in
                guard let i = state.sleepRequests?.firstIndex(of: job) else { return }
                if data?["code"] as? String == "P0001" || data?["code"] as? String == "42501" {
                    state.sleepRequests?.remove(at: i)
                    if state.profile?.scope == auth.scope {
                        state.profile?.notice = "수면 저장 실패 · 가족 앱에서 시간과 연결을 확인해 주세요"
                        state.profile?.needsRefresh = true
                        state.profile?.revision = UUID().uuidString
                    }
                } else {
                    state.sleepRequests?[i].authRequired = [401, 403].contains(http.statusCode)
                }
            }
            return
        }
        guard let row = data?["session"] as? [String: Any],
              let id = UUID(uuidString: row["id"] as? String ?? ""), job.start || job.id == id,
              UUID(uuidString: row["household_id"] as? String ?? "") == job.owner.household,
              UUID(uuidString: row["baby_id"] as? String ?? "") == job.owner.baby,
              let started = sleepDate(row["started_at"]),
              row["ended_at"] != nil, row["cancelled_at"] != nil else { return }
        let active = row["ended_at"] is NSNull && row["cancelled_at"] is NSNull
        guard job.start || !active else { return }
        let recheck = try access { state -> Bool in
            state.sleepRequests?.removeAll { $0 == job }
            guard var p = state.profile, p.scope == auth.scope else { return false }
            p.needsRefresh = true
            p.revision = UUID().uuidString
            // A completed or cancelled session can look exactly like the initial awake state.
            // Keep a later app publication and verify against a fresh scoped read.
            let differentSession = p.sleepSession != nil && p.sleepSession != job.id && p.sleepSession != id
            if p.sleepCheckedAt != checkedAt || differentSession {
                p.sleepCheckedAt = nil
                p.notice = sleepRecheckNotice
                state.profile = p
                return true
            }
            if !active, data?["entry"] is [String: Any] {
                p.lastSleepAt = max(started, p.lastSleepAt ?? started)
            }
            p.sleeping = active
            p.sleepSession = active ? id : nil
            p.sleepCheckedAt = Date()
            p.sleepStartedAt = active ? started : nil
            p.needsSleepRefresh = true
            p.notice = active ? "수면을 시작했어요" : data?["entry"] is [String: Any] ? "수면 기록을 저장했어요" : "이미 종료된 수면이에요"
            state.profile = p
            return false
        }
        #if os(iOS) && !CARE_WIDGET_TEST
        // A delayed stop must never dismiss a different or newly started session.
        if !active {
            for activity in Activity<SleepAttributes>.activities where UUID(uuidString: activity.attributes.sessionId) == id {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
        #endif
        if recheck { try? await refreshSleep() }
    }

    static func record(kind: CareWidgetKind, scope: String, revision: String, amount: Int, formula: Bool = false, detail: String? = nil) async throws {
        try access { state in
            guard var p = state.profile, p.scope == scope else { throw CareWidgetError.contextChanged }
            guard revision == p.revision else {
                // AppIntents may deliver the same button press twice. A different stale button must not log a record.
                if state.entries.contains(where: {
                    $0.owner == p.owner && $0.sourceRevision == revision && $0.kind == kind && $0.amount == amount && $0.detail == detail
                }) { return }
                throw CareWidgetError.contextChanged
            }
            if let prior = state.entries.last(where: { $0.owner == p.owner && $0.kind == kind }),
               prior.phase != .undo, prior.amount == amount, prior.detail == detail,
               Date().timeIntervalSince(prior.at) < 2 {
                p.resetDraft()
                p.revision = UUID().uuidString
                state.profile = p
                return
            }
            switch kind {
            case .feed, .pumped:
                guard (1...3000).contains(amount) else { throw CareWidgetError.invalidAmount }
            case .solid:
                guard (10...3000).contains(amount), SolidFood(rawValue: detail ?? "") != nil else { throw CareWidgetError.contextChanged }
            case .breast:
                guard (5...120).contains(amount), FeedingSide(rawValue: detail ?? "") != nil else { throw CareWidgetError.contextChanged }
            case .medicine:
                guard MedicineChoice(rawValue: detail ?? "") != nil else { throw CareWidgetError.contextChanged }
            case .urine, .stool, .both: break
            }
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
                amount: amount, at: now, prior: kind.isMilk ? previous.lastFeedAt : kind.hasStool ? previous.lastStoolAt : nil,
                day: day, time: formatter.string(from: now), formula: formula, detail: detail,
                priorMealAt: kind.isMeal ? previous.lastMealAt : nil))
            p.revision = UUID().uuidString
            p.resetDraft()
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
            if entry.kind.isMeal { p.meal = CareProfile.Meal(at: entry.removingMeal(from: p.lastMealAt)) }
            if entry.kind.isMilk || entry.kind.hasStool, let latest = entry.kind.isMilk ? p.feed : p.stool, Int(latest.timeIntervalSince1970 / 60) == Int(entry.at.timeIntervalSince1970 / 60) {
                if entry.kind.isMilk { p.feed = entry.prior } else { p.stool = entry.prior }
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
        let (data, response) = try await authorizedData(for: req, owner: entry.owner, auth: auth)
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
        try await sendSleep()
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
                if state.profile?.scope == auth.scope,
                   entry.phase == .undo || state.entries[i].phase == .insert {
                    state.applySummary(at: i)
                }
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
            state.profile?.needsSleepRefresh = false
            return changed
        }
    }
}
