import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart' show KakaoSdk;
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'core/config.dart';
import 'demo/demo.dart';
import 'demo/demo_server.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (AppConfig.kakaoNativeAppKey.isNotEmpty) await KakaoSdk.init(nativeAppKey: AppConfig.kakaoNativeAppKey);
  // A constant, so store builds leave the made-up car out.
  if (AppConfig.demo) return runApp(demoApp(DemoServer(), (messenger) => VoltFlowApp(messenger: messenger)));
  runApp(const ProviderScope(child: VoltFlowApp()));
}
