import Foundation

/// Text on its way from the share extension to the app. Both targets compile this file.
enum SharedText {
  private static let store = UserDefaults(suiteName: "group.kr.voltflow.app")
  private static let text = "sharedText", time = "sharedAt"

  static func leave(_ value: String) {
    store?.set(String(value.prefix(2000)), forKey: text)
    store?.set(Date(), forKey: time)
  }

  /// Once, and only within an hour: an old place must not pop up days later.
  static func take() -> String? {
    guard let store, let value = store.string(forKey: text) else { return nil }
    let left = store.object(forKey: time) as? Date ?? .distantPast
    store.removeObject(forKey: text)
    store.removeObject(forKey: time)
    return Date().timeIntervalSince(left) < 3600 ? value : nil
  }
}
