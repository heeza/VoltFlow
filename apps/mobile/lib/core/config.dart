import 'package:flutter/foundation.dart';

/// Build-time settings, passed with `--dart-define` or `--dart-define-from-file`. None of them is a secret.
abstract final class AppConfig {
  static const apiOrigin = String.fromEnvironment('API_ORIGIN', defaultValue: 'http://localhost:3000');
  static const kakaoNativeAppKey = String.fromEnvironment('KAKAO_NATIVE_APP_KEY');
  static const googleServerClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');
  static const googleIosClientId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');

  /// The trial build: a made-up car and no server.
  static const demo = bool.fromEnvironment('DEMO');

  /// The 3D garage as the first screen. False goes back to the flat one.
  static const garage3d = bool.fromEnvironment('GARAGE3D', defaultValue: true);

  /// Prints how long the frames of the 3D garage take.
  static const frameLog = bool.fromEnvironment('FRAME_LOG');

  /// The server has both pages; set these only to use another address.
  static const termsUrl = String.fromEnvironment('TERMS_URL', defaultValue: '$apiOrigin/terms');
  static const privacyUrl = String.fromEnvironment('PRIVACY_URL', defaultValue: '$apiOrigin/privacy');

  /// Same as `version` in pubspec.yaml; a test compares them.
  static const version = '0.1.0';

  /// Local development without social keys: a refresh token from the local database. Ignored in release builds.
  static const _devRefreshToken = String.fromEnvironment('DEV_REFRESH_TOKEN');
  static String? get devRefreshToken => kReleaseMode || _devRefreshToken.isEmpty ? null : _devRefreshToken;
}
