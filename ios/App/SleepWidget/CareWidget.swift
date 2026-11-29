import Foundation
import SwiftUI
import WidgetKit

private struct CareTimelineEntry: TimelineEntry {
    let date: Date
    let snapshot: CareWidgetSnapshot
    var sample = false
}

private struct CareProvider: TimelineProvider {
    func placeholder(in context: Context) -> CareTimelineEntry {
        CareTimelineEntry(date: .now, snapshot: .empty, sample: true)
    }

    func getSnapshot(in context: Context, completion: @escaping (CareTimelineEntry) -> Void) {
        let entry = context.isPreview ? placeholder(in: context) : CareTimelineEntry(date: .now, snapshot: CareWidgetStore.snapshot())
        completion(entry)
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CareTimelineEntry>) -> Void) {
        if context.isPreview {
            completion(Timeline(entries: [placeholder(in: context)], policy: .never))
            return
        }
        Task {
            var snapshot = CareWidgetStore.snapshot()
            if !snapshot.scope.isEmpty, snapshot.status != nil {
                try? await CareWidgetStore.retryPending()
                snapshot = CareWidgetStore.snapshot()
            }
            let now = Date()
            var entries = [CareTimelineEntry(date: now, snapshot: snapshot)]
            if let expiry = snapshot.undoExpiresAt, expiry > now, snapshot.undoID != nil {
                entries.append(CareTimelineEntry(date: expiry, snapshot: snapshot))
            }
            let refresh = now.addingTimeInterval(snapshot.status == nil ? 1800 : 900)
            completion(Timeline(entries: entries, policy: .after(refresh)))
        }
    }
}

struct CareWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: careWidgetKind, provider: CareProvider()) { entry in
            if #available(iOS 17.0, *) {
                CareWidgetView(entry: entry)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .containerBackground(.background, for: .widget)
            } else {
                CareWidgetView(entry: entry).padding()
            }
        }
        .contentMarginsDisabled()
        .configurationDisplayName("수유·대변 기록")
        .description("마지막 수유와 대변 시간을 보고 홈 화면에서 기록해요.")
        .supportedFamilies([.systemMedium])
    }
}

private struct CareWidgetView: View {
    let entry: CareTimelineEntry
    private var snapshot: CareWidgetSnapshot { entry.snapshot }
    private var amount: Int { entry.sample ? 120 : snapshot.feedingMl }
    private var canUndo: Bool {
        guard let expiry = snapshot.undoExpiresAt, snapshot.undoID != nil else { return false }
        return entry.date < expiry
    }

    private var feedURL: URL? {
        var url = URLComponents()
        url.scheme = "com.wys1110.family"
        url.host = "care-widget"
        url.path = "/feed"
        url.queryItems = [URLQueryItem(name: "scope", value: snapshot.scope)]
        return url.url
    }

    var body: some View {
        if entry.sample || !snapshot.scope.isEmpty {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(entry.sample ? "아기" : snapshot.babyName)
                        .font(.headline).lineLimit(1).privacySensitive()
                    Spacer(minLength: 0)
                    if #available(iOS 17.0, *), canUndo, let id = snapshot.undoID {
                        Button(intent: UndoCareIntent(scope: snapshot.scope, recordID: id)) {
                            Label("되돌리기", systemImage: "arrow.uturn.backward")
                                .font(.caption.weight(.semibold))
                                .frame(minHeight: 30)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("마지막 위젯 기록 되돌리기")
                    }
                    if let url = feedURL {
                        Link(destination: url) {
                            HStack(spacing: 3) {
                                Text("다른 양")
                                Image(systemName: "chevron.right").font(.caption2)
                            }
                            .font(.caption.weight(.medium))
                            .frame(minWidth: 44, minHeight: 30)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("앱에서 다른 수유량 입력")
                    }
                }
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        lastTime("마지막 수유", date: entry.sample ? entry.date.addingTimeInterval(-3600) : snapshot.lastFeedAt)
                        if #available(iOS 17.0, *) {
                            Button(intent: RecordCareIntent(scope: snapshot.scope, revision: snapshot.revision, amount: amount, stool: false)) {
                                actionLabel("수유 \(amount)mL", image: "drop.fill", color: .orange)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("수유 \(amount)밀리리터 기록")
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    VStack(alignment: .leading, spacing: 3) {
                        lastTime("마지막 대변", date: entry.sample ? entry.date.addingTimeInterval(-7200) : snapshot.lastStoolAt)
                        if #available(iOS 17.0, *) {
                            Button(intent: RecordCareIntent(scope: snapshot.scope, revision: snapshot.revision, amount: 0, stool: true)) {
                                actionLabel("대변 기록", image: "plus", color: .brown)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                if let status = snapshot.status {
                    Text(status).font(.caption2).foregroundStyle(.secondary)
                        .lineLimit(1).minimumScaleFactor(0.8).privacySensitive()
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 7) {
                Label("수유·대변 기록", systemImage: "drop.fill").font(.headline)
                Text("우리 가족 앱에서 로그인하고 기록할 아이를 선택해 주세요.")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    private func lastTime(_ title: String, date: Date?) -> some View {
        let value: String
        if let date {
            let calendar = Calendar.autoupdatingCurrent
            let time = date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: Locale(identifier: "ko_KR")))
            if calendar.isDate(date, inSameDayAs: entry.date) {
                value = time
            } else if let yesterday = calendar.date(byAdding: .day, value: -1, to: entry.date),
                      calendar.isDate(date, inSameDayAs: yesterday) {
                value = "어제 " + time
            } else {
                value = date.formatted(.dateTime.month(.defaultDigits).day().locale(Locale(identifier: "ko_KR"))) + " " + time
            }
        } else {
            value = "기록 없음"
        }
        return VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.caption2).foregroundStyle(.secondary)
            Text(value).font(.subheadline.weight(.medium)).monospacedDigit().privacySensitive()
        }
        .lineLimit(1).minimumScaleFactor(0.8)
        .accessibilityElement(children: .combine)
    }

    private func actionLabel(_ title: String, image: String, color: Color) -> some View {
        Label(title, systemImage: image)
            .font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.75)
            .frame(maxWidth: .infinity, minHeight: 44)
            .foregroundStyle(.primary)
            .background(color.opacity(0.17), in: RoundedRectangle(cornerRadius: 10))
            .contentShape(Rectangle())
    }
}
