import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/messages.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../demo/demo.dart';
import '../../demo/tour.dart';
import '../../widgets/car.dart';
import '../../widgets/common.dart';
import 'provider_logo.dart';
import 'social_sign_in.dart';

/// The garage at night: only the headlights are on.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  static const _night = Color(0xFF0D1513);
  static const _dim = Color(0xFF9DB0A8);
  static const _words = '오늘 충전,\n얼마였는지\n바로 압니다';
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

  Widget _link(String label, String url) => TextButton(
        style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(48, 48)),
        onPressed: () => launchUrl(Uri.parse(url)),
        child: Text(label, style: Type.small.copyWith(color: Colors.white, decoration: TextDecoration.underline, decorationColor: Colors.white)),
      );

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
                child: LayoutBuilder(builder: (context, space) {
                  final top = MediaQuery.paddingOf(context).top + size.height * .07;
                  final lines = MediaQuery.textScalerOf(context).scale(Type.headline.fontSize!) * Type.headline.height! * 3;
                  // The front of the car shows at the bottom, and on a small phone it stays below the words.
                  final carTop = max(top + lines + 12, space.maxHeight - carWidth / CarView.aspectRatio * .38);
                  return Stack(children: [
                    Positioned(left: (size.width - carWidth) / 2, width: carWidth, top: carTop, child: const CarView(beams: true)),
                    Positioned(left: 28, right: 20, top: top, child: const Text(_words, style: Type.headline)),
                  ]);
                }),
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
                    if (ref.watch(demoProvider) != null)
                      const Padding(padding: EdgeInsets.only(bottom: 14), child: Prose('체험판입니다. 어느 버튼을 눌러도 샘플 차로 들어갑니다.', style: Type.body)),
                    if (providers.isEmpty) const Prose('이 앱에는 아직 로그인 설정이 들어 있지 않습니다.', style: Type.body),
                    for (final provider in providers) ...[
                      if (provider != providers.first) const SizedBox(height: 10),
                      BigButton(
                        switch (provider) {
                          SocialProvider.kakao => '카카오로 계속하기',
                          SocialProvider.apple => 'Apple로 계속하기',
                          SocialProvider.google => 'Google로 계속하기',
                        },
                        color: switch (provider) {
                          SocialProvider.kakao => const Color(0xFFFEE500),
                          SocialProvider.apple => Colors.white,
                          SocialProvider.google => const Color(0xFF131314),
                        },
                        // Apple allows only black or white in its button.
                        textColor: switch (provider) {
                          SocialProvider.kakao => const Color(0xD9000000),
                          SocialProvider.apple => Colors.black,
                          SocialProvider.google => const Color(0xFFE3E3E3),
                        },
                        leading: ProviderLogo(provider),
                        busy: _busy == provider,
                        onPressed: _busy == null ? () => _signIn(provider) : null,
                      ),
                    ],
                    if (ref.watch(tourStartProvider) case final start?) ...[
                      const SizedBox(height: 6),
                      TextButton(
                        style: TextButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                        onPressed: _busy == null ? start : null,
                        child: Text('로그인 없이 샘플 차로 둘러보기', style: Type.strong.copyWith(color: Colors.white)),
                      ),
                    ],
                    if (providers.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Prose('만 14세부터 쓸 수 있습니다. 시작하면 이용약관에 동의하는 것으로 봅니다.', style: Type.small.copyWith(color: _dim)),
                      Wrap(spacing: 20, children: [_link('이용약관', AppConfig.termsUrl), _link('개인정보 처리방침', AppConfig.privacyUrl)]),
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
