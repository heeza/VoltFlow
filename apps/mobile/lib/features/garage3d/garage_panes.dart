import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../car/bay_limit.dart';

/// One month of charging, day by day. Only settled sessions count.
class MonthCosts {
  const MonthCosts(this.month, this.days, this.charges, this.isNow);

  factory MonthCosts.of(List<Charge> all, Month month, DateTime today) {
    final now = month.year == today.year && month.month == today.month;
    final charges = [
      for (final c in all)
        if (Month.of(c.startedAt) == month && c.costKrw != null) c,
    ]..sort((a, b) => a.startedAt.compareTo(b.startedAt));
    return MonthCosts(month, now ? today.day : DateTime.utc(month.year, month.month + 1, 0).day, charges, now);
  }

  final Month month;

  /// The last day shown: today, or the end of an earlier month.
  final int days;
  final List<Charge> charges;
  final bool isNow;

  static int dayOf(Charge c) => kst(c.startedAt).day;
  static bool fast(Charge c) => c.type != 'AC_SLOW';

  ({int count, int cost, int gasoline, Charge? last}) until(int day) {
    var count = 0, cost = 0, gasoline = 0;
    Charge? last;
    for (final c in charges) {
      if (dayOf(c) > day) break;
      count++;
      cost += c.costKrw!;
      gasoline += c.costKrw! + (c.savingsKrw ?? 0);
      last = c;
    }
    return (count: count, cost: cost, gasoline: gasoline, last: last);
  }

  String get emptyText => isNow ? tr.monthEmpty : tr.monthEmptyOf(month: monthName(month));

  /// Share of energy from fast chargers, or null without any charge.
  double? get fastShare {
    final all = charges.fold(0.0, (sum, c) => sum + (c.energyKwh ?? 0));
    return all <= 0 ? null : charges.where(fast).fold(0.0, (sum, c) => sum + (c.energyKwh ?? 0)) / all;
  }
}

String _dayIn(Month month, int day) => dayOfMonth(month.on(day));

class MoneyPane extends ConsumerWidget {
  const MoneyPane({super.key, required this.charges, required this.costs, required this.day, required this.onDay});
  final AsyncValue<ChargesView> charges;
  final MonthCosts costs;
  final int day;
  final ValueChanged<int> onDay;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!charges.hasValue) return Loaded(charges, builder: (_) => const SizedBox(), onRetry: () => ref.invalidate(chargesProvider));
    final sub = Type.small.copyWith(color: context.garage.sub);
    final until = costs.until(day), whole = costs.until(31), last = until.last;
    final most = math.max(1, whole.gasoline);
    if (costs.charges.isEmpty) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(costs.emptyText, style: Type.title.copyWith(fontSize: 21)),
        const SizedBox(height: 4),
        Prose(tr.moneyEmpty, style: sub),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(
        last == null ? tr.moneyNone(date: monthDay(costs.month.on(day))) : tr.moneyLast(day: dayInMonth(last.startedAt), place: last.place, price: won(last.costKrw!)),
        style: Type.title.copyWith(fontSize: 21),
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
      ),
      Text(
        last?.unitPriceKrw == null
            ? tr.moneyDrag
            : tr.moneyNth(price: tr.pricePerKwh(price: won(last!.unitPriceKrw!)), n: until.count),
        style: sub,
      ),
      const SizedBox(height: 10),
      _Bar(tr.electricity, until.cost, until.cost / most, Garage.green),
      const SizedBox(height: 6),
      _Bar(tr.ifGasoline, until.gasoline, until.gasoline / most, const Color(0xFF46554F)),
      const SizedBox(height: 6),
      _Days(costs: costs, day: day, onDay: onDay),
    ]);
  }
}

class _Bar extends StatelessWidget {
  const _Bar(this.name, this.amount, this.share, this.color);
  final String name;
  final int amount;
  final double share;
  final Color color;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: const BorderRadius.all(Radius.circular(5)),
        child: ColoredBox(
          color: const Color(0xFF17201D),
          child: SizedBox(
            height: 31,
            child: Stack(fit: StackFit.expand, children: [
              AnimatedFractionallySizedBox(
                duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 450),
                curve: Curves.easeOutCubic,
                alignment: Alignment.centerLeft,
                widthFactor: share.clamp(0.0, 1.0),
                child: ColoredBox(color: color),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: MediaQuery.withClampedTextScaling(
                  maxScaleFactor: 1.3,
                  child: Row(children: [
                    Expanded(child: Text(name, style: Type.strong.copyWith(fontSize: 14))),
                    Text(won(amount), style: Type.strong.copyWith(fontSize: 14)),
                  ]),
                ),
              ),
            ]),
          ),
        ),
      );
}

