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
            if #available(iOS 17.0, *), snapshot.sleepTicket != nil {
                try? await CareWidgetStore.refreshSleep()
                snapshot = CareWidgetStore.snapshot()
            }
            let now = Date()
            var entries = [CareTimelineEntry(date: now, snapshot: snapshot)]
            if let expiry = snapshot.undoExpiresAt, expiry > now, snapshot.undoID != nil {
                entries.append(CareTimelineEntry(date: expiry, snapshot: snapshot))
            }
            let refresh = now.addingTimeInterval(snapshot.sleeping ? 300 : snapshot.status == nil ? 1800 : 900)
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

// The clock is rendered from the same local-day records as the Android widget.
struct PatternWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FamilyPatternWidget", provider: CareProvider()) { entry in
            if #available(iOS 17.0, *) {
                PatternView(entry: entry).containerBackground(Color.white, for: .widget)
            } else {
                PatternView(entry: entry).background(Color.white)
            }
        }
        .contentMarginsDisabled()
        .configurationDisplayName("돌봄 패턴")
        .description("하루 기록과 수면, 수유, 기저귀, 자장가 바로가기")
        .supportedFamilies([.systemMedium])
    }
}

private struct PatternView: View {
    let entry: CareTimelineEntry
    private var snapshot: CareWidgetSnapshot { entry.snapshot }
    private var canToggle: Bool { snapshot.sleepTicket != nil }

    private func destination(_ action: String) -> URL {
        var url = URLComponents()
        url.scheme = "com.wys1110.family"
        url.host = "care-widget"
        url.path = "/" + action
        var items = [URLQueryItem(name: "scope", value: snapshot.scope)]
        if action == "sleep", let ticket = snapshot.sleepTicket {
            items.append(URLQueryItem(name: "ticket", value: ticket))
        }
        url.queryItems = items
        return url.url!
    }

