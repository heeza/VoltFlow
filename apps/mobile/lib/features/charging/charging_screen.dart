import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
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
          ref.invalidate(subscriptionProvider);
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
    void show(Month m) => ref.read(shownMonthProvider.notifier).show(m);
    return Row(children: [
      Text(month.year == now.year ? sentence(monthName(month)) : sentence(monthAndYear(month)), style: Type.title),
      const SizedBox(width: 6),
      IconButton(tooltip: tr.previousMonth, onPressed: () => show(month.previous), icon: const VfIconView(VfIcon.back, size: 22)),
      if (month != now) IconButton(tooltip: tr.nextMonth, onPressed: () => show(month.next), icon: const VfIconView(VfIcon.next, size: 22)),
      const Spacer(),
      if (data != null && data.totals.sessions > 0)
        IconButton(
          tooltip: tr.shareMonth,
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
        _inset(Text(tr.chargesEmpty, style: Type.section)),
        const SizedBox(height: 6),
        _inset(Prose(tr.chargesEmptyBody, style: sub)),
      ];
    }
    final night = _nightBand(ref);
    return [
      const SizedBox(height: 10),
      _inset(FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Text.rich(TextSpan(children: [
          // The sign stands before or after the number, whatever the language wants.
          for (final (i, part) in amountParts(won(t.costKrw)).indexed)
            TextSpan(text: i == 0 || part.number ? part.text : ' ${part.text.trim()}', style: part.number ? Type.won : Type.won.copyWith(fontSize: 32, letterSpacing: -4)),
        ])),
      )),
      const SizedBox(height: 8),
      _inset(Text(tr.chargesSummary(n: t.sessions, energy: oneDecimal(t.energyKwh)), style: sub)),
      if (t.unsettled > 0) _inset(Text(tr.chargesUnsettled(n: t.unsettled), style: sub)),
      if (t.savingsKrw > 0) ...[const SizedBox(height: 18), _versusGasoline(context, t)],
      const SizedBox(height: 28),
      _inset(Text(tr.chargeTimes, style: Type.section)),
      const SizedBox(height: 8),
      _inset(_axis(context, night)),
      for (final charge in data.items) _inset(_ChargeRow(charge, night: night)),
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
      bar(t.costKrw / t.gasolineKrw, Garage.green, Colors.white, tr.electricity, won(t.costKrw)),
      const SizedBox(height: 8),
      bar(1, g.isDark ? const Color(0xFF3A4A44) : const Color(0xFFCFD8D4), g.ink, tr.ifGasoline, won(t.gasolineKrw)),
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
        Text(tr.noon, style: style),
        Text(tr.cheapHours(from: night.start, to: night.end), style: style.copyWith(color: context.garage.isDark ? const Color(0xFFB4B8F5) : Garage.night, fontWeight: FontWeight.w700)),
        Text(tr.noon, style: style),
      ]);
    }
    return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
      Text(tr.noon, style: style), Text(tr.midnight, style: style), Text(tr.noon, style: style),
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
                TextSpan(text: '  ${monthDay(charge.startedAt)}', style: small),
              ])),
            ),
            const SizedBox(width: 8),
            Text(charge.costKrw == null ? tr.settling : won(charge.costKrw!), style: Type.strong),
          ]),
          if (charge.needsReview) Text(tr.checkPrice, style: small.copyWith(color: g.danger)),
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