/// The month as a rail. A post stands on each day with a charge; the handle picks the day.
class _Days extends StatelessWidget {
  const _Days({required this.costs, required this.day, required this.onDay});
  final MonthCosts costs;
  final int day;
  final ValueChanged<int> onDay;

  @override
  Widget build(BuildContext context) {
    final most = costs.charges.fold(1, (top, c) => math.max(top, c.costKrw!));
    final sub = Type.small.copyWith(color: context.garage.sub);
    void step(int by) => onDay((day + by).clamp(1, costs.days));
    return Semantics(
      slider: true,
      label: tr.monthDays(month: monthName(costs.month)),
      value: tr.untilDay(day: dayInMonth(costs.month.on(day)), price: won(costs.until(day).cost)),
      increasedValue: _dayIn(costs.month, math.min(day + 1, costs.days)),
      decreasedValue: _dayIn(costs.month, math.max(day - 1, 1)),
      onIncrease: () => step(1),
      onDecrease: () => step(-1),
      excludeSemantics: true,
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.2,
        child: LayoutBuilder(builder: (context, box) {
          const edge = 10.0;
          final span = box.maxWidth - edge * 2;
          double at(int d) => edge + (costs.days <= 1 ? span : span * (d - 1) / (costs.days - 1));
          void pick(Offset p) => onDay(((p.dx - edge) / span * (costs.days - 1)).round().clamp(0, costs.days - 1) + 1);
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onHorizontalDragStart: (d) => pick(d.localPosition),
            onHorizontalDragUpdate: (d) => pick(d.localPosition),
            onTapUp: (d) => pick(d.localPosition),
            child: SizedBox(
              height: 72,
              child: Stack(clipBehavior: Clip.none, children: [
                Positioned(left: 0, right: 0, bottom: 25, height: 2, child: ColoredBox(color: context.garage.line)),
                for (final c in costs.charges)
                  Positioned(
                    left: at(MonthCosts.dayOf(c)) - 3.5,
                    bottom: 26,
                    child: AnimatedContainer(
                      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 380),
                      curve: Curves.easeOutBack,
                      width: 7,
                      height: 10 + 28 * c.costKrw! / most * (MonthCosts.dayOf(c) <= day ? 1 : .15),
                      decoration: BoxDecoration(
                        color: (MonthCosts.fast(c) ? const Color(0xFFFF6B57) : const Color(0xFF8F94FF))
                            .withValues(alpha: MonthCosts.dayOf(c) <= day ? 1 : .4),
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(3)),
                      ),
                    ),
                  ),
                Positioned(left: 0, bottom: 0, child: Text(_dayIn(costs.month, 1), style: sub)),
                Positioned(right: 0, bottom: 0, child: Text(costs.isNow ? sentence(tr.today) : _dayIn(costs.month, costs.days), style: sub)),
                if (day > costs.days * .12 && day < costs.days * .88)
                  Positioned(
                    left: at(day) - 30,
                    width: 60,
                    bottom: 0,
                    child: Text(_dayIn(costs.month, day), textAlign: TextAlign.center, style: Type.small.copyWith(fontWeight: FontWeight.w800)),
                  ),
                Positioned(left: at(day) - 1, bottom: 26, width: 2, height: 42, child: const ColoredBox(color: Garage.yellow)),
                Positioned(
                  left: at(day) - 9,
                  bottom: 17,
                  child: Container(
                    width: 18,
                    height: 18,
                    decoration: const BoxDecoration(
                        color: Garage.yellow, shape: BoxShape.circle, boxShadow: [BoxShadow(color: Color(0x40FFC91F), spreadRadius: 5)]),
                  ),
                ),
              ]),
            ),
          );
        }),
      ),
    );
  }
}

