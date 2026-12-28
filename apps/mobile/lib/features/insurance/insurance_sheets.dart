import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../warranty/fault_sheets.dart' show pickDay;

String navName(NavApp app) => app == NavApp.tmap ? tr.navTmap : tr.navNaver;

String insurerName(String? insurer) => switch (insurer) {
      'SAMSUNG' => tr.insurerSamsung,
      'HYUNDAI' => tr.insurerHyundai,
      'DB' => tr.insurerDb,
      'KB' => tr.insurerKb,
      'HANA' => tr.insurerHana,
      _ => tr.insurerOther,
    };

/// A policy that runs longer than this was typed wrong; renewals open a month early.
const _longestPolicyDays = 395;
const _premiumRange = (10000, 20000000);

/// The policy: when it ends, with whom, and which navigation app collects the score.
class PolicySheet extends ConsumerStatefulWidget {
  const PolicySheet({super.key, required this.today, this.plan});
  final DateTime today;
  final InsurancePlan? plan;
  @override
  ConsumerState<PolicySheet> createState() => _PolicySheetState();
}

class _PolicySheetState extends ConsumerState<PolicySheet> with SheetWork {
  late DateTime? _ends = widget.plan?.renewsOn;
  late NavApp _app = widget.plan?.navApp ?? NavApp.tmap;
  late String? _insurer = widget.plan?.insurer;
  late final _premium = TextEditingController(text: widget.plan?.premiumKrw?.toString());
  bool _have = false;

  @override
  void dispose() {
    _premium.dispose();
    super.dispose();
  }

  String get _path => '/vehicles/${ref.read(vehicleProvider)!.id}/insurance';

  Future<void> _pick() async {
    final day = await pickDay(context,
        first: widget.today, last: widget.today.add(const Duration(days: _longestPolicyDays)), initial: _ends ?? widget.today, help: tr.insEnds);
    if (day != null && mounted) setState(() => _ends = day);
  }

  Future<void> _save() async {
    final ends = _ends, typed = _premium.text.trim(), premium = int.tryParse(typed);
    if (ends == null) return setState(() => problem = tr.insPickDay);
    if (typed.isNotEmpty && (premium == null || premium < _premiumRange.$1 || premium > _premiumRange.$2)) {
      return setState(() => problem = tr.insBadPremium);
    }
    await work(() async {
      await ref.read(apiProvider).put(_path, {
        'renewsOn': dayParam(ends), 'navApp': _app == NavApp.tmap ? 'TMAP' : 'NAVER', 'insurer': _insurer, 'premiumKrw': premium,
        'guide': widget.plan?.guide ?? true, if (_have) 'alreadyApplied': true,
      });
      ref.invalidate(insuranceProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  Future<void> _delete() async {
    if (!await confirm(context, title: tr.insDelete, body: tr.insDeleteWhy, action: tr.delete)) return;
    await work(() async {
      await ref.read(apiProvider).delete(_path);
      ref.invalidate(insuranceProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    final ends = _ends;
    Widget choices(List<Widget> children) => Wrap(spacing: 8, runSpacing: 8, children: children);
    return SheetBody(title: tr.insInfo, children: [
      InfoRow(
        divider: false,
        title: tr.insEnds,
        value: ends == null ? null : fullDate(ends),
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: _pick,
      ),
      const SizedBox(height: 6),
      Text(tr.insNavApp, style: Type.strong),
      const SizedBox(height: 8),
      choices([for (final app in NavApp.values) Choice(navName(app), selected: _app == app, onTap: () => setState(() => _app = app))]),
      const SizedBox(height: 18),
      Text(tr.insInsurer, style: Type.strong),
      const SizedBox(height: 8),
      choices([
        for (final one in const ['SAMSUNG', 'HYUNDAI', 'DB', 'KB', 'HANA', null])
          Choice(insurerName(one), selected: _insurer == one, onTap: () => setState(() => _insurer = one)),
      ]),
      const SizedBox(height: 18),
      Text(tr.insPremium, style: Type.strong),
      const SizedBox(height: 8),
      TextField(
        controller: _premium,
        style: Type.body,
        maxLength: 8,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        decoration: InputDecoration(suffixText: tr.wonSign, counterText: ''),
      ),
      const SizedBox(height: 8),
      if (widget.plan == null)
        InfoRow(
          divider: false,
          title: tr.insHave,
          trailing: Switch(value: _have, onChanged: (v) => setState(() => _have = v)),
        ),
      const SizedBox(height: 14),
      SheetProblem(problem),
      BigButton(tr.faultSave, busy: busy, onPressed: _save),
      if (widget.plan != null) ...[
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.insDelete, busy: busy, onPressed: _delete),
      ],
    ]);
  }
}

/// What the navigation app shows. No other app can read it, so the owner copies it.
class ScoreSheet extends ConsumerStatefulWidget {
  const ScoreSheet(this.plan, {super.key});
  final InsurancePlan plan;
  @override
  ConsumerState<ScoreSheet> createState() => _ScoreSheetState();
}

class _ScoreSheetState extends ConsumerState<ScoreSheet> with SheetWork {
  final _score = TextEditingController(), _km = TextEditingController();

  @override
  void dispose() {
    _score.dispose();
    _km.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final score = int.tryParse(_score.text), km = int.tryParse(_km.text);
    if (score == null || score > 100 || km == null) return setState(() => problem = tr.insBadNumbers);
    await work(() async {
      await ref.read(apiProvider).post('/vehicles/${ref.read(vehicleProvider)!.id}/insurance/check', body: {'score': score, 'km': km});
      ref.invalidate(insuranceProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    Widget number(TextEditingController controller, String label, {String? unit, int digits = 3, bool first = false}) => TextField(
          controller: controller,
          autofocus: first,
          style: Type.body,
          maxLength: digits,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          decoration: InputDecoration(labelText: label, suffixText: unit, counterText: ''),
        );
    return SheetBody(title: tr.insEnter, children: [
      Prose(tr.insEnterWhat(app: navName(widget.plan.navApp)), style: Type.body.copyWith(color: context.garage.sub)),
      const SizedBox(height: 16),
      number(_score, tr.insScore, first: true),
      const SizedBox(height: 10),
      number(_km, tr.insKm, unit: 'km', digits: 5),
      const SizedBox(height: 16),
      SheetProblem(problem),
      BigButton(tr.faultSave, busy: busy, onPressed: _save),
    ]);
  }
}
