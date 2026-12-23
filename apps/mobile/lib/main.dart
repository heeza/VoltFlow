import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart' show KakaoSdk;
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'core/config.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (AppConfig.kakaoNativeAppKey.isNotEmpty) await KakaoSdk.init(nativeAppKey: AppConfig.kakaoNativeAppKey);
  runApp(const ProviderScope(child: VoltFlowApp()));
}
