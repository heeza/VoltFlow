import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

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

  String get emptyText => '${isNow ? '이번 달' : '${month.month}월'} 충전 기록이 없습니다';

  /// Share of energy from fast chargers, or null without any charge.
  double? get fastShare {
    final all = charges.fold(0.0, (sum, c) => sum + (c.energyKwh ?? 0));
    return all <= 0 ? null : charges.where(fast).fold(0.0, (sum, c) => sum + (c.energyKwh ?? 0)) / all;
  }
}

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
        Prose('충전이 끝나면 낸 금액과 휘발유였다면 들었을 금액이 여기에 저절로 적힙니다.', style: sub),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(
        last == null ? '${costs.month.month}월 $day일까지 충전하지 않았습니다' : '${MonthCosts.dayOf(last)}일 ${last.place}, ${won(last.costKrw!)}',
        style: Type.title.copyWith(fontSize: 21),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
      ),
      Text(
        last?.unitPriceKrw == null
            ? '아래 손잡이를 밀면 날짜를 옮깁니다'
            : '1 kWh에 ${thousands(last!.unitPriceKrw!)}원, 이달 ${until.count}번째 충전',
        style: sub,
      ),
      const SizedBox(height: 10),
      _Bar('전기', until.cost, until.cost / most, Garage.green),
      const SizedBox(height: 6),
      _Bar('휘발유였다면', until.gasoline, until.gasoline / most, const Color(0xFF46554F)),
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
      label: '${costs.month.month}월 날짜',
      value: '$day일까지 ${won(costs.until(day).cost)}',
      increasedValue: '${math.min(day + 1, costs.days)}일',
      decreasedValue: '${math.max(day - 1, 1)}일',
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
                Positioned(left: 0, bottom: 0, child: Text('1일', style: sub)),
                Positioned(right: 0, bottom: 0, child: Text(costs.isNow ? '오늘' : '${costs.days}일', style: sub)),
                if (day > costs.days * .12 && day < costs.days * .88)
                  Positioned(
                    left: at(day) - 30,
                    width: 60,
                    bottom: 0,
                    child: Text('$day일', textAlign: TextAlign.center, style: Type.small.copyWith(fontWeight: FontWeight.w800)),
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
            Text(soh == null ? '배터리 상태를 아직 재지 못했습니다' : '새 차 때보다 ${oneDecimal(math.max(0, 100 - soh))}% 줄었습니다', style: Type.title.copyWith(fontSize: 21)),
            Text(
                health.percentile == null
                    ? (km == null ? '몇 번 충전하면 값이 나옵니다' : '${thousands(km)} km를 달렸습니다')
                    : '비슷한 차 100대 중 ${math.max(1, 100 - health.percentile!.round())}번째로 좋습니다',
                style: sub),
            const SizedBox(height: 10),
            if (health.trend.length > 1)
              SizedBox(height: 62, child: Semantics(label: '배터리 용량 추이', child: CustomPaint(painter: _TrendPainter(health.trend)))),
            const SizedBox(height: 10),
            Divider(color: context.garage.line),
            const SizedBox(height: 8),
            Row(spacing: 10, children: [
              if (level != null && level > 0 && range != null) fact('가득 채우면', '${(range * 100 / level).round()} km'),
              if (km != null) fact('달린 거리', '${thousands(km)} km', flex: 5),
              if (costs.fastShare case final share?) fact('이달 급속 비율', '${(share * 100).round()}%'),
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

  @override
  Widget build(BuildContext context) {
    final sub = Type.small.copyWith(color: context.garage.sub);
    final time = plan.time, basis = plan.basis;
    final minutes = time?.inMinutes ?? 0;
    final title = plan.level == null
        ? '배터리 잔량을 기다리는 중'
        : plan.reached
            ? '이미 ${plan.target}%를 채웠습니다'
            : time == null
                ? (charging ? '${plan.target}%까지 채우는 중' : '${plan.target}%까지 ${plan.target - plan.level!}% 남았습니다')
                : '${plan.target}%까지 약 ${minutes >= 60 ? '${minutes ~/ 60}시간 ' : ''}${minutes % 60}분';
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(title, style: Type.title.copyWith(fontSize: 21)),
      Prose(
          basis == null || plan.unitPrice == null
              ? '한 번 충전하고 나면 그 단가로 금액을 미리 계산합니다'
              : '${bay != null && plan.cost != null && !plan.reached ? '약 ${won(plan.cost!)}. ' : ''}${plan.here ? '이곳' : '최근'} 단가 ${thousands(plan.unitPrice!)}원${time == null ? '' : '과 지난번 속도'}로 어림한 값입니다',
          style: sub),
      if (bay case final bay?)
        InfoRow(
          divider: false,
          title: bay.over(now!) ? '충전 구역에서 차를 옮기세요' : '${bay.deadline(now!)}까지 옮기세요',
          detail: '${bay.kindName} 충전 구역은 ${bay.limitHours}시간까지입니다',
          trailing: Text('자세히', style: sub),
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
      BigButton.quiet(context, '차가 ${plan.target}%에서 멈추게 하기', onPressed: onSend),
      const SizedBox(height: 8),
      Text(plan.target == 100 ? '100%는 먼 길을 가기 전날에만 권합니다' : '매일 타는 차에는 80%가 알맞습니다', style: sub, textAlign: TextAlign.center),
    ]);
  }
}
