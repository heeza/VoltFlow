import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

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
  Widget build(BuildContext context) => SheetBody(title: '실내 온도', children: [
        Center(child: Text(_degrees(_target), style: Type.won)),
        Slider(
          value: _target,
          min: 16,
          max: 28,
          divisions: 24,
          activeColor: Garage.green,
          inactiveColor: context.garage.track,
          label: _degrees(_target),
          semanticFormatterCallback: (v) => '$v도',
          onChanged: (v) => setState(() => _target = v),
        ),
        const SizedBox(height: 12),
        BigButton('이 온도로 켜기', onPressed: _start),
        const SizedBox(height: 10),
        BigButton.quiet(context, '끄기', onPressed: _stop),
      ]);
}

class _Climate {
  _Climate(this.context, this.container);
  final BuildContext context;
  final ProviderContainer container;

  Future<void> start(double target) async {
    if (!context.mounted) return;
    final on = await runCommandIn(context, container, 'climate_on', action: '켜기', done: null);
    if (!on || !context.mounted) return;
    await runCommandIn(context, container, 'set_temps',
        params: {'driver_temp': target, 'passenger_temp': target}, action: '온도 맞추기', done: '실내 온도를 ${_degrees(target)}로 맞춥니다.', justAnswered: true);
  }

  Future<void> stop() async {
    if (context.mounted) await runCommandIn(context, container, 'climate_off', action: '끄기', done: '공조를 껐습니다.');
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
    if (_text.text.trim().isEmpty) return setState(() => problem = '지도 앱에서 공유한 글이나 링크를 넣어 주세요.');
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
      return SheetBody(title: '차로 보냈습니다', children: [
        Prose('차에 타면 내비게이션에 목적지가 떠 있습니다.', style: sub),
        const SizedBox(height: 20),
        BigButton('닫기', onPressed: () => Navigator.pop(context)),
      ]);
    }
    if (found != null) {
      return SheetBody(title: found.name ?? '지도에서 고른 위치', children: [
        if (found.address != null) Text(found.address!, style: sub),
        const SizedBox(height: 20),
        SheetProblem(problem),
        BigButton('차로 보내기', busy: busy, onPressed: _send),
        const SizedBox(height: 10),
        BigButton.quiet(context, '다른 곳 찾기', onPressed: busy ? null : () => setState(() => _found = problem = null)),
      ]);
    }
    return SheetBody(title: '길 보내기', children: [
      Prose('티맵, 카카오맵, 네이버 지도에서 공유한 글을 붙여 넣으세요.', style: sub),
      const SizedBox(height: 14),
      TextField(controller: _text, minLines: 2, maxLines: 4, maxLength: 2000, style: Type.body,
          decoration: const InputDecoration(hintText: '공유한 링크나 장소', counterText: '')),
      const SizedBox(height: 14),
      SheetProblem(problem),
      BigButton('장소 찾기', busy: busy, onPressed: _find),
      const SizedBox(height: 10),
      BigButton.quiet(context, '복사한 글 붙여 넣기', onPressed: busy ? null : _paste),
    ]);
  }
}

class TempKeySheet extends ConsumerStatefulWidget {
  const TempKeySheet({super.key});
  @override
  ConsumerState<TempKeySheet> createState() => _TempKeySheetState();
}