class BatteryPane extends ConsumerWidget {
  const BatteryPane({super.key, required this.state, required this.costs});
  final VehicleState? state;
  final MonthCosts costs;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Loaded(
        ref.watch(batteryHealthProvider),
        onRetry: () => ref.invalidate(batteryHealthProvider),
        builder: (health) {
          final sub = Type.small.copyWith(color: context.garage.sub);
          final soh = health.sohPercent, km = health.odometerKm;
          final level = state?.batteryLevel, range = state?.rangeKm;
          Widget fact(String name, String value, {int flex = 4}) => Expanded(
                flex: flex,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(name, style: sub),
                  FittedBox(fit: BoxFit.scaleDown, child: Text(value, style: Type.figure.copyWith(fontSize: 22))),
                ]),
              );
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(soh == null ? tr.sohUnknown : tr.sohLost(n: oneDecimal(math.max(0, 100 - soh))), style: Type.title.copyWith(fontSize: 21)),
            Text(
                health.percentile == null
                    ? (km == null ? tr.sohSoon : tr.sohDriven(km: thousands(km)))
                    : tr.sohRank(n: math.max(1, 100 - health.percentile!.round())),
                style: sub),
            const SizedBox(height: 10),
            if (health.trend.length > 1)
              SizedBox(height: 62, child: Semantics(label: tr.sohTrend, child: CustomPaint(painter: _TrendPainter(health.trend)))),
            const SizedBox(height: 10),
            Divider(color: context.garage.line),
            const SizedBox(height: 8),
            Row(spacing: 10, children: [
              if (level != null && level > 0 && range != null) fact(tr.whenFull, '${(range * 100 / level).round()} km'),
              if (km != null) fact(tr.odometer, '${thousands(km)} km', flex: 5),
              if (costs.fastShare case final share?) fact(tr.fastShare, '${(share * 100).round()}%'),
            ]),
          ]);
        },
      );
}

class _TrendPainter extends CustomPainter {
  const _TrendPainter(this.trend);
  final List<({double km, double soh})> trend;

  @override
  void paint(Canvas canvas, Size size) {
    final low = trend.fold(100.0, (m, p) => math.min(m, p.soh)) - .6, first = trend.first.km, wide = math.max(1, trend.last.km - first);
    Offset at(({double km, double soh}) p) =>
        Offset((p.km - first) / wide * size.width, 4 + (100 - p.soh) / math.max(.1, 100 - low) * (size.height - 8));
    final line = Path()..moveTo(at(trend.first).dx, at(trend.first).dy);
    for (final p in trend.skip(1)) {
      line.lineTo(at(p).dx, at(p).dy);
    }
    canvas
      ..drawPath(Path.from(line)..lineTo(size.width, size.height)..lineTo(0, size.height)..close(), Paint()..color = const Color(0x2216B67D))
      ..drawPath(line, Paint()
        ..color = const Color(0xFF16B67D)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.5
        ..strokeJoin = StrokeJoin.round);
    for (var x = 0.0; x < size.width; x += 9) {
      canvas.drawLine(Offset(x, 4), Offset(x + 4, 4), Paint()..color = const Color(0x40FFFFFF));
    }
  }

  @override
  bool shouldRepaint(_TrendPainter old) => old.trend != trend;
}

/// What it takes to charge up to [target] percent, worked out from the car's level and its last charge at this place.
class ChargePlan {
  const ChargePlan({required this.target, required this.level, this.basis, this.here = false, this.unitPrice, this.cost, this.time});

