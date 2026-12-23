import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/messages.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/car.dart';
import '../../widgets/common.dart';
import 'social_sign_in.dart';

/// The garage at night: only the headlights are on.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  static const _night = Color(0xFF0D1513);
  SocialProvider? _busy;
  String? _problem;

  Future<void> _signIn(SocialProvider provider) async {
    setState(() {
      _busy = provider;
      _problem = null;
    });
    try {
      final credentials = await ref.read(socialSignInProvider).credentials(provider);
      if (credentials != null) await ref.read(sessionProvider.notifier).signIn(provider.name, credentials);
    } on ApiError catch (error) {
      _problem = error.status == 401 ? '로그인하지 못했습니다. 다시 시도해 주세요.' : messageFor(error);
    } on Exception {
      _problem = '로그인하지 못했습니다. 다시 시도해 주세요.';
    }
    if (mounted) setState(() => _busy = null);
  }

  @override
  Widget build(BuildContext context) {
    final providers = ref.watch(socialSignInProvider).available;
    final size = MediaQuery.sizeOf(context);
    final carWidth = (size.width * .9).clamp(260.0, 380.0);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: _night,
        body: DefaultTextStyle.merge(
          style: const TextStyle(color: Colors.white),
          child: Column(children: [
            Expanded(
              child: ClipRect(
                child: Stack(children: [
                  Positioned(
                    left: (size.width - carWidth) / 2,
                    width: carWidth,
                    bottom: -carWidth / CarView.aspectRatio * .62,
                    child: const CarView(beams: true),
                  ),
                  Positioned(
                    left: 28,
                    right: 20,
                    top: MediaQuery.paddingOf(context).top + size.height * .07,
                    child: const Text('오늘 충전,\n얼마였는지\n바로 압니다', style: Type.headline),
                  ),
                ]),
              ),
            ),
            ColoredBox(
              color: _night,
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    if (_problem != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 14),
                        child: Semantics(liveRegion: true, child: Text(_problem!, style: Type.body.copyWith(color: const Color(0xFFFF8A78)))),
                      ),
                    if (providers.isEmpty) const Prose('이 앱에는 아직 로그인 설정이 들어 있지 않습니다.', style: Type.body),
                    for (final provider in providers) ...[
                      if (provider != providers.first) const SizedBox(height: 10),
                      BigButton(
                        switch (provider) {
                          SocialProvider.kakao => '카카오로 시작하기',
                          SocialProvider.apple => 'Apple로 시작하기',
                          SocialProvider.google => 'Google로 시작하기',
                        },
                        color: switch (provider) {
                          SocialProvider.kakao => const Color(0xFFFEE500),
                          SocialProvider.apple => Colors.white,
                          SocialProvider.google => Garage.asphalt,
                        },
                        textColor: provider == SocialProvider.google ? Colors.white : Garage.onYellow,
                        busy: _busy == provider,
                        onPressed: _busy == null ? () => _signIn(provider) : null,
                      ),
                    ],
                  ]),
                ),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}
