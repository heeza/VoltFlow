import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher_platform_interface/link.dart';
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

import '../core/api_client.dart';
import '../core/providers.dart';
import '../core/session.dart';
import '../core/theme.dart';
import '../features/auth/social_sign_in.dart';
import '../features/pro/store.dart';
import '../widgets/common.dart';
import 'demo_server.dart';

/// Set only in the trial build (`--dart-define=DEMO=true`), which has no server, accounts or payments behind it.
final demoProvider = Provider<DemoServer?>((_) => null);

final _messenger = GlobalKey<ScaffoldMessengerState>();

/// The app as it is, with the outside world replaced by [server].
Widget demoApp(DemoServer server, Widget Function(GlobalKey<ScaffoldMessengerState> messenger) app, {List<Override> more = const []}) {
  UrlLauncherPlatform.instance = DemoLinks(server, (text) => _messenger.currentState
    ?..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text))));
  return ProviderScope(
    overrides: [
      demoProvider.overrideWithValue(server),
      apiProvider.overrideWith((ref) => ApiClient(origin: 'http://demo', holder: ref.read(sessionProvider.notifier), client: server)),
      socialSignInProvider.overrideWithValue(DemoSignIn()),
      storeProvider.overrideWithValue(DemoStore()),
      // A phone's browser may refuse to keep anything for a page shown inside another one.
      if (kIsWeb) tokenStoreProvider.overrideWithValue(DemoTokens()),
      ...more,
    ],
    child: app(_messenger),
  );
}

class DemoTokens implements TokenStore {
  Tokens? _tokens;
  @override
  Future<Tokens?> read() async => _tokens;
  @override
  Future<void> write(Tokens tokens) async => _tokens = tokens;
  @override
  Future<void> clear() async => _tokens = null;
}

class DemoSignIn implements SocialSignIn {
  @override
  List<SocialProvider> get available => SocialProvider.values;
  @override
  Future<Json?> credentials(SocialProvider provider) async => const {};
}

/// Sells Pro for nothing.
class DemoStore implements Store {
  final _payments = StreamController<List<Payment>>.broadcast();

  @override
  String get name => 'google';
  @override
  Uri get manageUrl => Uri.parse('https://play.google.com/store/account/subscriptions');
  @override
  Stream<List<Payment>> get payments => _payments.stream;
  @override
  Future<List<ProOffer>> offers() async => const [
        ProOffer(term: Term.yearly, price: '₩49,000', amount: 49000, currency: 'KRW', trialDays: 14),
        ProOffer(term: Term.monthly, price: '₩5,900', amount: 5900, currency: 'KRW', trialDays: 14),
      ];
  @override
  Future<void> buy(ProOffer offer, String userId) async => _payments.add(const [Payment(status: PaymentStatus.paid)]);
  @override
  Future<void> restore({bool ask = false}) async => _payments.add(const []);
  @override
  Future<void> confirm(Payment payment) async {}
}

/// Pages outside the app do not open. Tesla's two steps count as done, so the way back can be tried.
class DemoLinks extends UrlLauncherPlatform {
  DemoLinks(this._server, this._say);
  final DemoServer _server;
  final void Function(String text) _say;

  @override
  LinkDelegate? get linkDelegate => null;

  @override
  Future<bool> launchUrl(String url, LaunchOptions options) async {
    switch (Uri.parse(url).host) {
      case 'auth.tesla.com':
        _server.connect();
        _say('체험판이라 테슬라 로그인을 마친 것으로 칩니다.');
      case 'tesla.com':
        _say('체험판이라 테슬라 앱에서 승인한 것으로 칩니다.');
      default:
        _say('체험판에서는 이 페이지가 열리지 않습니다.');
    }
    return true;
  }
}

/// Puts the made-up car into the states a tester would otherwise wait for.
class DemoControls extends ConsumerStatefulWidget {
  const DemoControls(this.server, {super.key});
  final DemoServer server;
  @override
  ConsumerState<DemoControls> createState() => _DemoControlsState();
}

class _DemoControlsState extends ConsumerState<DemoControls> {
  static const _cars = {DemoCar.parked: '주차', DemoCar.charging: '충전', DemoCar.driving: '주행', DemoCar.asleep: '잠듦'};

  @override
  Widget build(BuildContext context) {
    final server = widget.server;
    // Buying Pro happens on another screen.
    ref.watch(subscriptionProvider);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Text('체험판', style: Type.section),
      const SizedBox(height: 8),
      Prose('샘플 차의 상태를 골라 보세요. 앱을 껐다 켜면 처음으로 돌아갑니다.', style: Type.body.copyWith(color: context.garage.sub)),
      const SizedBox(height: 14),
      SegmentedButton<DemoCar>(
        segments: [for (final e in _cars.entries) ButtonSegment(value: e.key, label: Text(e.value))],
        selected: {server.car},
        showSelectedIcon: false,
        onSelectionChanged: (s) => setState(() => server.showCar(s.first)),
      ),
      const SizedBox(height: 8),
      InfoRow(
        divider: false,
        title: '무료 요금제로 보기',
        detail: '무엇이 막히는지, Pro 구독이 어떻게 보이는지',
        trailing: Semantics(
          label: '무료 요금제로 보기',
          child: Switch(
            value: !server.pro,
            onChanged: (free) async {
              if (free) {
                server.endPro();
              } else {
                await server.post(Uri.parse('http://demo/api/v1/me/subscription/google'));
              }
              ref.invalidate(subscriptionProvider);
              ref.invalidate(drivesProvider);
              ref.invalidate(batteryHealthProvider);
              if (mounted) setState(() {});
            },
          ),
        ),
      ),
      const SizedBox(height: 28),
    ]);
  }
}
