import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import 'deadline_lane.dart';
import 'fault_sheets.dart';

void openWarranty(BuildContext context) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const WarrantyScreen()));

String coverageName(Coverage coverage) => switch (coverage.kind) {
      'EXCHANGE' => tr.coverExchange,
      'BASIC' => tr.coverBasic,
      _ => tr.coverBattery,
    };

/// The way in from the alerts, with the nearest deadline or the next thing to do.
class WarrantyRow extends ConsumerWidget {
  const WarrantyRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final warranty = ref.watch(warrantyProvider).value;
    final fault = warranty?.pressing;
    final next = warranty?.coverages.where((c) => !c.ended).firstOrNull;
    return InfoRow(
      divider: false,
      title: tr.warranty,
      detail: switch ((fault, next)) {
        (final fault?, _) => stepTitle(fault),
        (_, final next?) => '${coverageName(next)}: ${daysLeft(next, warranty!.today)}',
        _ => tr.warrantyWhat,
      },
      trailing: const VfIconView(VfIcon.next, size: 20),
      onTap: () => openWarranty(context),
    );
  }
}

String daysLeft(Coverage coverage, DateTime today) => switch (coverage.daysLeft(today)) {
      0 => tr.coverLastDay,
      final days => tr.timeLeft(span: tr.days(n: days)),
    };

/// Until when the car is repaired for free or can be exchanged, and the record that is needed to ask for it.
class WarrantyScreen extends ConsumerWidget {
  const WarrantyScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final warranty = ref.watch(warrantyProvider);
    return Scaffold(
      appBar: AppBar(title: Text(tr.warranty)),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          color: Garage.green,
          onRefresh: () async {
            try {
              ref.invalidate(warrantyProvider);
              await ref.read(warrantyProvider.future);
            } on Exception {
              // The screen shows the failure itself.
            }
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              if (warranty.value case final w?)
                ..._content(context, ref, w)
              else
                _inset(Loaded(warranty, onRetry: () => ref.invalidate(warrantyProvider), builder: (_) => const SizedBox())),
            ],
          ),
        ),
      ),
    );
  }

  static Widget _inset(Widget child) => Padding(padding: const EdgeInsets.symmetric(horizontal: 24), child: child);

  Future<void> _pickDelivery(BuildContext context, WidgetRef ref, Warranty w) async {
    final day = await pickDay(context, first: DateTime.utc(2017), last: w.today, initial: w.deliveredOn ?? w.today, help: tr.deliveryDay);
    if (day == null || !context.mounted) return;
    try {
      await ref.read(apiProvider).put('/vehicles/${ref.read(vehicleProvider)!.id}/warranty', {'deliveredOn': dayParam(day)});
      ref.invalidate(warrantyProvider);
    } on ApiError catch (error) {
      if (context.mounted) showMessage(context, messageFor(error));
    }
  }

  List<Widget> _content(BuildContext context, WidgetRef ref, Warranty w) {
    final sub = Type.body.copyWith(color: context.garage.sub);
    final known = w.deliveredOn != null;
    final open = [for (final f in w.faults) if (!f.closed) f], solved = [for (final f in w.faults) if (f.closed) f];
    void write([CarSign? sign]) => showGarageSheet<void>(context, (_) => FaultFormSheet(today: w.today, sign: sign));
    void show(Fault fault) => showGarageSheet<void>(context, (_) => FaultSheet(fault.id));

    return [
      if (!known)
        _inset(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const SizedBox(height: 12),
          Prose(tr.deliveryAsk, style: Type.title),
          const SizedBox(height: 10),
          Prose(tr.deliveryWhy, style: sub),
          const SizedBox(height: 20),
          BigButton(tr.deliveryPick, onPressed: () => _pickDelivery(context, ref, w)),
        ]))
      else ...[
        const SizedBox(height: 8),
        for (final coverage in w.coverages) DeadlineLane(coverage, warranty: w),
        _inset(InfoRow(
          title: tr.deliveryDay,
          detail: _driven(w),
          value: fullDate(w.deliveredOn!),
          onTap: () => _pickDelivery(context, ref, w),
        )),
      ],
      const SizedBox(height: 28),
      _inset(Text(tr.faults, style: Type.section)),
      const SizedBox(height: 4),
      if (w.faults.isEmpty) _inset(Padding(padding: const EdgeInsets.only(bottom: 14), child: Prose(tr.faultsEmpty, style: sub))),
      for (final fault in [...open, ...solved])
        _inset(InfoRow(
          divider: fault.id != (open.firstOrNull ?? solved.first).id,
          title: fault.title,
          detail: stepTitle(fault),
          trailing: const VfIconView(VfIcon.next, size: 20),
          onTap: () => show(fault),
        )),
      const SizedBox(height: 10),
      _inset(known ? BigButton(tr.faultAdd, onPressed: write) : BigButton.quiet(context, tr.faultAdd, onPressed: write)),
      const SizedBox(height: 32),
      _inset(Text(tr.signs, style: Type.section)),
      const SizedBox(height: 4),
      _inset(Prose(w.signs.isEmpty ? tr.signsEmpty : tr.signsWhat, style: sub)),
      const SizedBox(height: 8),
      for (final sign in w.signs)
        if (w.faults.where((f) => f.alertCode == sign.code && !f.closed).firstOrNull case final fault)
          _inset(InfoRow(
            title: sign.title,
            detail: tr.signSeen(n: sign.times, day: monthDay(sign.lastAt)),
            trailing: fault == null
                ? const VfIconView(VfIcon.next, size: 20)
                : Semantics(label: tr.signKept, child: const VfIconView(VfIcon.check, size: 20, color: Garage.green)),
            onTap: () => fault == null ? write(sign) : show(fault),
          )),
      const SizedBox(height: 24),
      _inset(Prose(
        [tr.warrantyNote, if (w.coverages.any((c) => c.limitKmAtLeast)) tr.batteryNote].join('\n\n'),
        style: Type.small.copyWith(color: context.garage.sub),
      )),
    ];
  }

  static String? _driven(Warranty w) => switch ((w.odometerKm, w.kmPerDay)) {
        (final km?, final pace?) => tr.drivenPace(km: thousands(km), pace: thousands(pace)),
        (final km?, _) => tr.driven(km: thousands(km)),
        _ => null,
      };
}
