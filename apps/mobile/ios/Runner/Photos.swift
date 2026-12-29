import CoreLocation
import Flutter
import ImageIO
import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// The iOS side of lib/features/diary/phone_photos.dart. The system's pickers hand over only what the owner taps, so the
/// app asks for no permission.
final class Photos: NSObject, PHPickerViewControllerDelegate, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private var channel: FlutterMethodChannel?
  private var picking: FlutterResult?
  private var opening: FlutterResult?
  private let work = DispatchQueue(label: "kr.voltflow.app.photos", qos: .userInitiated)
  private let geocoder = CLGeocoder()
  private static let mostPhotos = 100
  private static let longSide = 1800

  func attach(_ messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: "kr.voltflow.app/photos", binaryMessenger: messenger)
    channel.setMethodCallHandler { [weak self] call, result in self?.handle(call, result) }
    self.channel = channel
  }

  private func handle(_ call: FlutterMethodCall, _ result: @escaping FlutterResult) {
    let given = call.arguments as? [String: Any] ?? [:]
    switch call.method {
    case "folder":
      let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      result(folder.path)
    case "pick":
      picking?([])
      picking = result
      var wanted = PHPickerConfiguration()
      wanted.filter = .images
      wanted.selectionLimit = Self.mostPhotos
      let picker = PHPickerViewController(configuration: wanted)
      picker.delegate = self
      show(picker)
    case "save":
      guard let ref = given["ref"] as? String, let path = given["path"] as? String else { return result(Self.failed) }
      work.async {
        let done = Self.save(URL(fileURLWithPath: ref), to: URL(fileURLWithPath: path))
        DispatchQueue.main.async { result(done ? nil : Self.failed) }
      }
    case "open":
      opening?(nil)
      opening = result
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.zip], asCopy: true)
      picker.delegate = self
      show(picker)
    case "name":
      guard let lat = given["lat"] as? Double, let lng = given["lng"] as? Double, let language = given["language"] as? String else {
        return result(Self.failed)
      }
      geocoder.reverseGeocodeLocation(CLLocation(latitude: lat, longitude: lng), preferredLocale: Locale(identifier: language)) { found, error in
        if error != nil, found == nil { return result(Self.failed) }
        let place = found?.first
        let city = place?.locality ?? place?.subAdministrativeArea ?? place?.administrativeArea
        let spot = place?.subLocality ?? place?.thoroughfare
        result(["city": city, "spot": spot].compactMapValues { $0 })
      }
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  private static let failed = FlutterError(code: "failed", message: nil, details: nil)

  private func show(_ controller: UIViewController) {
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
    var top = scene?.windows.first(where: \.isKeyWindow)?.rootViewController
    while let next = top?.presentedViewController { top = next }
    guard let top else { return cancel() }
    // A sheet can also be swiped away.
    controller.presentationController?.delegate = self
    top.present(controller, animated: true)
  }

  private func cancel() {
    picking?([])
    picking = nil
    opening?(nil)
    opening = nil
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    cancel()
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    guard let answer = picking else { return }
    picking = nil
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("picked")
    try? FileManager.default.removeItem(at: folder)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var found = [Int: [String: Any]]()
    let all = DispatchGroup(), lock = NSLock()
    for (i, one) in results.enumerated() {
      all.enter()
      one.itemProvider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
        defer { all.leave() }
        // The file is gone once this returns.
        guard let url else { return }
        let copy = folder.appendingPathComponent("\(i)")
        guard (try? FileManager.default.copyItem(at: url, to: copy)) != nil else { return }
        var photo: [String: Any] = ["ref": copy.path]
        if let taken = Self.taken(copy) { photo["taken"] = Int(taken.timeIntervalSince1970 * 1000) }
        lock.lock()
        found[i] = photo
        lock.unlock()
      }
    }
    all.notify(queue: .main) {
      let photos = found.sorted { $0.key < $1.key }.map(\.value)
      // Chosen photos that all fail to load, as from iCloud without a connection.
      if photos.isEmpty && !results.isEmpty { return answer(Self.failed) }
      answer(photos)
    }
  }

  /// A camera writes local time, and newer ones the offset too.
  private static func taken(_ url: URL) -> Date? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let all = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let exif = all[kCGImagePropertyExifDictionary] as? [CFString: Any],
      let written = exif[kCGImagePropertyExifDateTimeOriginal] as? String
    else { return nil }
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    if let offset = exif[kCGImagePropertyExifOffsetTimeOriginal] as? String {
      format.dateFormat = "yyyy:MM:dd HH:mm:ssxxx"
      if let date = format.date(from: written + offset) { return date }
    }
    format.dateFormat = "yyyy:MM:dd HH:mm:ss"
    return format.date(from: written)
  }

  /// A new file holds only the picture: the place it was taken and the camera's other notes stay behind.
  private static func save(_ from: URL, to: URL) -> Bool {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: longSide,
    ]
    guard let source = CGImageSourceCreateWithURL(from as CFURL, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
      let data = UIImage(cgImage: image).jpegData(compressionQuality: 0.85)
    else { return false }
    return (try? data.write(to: to)) != nil
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    opening?(urls.first?.path)
    opening = nil
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    opening?(nil)
    opening = nil
  }
}
