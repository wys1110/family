import AppIntents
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
        defer { WidgetCenter.shared.reloadTimelines(ofKind: careWidgetKind) }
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
        defer { WidgetCenter.shared.reloadTimelines(ofKind: careWidgetKind) }
        try await CareWidgetStore.undo(scope: scope, id: recordID)
        return .result()
    }
}
