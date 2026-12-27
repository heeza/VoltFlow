import UIKit
import UniformTypeIdentifiers

/// "VoltFlow" in the share menu of map apps: hands the shared text to the app, which finds the place and sends it to the car.
final class ShareViewController: UIViewController {
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .clear
    Task { @MainActor in
      let text = await sharedText()
      guard !text.isEmpty else { return say("nothingTitle", "nothingText") }
      SharedText.leave(text)
      if await openApp() { finish() } else { say("receivedTitle", "receivedText") }
    }
  }

  /// Map apps share a sentence, a link, or both in separate parts.
  private func sharedText() async -> String {
    var parts: [String] = []
    func add(_ part: String?) {
      guard let part = part?.trimmingCharacters(in: .whitespacesAndNewlines), !part.isEmpty,
        !parts.contains(where: { $0.contains(part) }) else { return }
      parts.append(part)
    }
    for item in extensionContext?.inputItems.compactMap({ $0 as? NSExtensionItem }) ?? [] {
      add(item.attributedContentText?.string)
      for provider in item.attachments ?? [] {
        if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
          let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL
          if let url, !url.isFileURL { add(url.absoluteString) }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
          add(try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String)
        }
      }
    }
    return parts.joined(separator: "\n")
  }

  /// A share extension has no call of its own for opening its app, but the application is among its responders.
  private func openApp() async -> Bool {
    var responder: UIResponder? = self
    while let current = responder {
      if current is UIApplication, current.responds(to: #selector(AppOpener.open(_:options:completionHandler:))) {
        let opener = unsafeBitCast(current, to: AppOpener.self)
        return await withCheckedContinuation { done in
          opener.open(URL(string: "voltflow://share")!, options: [:]) { done.resume(returning: $0) }
        }
      }
      responder = current.next
    }
    return false
  }

  /// The names of two texts in Localizable.xcstrings.
  private func say(_ title: String, _ message: String) {
    let alert = UIAlertController(title: NSLocalizedString(title, comment: ""), message: NSLocalizedString(message, comment: ""), preferredStyle: .alert)
    alert.addAction(UIAlertAction(title: NSLocalizedString("ok", comment: ""), style: .default) { [weak self] _ in self?.finish() })
    present(alert, animated: true)
  }

  private func finish() { extensionContext?.completeRequest(returningItems: nil) }
}

/// UIApplication's own call, which Swift hides from extensions.
@objc private protocol AppOpener {
  @objc(openURL:options:completionHandler:)
  func open(_ url: URL, options: [String: Any], completionHandler: ((Bool) -> Void)?)
}
