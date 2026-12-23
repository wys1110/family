import Capacitor
import Foundation
import WidgetKit
import WebKit

@objc(CareWidgetPlugin)
public class CareWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CareWidgetPlugin"
    public let jsName = "CareWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "stopWidgetLullaby", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "publishCalendar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearCalendar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restrictUser", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise)
    ]

    public override func load() {
        super.load()
        NotificationCenter.default.addObserver(self, selector: #selector(stopWebLullaby),
                                               name: Notification.Name("FamilyWidgetStopWebLullaby"), object: nil)
    }

    @objc private func stopWebLullaby() {
        bridge?.webView?.evaluateJavaScript("window.FAMILY_LULLABY?.stop()", completionHandler: nil)
    }

    @objc func stopWidgetLullaby(_ call: CAPPluginCall) {
        Task { @MainActor in
            WidgetLullaby.stop()
            call.resolve()
        }
    }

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
            let encoded = call.getString("babyPhoto") ?? ""
            let photo = encoded.utf8.count <= 44000 ? Data(base64Encoded: encoded) : nil
            let previous = CareWidgetStore.snapshot().scope
            try CareWidgetStore.publish(userId: user, householdId: household, babyId: baby,
                                        babyName: call.getString("babyName") ?? "아기",
                                        feedingMl: call.getInt("feedingMl") ?? 120,
                                        lastFeedAt: date(call, "lastFeedAt"), lastStoolAt: date(call, "lastStoolAt"),
                                        apiURL: apiURL, apiKey: key, accessToken: token,
                                        sleepTicket: call.getString("sleepTicket"),
                                        sleeping: call.getBool("sleeping") ?? false,
                                        sleepSessionId: call.getString("sleepSessionId"),
                                        sleepStartedAt: date(call, "sleepStartedAt"),
                                        lastFormulaAt: date(call, "lastFormulaAt"),
                                        lastMealAt: date(call, "lastMealAt"),
                                        lastSleepAt: date(call, "lastSleepAt"),
                                        lastDiaperAt: date(call, "lastDiaperAt"),
                                        formulaTodayMl: call.getInt("formulaTodayMl") ?? 0,
                                        breastTodayMinutes: call.getInt("breastTodayMinutes") ?? 0,
                                        pumpedTodayMl: call.getInt("pumpedTodayMl") ?? 0,
                                        summaryDay: call.getString("summaryDay"),
                                        babyAgeDays: call.getInt("babyAgeDays"), babyPhoto: photo)
            let scope = CareWidgetStore.snapshot().scope
            if previous != scope { Task { @MainActor in WidgetLullaby.stop() } }
            refresh()
            call.resolve(["scope": scope])
        } catch { call.reject("위젯 정보를 갱신하지 못했어요.") }
    }

    @objc func publishCalendar(_ call: CAPPluginCall) {
        guard let json = call.getString("snapshot"), json.utf8.count <= 24_000,
              let days = try? JSONDecoder().decode([CalendarWidgetDay].self, from: Data(json.utf8)) else {
            call.reject("달력 위젯 정보가 올바르지 않아요.")
            return
        }
        do {
            try CalendarWidgetStore.write(days)
            WidgetCenter.shared.reloadTimelines(ofKind: CalendarWidgetStore.kind)
            call.resolve()
        } catch { call.reject("달력 위젯을 갱신하지 못했어요.") }
    }

    @objc func clearCalendar(_ call: CAPPluginCall) {
        do {
            try CalendarWidgetStore.clear()
            WidgetCenter.shared.reloadTimelines(ofKind: CalendarWidgetStore.kind)
            call.resolve()
        } catch { call.reject("달력 위젯을 비우지 못했어요.") }
    }

    @objc func restrictUser(_ call: CAPPluginCall) {
        do {
            let previous = CareWidgetStore.snapshot().scope
            try CareWidgetStore.restrictUser(call.getString("userId"))
            if previous != CareWidgetStore.snapshot().scope {
                Task { @MainActor in WidgetLullaby.stop() }
                refresh()
            }
            call.resolve()
        } catch { call.reject("위젯 계정을 확인하지 못했어요.") }
    }

    @objc func clear(_ call: CAPPluginCall) {
        do {
            try CareWidgetStore.clear()
            Task { @MainActor in WidgetLullaby.stop() }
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
