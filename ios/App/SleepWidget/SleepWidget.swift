import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

@main
struct FamilyWidgetBundle: WidgetBundle {
    var body: some Widget {
        SleepWidget()
        PatternWidget()
        CareWidget()
        FamilyCalendarWidget()
    }
}

private enum SleepPalette {
    static let background = Color(red: 0.95, green: 0.94, blue: 1)
    static let ink = Color(red: 0.13, green: 0.12, blue: 0.25)
    static let detail = Color(red: 0.32, green: 0.30, blue: 0.46)
    static let accent = Color(red: 0.39, green: 0.27, blue: 0.73)
    static let islandCaption = Color(red: 0.77, green: 0.79, blue: 0.92)
    static let islandAccent = Color(red: 0.74, green: 0.69, blue: 1)
}

private extension SleepAttributes.ContentState {
    var sleepIcon: String { endedAt == nil ? "moon.stars.fill" : "checkmark.circle.fill" }
    var sleepStatus: String { endedAt == nil ? "수면 중" : "수면 종료" }
}

struct SleepWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SleepAttributes.self) { context in
            SleepLockCard(name: context.attributes.babyName, state: context.state)
                .activityBackgroundTint(SleepPalette.background)
                .activitySystemActionForegroundColor(SleepPalette.ink)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.state.sleepStatus, systemImage: context.state.sleepIcon).foregroundStyle(SleepPalette.islandAccent)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    SleepElapsedTime(state: context.state).monospacedDigit()
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("\(context.attributes.babyName) · 우리 가족").font(.caption).lineLimit(1)
                        SleepElapsedBar(state: context.state)
                    }
                }
            } compactLeading: {
                Image(systemName: context.state.sleepIcon).foregroundStyle(SleepPalette.islandAccent)
            } compactTrailing: {
                SleepElapsedTime(state: context.state)
                    .font(.caption.monospacedDigit()).lineLimit(1).minimumScaleFactor(0.8).frame(width: 65)
            } minimal: {
                Image(systemName: context.state.sleepIcon).foregroundStyle(SleepPalette.islandAccent)
            }
        }
    }
}

private struct SleepLockCard: View {
    let name: String
    let state: SleepAttributes.ContentState

    var body: some View {
        VStack(spacing: 15) {
            GeometryReader { proxy in
                let compact = proxy.size.width < 310
                let badge: CGFloat = compact ? 34 : 44
                HStack(spacing: compact ? 7 : 11) {
                    Image(systemName: state.sleepIcon)
                        .font(.system(size: compact ? 20 : 25))
                        .foregroundStyle(SleepPalette.accent)
                        .frame(width: badge, height: badge)
                        .background(SleepPalette.accent.opacity(0.14), in: Circle())
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 4) {
                            if !name.isEmpty { Text(name).minimumScaleFactor(0.8) }
                            Text(state.sleepStatus).fixedSize()
                        }
                        .font(.system(size: compact ? 15 : 17, weight: .bold))
                        .accessibilityElement(children: .combine)
                        Text("\(state.startedAt, style: .time) 시작")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(SleepPalette.detail)
                            .minimumScaleFactor(0.75)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    // A live timer can claim the entire row unless its width is bounded.
                    SleepElapsedTime(state: state)
                        .font(.system(size: compact ? 33 : 38, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .minimumScaleFactor(0.7)
                        .multilineTextAlignment(.trailing)
                        .frame(width: proxy.size.width * 0.46, alignment: .trailing)
                }
                .lineLimit(1)
                .frame(height: proxy.size.height)
            }
            .frame(height: 46)
            SleepElapsedBar(state: state, isLockScreen: true)
        }
        .padding(17)
        .foregroundStyle(SleepPalette.ink)
        .background(SleepPalette.background)
        .environment(\.colorScheme, .light)
    }
}

private struct SleepElapsedTime: View {
    let state: SleepAttributes.ContentState

    var body: some View {
        if let endedAt = state.endedAt {
            let seconds = Int(max(0, endedAt.timeIntervalSince(state.startedAt)))
            let duration = String(format: "%d:%02d:%02d", seconds / 3600, (seconds % 3600) / 60, seconds % 60)
            Text(duration).accessibilityLabel("수면 종료, 경과 시간 \(duration)")
        } else {
            Text(state.startedAt, style: .timer)
                .accessibilityLabel(Text("수면 경과 시간 ") + Text(state.startedAt, style: .timer))
        }
    }
}

private struct SleepElapsedBar: View {
    let state: SleepAttributes.ContentState
    var isLockScreen = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            // Fixed date intervals let iOS advance each hour even while the app is suspended.
            // This is an elapsed-time scale, not a sleep goal or automatic end time.
            HStack(spacing: 4) {
                ForEach(0..<8) { hour in
                    let start = state.startedAt.addingTimeInterval(Double(hour) * 3600)
                    if let endedAt = state.endedAt {
                        ProgressView(value: min(3600, max(0, endedAt.timeIntervalSince(start))), total: 3600)
                    } else {
                        ProgressView(timerInterval: start...start.addingTimeInterval(3600), countsDown: false) {
                            EmptyView()
                        } currentValueLabel: {
                            EmptyView()
                        }
                    }
                }
            }
            .progressViewStyle(.linear)
            .tint(isLockScreen ? SleepPalette.accent : SleepPalette.islandAccent)
            .accessibilityHidden(true)
            HStack {
                Text("0")
                Spacer()
                Text("2")
                Spacer()
                Text("4")
                Spacer()
                Text("6")
                Spacer()
                Text("8시간")
            }
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(isLockScreen ? SleepPalette.detail : SleepPalette.islandCaption)
            .accessibilityHidden(true)
        }
    }
}
