import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api_client.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/bay.dart';
import '../../widgets/common.dart';
import '../location/location_screen.dart';
import '../settings/settings_screen.dart';

/// Opens Tesla's sign-in page in the browser. Tesla sends the result to our server, not to the app.
Future<bool> openTeslaSignIn(WidgetRef ref) async {
  final json = await ref.read(apiProvider).get('/auth/tesla/authorize') as Json;
  final url = Uri.parse(json['authorizationUrl'] as String);
  return launchUrl(url, mode: LaunchMode.externalApplication);
}

/// Opens the Tesla app's page for approving our virtual key.
Future<bool> openVirtualKey(WidgetRef ref, Vehicle vehicle) async {
  final json = await ref.read(apiProvider).get('/vehicles/${vehicle.id}/virtual-key') as Json;
  return launchUrl(Uri.parse(json['deepLink'] as String), mode: LaunchMode.externalApplication);
}

/// Shown when the account has no car yet: an empty bay.
class ConnectTeslaScreen extends ConsumerStatefulWidget {
  const ConnectTeslaScreen({super.key});
  @override
  ConsumerState<ConnectTeslaScreen> createState() => _ConnectTeslaScreenState();
}

class _ConnectTeslaScreenState extends ConsumerState<ConnectTeslaScreen> {
  bool _busy = false;
  bool _opened = false;
  String? _problem;

  Future<void> _run(Future<void> Function() work) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await work();
    } on Exception catch (error) {
      _problem = messageFor(error);
    }
    if (mounted) setState(() => _busy = false);
  }

  bool _asked = false;

  /// The location question comes first, because Tesla starts sending it once the car is connected.
  Future<void> _connect() => _run(() async {
        if (!_asked && (await ref.read(locationConsentProvider.future)).off) {
          if (!mounted) return;
          final answered = await Navigator.of(context)
              .push(MaterialPageRoute<bool>(builder: (_) => const LocationScreen(beforeConnecting: true)));
          if (answered != true) return;
          _asked = true;
        }
        if (await openTeslaSignIn(ref)) {
          _opened = true;
        } else {
          _problem = '브라우저를 열지 못했습니다. 다시 시도해 주세요.';
        }
      });

  Future<void> _check() => _run(() async {
        var vehicles = await ref.refresh(vehiclesProvider.future);
        if (vehicles.isEmpty) {
          await ref.read(apiProvider).post('/vehicles/sync');
          vehicles = await ref.refresh(vehiclesProvider.future);
        }
        if (vehicles.isEmpty) _problem = '아직 차가 보이지 않습니다. 테슬라 로그인을 끝까지 마쳤는지 확인해 주세요.';
      });

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    return Scaffold(
      backgroundColor: g.floor,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 32, 24, 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('차를 세울 자리가\n준비됐습니다', style: Type.title),
            const SizedBox(height: 10),
            Prose('테슬라 계정에 로그인하면 내 차가 여기에 나타납니다. 비밀번호는 테슬라 화면에만 입력합니다.',
                style: Type.body.copyWith(color: g.sub)),
            const SizedBox(height: 20),
            const Expanded(child: Center(child: AspectRatio(aspectRatio: .6, child: ParkingBay(level: 1, lights: 1, child: SizedBox.expand())))),
            const SizedBox(height: 20),
            if (_problem != null)
              Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(_problem!, style: Type.body.copyWith(color: g.danger))),
            BigButton(_opened ? '내 차 확인하기' : '테슬라 계정 연결하기', busy: _busy, onPressed: _opened ? _check : _connect),
            TextButton(
              onPressed: _busy ? null : (_opened ? _connect : _check),
              child: Text(_opened ? '테슬라 로그인 다시 열기' : '이미 연결했습니다', style: Type.body.copyWith(color: g.sub)),
            ),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              // The plan and deleting the account must be reachable without a car too.
              TextButton(
                onPressed: _busy ? null : () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const SettingsScreen())),
                child: Text('설정', style: Type.small.copyWith(color: g.sub)),
              ),
              TextButton(
                onPressed: _busy ? null : () => ref.read(sessionProvider.notifier).signOut(),
                child: Text('로그아웃', style: Type.small.copyWith(color: g.sub)),
              ),
            ]),
          ]),
        ),
      ),
    );
  }
}
