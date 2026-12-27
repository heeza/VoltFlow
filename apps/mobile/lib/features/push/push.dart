import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/providers.dart';
import '../../core/session.dart';
import 'push_platform.dart';

/// [taken]: another account that is still signed in somewhere receives this phone's pushes.
enum PushStatus { unavailable, ask, off, on, taken }

final pushProvider = AsyncNotifierProvider<PushController, PushStatus>(PushController.new, retry: (_, _) => null);

/// Keeps this phone registered for pushes while someone is signed in and the phone allows them.
class PushController extends AsyncNotifier<PushStatus> {
  ({String token, String language, String deviceId})? _registered;

  @override
  Future<PushStatus> build() async {
    final phone = ref.watch(pushPlatformProvider);
    // The server writes the pushes of this phone in its language.
    ref.watch(languageProvider);
    final session = ref.watch(sessionProvider);
    if (session == SessionStatus.signedOut) {
      _registered = null;
      // Also covers a session that ended without a chance to tell the server.
      await phone.forget();
    }
    if (session != SessionStatus.signedIn) return PushStatus.unavailable;
    // Coming back from the phone's settings may have changed the answer.
    if (!ref.watch(foregroundProvider)) return state.value ?? PushStatus.unavailable;
    final changes = phone.tokens.listen((token) async {
      final next = await _register(token);
      if (ref.mounted) state = AsyncData(next);
    });
    ref.onDispose(changes.cancel);
    return _follow(await phone.permission());
  }

  Future<PushStatus> _follow(PushPermission permission) async => switch (permission) {
        PushPermission.unavailable => PushStatus.unavailable,
        PushPermission.ask => PushStatus.ask,
        PushPermission.off => PushStatus.off,
        PushPermission.on => await _register(await ref.read(pushPlatformProvider).token()),
      };

  /// The phone's own question. Asked only when the person taps for it.
  Future<void> turnOn() async {
    final next = await _follow(await ref.read(pushPlatformProvider).ask());
    if (ref.mounted) state = AsyncData(next);
  }

  Future<PushStatus> _register(String? token, {bool again = true}) async {
    if (token == null) return PushStatus.unavailable;
    final language = languageTag;
    if (_registered?.token == token && _registered?.language == language) return PushStatus.on;
    try {
      final json = await ref.read(apiProvider).post('/devices', body: {
        'platform': defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android',
        'pushToken': token,
        'appVersion': AppConfig.version,
        'language': language,
      }) as Json;
      _registered = (token: token, language: language, deviceId: json['id'] as String);
    } on ApiError catch (error) {
      if (error.code != 'push_token_in_use') return PushStatus.on; // Tried again when the app next comes to the front.
      if (!again) return PushStatus.taken;
      // A new token belongs to no one. An iPhone may answer with the same one.
      final phone = ref.read(pushPlatformProvider);
      await phone.forget();
      return _register(await phone.token(), again: false);
    }
    return PushStatus.on;
  }

  /// Before signing out, while the server still knows who is asking.
  Future<void> leave() async {
    final device = _registered;
    _registered = null;
    if (device == null) return;
    try {
      await ref.read(apiProvider).delete('/devices/${device.deviceId}');
    } on ApiError {
      // [PushPlatform.forget] runs once signed out and stops the pushes from this side.
    }
  }
}
