import 'package:flutter/widgets.dart';

import '../core/theme.dart';
import 'bay.dart';
import 'car.dart';

/// A garage lane on which the car drives from the left to the barrier, [passed] of the way.
class CarLane extends StatelessWidget {
  const CarLane(this.passed, {super.key, required this.ended, this.towards = false});
  final double passed;

  /// The car has reached the barrier.
  final bool ended;

  /// The barrier is a goal: green is the way behind the car. Otherwise it is a deadline, and green is what is left.
  final bool towards;

  static const _height = 46.0, _barrier = 16.0;
  static const _car = (_height - 8) / CarView.aspectRatio;

  @override
  Widget build(BuildContext context) {
    final g = context.garage, still = MediaQuery.disableAnimationsOf(context);
    return ExcludeSemantics(
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: still ? null : 0, end: passed),
        duration: still ? Duration.zero : const Duration(milliseconds: 1100),
        curve: Curves.easeOutCubic,
        builder: (_, passed, car) => LayoutBuilder(builder: (_, box) {
          final nose = _car + (box.maxWidth - _barrier - _car) * passed;
          return CustomPaint(
            painter: _LanePainter(nose - _car / 2, ended, towards, g),
            child: SizedBox(
              height: _height,
              child: Stack(children: [Positioned(left: nose - _car, top: 4, width: _car, height: _height - 8, child: car!)]),
            ),
          );
        }),
        child: RotatedBox(quarterTurns: 1, child: CarView(lights: ended && !towards ? .25 : 1)),
      ),
    );
  }
}

class _LanePainter extends CustomPainter {
  _LanePainter(this.car, this.ended, this.towards, this.garage);

  /// The middle of the car.
  final double car;
  final bool ended, towards;
  final Garage garage;

  static const _line = 4.0, _dash = 18.0;

  @override
  void paint(Canvas canvas, Size size) {
    final area = Offset.zero & size, end = size.width - CarLane._barrier;
    canvas.clipRect(area);
    canvas.drawRect(area, Paint()..color = garage.isDark ? const Color(0xFF1C2824) : const Color(0xFFCDD6D2));
    if (towards || !ended) {
      canvas.drawRect(towards ? Rect.fromLTRB(0, 0, ended ? end : car, size.height) : Rect.fromLTRB(car, 0, end, size.height), Paint()..color = garage.isDark ? const Color(0xFF00704A) : Garage.green);
    }
    final lane = Paint()..color = garage.laneLine;
    for (var x = 0.0; x < end; x += _dash * 2) {
      canvas.drawRect(Rect.fromLTRB(x, size.height / 2 - 1.5, (x + _dash).clamp(0, end), size.height / 2 + 1.5), lane);
    }
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, _line), lane);
    canvas.drawRect(Rect.fromLTWH(0, size.height - _line, size.width, _line), lane);
    final barrier = Rect.fromLTRB(end, 0, size.width, size.height);
    canvas.drawRect(barrier, Paint()..color = const Color(0xFF1B2622));
    canvas.save();
    canvas.clipRect(barrier);
    paintHazard(canvas, barrier, 9, ended ? (towards ? Garage.green : const Color(0xFF6B7872)) : Garage.yellow);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_LanePainter old) => old.car != car || old.ended != ended || old.towards != towards || old.garage != garage;
}
