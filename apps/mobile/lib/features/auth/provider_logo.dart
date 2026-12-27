import 'package:flutter/widgets.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart' show AppleLogoPainter;

import '../../widgets/svg_path.dart';
import 'social_sign_in.dart';

/// Each provider requires its own mark on its button, unchanged.
class ProviderLogo extends StatelessWidget {
  const ProviderLogo(this.provider, {super.key});
  final SocialProvider provider;

  @override
  Widget build(BuildContext context) => switch (provider) {
        // The proportions of Apple's own button.
        SocialProvider.apple => const Padding(
            padding: EdgeInsets.only(bottom: 3),
            child: CustomPaint(size: Size(17, 21), painter: AppleLogoPainter(color: Color(0xFF000000))),
          ),
        SocialProvider.kakao => CustomPaint(size: const Size(20, 20), painter: _MarkPainter(_kakao, 24)),
        SocialProvider.google => CustomPaint(size: const Size(20, 20), painter: _MarkPainter(_google, 48)),
      };

  static const _kakao = {
    0xFF000000: 'M12 3C6.48 3 2 6.54 2 10.9c0 2.82 1.87 5.3 4.69 6.7l-.96 3.53c-.08.31.27.56.54.38l4.22-2.8c.5.05 1 .08 1.51.08 5.52 0 10-3.54 10-7.89S17.52 3 12 3z',
  };
  static const _google = {
    0xFFEA4335: 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z',
    0xFF4285F4: 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z',
    0xFFFBBC05: 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z',
    0xFF34A853: 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z',
  };
}

class _MarkPainter extends CustomPainter {
  _MarkPainter(this.paths, this.box);
  final Map<int, String> paths;
  final double box;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / box);
    for (final e in paths.entries) {
      canvas.drawPath(svgPath(e.value), Paint()..color = Color(e.key));
    }
  }

  @override
  bool shouldRepaint(_MarkPainter old) => old.paths != paths;
}
