import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../pro/pro_screen.dart';
import 'charge_sheet.dart';
import 'receipt_sheet.dart';

class ChargingScreen extends ConsumerWidget {
  const ChargingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final view = ref.watch(chargesProvider);
    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        color: Garage.green,
        onRefresh: () async {
          ref.invalidate(planProvider);
          try {
            ref.invalidate(chargesProvider);
          await ref.read(chargesProvider.future);
          } on Exception {
            // The screen shows the failure itself.
          }
        },
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(0, 14, 0, 32), children: [
          _inset(_header(context, ref, view.value)),
          if (view.value case final data?)
            ..._content(context, ref, data)
          else
            _inset(Loaded(view, onRetry: () => ref.invalidate(chargesProvider), builder: (_) => const SizedBox())),
        ]),
      ),
    );
  }

  Widget _inset(Widget child) => Padding(padding: const EdgeInsets.symmetric(horizontal: 24), child: child);

  Widget _header(BuildContext context, WidgetRef ref, ChargesView? data) {
    final month = ref.watch(shownMonthProvider);
    final now = Month.of(ref.watch(clockProvider)());
    if (data?.limitedToDays case final days?) {
      return ConstrainedBox(constraints: const BoxConstraints(minHeight: 48), child: Align(alignment: Alignment.centerLeft, child: Text('최근 $days일', style: Type.title)));
    }
    void show(Month m) => ref.read(shownMonthProvider.notifier).show(m);
    return Row(children: [
      Text(month.year == now.year ? '${month.month}월' : '${month.year}년 ${month.month}월', style: Type.title),
      const SizedBox(width: 6),
      IconButton(tooltip: '이전 달', onPressed: () => show(month.previous), icon: const VfIconView(VfIcon.back, size: 22)),
      if (month != now) IconButton(tooltip: '다음 달', onPressed: () => show(month.next), icon: const VfIconView(VfIcon.next, size: 22)),
      const Spacer(),
      if (data != null && data.totals.sessions > 0)
        IconButton(
          tooltip: '정산 공유하기',
          onPressed: () => showGarageSheet<void>(context, (_) => ReceiptSheet(month: month, totals: data.totals)),
          icon: const VfIconView(VfIcon.share),
        ),
    ]);
  }

  List<Widget> _content(BuildContext context, WidgetRef ref, ChargesView data) {
    final g = context.garage;
    final sub = Type.body.copyWith(color: g.sub);
    final t = data.totals;
    if (t.sessions == 0) {
      return [
        const SizedBox(height: 24),
        _inset(const Text('충전 기록이 없습니다', style: Type.section)),
        const SizedBox(height: 6),
        _inset(Prose('충전을 마치면 요금이 자동으로 계산되어 여기에 나타납니다.', style: sub)),
        if (data.limitedToDays != null) ...[const SizedBox(height: 6), _inset(Prose(planMessage('chargeHistoryDays'), style: sub)), _inset(const ProLink())],
      ];
    }
    final night = _nightBand(ref);
    return [
      const SizedBox(height: 10),
      _inset(FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Text.rich(TextSpan(children: [
          TextSpan(text: thousands(t.costKrw), style: Type.won),
          TextSpan(text: ' 원', style: Type.won.copyWith(fontSize: 32, letterSpacing: -4)),
        ])),
      )),
      const SizedBox(height: 8),
      _inset(Text('${t.sessions}번 충전해 ${oneDecimal(t.energyKwh)} kWh를 채웠습니다', style: sub)),
      if (t.unsettled > 0) _inset(Text('${t.unsettled}번은 아직 요금을 계산하고 있습니다', style: sub)),
      if (t.savingsKrw > 0) ...[const SizedBox(height: 18), _versusGasoline(context, t)],
      const SizedBox(height: 28),
      _inset(const Text('충전한 시간', style: Type.section)),
      const SizedBox(height: 8),
      _inset(_axis(context, night)),
      for (final charge in data.items) _inset(_ChargeRow(charge, night: night)),
      if (data.limitedToDays != null) ...[const SizedBox(height: 20), _inset(Prose('${planMessage('chargeHistoryDays')} 한 달 정산은 Pro 요금제에서 볼 수 있습니다.', style: sub)), _inset(const ProLink())],
    ];
  }

  /// Bars to the same scale, starting at the edge of the screen.
  Widget _versusGasoline(BuildContext context, ChargeTotals t) {
    final g = context.garage;
    Widget bar(double share, Color color, Color text, String label, String value) => LayoutBuilder(builder: (context, box) {
          final width = 24 + (box.maxWidth - 48) * share;
          final content = '$label $value';
          final style = Type.body.copyWith(fontSize: 14, fontWeight: FontWeight.w700);
          final needed = (TextPainter(text: TextSpan(text: content, style: style.copyWith(fontFamily: 'Wanted Sans')), textDirection: TextDirection.ltr, textScaler: MediaQuery.textScalerOf(context))..layout()).width + 40;
          final fits = needed <= width;
          return ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 36),
            child: Row(children: [
              Container(
                width: width,
                constraints: const BoxConstraints(minHeight: 36),
                alignment: Alignment.centerLeft,
                padding: const EdgeInsets.only(left: 24, right: 12),
                decoration: BoxDecoration(color: color, borderRadius: const BorderRadius.horizontal(right: Radius.circular(6))),
                child: fits ? Text(content, style: style.copyWith(color: text)) : null,
              ),
              if (!fits) Flexible(child: Padding(padding: const EdgeInsets.only(left: 10), child: Text(content, style: style))),
            ]),
          );
        });
    return Column(children: [
      bar(t.costKrw / t.gasolineKrw, Garage.green, Colors.white, '전기', won(t.costKrw)),
      const SizedBox(height: 8),
      bar(1, g.isDark ? const Color(0xFF3A4A44) : const Color(0xFFCFD8D4), g.ink, '휘발유였다면', won(t.gasolineKrw)),
    ]);
  }

  /// Cheap night hours, only when some provider really has a night tariff this season.
  ({int start, int end})? _nightBand(WidgetRef ref) {
    final month = ref.watch(shownMonthProvider).month;
    final season = switch (month) { >= 6 && <= 8 => 'SUMMER', >= 10 || <= 2 => 'WINTER', _ => 'SPRING_AUTUMN' };
    for (final provider in ref.watch(chargingProvidersProvider).value ?? const <ChargingProvider>[]) {
      final light = provider.tariffs.where((t) => t.band == 'LIGHT' && (t.season == season || t.season == 'ALL')).toList();
      if (light.isEmpty) continue;
      // A band over midnight may be stored as two rows.
      final evening = light.where((t) => t.startHour >= 12).firstOrNull ?? light.first;
      final morning = light.where((t) => t.endHour <= 12).firstOrNull ?? light.first;
      return (start: evening.startHour, end: morning.endHour);
    }
    return null;
  }

  Widget _axis(BuildContext context, ({int start, int end})? night) {
    final style = Type.small.copyWith(fontSize: 12, color: context.garage.sub);
    if (night != null) {
      return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Text('낮 12시', style: style),
        Text('전기가 싼 ${night.start}시~${night.end}시', style: style.copyWith(color: context.garage.isDark ? const Color(0xFFB4B8F5) : Garage.night, fontWeight: FontWeight.w700)),
        Text('낮 12시', style: style),
      ]);
    }
    return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
      Text('낮 12시', style: style), Text('밤 12시', style: style), Text('낮 12시', style: style),
    ]);
  }
}

