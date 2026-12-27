import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../onboarding/connect_tesla_screen.dart';
import '../pro/pro_screen.dart';
import 'commands.dart';

String _degrees(double t) => '${t % 1 == 0 ? t.toInt() : t}°';

class ClimateSheet extends ConsumerStatefulWidget {
  const ClimateSheet({super.key});
  @override
  ConsumerState<ClimateSheet> createState() => _ClimateSheetState();
}

class _ClimateSheetState extends ConsumerState<ClimateSheet> {
  double _target = 21;

  /// The sheet closes first, so progress shows on the car screen. [host] outlives this sheet.
  Future<void> _start() async {
    final host = Navigator.of(context).context;
    final ref = ProviderScope.containerOf(context);
    Navigator.pop(context);
    await _Climate(host, ref).start(_target);
  }

  Future<void> _stop() async {
    final host = Navigator.of(context).context;
    final ref = ProviderScope.containerOf(context);
    Navigator.pop(context);
    await _Climate(host, ref).stop();
  }

  @override
  Widget build(BuildContext context) => SheetBody(title: tr.cabinTemp, children: [
        Center(child: Text(_degrees(_target), style: Type.won)),
        Slider(
          value: _target,
          min: 16,
          max: 28,
          divisions: 24,
          activeColor: Garage.green,
          inactiveColor: context.garage.track,
          label: _degrees(_target),
          semanticFormatterCallback: (v) => tr.degreesSpoken(n: v),
          onChanged: (v) => setState(() => _target = v),
        ),
        const SizedBox(height: 12),
        BigButton(tr.climateOnAt, onPressed: _start),
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.turnOff, onPressed: _stop),
      ]);
}

class _Climate {
  _Climate(this.context, this.container);
  final BuildContext context;
  final ProviderContainer container;

  Future<void> start(double target) async {
    if (!context.mounted) return;
    final on = await runCommandIn(context, container, 'climate_on', action: tr.turnOn, done: null);
    if (!on || !context.mounted) return;
    await runCommandIn(context, container, 'set_temps',
        params: {'driver_temp': target, 'passenger_temp': target}, action: tr.climateSet, done: tr.climateSetDone(temp: _degrees(target)), justAnswered: true);
  }

  Future<void> stop() async {
    if (context.mounted) await runCommandIn(context, container, 'climate_off', action: tr.turnOff, done: tr.climateOffDone);
  }
}

/// Send a shared map link or place text to the car. The place is shown before anything reaches the car.
class NavSheet extends ConsumerStatefulWidget {
  const NavSheet({super.key, this.initialText});
  final String? initialText;
  @override
  ConsumerState<NavSheet> createState() => _NavSheetState();
}

class _NavSheetState extends ConsumerState<NavSheet> with SheetWork {
  late final _text = TextEditingController(text: widget.initialText);
  NavTarget? _found;
  bool _sent = false;

  @override
  void initState() {
    super.initState();
    if (widget.initialText != null) WidgetsBinding.instance.addPostFrameCallback((_) => _find());
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<NavTarget> _share({required bool dryRun}) async => NavTarget.fromJson(await ref.read(apiProvider).post(
      '/vehicles/${ref.read(vehicleProvider)!.id}/nav/share',
      body: {'sharedText': _text.text.trim(), 'dryRun': dryRun}, timeout: ApiClient.commandTimeout) as Json);

  Future<void> _paste() async {
    final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text;
    if (text == null || !mounted) return;
    _text.text = text.length > 2000 ? text.substring(0, 2000) : text;
    await _find();
  }

  Future<void> _find() async {
    if (_text.text.trim().isEmpty) return setState(() => problem = tr.navNeedText);
    await work(() async => _found = await _share(dryRun: true));
  }

  Future<void> _send() => work(() async {
        final result = await _share(dryRun: false);
        if (result.accepted) {
          _sent = true;
        } else {
          problem = commandFailure(CommandResult.fromJson({'reason': result.reason}));
        }
      });

  @override
  Widget build(BuildContext context) {
    final sub = Type.body.copyWith(color: context.garage.sub);
    final found = _found;
    if (_sent) {
      return SheetBody(title: tr.navSent, children: [
        Prose(tr.navSentBody, style: sub),
        const SizedBox(height: 20),
        BigButton(tr.close, onPressed: () => Navigator.pop(context)),
      ]);
    }
    if (found != null) {
      return SheetBody(title: found.name ?? tr.navPicked, children: [
        if (found.address != null) Text(found.address!, style: sub),
        const SizedBox(height: 20),
        SheetProblem(problem),
        BigButton(tr.navSend, busy: busy, onPressed: _send),
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.navOther, onPressed: busy ? null : () => setState(() => _found = problem = null)),
      ]);
    }
    return SheetBody(title: tr.sendRoute, children: [
      Prose(tr.navHow, style: sub),
      const SizedBox(height: 14),
      TextField(controller: _text, minLines: 2, maxLines: 4, maxLength: 2000, style: Type.body,
          decoration: InputDecoration(hintText: tr.navHint, counterText: '')),
      const SizedBox(height: 14),
      SheetProblem(problem),
      BigButton(tr.navFind, busy: busy, onPressed: _find),
      const SizedBox(height: 10),
      BigButton.quiet(context, tr.navPaste, onPressed: busy ? null : _paste),
    ]);
  }
}

