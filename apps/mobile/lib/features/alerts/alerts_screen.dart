import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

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
import '../push/push_row.dart';
import 'automation_sheets.dart';

const _plainTitles = {
  'PHANTOM_DRAIN': '주차 중에 배터리가 빨리 줄었습니다',
  'UNPLUGGED_REMINDER': '충전기가 꽂혀 있지 않습니다',
};

String alertTitle(AlertItem alert) => _plainTitles[alert.type] ?? alert.title;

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
          const Padding(padding: EdgeInsets.symmetric(horizontal: 24), child: Text('알림', style: Type.title)),
          _inset(const PushRow()),
          _inset(Loaded(alerts, onRetry: () => ref.invalidate(alertsProvider), builder: (_) => const SizedBox())),
          if (alerts.value case final page?) ..._alerts(page.items),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 28, 12, 4),
            child: Row(children: [
              const Expanded(child: Text('알아서 해 주는 일', style: Type.section)),
              TextButton(
                onPressed: () => showGarageSheet<void>(context, (_) => const NewAutomationSheet()),
                child: Text('추가하기', style: Type.strong.copyWith(color: context.garage.ink)),
              ),
            ]),
          ),
          _inset(Loaded(rules, onRetry: () => ref.invalidate(automationsProvider), builder: (list) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (list.isEmpty) Prose('정한 시간이나 장소에 맞춰 차가 할 일을 정해 두세요.', style: Type.body.copyWith(color: context.garage.sub)),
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
      return [_inset(Padding(padding: const EdgeInsets.only(top: 14), child: Prose('아직 알릴 일이 없습니다. 차에 문제가 생기면 여기에 나타납니다.', style: Type.body.copyWith(color: context.garage.sub))))];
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
            detail: '${dayAndClock(alert.createdAt, now)}\n${alert.guide ?? alert.body}',
            divider: alert.id != items.firstWhere((a) => a.id != urgent?.id).id,
            trailing: alert.isRead ? null : Semantics(label: '새 알림', child: Container(width: 9, height: 9, decoration: const BoxDecoration(color: Color(0xFFD43D2A), shape: BoxShape.circle))),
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
                    BigButton('감시 모드 끄기', busy: busy?.name == 'sentry_off', onPressed: () => runCommand(context, 'sentry_off', action: '감시 모드 끄기', done: '감시 모드를 껐습니다.')),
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
