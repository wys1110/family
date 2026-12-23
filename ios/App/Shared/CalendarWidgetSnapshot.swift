import Foundation

struct CalendarWidgetItem: Codable, Equatable {
    let title: String
    let time: String
}

struct CalendarWidgetDay: Codable, Equatable {
    let key: String
    let count: Int
    let items: [CalendarWidgetItem]
}

struct CalendarWidgetSnapshot: Codable, Equatable {
    let days: [CalendarWidgetDay]
    let savedAt: Date
    static let lifetime: TimeInterval = 24 * 60 * 60

    func isFresh(at date: Date) -> Bool {
        let age = date.timeIntervalSince(savedAt)
        return age >= 0 && age < Self.lifetime
    }

    static func key(_ date: Date, calendar: Calendar = Calendar(identifier: .gregorian)) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    static func sanitize(_ days: [CalendarWidgetDay]) -> [CalendarWidgetDay] {
        var seen = Set<String>()
        return days.prefix(7).compactMap { day in
            guard day.key.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil,
                  seen.insert(day.key).inserted else { return nil }
            let items = day.items.prefix(3).compactMap { item -> CalendarWidgetItem? in
                let title = String(item.title.trimmingCharacters(in: .whitespacesAndNewlines).prefix(60))
                guard !title.isEmpty else { return nil }
                let time = item.time.range(of: #"^(?:[01]\d|2[0-3]):[0-5]\d$"#, options: .regularExpression) != nil
                    ? item.time : ""
                return CalendarWidgetItem(title: title, time: time)
            }
            return CalendarWidgetDay(key: day.key, count: min(10_000, max(items.count, day.count)), items: items)
        }
    }
}

enum CalendarWidgetStore {
    static let kind = "FamilyCalendarWidget"

    private static func file() throws -> URL {
        guard let directory = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: "group.com.wys1110.family"
        ) else { throw CocoaError(.fileNoSuchFile) }
        return directory.appendingPathComponent("calendar-widget-v1.json")
    }

    static func read(at date: Date = .now) -> CalendarWidgetSnapshot? {
        guard let url = try? file(), let data = try? Data(contentsOf: url),
              let snapshot = try? JSONDecoder().decode(CalendarWidgetSnapshot.self, from: data),
              snapshot.isFresh(at: date) else { return nil }
        return snapshot
    }

    static func write(_ days: [CalendarWidgetDay]) throws {
        var url = try file()
        let data = try JSONEncoder().encode(CalendarWidgetSnapshot(days: CalendarWidgetSnapshot.sanitize(days), savedAt: .now))
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try url.setResourceValues(values)
    }

    static func clear() throws {
        let url = try file()
        do { try FileManager.default.removeItem(at: url) }
        catch let error as CocoaError where error.code == .fileNoSuchFile { return }
    }
}
