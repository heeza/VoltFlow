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
import '../../widgets/bay.dart';
import '../../widgets/common.dart';
import '../car/commands.dart';
import '../insurance/insurance_screen.dart';
import '../push/push_row.dart';
import '../warranty/warranty_screen.dart';
import 'automation_sheets.dart';

String alertTitle(AlertItem alert) => switch (alert.type) {
      'PHANTOM_DRAIN' => tr.alertDrain,
      'UNPLUGGED_REMINDER' => tr.alertUnplugged,
      _ => alert.title,
    };

class AlertsScreen extends ConsumerStatefulWidget {
  const AlertsScreen({super.key});
  @override
  ConsumerState<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends ConsumerState<AlertsScreen> {
  /// Seen means read. The list itself keeps its unread marks until the next visit.
  Future<void> _markRead() async {
    try {
      await ref.read(apiProvider).post('/vehicles/${ref.read(vehicleProvider)!.id}/alerts/read', body: {'all': true});
      ref.invalidate(unreadCountProvider);
    } on ApiError {
      // The badge stays, and the next visit tries again.
    }
  }

  Future<void> _toggle(AutomationRule rule, bool on) async {
    try {
      await ref.read(apiProvider).patch('/vehicles/${ref.read(vehicleProvider)!.id}/automations/${rule.id}', {'is_enabled': on});
      ref.invalidate(automationsProvider);
    } on ApiError catch (error) {
      if (mounted) showMessage(context, messageFor(error));
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(alertsProvider, (before, next) {
      final fresh = next.value;
      if (fresh != null && !identical(before?.value, fresh) && fresh.items.any((a) => !a.isRead)) _markRead();
    });
    final alerts = ref.watch(alertsProvider);
    final rules = ref.watch(automationsProvider);
    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        color: Garage.green,
        onRefresh: () async {
          ref.invalidate(automationsProvider);
          ref.invalidate(unreadCountProvider);
          try {
            ref.invalidate(alertsProvider);
            await ref.read(alertsProvider.future);
          } on Exception {
            // The screen shows the failure itself.
          }
        },
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.only(top: 22, bottom: 32), children: [
          Padding(padding: EdgeInsets.symmetric(horizontal: 24), child: Text(tr.tabAlerts, style: Type.title)),
          _inset(const PushRow()),
          _inset(const WarrantyRow()),
          _inset(const InsuranceRow()),
          _inset(Loaded(alerts, onRetry: () => ref.invalidate(alertsProvider), builder: (_) => const SizedBox())),
          if (alerts.value case final page?) ..._alerts(page.items),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 28, 12, 4),
            child: Row(children: [
              Expanded(child: Text(tr.automations, style: Type.section)),
              TextButton(
                onPressed: () => showGarageSheet<void>(context, (_) => const NewAutomationSheet()),
                child: Text(tr.addMore, style: Type.strong.copyWith(color: context.garage.ink)),
              ),
            ]),
          ),
          _inset(Loaded(rules, onRetry: () => ref.invalidate(automationsProvider), builder: (list) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (list.isEmpty) Prose(tr.automationsEmpty, style: Type.body.copyWith(color: context.garage.sub)),
                for (final rule in list)
                  InfoRow(
                    title: rule.name,
                    detail: describeTrigger(rule, ref.watch(placesProvider).value ?? const []),
                    trailing: Semantics(label: rule.name, child: Switch(value: rule.enabled, onChanged: (on) => _toggle(rule, on))),
                    onTap: () => showGarageSheet<void>(context, (_) => AutomationSheet(rule)),
                  ),
              ]))),
        ]),
      ),
    );
  }

  Widget _inset(Widget child) => Padding(padding: const EdgeInsets.symmetric(horizontal: 24), child: child);

  List<Widget> _alerts(List<AlertItem> items) {
    final now = ref.watch(clockProvider)();
    if (items.isEmpty) {
      return [_inset(Padding(padding: const EdgeInsets.only(top: 14), child: Prose(tr.alertsEmpty, style: Type.body.copyWith(color: context.garage.sub))))];
    }
    final first = items.first;
    final urgent = first.severity != 'INFO' && now.difference(first.createdAt).inHours < 24 ? first : null;
    return [
      if (urgent != null) _Urgent(urgent),
      const SizedBox(height: 8),
      for (final alert in items)
        if (alert.id != urgent?.id)
          _inset(InfoRow(
            title: alertTitle(alert),
            detail: '${sentence(dayAndClock(alert.createdAt, now))}\n${alert.guide ?? alert.body}',
            onTap: switch (alert.type) {
              'WARRANTY_GUARD' => () => openWarranty(context),
              'INSURANCE_GUARD' => () => openInsurance(context),
              _ => null,
            },
            divider: alert.id != items.firstWhere((a) => a.id != urgent?.id).id,
            trailing: alert.isRead ? null : Semantics(label: tr.newAlert, child: Container(width: 9, height: 9, decoration: const BoxDecoration(color: Color(0xFFD43D2A), shape: BoxShape.circle))),
          )),
    ];
  }
}

class _Urgent extends ConsumerWidget {
  const _Urgent(this.alert);
  final AlertItem alert;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage;
    final sentry = ref.watch(vehicleStateProvider.select((s) => s.value?.sentryMode ?? false));
    final busy = ref.watch(commandProvider);
    return Padding(
      padding: const EdgeInsets.only(top: 20),
      child: ColoredBox(
        color: g.panel,
        child: IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const HazardStripe(),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 24, 20),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(alertTitle(alert), style: Type.title.copyWith(fontSize: 23)),
                  const SizedBox(height: 8),
                  Prose(alert.body, style: Type.body.copyWith(color: g.sub)),
                  if (alert.guide != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(alert.guide!, style: Type.body)),
                  if (alert.type == 'PHANTOM_DRAIN' && sentry) ...[
                    const SizedBox(height: 16),
                    BigButton(tr.sentryOff, busy: busy?.name == 'sentry_off', onPressed: () => runCommand(context, 'sentry_off', action: tr.sentryOff, done: tr.sentryOffDone)),
                  ],
                  if (alert.type == 'WARRANTY_GUARD') ...[
                    const SizedBox(height: 16),
                    BigButton(tr.warrantyOpen, onPressed: () => openWarranty(context)),
                  ],
                ]),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}
