import AppIntents
import AVFoundation
import WidgetKit

let careWidgetKind = "FamilyCareWidget"

@available(iOS 17.0, *)
struct RecordCareIntent: AppIntent {
    static var title: LocalizedStringResource = "수유·대변 기록"
    static var isDiscoverable = false

    @Parameter(title: "기록 대상") var scope: String
    @Parameter(title: "위젯 상태") var revision: String
    @Parameter(title: "수유량") var amount: Int
    @Parameter(title: "대변 기록") var stool: Bool

    init() {}

    init(scope: String, revision: String, amount: Int, stool: Bool) {
        self.scope = scope
        self.revision = revision
        self.amount = amount
        self.stool = stool
    }

    func perform() async throws -> some IntentResult {
        defer { refreshCareWidgets() }
        try await CareWidgetStore.record(kind: stool ? .stool : .feed, scope: scope, revision: revision, amount: amount)
        return .result()
    }
}

@available(iOS 17.0, *)
struct UndoCareIntent: AppIntent {
    static var title: LocalizedStringResource = "방금 기록 되돌리기"
    static var isDiscoverable = false

    @Parameter(title: "기록 대상") var scope: String
    @Parameter(title: "기록") var recordID: String

    init() {}

    init(scope: String, recordID: String) {
        self.scope = scope
        self.recordID = recordID
    }

    func perform() async throws -> some IntentResult {
        defer { refreshCareWidgets() }
        try await CareWidgetStore.undo(scope: scope, id: recordID)
        return .result()
    }
}

private func refreshCareWidgets() {
    WidgetCenter.shared.reloadTimelines(ofKind: careWidgetKind)
    WidgetCenter.shared.reloadTimelines(ofKind: "FamilyPatternWidget")
}

@available(iOS 17.0, *)
struct PatternCareIntent: AppIntent {
    static var title: LocalizedStringResource = "돌봄 패턴 기록"
    static var isDiscoverable = false
    static var openAppWhenRun = false

    @Parameter(title: "기록 대상") var scope: String
    @Parameter(title: "위젯 상태") var revision: String
    @Parameter(title: "동작") var action: String

    init() {}

    init(_ action: PatternAction, snapshot: CareWidgetSnapshot) {
        self.scope = snapshot.scope
        self.revision = snapshot.revision
        self.action = action.rawValue
    }

    func perform() async throws -> some IntentResult {
        defer { refreshCareWidgets() }
        guard let command = PatternAction(rawValue: action) else { throw CareWidgetError.unavailable }
        try await CareWidgetStore.perform(command, scope: scope, revision: revision)
        return .result()
    }
}

@MainActor
enum WidgetLullaby {
    static let stopWebAudio = Notification.Name("FamilyWidgetStopWebLullaby")
    private static var player: AVAudioPlayer?
    static var isPlaying: Bool { player?.isPlaying == true }

    static func stop() {
        guard let current = player else { return }
        current.stop()
        player = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    static func play(_ action: LullabyAction, scope: String, revision: String) throws {
        let current = CareWidgetStore.snapshot()
        guard current.scope == scope, current.revision == revision, current.panel == .lullaby else {
            throw CareWidgetError.contextChanged
        }
        NotificationCenter.default.post(name: stopWebAudio, object: nil)
        if action == .stop {
            stop()
            try CareWidgetStore.updateLullaby(scope: scope, revision: revision, notice: "자장가를 정지했어요")
            return
        }
        do {
            guard let url = Bundle.main.url(forResource: "lullaby-" + action.rawValue,
                                            withExtension: "wav", subdirectory: "public/assets") else {
                throw CareWidgetError.unavailable
            }
            let next = try AVAudioPlayer(contentsOf: url)
            next.numberOfLoops = -1
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default)
            try session.setActive(true)
            player?.stop()
            player = next
            guard next.play() else { throw CareWidgetError.unavailable }
            let message = action == .rain ? "빗소리 반복 재생" : "파도 소리 반복 재생"
            try CareWidgetStore.updateLullaby(scope: scope, revision: revision, notice: message)
        } catch {
            stop()
            try CareWidgetStore.updateLullaby(scope: scope, revision: revision, notice: "재생 실패 · 다시 눌러 주세요")
        }
    }
}

@available(iOS 17.0, *)
struct WidgetLullabyIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "자장가 재생 또는 정지"
    static var isDiscoverable = false
    static var openAppWhenRun = false

    @Parameter(title: "기록 대상") var scope: String
    @Parameter(title: "위젯 상태") var revision: String
    @Parameter(title: "자장가") var action: String

    init() {}

    init(_ action: LullabyAction, snapshot: CareWidgetSnapshot) {
        self.scope = snapshot.scope
        self.revision = snapshot.revision
        self.action = action.rawValue
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        defer { refreshCareWidgets() }
        guard let command = LullabyAction(rawValue: action) else { throw CareWidgetError.unavailable }
        try WidgetLullaby.play(command, scope: scope, revision: revision)
        return .result()
    }
}
