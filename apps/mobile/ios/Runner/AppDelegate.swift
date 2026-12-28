import Flutter
import UIKit
import UserNotifications

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private let push = Push()
  private let share = Share()
  private let photos = Photos()

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    // Set before launching ends, or the tap that opened the app is lost.
    UNUserNotificationCenter.current().delegate = push
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    push.attach(engineBridge.applicationRegistrar.messenger())
    share.attach(engineBridge.applicationRegistrar.messenger())
    photos.attach(engineBridge.applicationRegistrar.messenger())
  }

  override func application(
    _ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
  ) {
    push.registered(deviceToken.map { String(format: "%02x", $0) }.joined())
    super.application(application, didRegisterForRemoteNotificationsWithDeviceToken: deviceToken)
  }

  override func application(
    _ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error
  ) {
    push.registered(nil)
    super.application(application, didFailToRegisterForRemoteNotificationsWithError: error)
  }
}

/// The iOS side of lib/features/car/share_intent.dart. The share extension leaves the text in the app group and opens the
/// app; when iOS does not let it, the text waits there until the person opens the app.
final class Share {
  private var channel: FlutterMethodChannel?
  private var listening = false

  func attach(_ messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: "kr.voltflow.app/share", binaryMessenger: messenger)
    channel.setMethodCallHandler { [weak self] call, result in
      guard call.method == "take" else { return result(FlutterMethodNotImplemented) }
      self?.listening = true
      result(SharedText.take())
    }
    self.channel = channel
    NotificationCenter.default.addObserver(
      self, selector: #selector(opened), name: UIApplication.didBecomeActiveNotification, object: nil)
  }

  @objc private func opened() {
    guard listening, let text = SharedText.take() else { return }
    channel?.invokeMethod("shared", arguments: text)
  }
}

/// The iOS side of lib/features/push/push_platform.dart. The server talks to APNs directly, so there is no Firebase here.
/// Tokens are never logged.
final class Push: NSObject, UNUserNotificationCenterDelegate {
  private var channel: FlutterMethodChannel?
  private var listening = false
  private var waiting: [String: String]?
  private var tokenRequests: [FlutterResult] = []

  /// The navigation apps a push may open, TMAP and Naver Map.
  private static let navigation: Set<String> = ["tmap", "nmap"]

  func attach(_ messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: "kr.voltflow.app/push", binaryMessenger: messenger)
    channel.setMethodCallHandler { [weak self] call, result in self?.handle(call, result) }
    self.channel = channel
  }

  private func handle(_ call: FlutterMethodCall, _ result: @escaping FlutterResult) {
    switch call.method {
    case "status":
      status(result)
    case "ask":
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { [weak self] _, _ in
        self?.status(result)
      }
    case "token":
      tokenRequests.append(result)
      UIApplication.shared.registerForRemoteNotifications()
    case "forget":
      UIApplication.shared.unregisterForRemoteNotifications()
      result(true)
    case "openSettings":
      if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
      result(nil)
    case "listen":
      listening = true
      result(waiting)
      waiting = nil
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  private func status(_ result: @escaping FlutterResult) {
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      let status: String
      switch settings.authorizationStatus {
      case .notDetermined: status = "ask"
      case .denied: status = "off"
      default: status = "on"
      }
      DispatchQueue.main.async { result(status) }
    }
  }

  /// nil when this build has no push permission from Apple, or Apple could not be reached.
  func registered(_ token: String?) {
    let requests = tokenRequests
    tokenRequests = []
    requests.forEach { $0(token) }
    if requests.isEmpty, let token { channel?.invokeMethod("token", arguments: token) }
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    channel?.invokeMethod("received", arguments: nil)
    if #available(iOS 14.0, *) {
      completionHandler([.banner, .list, .sound])
    } else {
      completionHandler([.alert, .sound])
    }
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    let info = response.notification.request.content.userInfo
    // iOS opens another app only after a tap, so there is nothing like Android's opening by itself.
    if let link = info["openUrl"] as? String, let url = URL(string: link), Self.navigation.contains(url.scheme ?? "") {
      UIApplication.shared.open(url) { [weak self] opened in
        if !opened { self?.opened(info) }
      }
    } else {
      opened(info)
    }
    completionHandler()
  }

  private func opened(_ info: [AnyHashable: Any]) {
    guard let alert = info["alertId"] as? String else { return }
    let data = ["alertId": alert, "vehicleId": info["vehicleId"] as? String ?? ""]
    if listening { channel?.invokeMethod("opened", arguments: data) } else { waiting = data }
  }
}
