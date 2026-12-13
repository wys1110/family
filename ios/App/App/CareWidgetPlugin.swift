import Capacitor
import Foundation
import WidgetKit

@objc(CareWidgetPlugin)
public class CareWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CareWidgetPlugin"
    public let jsName = "CareWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restrictUser", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise)
    ]

    private func refresh() {
        WidgetCenter.shared.reloadTimelines(ofKind: "FamilyPatternWidget")
        WidgetCenter.shared.reloadTimelines(ofKind: "FamilyCareWidget")
    }

    private func date(_ call: CAPPluginCall, _ key: String) -> Date? {
        guard let milliseconds = call.getDouble(key), milliseconds.isFinite, milliseconds > 0 else { return nil }
        return Date(timeIntervalSince1970: milliseconds / 1000)
    }

    @objc func publish(_ call: CAPPluginCall) {
        guard let user = call.getString("userId"), let household = call.getString("householdId"),
              let baby = call.getString("babyId"), let apiURL = call.getString("apiURL"),
              let key = call.getString("apiKey"), let token = call.getString("accessToken") else {
            call.reject("위젯의 가족 연결 정보를 확인할 수 없어요.")
            return
        }
        do {
            let encoded = call.getString("clock") ?? ""
            guard encoded.utf8.count <= 750000 else { throw CareWidgetError.unavailable }
            try CareWidgetStore.publish(userId: user, householdId: household, babyId: baby,
                                        babyName: call.getString("babyName") ?? "아기",
                                        feedingMl: call.getInt("feedingMl") ?? 120,
                                        lastFeedAt: date(call, "lastFeedAt"), lastStoolAt: date(call, "lastStoolAt"),
                                        apiURL: apiURL, apiKey: key, accessToken: token,
                                        clock: Data(base64Encoded: encoded), sleepTicket: call.getString("sleepTicket"),
                                        sleeping: call.getBool("sleeping") ?? false)
            let scope = CareWidgetStore.snapshot().scope
            refresh()
            call.resolve(["scope": scope])
        } catch { call.reject("위젯 정보를 갱신하지 못했어요.") }
    }

    @objc func restrictUser(_ call: CAPPluginCall) {
        do {
            let previous = CareWidgetStore.snapshot().scope
            try CareWidgetStore.restrictUser(call.getString("userId"))
            if previous != CareWidgetStore.snapshot().scope { refresh() }
            call.resolve()
        } catch { call.reject("위젯 계정을 확인하지 못했어요.") }
    }

    @objc func clear(_ call: CAPPluginCall) {
        do {
            try CareWidgetStore.clear()
            refresh()
            call.resolve()
        } catch { call.reject("위젯 연결을 해제하지 못했어요.") }
    }

    @objc func sync(_ call: CAPPluginCall) {
        guard let scope = call.getString("scope") else {
            call.resolve(["changed": false])
            return
        }
        Task {
            do {
                let changed = try await CareWidgetStore.sync(scope: scope)
                if changed { refresh() }
                call.resolve(["changed": changed])
            } catch { call.reject("위젯 기록을 동기화하지 못했어요.") }
        }
    }
}
