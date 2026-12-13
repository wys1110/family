import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = FamilyViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        Task { @MainActor in
            await FamilyAppUpdate.check(from: window?.rootViewController as? FamilyViewController)
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

struct FamilyRelease: Decodable {
    let channel, version: String
    let build: Int
    let available: Bool
    enum Status { case preparing, current, update, failed }

    func status(installed: String, build installedBuild: Int) -> Status {
        func parts(_ value: String) -> [Int]? {
            guard value.range(of: #"^[0-9]{1,5}\.[0-9]{1,5}(?:\.[0-9]{1,5})?\z"#, options: .regularExpression) != nil else { return nil }
            let numbers = value.split(separator: ".").compactMap { Int($0) }
            return numbers.count == 2 ? numbers + [0] : numbers
        }
        guard channel == "testflight", (1...Int(Int32.max)).contains(build), installedBuild > 0,
              let remote = parts(version), let local = parts(installed) else { return .failed }
        guard available else { return .preparing }
        return local.lexicographicallyPrecedes(remote) || (remote == local && build > installedBuild) ? .update : .current
    }

    static func recent(_ date: Date?, within seconds: TimeInterval, now: Date = Date()) -> Bool {
        guard let date else { return false }
        return (0..<seconds).contains(now.timeIntervalSince(date))
    }
}

private final class UpdateTransport: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    static func fetch() async throws -> FamilyRelease {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForResource = 8
        let session = URLSession(configuration: config, delegate: UpdateTransport(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        var request = URLRequest(url: URL(string: "https://wys1110.github.io/family/install/ios.json")!)
        request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        request.setValue("FamilyUpdate", forHTTPHeaderField: "User-Agent")
        let (bytes, response) = try await session.bytes(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        var data = Data()
        for try await byte in bytes {
            guard data.count < 4096 else { throw URLError(.dataLengthExceedsMaximum) }
            data.append(byte)
        }
        return try JSONDecoder().decode(FamilyRelease.self, from: data)
    }
}

@MainActor
enum FamilyAppUpdate {
    private static var checking = false
    private static var requested = false
    private static let defaults = UserDefaults.standard

    static func check(from controller: FamilyViewController?, manual: Bool = false) async {
        guard let controller, controller.viewIfLoaded?.window?.windowScene?.activationState == .foregroundActive,
              controller.presentedViewController == nil else { return }
        if checking {
            requested = requested || manual
            return
        }
        guard manual || !FamilyRelease.recent(defaults.object(forKey: "iosUpdateChecked") as? Date, within: 300) else { return }
        checking = true
        requested = manual
        defer { checking = false; requested = false }
        guard !(await playing(controller)) else { return }
        defaults.set(Date(), forKey: "iosUpdateChecked")
        let release = try? await UpdateTransport.fetch()
        let installed = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        let build = Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0
        let status = release?.status(installed: installed, build: build) ?? .failed
        guard !(await playing(controller)),
              controller.viewIfLoaded?.window?.windowScene?.activationState == .foregroundActive,
              controller.presentedViewController == nil else { return }
        let alert = UIAlertController(title: "앱 업데이트", message: nil, preferredStyle: .alert)
        if status == .update, let release {
            let key = "iosUpdateLater"
            let target = "\(release.version) (\(release.build))"
            if !requested, defaults.string(forKey: key) == target,
               FamilyRelease.recent(defaults.object(forKey: key + "At") as? Date, within: 86400) { return }
            alert.message = "우리 가족 \(target) 버전이 나왔어요. TestFlight에서 업데이트해 주세요."
            alert.addAction(UIAlertAction(title: "나중에", style: .cancel) { _ in
                defaults.set(target, forKey: key)
                defaults.set(Date(), forKey: key + "At")
            })
            alert.addAction(UIAlertAction(title: "TestFlight 앱 보기", style: .default) { _ in
                UIApplication.shared.open(URL(string: "https://apps.apple.com/app/id899247664")!)
            })
        } else {
            guard requested else { return }
            switch status {
            case .current: alert.message = "현재 최신 버전을 사용하고 있어요."
            case .preparing: alert.message = "TestFlight 배포를 준비하고 있어요. 지금은 설치할 새 버전이 없어요."
            case .failed: alert.message = "업데이트 정보를 확인하지 못했어요. 잠시 후 다시 시도해 주세요."
            case .update: return
            }
            alert.addAction(UIAlertAction(title: "확인", style: .default))
        }
        controller.present(alert, animated: true)
    }

    private static func playing(_ controller: FamilyViewController) async -> Bool {
        let web = try? await controller.webView?.evaluateJavaScript("Boolean(window.FAMILY_LULLABY?.active)")
        return WidgetLullaby.isPlaying || web as? Bool == true
    }
}
