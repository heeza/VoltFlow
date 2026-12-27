import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart' show KakaoSdk;
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'core/config.dart';
import 'demo/demo.dart';
import 'demo/demo_server.dart';
import 'demo/tour.dart';
import 'l10n/l10n.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await LanguageChoice.load();
  if (AppConfig.kakaoNativeAppKey.isNotEmpty) await KakaoSdk.init(nativeAppKey: AppConfig.kakaoNativeAppKey);
  if (AppConfig.demo) return runApp(demoApp(DemoServer(), (messenger) => VoltFlowApp(messenger: messenger)));
  runApp(const AppRoot());
}
