import 'package:flutter/widgets.dart';

import '../core/theme.dart';

/// A painted EV parking bay. The green reaches as high as the battery is full; unknown levels leave bare concrete.
class ParkingBay extends StatelessWidget {
  const ParkingBay({super.key, required this.level, required this.lights, required this.child});

  /// 0 to 1.
  final double? level;
  final double lights;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return TweenAnimationBuilder<double>(
      tween: Tween(end: (level ?? 0).clamp(0, 1)),
      duration: still ? Duration.zero : const Duration(milliseconds: 900),
      curve: Curves.easeOutCubic,
      builder: (_, painted, child) => CustomPaint(painter: _BayPainter(painted, lights, context.garage.laneLine), child: child),
      child: child,
    );
  }
}

class _BayPainter extends CustomPainter {
  _BayPainter(this.level, this.lights, this.lane);
  final double level;
  final double lights;
  final Color lane;

  static const _line = 7.0;

  @override
  void paint(Canvas canvas, Size size) {
    Color c(int off, int on) => Color.lerp(Color(0xFF000000 | off), Color(0xFF000000 | on), lights)!;
    final area = Offset.zero & size;
    canvas.save();
    canvas.clipRect(area);
    canvas.drawRect(area, Paint()..color = c(0x18221F, 0xD5DCD9));
    final green = Rect.fromLTRB(0, size.height * (1 - level), size.width, size.height);
    canvas.drawRect(
        green,
        Paint()
          ..shader = LinearGradient(
            colors: [c(0x0B5A3F, 0x00A06A), c(0x084A34, 0x00915F), c(0x063A2A, 0x00805A)],
            stops: const [0, .45, 1],
          ).createShader(area));
    // Ceiling tubes mirrored in the epoxy.
    for (final (x, w) in [(.13, .1), (.85, .11)]) {
      final tube = Rect.fromLTWH(size.width * (x - w), 0, size.width * w * 2, size.height);
      canvas.drawRect(
          tube,
          Paint()
            ..shader = LinearGradient(colors: [
              const Color(0x00FFFFFF), Color.fromRGBO(255, 255, 255, .03 + .17 * lights), const Color(0x00FFFFFF),
            ]).createShader(tube));
    }
    for (final left in [size.width * .12, size.width * .62]) {
      _wheelStop(canvas, Rect.fromLTWH(left, size.height - _line - 20, size.width * .26, 11));
    }
    final paint = Paint()..color = lane;
    canvas.drawRect(Rect.fromLTWH(0, 0, _line, size.height), paint);
    canvas.drawRect(Rect.fromLTWH(size.width - _line, 0, _line, size.height), paint);
    canvas.drawRect(Rect.fromLTWH(0, size.height - _line, size.width, _line), paint);
    canvas.restore();
  }

  void _wheelStop(Canvas canvas, Rect rect) {
    canvas.save();
    canvas.clipRRect(RRect.fromRectAndRadius(rect, const Radius.circular(3)));
    canvas.drawRect(rect, Paint()..color = const Color(0xFF1B2622));
    paintHazard(canvas, rect, 12, Color.lerp(const Color(0xFF6B5410), Garage.yellow, lights)!);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_BayPainter old) => old.level != level || old.lights != lights || old.lane != lane;
}

/// Slanted corner-guard stripes. On screens they mark only what needs attention.
void paintHazard(Canvas canvas, Rect rect, double band, Color color) {
  final paint = Paint()..color = color;
  for (var x = rect.left - rect.height; x < rect.right + rect.height; x += band * 2) {
    canvas.drawPath(
        Path()
          ..moveTo(x, rect.bottom)
          ..lineTo(x + band, rect.bottom)
          ..lineTo(x + band + rect.height * .5, rect.top)
          ..lineTo(x + rect.height * .5, rect.top)
          ..close(),
        paint);
  }
}

class HazardStripe extends StatelessWidget {
  const HazardStripe({super.key});
  @override
  Widget build(BuildContext context) => CustomPaint(painter: _StripePainter(), size: const Size(20, double.infinity));
}

class _StripePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    canvas.clipRect(Offset.zero & size);
    canvas.drawRect(Offset.zero & size, Paint()..color = const Color(0xFF1B2622));
    final paint = Paint()..color = Garage.yellow;
    for (var y = -size.width; y < size.height + size.width; y += 32) {
      canvas.drawPath(
          Path()
            ..moveTo(0, y)
            ..lineTo(size.width, y - size.width)
            ..lineTo(size.width, y - size.width + 16)
            ..lineTo(0, y + 16)
            ..close(),
          paint);
    }
  }

  @override
  bool shouldRepaint(_StripePainter old) => false;
}
