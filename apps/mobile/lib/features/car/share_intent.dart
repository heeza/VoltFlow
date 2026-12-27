import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Text shared to VoltFlow from another app (MainActivity.kt on Android, the share extension and AppDelegate.swift on iOS).
abstract final class ShareIntent {
  static const _channel = MethodChannel('kr.voltflow.app/share');

  static Future<void> listen(void Function(String text) onText) async {
    if (kIsWeb || (defaultTargetPlatform != TargetPlatform.android && defaultTargetPlatform != TargetPlatform.iOS)) return;
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'shared' && call.arguments is String) onText(call.arguments as String);
    });
    try {
      // Text that opened the app, before anyone was listening.
      final waiting = await _channel.invokeMethod<String>('take');
      if (waiting != null) onText(waiting);
    } on MissingPluginException {
      // Tests run without the phone's side.
    }
  }

  static void stop() => _channel.setMethodCallHandler(null);
}