class TempKeySheet extends ConsumerStatefulWidget {
  const TempKeySheet({super.key});
  @override
  ConsumerState<TempKeySheet> createState() => _TempKeySheetState();
}

class _TempKeySheetState extends ConsumerState<TempKeySheet> with SheetWork {
  static Map<int, String> get _durations => {60: tr.hours(n: 1), 180: tr.hours(n: 3), 720: tr.hours(n: 12), 1440: tr.keyDay, 10080: tr.keyWeek};
  static const _scopes = {
    'doors': ['unlock', 'lock'],
    'trunk': ['trunk'],
    'frunk': ['frunk'],
    'lights': ['flash_lights', 'honk'],
  };
  static String _scopeName(String scope) => switch (scope) {
        'doors' => tr.keyDoors,
        'trunk' => tr.keyTrunk,
        'frunk' => tr.frunk,
        _ => tr.keyLights,
      };
  final _label = TextEditingController();
  int _minutes = 60;
  final _chosen = {'doors', 'lights'};
  TempKey? _created;

  @override
  void dispose() {
    _label.dispose();
    super.dispose();
  }

  String get _path => '/vehicles/${ref.read(vehicleProvider)!.id}/temp-keys';

  Future<void> _create() => work(() async {
        final label = _label.text.trim();
        _created = TempKey.fromJson(await ref.read(apiProvider).post(_path, body: {
          if (label.isNotEmpty) 'label': label,
          'scopes': [for (final name in _chosen) ..._scopes[name]!],
          'expiresInMinutes': _minutes,
        }) as Json);
        ref.invalidate(tempKeysProvider);
      });