    var body: some View {
        GeometryReader { box in
            VStack(spacing: 1) {
                HStack(spacing: 6) {
                    if #available(iOS 17.0, *), let panel = snapshot.panel, panel != .lullaby {
                        recordEditor(feeding: panel == .feed)
                    } else {
                        Group {
                            if #available(iOS 17.0, *) {
                                Button(intent: PatternCareIntent(.info, snapshot: snapshot)) { dial }
                            } else {
                                Link(destination: destination("clock")) { dial }
                            }
                        }.frame(width: box.size.width * 0.46)
                        if #available(iOS 17.0, *), snapshot.panel == .lullaby {
                            lullabyEditor
                        } else {
                            VStack(spacing: 2) {
                                shortcut(canToggle || snapshot.pendingSleep || entry.sample ? "sleep" : "clock",
                                         snapshot.pendingSleep ? "다시 시도" : snapshot.sleeping ? "수면 중" : canToggle || entry.sample ? "수면 시작" : "수면",
                                         0x475caa, 0xe9edff)
                                shortcut("diaper", "기저귀", 0x85560c, 0xfff0cd)
                            }
                            VStack(spacing: 2) {
                                shortcut("quick-feed", "수유", 0xb34523, 0xffe9df)
                                shortcut("lullaby", "자장가", 0x147668, 0xdbf4ed)
                            }
                        }
                    }
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
                if let status = snapshot.status, snapshot.panel == nil || snapshot.panel == .lullaby {
                    Text(status).font(.caption2).foregroundStyle(color(0x475caa))
                        .lineLimit(1).minimumScaleFactor(0.75).privacySensitive()
                }
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 6)
        .buttonStyle(.plain)
    }

    @ViewBuilder private var dial: some View {
        if let bytes = snapshot.clock, let image = UIImage(data: bytes) {
            Image(uiImage: image).resizable().scaledToFit().privacySensitive()
                .accessibilityLabel("돌봄 패턴 안내")
        } else {
            VStack(spacing: 6) {
                Image(systemName: "clock").font(.largeTitle)
                Text(entry.sample ? "돌봄 패턴" : "앱에서 아이를 선택해 주세요")
                    .font(.subheadline.bold()).multilineTextAlignment(.center)
            }.foregroundStyle(Color.indigo).frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    @available(iOS 17.0, *)
    private func audioChoice(_ action: LullabyAction, _ title: String) -> some View {
        Button(intent: WidgetLullabyIntent(action, snapshot: snapshot)) {
            Text(title).font(.system(size: 14, weight: .semibold)).foregroundStyle(color(0x147668))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(color(0xdbf4ed), in: RoundedRectangle(cornerRadius: 12))
                .contentShape(Rectangle())
        }
    }

    @available(iOS 17.0, *)
    private var lullabyEditor: some View {
        VStack(spacing: 4) {
            HStack(spacing: 4) {
                Text("자장가").font(.subheadline.bold()).foregroundStyle(color(0x332f41))
                Spacer(minLength: 0)
                choice(.cancel, "닫기", tile: 0xe9edff).frame(width: 52)
            }
            HStack(spacing: 4) {
                audioChoice(.rain, "빗소리")
                audioChoice(.waves, "파도 소리")
            }
            audioChoice(.stop, "정지")
        }.lineLimit(1).minimumScaleFactor(0.7)
    }

    @available(iOS 17.0, *)
    private func recordEditor(feeding: Bool) -> some View {
        let ml = snapshot.draftMl
        let selected = snapshot.diaper
        let summary = feeding ? "\(ml) mL" : selected.rawValue
        return VStack(spacing: 6) {
            HStack(spacing: 7) {
                CareGlyph(action: feeding ? "quick-feed" : "diaper")
                    .stroke(color(feeding ? 0xb34523 : 0x85560c),
                            style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round))
                    .frame(width: 20, height: 20).padding(5)
                    .background(color(feeding ? 0xffe9df : 0xfff0cd), in: RoundedRectangle(cornerRadius: 10))
                Text(feeding ? "분유" : "기저귀").font(.system(size: 17, weight: .bold))
                Spacer(minLength: 0)
                if feeding {
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text("\(ml)").font(.system(size: 24, weight: .bold)).monospacedDigit()
                        Text("mL").font(.subheadline.bold()).foregroundStyle(color(0x69647b))
                    }.privacySensitive()
                }
            }.foregroundStyle(color(0x29253b))
            HStack(spacing: 5) {
                if feeding {
                    choice(.less, "−10").disabled(ml == 10)
                    choice(.preset80, "80", selected: ml == 80)
                    choice(.preset100, "100", selected: ml == 100)
                    choice(.preset120, "120", selected: ml == 120)
                    choice(.more, "+10").disabled(ml == 300)
                } else {
                    choice(.urine, "소변", selected: selected == .urine, emoji: "💧")
                    choice(.stool, "대변", selected: selected == .stool, emoji: "💩")
                    choice(.both, "둘 다", selected: selected == .both, emoji: "💧 💩")
                }
            }
            HStack(spacing: 6) {
                choice(.cancel, "취소", tile: 0xf2eff7).frame(width: 74)
                choice(.save, "✓  \(summary) 기록하기", tile: 0x443567)
            }.frame(height: 40)
        }.lineLimit(1).minimumScaleFactor(0.75).padding(.vertical, 2)
    }

    @available(iOS 17.0, *)
    private func choice(_ action: PatternAction, _ title: String, selected: Bool = false,
                        emoji: String? = nil, tile: Int = 0xf5f3fa) -> some View {
        Button(intent: PatternCareIntent(action, snapshot: snapshot)) {
            VStack(spacing: 1) {
                if let emoji { Text(emoji).font(.system(size: 16)) }
                Text(title).font(.system(size: emoji == nil ? 15 : 13, weight: .bold))
            }
            .foregroundStyle(selected || action == .save ? Color.white : color(0x39354e))
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(color(selected ? 0x7455c1 : tile), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(Rectangle())
        }
        .accessibilityLabel(title)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func color(_ rgb: Int) -> Color {
        Color(red: Double(rgb >> 16) / 255, green: Double(rgb >> 8 & 255) / 255, blue: Double(rgb & 255) / 255)
    }

    @ViewBuilder private func shortcut(_ action: String, _ title: String, _ ink: Int, _ tile: Int) -> some View {
        let label = VStack(spacing: 3) {
                CareGlyph(action: action)
                    .stroke(color(ink), style: StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round))
                    .aspectRatio(1, contentMode: .fit)
                    .frame(maxWidth: 44, maxHeight: 44)
                    .padding(.vertical, 1)
                    .frame(width: 52)
                    .background(color(tile), in: RoundedRectangle(cornerRadius: 13))
                Text(title).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    .minimumScaleFactor(0.75).foregroundStyle(color(0x332f41))
                if action == "sleep", !snapshot.pendingSleep, let date = snapshot.sleepStartedAt {
                    Text(date, style: .timer).monospacedDigit().font(.caption2.bold()).lineLimit(1).minimumScaleFactor(0.7)
                        .multilineTextAlignment(.center).foregroundStyle(color(ink)).privacySensitive()
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
        if #available(iOS 17.0, *) {
            let command = action == "quick-feed" ? PatternAction.feed : PatternAction(rawValue: action) ?? .info
            Button(intent: PatternCareIntent(command, snapshot: snapshot)) { label }
                .accessibilityLabel(action == "sleep" && snapshot.sleeping && !snapshot.pendingSleep ? "수면 종료" : title)
        } else {
            Link(destination: destination(action)) { label }.accessibilityLabel(title)
        }
    }
}

private struct CareGlyph: Shape {
    let action: String
    func path(in rect: CGRect) -> Path {
        var path = Path()
        func line(_ x: CGFloat, _ y: CGFloat) { path.addLine(to: CGPoint(x: x, y: y)) }
        func move(_ x: CGFloat, _ y: CGFloat) { path.move(to: CGPoint(x: x, y: y)) }
        func curve(_ x: CGFloat, _ y: CGFloat, _ cx: CGFloat, _ cy: CGFloat) {
            path.addQuadCurve(to: CGPoint(x: x, y: y), control: CGPoint(x: cx, y: cy))
        }
        switch action {
        case "quick-feed":
            move(10,3); line(14,3); line(14,6); line(16,6); line(16,9); line(18,12)
            line(18,20); curve(16,22,18,22); line(8,22); curve(6,20,6,22); line(6,12)
            line(8,9); line(8,6); line(10,6); path.closeSubpath()
            move(8,9); line(16,9); move(7,15); line(11,15); move(7,18); line(11,18)
        case "diaper":
            move(3,5); line(21,5); line(21,12); curve(12,21,21,20); curve(3,12,3,20); path.closeSubpath()
            move(3,10); line(21,10); move(4,12); curve(9,20,9,12); move(20,12); curve(15,20,15,12)
        case "lullaby":
            path.addEllipse(in: CGRect(x: 4, y: 13, width: 8, height: 8))
            move(12,17); line(12,2); line(19,6); line(19,10); line(12,6)
        default:
            move(20,15); curve(9,4,9,15)
            path.addCurve(to: CGPoint(x: 20, y: 15), control1: CGPoint(x: -5, y: 10), control2: CGPoint(x: 13, y: 29))
            path.closeSubpath()
        }
        return path.applying(CGAffineTransform(scaleX: rect.width / 24, y: rect.height / 24))
    }
}