  factory ChargePlan.of({required int target, required VehicleState? state, required double? capacityKwh,
      required List<Charge> charges, required List<Place> places}) {
    final level = state?.batteryLevel;
    final priced = [
      for (final c in charges)
        if (c.unitPriceKrw != null) c,
    ]..sort((a, b) => b.startedAt.compareTo(a.startedAt));
    final place = placeAt(places, state?.location);
    final near = place == null ? null : priced.where((c) => c.locationName == place.name).firstOrNull;
    final basis = near ?? priced.firstOrNull;
    final price = place?.customPriceKrw ?? basis?.unitPriceKrw;
    if (level == null || capacityKwh == null) return ChargePlan(target: target, level: level, basis: basis, here: near != null, unitPrice: price);
    final kwh = math.max(0, target - level) / 100 * capacityKwh;
    // The same losses the server counts when it settles a charge.
    final loss = basis == null || !MonthCosts.fast(basis) ? .9 : .95;
    final hours = basis?.endedAt == null ? 0.0 : basis!.endedAt!.difference(basis.startedAt).inSeconds / 3600;
    final speed = hours > .05 ? (basis!.energyKwh ?? 0) / hours : 0.0;
    return ChargePlan(
      target: target,
      level: level,
      basis: basis,
      here: near != null,
      unitPrice: price,
      cost: price == null ? null : (kwh / loss * price).round(),
      // A fast charger slows down as the battery fills, so its average says little.
      time: speed <= 0 || MonthCosts.fast(basis!) ? null : Duration(minutes: (kwh / speed * 60).round()),
    );
  }

  final int target;
  final int? level;

  /// The charge whose price and speed are used, and whether it was at the place where the car stands.
  final Charge? basis;
  final bool here;
  final double? unitPrice;
  final int? cost;
  final Duration? time;

  bool get reached => level != null && level! >= target;
}

class ChargingPane extends StatelessWidget {
  const ChargingPane({super.key, required this.plan, required this.charging, required this.onTarget, required this.onSend, this.bay, this.now});
  final ChargePlan plan;

  /// The limit of the bay the car stands in. Its clock then takes the place of the cost on the floor.
  final ChargingBay? bay;
  final DateTime? now;
  final bool charging;
  final ValueChanged<int> onTarget;

  /// Sets the car's own charge limit, or null while another command is on its way.
  final VoidCallback? onSend;

  static const targets = [80, 90, 100];

  /// Which price, and which speed, the estimate stands on.
  String get _basis {
    final price = won(plan.unitPrice!);
    if (plan.time == null) return plan.here ? tr.planHere(price: price) : tr.planRecent(price: price);
    return plan.here ? tr.planHereSpeed(price: price) : tr.planRecentSpeed(price: price);
  }

  @override
  Widget build(BuildContext context) {
    final sub = Type.small.copyWith(color: context.garage.sub);
    final time = plan.time, basis = plan.basis;
    final title = plan.level == null
        ? tr.planWaiting
        : plan.reached
            ? tr.planReached(n: plan.target)
            : time == null
                ? (charging ? tr.planFilling(n: plan.target) : tr.planToGo(n: plan.target, left: plan.target - plan.level!))
                : tr.planTime(n: plan.target, span: duration(time.inMinutes.toDouble()));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(title, style: Type.title.copyWith(fontSize: 21)),
      Prose(
          basis == null || plan.unitPrice == null
              ? tr.planNoPrice
              : bay != null && plan.cost != null && !plan.reached ? tr.planCost(price: won(plan.cost!), basis: _basis) : _basis,
          style: sub),
      if (bay case final bay?)
        InfoRow(
          divider: false,
          title: bay.over(now!) ? tr.bayPaneOver : tr.bayMoveBy(time: bay.deadline(now!)),
          detail: bay.fast ? tr.bayPaneFast(n: bay.limitHours) : tr.bayPaneSlow(n: bay.limitHours),
          trailing: Text(tr.details, style: sub),
          onTap: () => showGarageSheet<void>(context, (_) => const BayLimitSheet()),
        )
      else
        const SizedBox(height: 12),
      Row(spacing: 8, children: [
        for (final target in targets)
          Expanded(
            child: Semantics(
              button: true,
              selected: target == plan.target,
              child: Material(
                color: target == plan.target ? const Color(0xFFE9F0ED) : const Color(0xFF1B2723),
                borderRadius: BorderRadius.circular(12),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => onTarget(target),
                  child: SizedBox(
                    height: 48,
                    child: Center(
                        child: Text('$target%', style: Type.strong.copyWith(color: target == plan.target ? Garage.onYellow : null))),
                  ),
                ),
              ),
            ),
          ),
      ]),
      const SizedBox(height: 10),
      BigButton.quiet(context, tr.stopAt(n: plan.target), onPressed: onSend),
      const SizedBox(height: 8),
      Text(plan.target == 100 ? tr.tip100 : tr.tip80, style: sub, textAlign: TextAlign.center),
    ]);
  }
}