class _TempKeySheetState extends ConsumerState<TempKeySheet> with SheetWork {
  static const _durations = {60: '1시간', 180: '3시간', 720: '12시간', 1440: '하루', 10080: '일주일'};
  static const _scopes = {
    '문 열고 잠그기': ['unlock', 'lock'],
    '트렁크': ['trunk'],
    '앞 트렁크': ['frunk'],
    '라이트와 경적': ['flash_lights', 'honk'],
  };
  final _label = TextEditingController();
  int _minutes = 60;
  final _chosen = {'문 열고 잠그기', '라이트와 경적'};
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
      return SheetBody(title: '키를 만들었습니다', children: [
        Prose('이 링크를 받은 사람은 ${left(key.expiresAt, now).replaceAll(' 남음', '')} 동안 차를 쓸 수 있습니다. 링크는 지금만 볼 수 있습니다.', style: sub),
        const SizedBox(height: 14),
        SelectableText(key.shareUrl!, style: Type.small),
        const SizedBox(height: 20),
        BigButton('링크 보내기', onPressed: () => SharePlus.instance.share(ShareParams(text: '${key.label ?? '차 키'}\n${key.shareUrl}'))),
        const SizedBox(height: 10),
        BigButton.quiet(context, '링크 복사하기', onPressed: () async {
          await Clipboard.setData(ClipboardData(text: key.shareUrl!));
          if (context.mounted) setState(() => problem = '링크를 복사했습니다.');
        }),
        const SizedBox(height: 10),
        SheetProblem(problem),
      ]);
    }
    final active = (ref.watch(tempKeysProvider).value ?? const []).where((k) => k.activeAt(now)).toList();
    return SheetBody(title: '키 빌려주기', children: [
      Prose('앱이 없어도 링크만 열면 고른 기능을 쓸 수 있습니다.', style: sub),
      const SizedBox(height: 14),
      for (final key in active)
        InfoRow(
          title: key.label ?? '이름 없는 키',
          detail: left(key.expiresAt, now),
          trailing: TextButton(
            onPressed: busy ? null : () => _revoke(key),
            child: Text('회수하기', style: Type.body.copyWith(color: g.danger, fontWeight: FontWeight.w800)),
          ),
        ),
      if (active.isNotEmpty) const Divider(),
      const SizedBox(height: 14),
      TextField(controller: _label, maxLength: 40, style: Type.body,
          decoration: const InputDecoration(hintText: '누구에게 빌려주나요? (예: 대리기사님)', counterText: '')),
      const SizedBox(height: 16),
      const Text('언제까지', style: Type.strong),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final e in _durations.entries) _Choice(e.value, selected: _minutes == e.key, onTap: () => setState(() => _minutes = e.key)),
      ]),
      const SizedBox(height: 16),
      const Text('쓸 수 있는 기능', style: Type.strong),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final name in _scopes.keys)
          _Choice(name, selected: _chosen.contains(name),
              onTap: () => setState(() => _chosen.contains(name) ? _chosen.remove(name) : _chosen.add(name))),
      ]),
      const SizedBox(height: 20),
      SheetProblem(problem),
      PlanLimitLink(problem),
      BigButton('링크 만들기', busy: busy, onPressed: _chosen.isEmpty ? null : _create),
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
        if (!_opened) problem = '테슬라 앱을 열지 못했습니다. 테슬라 앱이 설치되어 있는지 확인해 주세요.';
      });

  Future<void> _finish() => work(() async {
        final json = await ref.read(apiProvider).post('/vehicles/${widget.vehicle.id}/telemetry/enable',
            body: {'ownerApprovedInTeslaApp': true}, timeout: ApiClient.commandTimeout) as Json;
        if (json['teslaAccepted'] != true) {
          problem = switch (json['reason']) {
            'live_tesla_api_disabled' => '서버에서 테슬라 연결이 꺼져 있습니다.',
            'plan_required' => '이 차는 14일 체험을 이미 썼습니다. Pro를 시작한 뒤 연결할 수 있습니다.',
            'request_limit_reached' => '이번 달에 너무 여러 번 시도했습니다. 다음 달 1일에 다시 해 주세요.',
            'missing_key' => '테슬라가 아직 승인을 확인하지 못했습니다. 승인을 마친 뒤 다시 눌러 주세요.',
            'unsupported_firmware' => '차 소프트웨어가 오래되어 연결할 수 없습니다. 차를 업데이트한 뒤 다시 눌러 주세요.',
            'unsupported_hardware' => '이 차는 테슬라가 데이터 연결을 지원하지 않는 모델입니다.',
            'max_configs' => '이 차에 연결된 다른 앱이 너무 많습니다. 쓰지 않는 앱의 연결을 끊고 다시 눌러 주세요.',
            'access_token_expired' => '테슬라 로그인이 만료되었습니다. 테슬라 계정을 다시 연결해 주세요.',
            _ => '차 데이터 연결을 켜지 못했습니다. 승인을 다시 하실 필요는 없습니다. 잠시 후 다시 눌러 주세요.',
          };
          if (json['reason'] == 'plan_required') ref.invalidate(subscriptionProvider);
          return;
        }
        ref.invalidate(vehiclesProvider);
        ref.invalidate(subscriptionProvider);
        if (mounted) Navigator.pop(context);
      });

  @override
  Widget build(BuildContext context) => SheetBody(title: '차 조작 승인하기', children: [
        if (ref.watch(subscriptionProvider).value case final s? when s.free && s.trialAvailable == true) ...[
          const Prose('승인을 마치면 14일 무료 체험이 시작됩니다. 결제 정보는 필요 없고, 끝나도 자동으로 결제되지 않습니다.', style: Type.strong),
          const SizedBox(height: 12),
        ],
        Prose('차 옆에서 카드키를 들고 진행해 주세요. 테슬라 앱이 열리면 VoltFlow 키 추가를 승인하고, 돌아와서 승인을 마쳤다고 눌러 주세요.',
            style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 20),
        SheetProblem(problem),
        if (_opened) BigButton('승인을 마쳤습니다', busy: busy, onPressed: _finish) else BigButton('테슬라 앱에서 승인하기', busy: busy, onPressed: _open),
        const SizedBox(height: 10),
        if (_opened)
          BigButton.quiet(context, '테슬라 앱 다시 열기', onPressed: busy ? null : _open)
        else
          BigButton.quiet(context, '이미 승인했습니다', onPressed: busy ? null : _finish),
      ]);
}