class _ChargeRow extends StatelessWidget {
  const _ChargeRow(this.charge, {required this.night});
  final Charge charge;
  final ({int start, int end})? night;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    final started = kst(charge.startedAt);
    final small = Type.small.copyWith(color: g.sub);
    return InkWell(
      onTap: () => showGarageSheet<void>(context, (_) => ChargeSheet(charge)),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
            Expanded(
              child: Text.rich(TextSpan(children: [
                TextSpan(text: charge.place, style: Type.strong),
                TextSpan(text: '  ${started.month}월 ${started.day}일', style: small),
              ])),
            ),
            const SizedBox(width: 8),
            Text(charge.costKrw == null ? '계산 중' : won(charge.costKrw!), style: Type.strong),
          ]),
          if (charge.needsReview) Text('요금을 확인해 주세요', style: small.copyWith(color: g.danger)),
          const SizedBox(height: 7),
          CustomPaint(size: const Size.fromHeight(20), painter: DayTrackPainter(charge, night, g)),
        ]),
      ),
    );
  }
}

/// One session on a line from noon to the next noon, so a night charge stays in one piece.
class DayTrackPainter extends CustomPainter {
  DayTrackPainter(this.charge, this.night, this.g);
  final Charge charge;
  final ({int start, int end})? night;
  final Garage g;

  static double position(DateTime time) {
    final t = kst(time);
    return ((t.hour + t.minute / 60 + 12) % 24) / 24;
  }

  static double _hour(int hour) => ((hour + 12) % 24) / 24;

  @override
  void paint(Canvas canvas, Size size) {
    final track = RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(5));
    canvas.save();
    canvas.clipRRect(track);
    canvas.drawRRect(track, Paint()..color = g.track);
    if (night case final n?) {
      canvas.drawRect(Rect.fromLTRB(_hour(n.start) * size.width, 0, _hour(n.end) * size.width, size.height),
          Paint()..color = g.isDark ? const Color(0xFF2D3054) : const Color(0xFFD2D6F2));
    }
    canvas.restore();
    final start = position(charge.startedAt);
    final hours = (charge.endedAt ?? charge.startedAt).difference(charge.startedAt).inMinutes / 60;
    final width = (hours / 24 * size.width).clamp(8.0, size.width);
    final left = (start * size.width).clamp(0.0, size.width - 8);
    final middle = (start + hours / 48) % 1;
    final cheap = night != null && middle >= _hour(night!.start) && middle <= _hour(night!.end);
    final color = cheap ? (g.isDark ? const Color(0xFF8A90F0) : Garage.night) : (night == null ? Garage.green : g.sub);
    canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTRB(left, 0, (left + width).clamp(0.0, size.width), size.height), const Radius.circular(5)),
        Paint()..color = color);
  }

  @override
  bool shouldRepaint(DayTrackPainter old) => old.charge != charge || old.night != night || old.g != g;
}
