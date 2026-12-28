import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';

/// [ask]: the phone has not been asked yet. [off]: only the phone's settings can turn it on.
enum PushPermission { unavailable, ask, off, on }

/// What the phone's own code does: Push.kt on Android (Firebase), AppDelegate.swift on iOS (APNs).
abstract interface class PushPlatform {
  /// The token changed while the app was open.
  Stream<String> get tokens;

  /// A push arrived while the app was on screen.
  Stream<void> get received;

  /// The vehicle id of a tapped notification, starting with the one that opened the app.
  Stream<String> opened();

  Future<PushPermission> permission();
  Future<PushPermission> ask();
  Future<String?> token();

  /// This phone stops receiving pushes, even when the server was not told.
  Future<void> forget();
  Future<void> openSettings();

  /// Whether a push may open the navigation without a tap. Null where the phone never allows it.
  Future<bool?> opensAlone();

  /// The phone's page where the owner allows it.
  Future<void> askOpenAlone();
}

final opensAloneProvider = FutureProvider.autoDispose<bool?>((ref) {
  // Coming back from the phone's settings may have changed the answer.
  ref.watch(foregroundProvider);
  return ref.watch(pushPlatformProvider).opensAlone();
});

final pushPlatformProvider = Provider<PushPlatform>((_) => ChannelPush());

class ChannelPush implements PushPlatform {
  ChannelPush() {
    if (_supported) _channel.setMethodCallHandler(_handle);
  }

  static const _channel = MethodChannel('kr.voltflow.app/push');
  static bool get _supported => !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);
  final _tokens = StreamController<String>.broadcast();
  final _received = StreamController<void>.broadcast();
  final _opened = StreamController<String>.broadcast();

  Future<void> _handle(MethodCall call) async {
    switch (call.method) {
      case 'token':
        _tokens.add(call.arguments as String);
      case 'received':
        _received.add(null);
      case 'opened':
        _opened.add((call.arguments as Map)['vehicleId'] as String);
    }
  }

  Future<T?> _call<T>(String method) async {
    if (!_supported) return null;
    try {
      return await _channel.invokeMethod<T>(method);
    } on MissingPluginException {
      return null;
    } on PlatformException {
      return null;
    }
  }

  static PushPermission _parse(String? name) => PushPermission.values.asNameMap()[name] ?? PushPermission.unavailable;

  @override
  Stream<String> get tokens => _tokens.stream;
  @override
  Stream<void> get received => _received.stream;
  @override
  Stream<String> opened() {
    unawaited(_call<Map<Object?, Object?>>('listen').then((first) {
      if (first != null) _opened.add(first['vehicleId'] as String);
    }));
    return _opened.stream;
  }

  @override
  Future<PushPermission> permission() async => _parse(await _call('status'));
  @override
  Future<PushPermission> ask() async => _parse(await _call('ask'));
  @override
  Future<String?> token() => _call('token');
  @override
  Future<void> forget() => _call<bool>('forget');
  @override
  Future<void> openSettings() => _call<void>('openSettings');
  @override
  Future<bool?> opensAlone() => _call('opensAlone');
  @override
  Future<void> askOpenAlone() => _call<void>('askOpenAlone');
}
