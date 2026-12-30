import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher_platform_interface/link.dart';
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

import '../l10n/l10n.dart';
import '../core/api_client.dart';
import '../core/providers.dart';
import '../core/session.dart';
import '../core/theme.dart';
import '../features/auth/social_sign_in.dart';
import '../features/pro/store.dart';
import '../widgets/common.dart';
import 'demo_server.dart';

/// Set in the trial build (`--dart-define=DEMO=true`) and while looking around without an account (tour.dart).
/// Neither has a server, accounts or payments behind it.
final demoProvider = Provider<DemoServer?>((_) => null);

final _messenger = GlobalKey<ScaffoldMessengerState>();

/// The app as it is, with the outside world replaced by [server]. A [tour] can still open the terms and the privacy policy.
Widget demoApp(DemoServer server, Widget Function(GlobalKey<ScaffoldMessengerState> messenger) app,
    {List<Override> more = const [], GlobalKey<ScaffoldMessengerState>? messenger, bool tour = false}) {
  final shown = messenger ?? _messenger;
  DemoLinks.install(server, tour: tour, say: (text) => shown.currentState
    ?..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text))));
  return ProviderScope(
    overrides: [
      demoProvider.overrideWithValue(server),
      apiProvider.overrideWith((ref) => ApiClient(origin: 'http://demo', holder: ref.read(sessionProvider.notifier), client: server)),
      socialSignInProvider.overrideWithValue(DemoSignIn()),
      if (!tour) storeProvider.overrideWithValue(DemoStore()),
      // A phone's browser may refuse to keep anything for a page shown inside another one.
      if (kIsWeb && !tour) tokenStoreProvider.overrideWithValue(DemoTokens()),
      ...more,
    ],
    child: app(shown),
  );
}

class DemoTokens implements TokenStore {
  DemoTokens([this._tokens]);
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
  @override
  Future<String?> appleCode() async => null;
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
        ProOffer(term: Term.yearly, price: '₩39,000', amount: 39000, currency: 'KRW'),
        ProOffer(term: Term.monthly, price: '₩5,900', amount: 5900, currency: 'KRW'),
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
  DemoLinks._(this._server, this._say, this._outside);
  final DemoServer _server;
  final void Function(String text) _say;

  /// Opens the pages a look around may leave the app for.
  final UrlLauncherPlatform? _outside;
  static UrlLauncherPlatform? _before;

  static void install(DemoServer server, {required bool tour, required void Function(String text) say}) {
    if (UrlLauncherPlatform.instance is! DemoLinks) _before = UrlLauncherPlatform.instance;
    UrlLauncherPlatform.instance = DemoLinks._(server, say, tour ? _before : null);
  }

  static void remove() {
    if (_before case final before?) UrlLauncherPlatform.instance = before;
  }

  @override
  LinkDelegate? get linkDelegate => null;

  @override
  Future<bool> launchUrl(String url, LaunchOptions options) async {
    switch (Uri.parse(url).host) {
      case 'auth.tesla.com':
        _server.connect();
        _say(tr.demoSignedIn);
      case 'tesla.com':
        _say(tr.demoApproved);
      default:
        if (_outside case final outside?) return outside.launchUrl(url, options);
        _say(tr.demoNoPage);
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
  static Map<DemoCar, String> get _cars =>
      {DemoCar.parked: tr.demoParked, DemoCar.charging: tr.tabCharging, DemoCar.driving: tr.tabDrives, DemoCar.asleep: tr.demoAsleep};

  @override
  Widget build(BuildContext context) {
    final server = widget.server;
    // Buying Pro happens on another screen.
    ref.watch(subscriptionProvider);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(tr.demoCar, style: Type.section),
      const SizedBox(height: 8),
      Prose(tr.demoCarWhat, style: Type.body.copyWith(color: context.garage.sub)),
      const SizedBox(height: 14),
      SegmentedButton<DemoCar>(
        segments: [for (final e in _cars.entries) ButtonSegment(value: e.key, label: FittedBox(fit: BoxFit.scaleDown, child: Text(e.value)))],
        selected: {server.car},
        showSelectedIcon: false,
        onSelectionChanged: (s) => setState(() => server.showCar(s.first)),
      ),
      const SizedBox(height: 8),
      InfoRow(
        divider: false,
        title: tr.demoOver,
        detail: tr.demoOverWhat,
        trailing: Semantics(
          label: tr.demoOver,
          child: Switch(
            value: server.plan == DemoPlan.over,
            onChanged: (over) {
              server.showPlan(over ? DemoPlan.over : DemoPlan.trial);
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
