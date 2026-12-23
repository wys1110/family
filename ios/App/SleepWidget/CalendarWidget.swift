import SwiftUI
import WidgetKit

private struct FamilyCalendarEntry: TimelineEntry {
    let date: Date
    let snapshot: CalendarWidgetSnapshot?
}

private struct FamilyCalendarProvider: TimelineProvider {
    func placeholder(in context: Context) -> FamilyCalendarEntry {
        let now = Date()
        let sample = CalendarWidgetDay(key: CalendarWidgetSnapshot.key(now), count: 2, items: [
            CalendarWidgetItem(title: "가족 점심", time: "12:30"),
            CalendarWidgetItem(title: "산책", time: "16:00")
        ])
        return FamilyCalendarEntry(date: now, snapshot: CalendarWidgetSnapshot(days: [sample], savedAt: now))
    }

    func getSnapshot(in context: Context, completion: @escaping (FamilyCalendarEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : FamilyCalendarEntry(date: .now, snapshot: CalendarWidgetStore.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FamilyCalendarEntry>) -> Void) {
        let now = Date()
        let snapshot = CalendarWidgetStore.read(at: now)
        let nextDay = Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: now))
            ?? now.addingTimeInterval(3600)
        let expires = snapshot?.savedAt.addingTimeInterval(CalendarWidgetSnapshot.lifetime) ?? nextDay
        let refresh = min(nextDay, expires)
        let future = FamilyCalendarEntry(date: refresh, snapshot: snapshot?.isFresh(at: refresh) == true ? snapshot : nil)
        completion(Timeline(entries: [FamilyCalendarEntry(date: now, snapshot: snapshot), future], policy: .atEnd))
    }
}

struct FamilyCalendarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: CalendarWidgetStore.kind, provider: FamilyCalendarProvider()) { entry in
            if #available(iOS 17.0, *) {
                FamilyCalendarWidgetView(entry: entry).containerBackground(.fill.tertiary, for: .widget)
            } else {
                FamilyCalendarWidgetView(entry: entry).padding()
            }
        }
        .configurationDisplayName("가족 달력")
        .description("도유니에 저장한 오늘의 가족 일정을 확인해요.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

private struct FamilyCalendarWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FamilyCalendarEntry
    private var day: CalendarWidgetDay? {
        entry.snapshot?.days.first { $0.key == CalendarWidgetSnapshot.key(entry.date) }
    }

    var body: some View {
        let maximum = family == .systemSmall ? 2 : 3
        VStack(alignment: .leading, spacing: 5) {
            Label("가족 달력", systemImage: "calendar")
                .font(.system(.caption, design: .rounded, weight: .semibold))
                .foregroundStyle(.purple)
            Text(entry.date, format: .dateTime.month().day().weekday(.abbreviated).locale(Locale(identifier: "ko_KR")))
                .font(.system(.title3, design: .rounded, weight: .bold))
                .accessibilityAddTraits(.isHeader)
            if let day {
                if day.count == 0 {
                    Text("오늘 가족 일정 없음").font(.caption).foregroundStyle(.secondary)
                } else {
                    ForEach(Array(day.items.prefix(maximum).enumerated()), id: \.offset) { _, item in
                        HStack(spacing: 5) {
                            Text(item.time.isEmpty ? "종일" : item.time).monospacedDigit().foregroundStyle(.secondary)
                            Text(item.title).fontWeight(.medium)
                        }
                        .font(.caption)
                        .lineLimit(1)
                        .accessibilityElement(children: .combine)
                        .privacySensitive()
                    }
                    if day.count > min(maximum, day.items.count) {
                        Text("외 \(day.count - min(maximum, day.items.count))개").font(.caption2).foregroundStyle(.secondary)
                    }
                }
            } else {
                Text("도유니를 열어 일정을 불러오세요").font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(URL(string: "com.wys1110.family://calendar-widget/today"))
        .accessibilityElement(children: .contain)
    }
}
