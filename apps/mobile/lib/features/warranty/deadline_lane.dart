import 'package:flutter/widgets.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../widgets/bay.dart';
import '../../widgets/car.dart';
import '../../widgets/common.dart';
import 'warranty_screen.dart';

/// One deadline as a garage lane: the car has come from its delivery on the left and drives towards the barrier.
/// The green ahead of it is the time that is left.
class DeadlineLane extends StatelessWidget {
  const DeadlineLane(this.coverage, {super.key, required this.warranty});
  final Coverage coverage;
  final Warranty warranty;

  static const _height = 46.0, _barrier = 16.0;
  static const _car = (_height - 8) / CarView.aspectRatio;

  @override
  Widget build(BuildContext context) {
    final g = context.garage, sub = Type.small.copyWith(color: g.sub);
    final still = MediaQuery.disableAnimationsOf(context);
    final km = thousands(coverage.limitKm);
    return Padding(
      padding: const EdgeInsets.only(top: 10, bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24),
          child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(child: Text(coverageName(coverage), style: Type.strong)),
            const SizedBox(width: 12),
            Text(coverage.ended ? tr.coverEnded : daysLeft(coverage, warranty.today),
                style: Type.section.copyWith(color: coverage.ended ? g.sub : null)),
          ]),
        ),
        const SizedBox(height: 8),
        ExcludeSemantics(
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: still ? null : 0, end: warranty.passed(coverage)),
            duration: still ? Duration.zero : const Duration(milliseconds: 1100),
            curve: Curves.easeOutCubic,
            builder: (_, passed, car) => LayoutBuilder(builder: (_, box) {
              final nose = _car + (box.maxWidth - _barrier - _car) * passed;
              return CustomPaint(
                painter: _LanePainter(nose - _car / 2, coverage.ended, g),
                child: SizedBox(
                  height: _height,
                  child: Stack(children: [Positioned(left: nose - _car, top: 4, width: _car, height: _height - 8, child: car!)]),
                ),
              );
            }),
            child: RotatedBox(quarterTurns: 1, child: CarView(lights: coverage.ended ? .25 : 1)),
          ),
        ),
        const SizedBox(height: 7),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24),
          child: Prose(
            switch (coverage) {
              Coverage(endsOn: null) => tr.coverKmPassed(km: km),
              Coverage(ended: true, byKm: true, :final endsOn?) => tr.coverKmPassedOn(km: km, date: fullDate(endsOn)),
              Coverage(ended: true, :final endsOn?) => tr.coverEndedOn(date: fullDate(endsOn)),
              Coverage(byKm: true, :final endsOn?) => tr.coverUntilKm(km: km, date: fullDate(endsOn)),
              Coverage(:final endsOn?) => tr.coverUntil(km: km, date: fullDate(endsOn)),
            },
            style: sub,
          ),
        ),
      ]),
    );
  }
}

class _LanePainter extends CustomPainter {
  _LanePainter(this.from, this.ended, this.garage);

  /// The middle of the car, where the green begins.
  final double from;
  final bool ended;
  final Garage garage;

  static const _line = 4.0, _dash = 18.0;

  @override
  void paint(Canvas canvas, Size size) {
    final area = Offset.zero & size, end = size.width - DeadlineLane._barrier;
    canvas.clipRect(area);
    canvas.drawRect(area, Paint()..color = garage.isDark ? const Color(0xFF1C2824) : const Color(0xFFCDD6D2));
    if (!ended) {
      canvas.drawRect(Rect.fromLTRB(from, 0, end, size.height), Paint()..color = garage.isDark ? const Color(0xFF00704A) : Garage.green);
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
    paintHazard(canvas, barrier, 9, ended ? const Color(0xFF6B7872) : Garage.yellow);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_LanePainter old) => old.from != from || old.ended != ended || old.garage != garage;
}