  Future<void> _revoke(TempKey key) => work(() async {
        await ref.read(apiProvider).delete('$_path/${key.id}');
        ref.invalidate(tempKeysProvider);
      });

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    final sub = Type.body.copyWith(color: g.sub);
    final now = ref.watch(clockProvider)();
    if (_created case final key?) {
      return SheetBody(title: tr.keyMade, children: [
        Prose(tr.keyMadeBody(span: remaining(key.expiresAt, now)), style: sub),
        const SizedBox(height: 14),
        SelectableText(key.shareUrl!, style: Type.small),
        const SizedBox(height: 20),
        BigButton(tr.keySend, onPressed: () => SharePlus.instance.share(ShareParams(text: '${key.label ?? tr.keyCar}\n${key.shareUrl}'))),
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.keyCopy, onPressed: () async {
          await Clipboard.setData(ClipboardData(text: key.shareUrl!));
          if (context.mounted) setState(() => problem = tr.keyCopied);
        }),
        const SizedBox(height: 10),
        SheetProblem(problem),
      ]);
    }
    final active = (ref.watch(tempKeysProvider).value ?? const []).where((k) => k.activeAt(now)).toList();
    return SheetBody(title: tr.lendKey, children: [
      Prose(tr.keyIntro, style: sub),
      const SizedBox(height: 14),
      for (final key in active)
        InfoRow(
          title: key.label ?? tr.keyNoName,
          detail: left(key.expiresAt, now),
          trailing: TextButton(
            onPressed: busy ? null : () => _revoke(key),
            child: Text(tr.keyRevoke, style: Type.body.copyWith(color: g.danger, fontWeight: FontWeight.w800)),
          ),
        ),
      if (active.isNotEmpty) const Divider(),
      const SizedBox(height: 14),
      TextField(controller: _label, maxLength: 40, style: Type.body,
          decoration: InputDecoration(hintText: tr.keyWho, counterText: '')),
      const SizedBox(height: 16),
      Text(tr.keyUntil, style: Type.strong),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final e in _durations.entries) _Choice(e.value, selected: _minutes == e.key, onTap: () => setState(() => _minutes = e.key)),
      ]),
      const SizedBox(height: 16),
      Text(tr.keyCan, style: Type.strong),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final name in _scopes.keys)
          _Choice(_scopeName(name), selected: _chosen.contains(name),
              onTap: () => setState(() => _chosen.contains(name) ? _chosen.remove(name) : _chosen.add(name))),
      ]),
      const SizedBox(height: 20),
      SheetProblem(problem),
      PlanLimitLink(problem),
      BigButton(tr.keyMake, busy: busy, onPressed: _chosen.isEmpty ? null : _create),
    ]);
  }
}

class _Choice extends StatelessWidget {
  const _Choice(this.label, {required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? Garage.green : g.track,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
            child: Text(label, style: Type.body.copyWith(color: selected ? Colors.white : g.ink, height: 1.3)),
          ),
        ),
      ),
    );
  }
}

/// Tesla's own approval step. Only the owner can do it, in the Tesla app.
class ApprovalSheet extends ConsumerStatefulWidget {
  const ApprovalSheet(this.vehicle, {super.key});
  final Vehicle vehicle;
  @override
  ConsumerState<ApprovalSheet> createState() => _ApprovalSheetState();
}

class _ApprovalSheetState extends ConsumerState<ApprovalSheet> with SheetWork {
  bool _opened = false;

  Future<void> _open() => work(() async {
        _opened = await openVirtualKey(ref, widget.vehicle);
        if (!_opened) problem = tr.approveNoApp;
      });

  Future<void> _finish() => work(() async {
        final json = await ref.read(apiProvider).post('/vehicles/${widget.vehicle.id}/telemetry/enable',
            body: {'ownerApprovedInTeslaApp': true}, timeout: ApiClient.commandTimeout) as Json;
        if (json['teslaAccepted'] != true) {
          problem = switch (json['reason']) {
            'live_tesla_api_disabled' => tr.approveDisabled,
            'plan_required' => tr.approveTrialUsed,
            'request_limit_reached' => tr.approveLimit,
            'missing_key' => tr.approveMissing,
            'unsupported_firmware' => tr.approveFirmware,
            'unsupported_hardware' => tr.approveHardware,
            'max_configs' => tr.approveTooMany,
            'access_token_expired' => tr.approveExpired,
            _ => tr.approveFailed,
          };
          if (json['reason'] == 'plan_required') ref.invalidate(subscriptionProvider);
          return;
        }
        ref.invalidate(vehiclesProvider);
        ref.invalidate(subscriptionProvider);
        if (mounted) Navigator.pop(context);
      });

  @override
  Widget build(BuildContext context) => SheetBody(title: tr.approveTitle, children: [
        if (ref.watch(subscriptionProvider).value case final s? when s.free && s.trialAvailable == true) ...[
          Prose(tr.approveTrial, style: Type.strong),
          const SizedBox(height: 12),
        ],
        Prose(tr.approveHow,
            style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 20),
        SheetProblem(problem),
        if (_opened) BigButton(tr.approveDone, busy: busy, onPressed: _finish) else BigButton(tr.approveOpen, busy: busy, onPressed: _open),
        const SizedBox(height: 10),
        if (_opened)
          BigButton.quiet(context, tr.approveReopen, onPressed: busy ? null : _open)
        else
          BigButton.quiet(context, tr.approveAlready, onPressed: busy ? null : _finish),
      ]);
}
