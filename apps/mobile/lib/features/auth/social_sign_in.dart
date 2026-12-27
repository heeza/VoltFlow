import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';

enum SocialProvider { kakao, apple, google }

/// Gets one provider's proof of identity. Null when the person closed the provider's window.
abstract interface class SocialSignIn {
  List<SocialProvider> get available;
  Future<Json?> credentials(SocialProvider provider);

  /// A code for ending an Apple sign-in. Null when Apple cannot give one here; throws [AppleCancelled] when the person
  /// closed Apple's window.
  Future<String?> appleCode();
}

class AppleCancelled implements Exception {}

final socialSignInProvider = Provider<SocialSignIn>((_) => PlatformSocialSignIn());

class PlatformSocialSignIn implements SocialSignIn {
  bool _googleReady = false;

  /// Only providers this build has keys for. Apple needs none, but works in the app only on iOS.
  @override
  List<SocialProvider> get available => [
        if (AppConfig.kakaoNativeAppKey.isNotEmpty) SocialProvider.kakao,
        if (!kIsWeb && defaultTargetPlatform == TargetPlatform.iOS) SocialProvider.apple,
        if (AppConfig.googleServerClientId.isNotEmpty) SocialProvider.google,
      ];

  @override
  Future<Json?> credentials(SocialProvider provider) => switch (provider) {
        SocialProvider.kakao => _kakao(),
        SocialProvider.apple => _apple(),
        SocialProvider.google => _google(),
      };

  Future<Json?> _kakao() async {
    try {
      final token = await isKakaoTalkInstalled()
          ? await _kakaoTalkOrAccount()
          : await UserApi.instance.loginWithKakaoAccount();
      return {'accessToken': token.accessToken};
    } on PlatformException catch (error) {
      if (error.code == 'CANCELED') return null;
      rethrow;
    } on KakaoClientException catch (error) {
      if (error.reason == ClientErrorCause.cancelled) return null;
      rethrow;
    } on KakaoAuthException catch (error) {
      if (error.error == AuthErrorCause.accessDenied) return null;
      rethrow;
    }
  }

  /// KakaoTalk can be installed without a signed-in account; the web login still works then.
  Future<OAuthToken> _kakaoTalkOrAccount() async {
    try {
      return await UserApi.instance.loginWithKakaoTalk();
    } on PlatformException catch (error) {
      if (error.code == 'CANCELED') rethrow;
      return UserApi.instance.loginWithKakaoAccount();
    }
  }

  /// The token carries the nonce's SHA-256 and the server gets the original, so a stolen token cannot be replayed.
  Future<Json?> _apple() async {
    final random = Random.secure();
    final nonce = base64Url.encode(List.generate(32, (_) => random.nextInt(256)));
    try {
      final credential = await SignInWithApple.getAppleIDCredential(
        scopes: [AppleIDAuthorizationScopes.email],
        nonce: sha256.convert(utf8.encode(nonce)).toString(),
      );
      final token = credential.identityToken;
      if (token == null) throw const ApiError('invalid_credentials');
      return {'identityToken': token, 'nonce': nonce};
    } on SignInWithAppleAuthorizationException catch (error) {
      if (error.code == AuthorizationErrorCode.canceled) return null;
      rethrow;
    }
  }

  @override
  Future<String?> appleCode() async {
    if (!available.contains(SocialProvider.apple)) return null;
    try {
      return (await SignInWithApple.getAppleIDCredential(scopes: const [])).authorizationCode;
    } on SignInWithAppleAuthorizationException catch (error) {
      if (error.code == AuthorizationErrorCode.canceled) throw AppleCancelled();
      return null;
    } on Exception {
      return null;
    }
  }

  Future<Json?> _google() async {
    if (!_googleReady) {
      await GoogleSignIn.instance.initialize(
        clientId: AppConfig.googleIosClientId.isEmpty ? null : AppConfig.googleIosClientId,
        serverClientId: AppConfig.googleServerClientId,
      );
      _googleReady = true;
    }
    try {
      final account = await GoogleSignIn.instance.authenticate();
      final token = account.authentication.idToken;
      if (token == null) throw const ApiError('invalid_credentials');
      return {'idToken': token};
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) return null;
      rethrow;
    }
  }
}
