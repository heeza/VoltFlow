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
import '../../widgets/car_lane.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../location/location_screen.dart';
import '../push/push_platform.dart';
import '../push/push_row.dart';
import 'insurance_sheets.dart';

void openInsurance(BuildContext context) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const InsuranceScreen()));

String _phaseTitle(InsurancePlan plan) => switch (plan.phase) {
      InsurancePhase.collect => tr.insCollect,
      InsurancePhase.check => tr.insCheck,
      InsurancePhase.lowScore => tr.insLow,
      InsurancePhase.apply => plan.midTerm ? tr.insApply : tr.insRenew,
      InsurancePhase.rest => tr.insRest,
    };

/// The way in from the alerts, with what to do now.
class InsuranceRow extends ConsumerWidget {
  const InsuranceRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final plan = ref.watch(insuranceProvider).value?.plan;
    return InfoRow(
      title: tr.insurance,
      detail: plan == null ? tr.insuranceWhat : _phaseTitle(plan),
      trailing: const VfIconView(VfIcon.next, size: 20),
      onTap: () => openInsurance(context),
    );
  }
}

/// The safe-driving discount: how far the owner is, what it can save, and when to ask for it.
class InsuranceScreen extends ConsumerWidget {
  const InsuranceScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final insurance = ref.watch(insuranceProvider);
    return Scaffold(
      appBar: AppBar(title: Text(tr.insurance)),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          color: Garage.green,
          onRefresh: () async {
            try {
              ref.invalidate(insuranceProvider);
              await ref.read(insuranceProvider.future);
            } on Exception {
              // The screen shows the failure itself.
            }
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.only(top: 12, bottom: 32),
            children: switch (insurance.value) {
              final data? when data.plan != null => _content(context, ref, data, data.plan!),
              final data? => _start(context, data),
              _ => [_inset(Loaded(insurance, onRetry: () => ref.invalidate(insuranceProvider), builder: (_) => const SizedBox()))],
            },
          ),
        ),
      ),
    );
  }

  static Widget _inset(Widget child) => Padding(padding: const EdgeInsets.symmetric(horizontal: 24), child: child);

  static void _edit(BuildContext context, Insurance data) =>
      showGarageSheet<void>(context, (_) => PolicySheet(today: data.today, plan: data.plan));

  static List<Widget> _start(BuildContext context, Insurance data) => [
        _inset(Prose(tr.insAsk, style: Type.title)),
        const SizedBox(height: 10),
        _inset(Prose(tr.insWhy, style: Type.body.copyWith(color: context.garage.sub))),
        const SizedBox(height: 20),
        _inset(BigButton(tr.insStart, onPressed: () => _edit(context, data))),
      ];

  static String _phaseBody(Insurance data, InsurancePlan plan) {
    final app = navName(plan.navApp);
    return switch (plan.phase) {
      InsurancePhase.collect => tr.insCollectWhy(app: app, km: thousands(data.targetKm - plan.km)),
      InsurancePhase.check => tr.insCheckWhy(app: app),
      InsurancePhase.lowScore => tr.insLowWhy(n: plan.minScore),
      InsurancePhase.apply => plan.midTerm ? tr.insApplyWhy(n: plan.daysLeft) : tr.insRenewWhy(n: plan.daysLeft),
      InsurancePhase.rest => tr.insRestWhy(date: fullDate(plan.restUntil!)),
    };
  }

  static Future<void> _change(BuildContext context, WidgetRef ref, Future<void> Function(ApiClient api, String path) send) async {
    try {
      await send(ref.read(apiProvider), '/vehicles/${ref.read(vehicleProvider)!.id}/insurance');
    } on ApiError catch (error) {
      if (context.mounted) showMessage(context, messageFor(error));
    }
    ref.invalidate(insuranceProvider);
  }

  Future<void> _applied(BuildContext context, WidgetRef ref) async {
    if (!await confirm(context, title: tr.insAppliedAsk, body: tr.insAppliedWhy, action: tr.insApplied)) return;
    if (context.mounted) await _change(context, ref, (api, path) => api.post('$path/applied'));
  }

  List<Widget> _content(BuildContext context, WidgetRef ref, Insurance data, InsurancePlan plan) {
    final sub = Type.body.copyWith(color: context.garage.sub);
    final resting = plan.phase == InsurancePhase.rest;
    final nextPolicy = resting || !plan.midTerm;
    final located = ref.watch(locationConsentProvider).value?.agreed ?? true;
    final saving = plan.maxSavingKrw, checked = plan.checked;
    void enter() => showGarageSheet<void>(context, (_) => ScoreSheet(plan));

    return [
      _inset(Prose(_phaseTitle(plan), style: Type.title)),
      const SizedBox(height: 8),
      _inset(Prose(_phaseBody(data, plan), style: sub)),
      if (!resting) ...[
        const SizedBox(height: 20),
        CarLane((plan.km / data.targetKm).clamp(0.0, 1.0), ended: plan.km >= data.targetKm, towards: true),
        const SizedBox(height: 8),
        _inset(Text(tr.insProgress(of: thousands(data.targetKm), km: thousands(plan.km)), style: Type.strong)),
        if (checked != null)
          _inset(Padding(
            padding: const EdgeInsets.only(top: 3),
            child: Prose(tr.insLastLook(date: monthDay(checked.at), score: checked.score, km: thousands(checked.km)),
                style: Type.small.copyWith(color: context.garage.sub)),
          )),
      ],
      const SizedBox(height: 24),
      if (saving == null)
        _inset(InfoRow(
          title: nextPolicy ? tr.insSavingNext : tr.insSaving,
          detail: tr.insSavingAsk,
          trailing: const VfIconView(VfIcon.next, size: 20),
          onTap: () => _edit(context, data),
        ))
      else
        _inset(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Prose(nextPolicy ? tr.insSavingNext : tr.insSaving, style: sub),
          FittedBox(fit: BoxFit.scaleDown, child: Text(tr.insUpTo(amount: won(saving)), style: Type.headline)),
        ])),
      const SizedBox(height: 20),
      if (!resting)
        _inset(switch (plan.phase) {
          InsurancePhase.apply => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              BigButton(tr.insApplied, onPressed: () => _applied(context, ref)),
              const SizedBox(height: 10),
              BigButton.quiet(context, tr.insEnter, onPressed: enter),
            ]),
          InsurancePhase.collect => BigButton.quiet(context, tr.insEnter, onPressed: enter),
          _ => BigButton(tr.insEnter, onPressed: enter),
        }),
      const SizedBox(height: 24),
      if (!resting) ...[
        _inset(InfoRow(
          title: tr.insGuide,
          detail: tr.insGuideWhat(app: navName(plan.navApp)),
          trailing: Semantics(
            label: tr.insGuide,
            child: Switch(
              value: plan.guide,
              onChanged: (on) => _change(context, ref, (api, path) => api.put(path, {...plan.toJson(), 'guide': on})),
            ),
          ),
        )),
        if (plan.guide) ...[
          if (!located)
            _inset(InfoRow(
              title: tr.carLocation,
              detail: tr.insNeedsLocation,
              trailing: const VfIconView(VfIcon.next, size: 20),
              onTap: () => openLocation(context),
            )),
          _inset(const PushRow()),
          if (ref.watch(opensAloneProvider).value == false)
            _inset(InfoRow(
              title: tr.insAuto,
              detail: tr.insAutoWhat,
              trailing: TextButton(
                onPressed: ref.read(pushPlatformProvider).askOpenAlone,
                child: Text(tr.turnOn, style: Type.strong.copyWith(color: context.garage.ink)),
              ),
            )),
        ],
      ],
      _inset(InfoRow(
        title: tr.insEnds,
        detail: [navName(plan.navApp), insurerName(plan.insurer), if (plan.premiumKrw case final premium?) won(premium)].join(' · '),
        value: fullDate(plan.renewsOn),
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () => _edit(context, data),
      )),
      const SizedBox(height: 20),
      _inset(Prose(tr.insNote(date: fullDate(data.ratesAsOf)), style: Type.small.copyWith(color: context.garage.sub))),
    ];
  }
}
