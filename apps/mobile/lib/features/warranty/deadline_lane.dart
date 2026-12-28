import 'package:flutter/widgets.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart';
import '../../core/theme.dart';
import '../../widgets/car_lane.dart';
import '../../widgets/common.dart';
import 'warranty_screen.dart';

/// One deadline as a garage lane: the car has come from its delivery on the left and drives towards the barrier.
/// The green ahead of it is the time that is left.
class DeadlineLane extends StatelessWidget {
  const DeadlineLane(this.coverage, {super.key, required this.warranty});
  final Coverage coverage;
  final Warranty warranty;

  @override
  Widget build(BuildContext context) {
    final g = context.garage, sub = Type.small.copyWith(color: g.sub);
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
        CarLane(warranty.passed(coverage), ended: coverage.ended),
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
