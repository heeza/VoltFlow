import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:material_ui/material_ui.dart';

import '../l10n/l10n.dart';
import '../app.dart';
import '../core/api_client.dart' show Tokens;
import '../core/session.dart';
import '../core/theme.dart';
import '../features/pro/store.dart';
import '../features/push/push_platform.dart';
import 'demo.dart';
import 'demo_server.dart';

/// Opens the look around from the sign-in screen, or null where there is none.
final tourStartProvider = Provider<VoidCallback?>((_) => null);

/// Leaves the look around; null outside it.
final tourEndProvider = Provider<VoidCallback?>((_) => null);

/// The app, and the same app with a made-up car for someone who has not signed in. Nothing from the look around reaches
/// the server, the phone's saved sign-in, the store or the phone's notification permission.
class AppRoot extends StatefulWidget {
  const AppRoot({super.key, this.overrides = const [], this.tourOverrides = const []});

  /// For tests.
  final List<Override> overrides;
  final List<Override> tourOverrides;

  @override
  State<AppRoot> createState() => _AppRootState();
}

class _AppRootState extends State<AppRoot> {
  DemoServer? _tour;
  final _messenger = GlobalKey<ScaffoldMessengerState>();

  void _end() {
    if (_tour == null) return;
    DemoLinks.remove();
    setState(() => _tour = null);
  }

  @override
  Widget build(BuildContext context) {
    final tour = _tour;
    if (tour == null) {
      return ProviderScope(
        key: const ValueKey('app'),
        overrides: [tourStartProvider.overrideWithValue(() => setState(() => _tour = DemoServer())), ...widget.overrides],
        child: const VoltFlowApp(),
      );
    }
    return KeyedSubtree(
      key: const ValueKey('tour'),
      child: demoApp(
        tour,
        (messenger) => _TourEnd(child: VoltFlowApp(messenger: messenger)),
        messenger: _messenger,
        tour: true,
        more: [
          tourEndProvider.overrideWithValue(_end),
          tokenStoreProvider.overrideWithValue(DemoTokens(const Tokens('demo', 'demo'))),
          storeProvider.overrideWithValue(NoStore()),
          pushPlatformProvider.overrideWithValue(NoPush()),
          ...widget.tourOverrides,
        ],
      ),
    );
  }
}

/// Signing out or deleting the account in the look around ends it.
class _TourEnd extends ConsumerWidget {
  const _TourEnd({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.listen(sessionProvider, (_, next) {
      if (next == SessionStatus.signedOut) WidgetsBinding.instance.addPostFrameCallback((_) => ref.read(tourEndProvider)?.call());
    });
    return child;
  }
}

/// Says on every tab that the car is made up, with the way to one's own.
class TourBar extends ConsumerWidget {
  const TourBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final end = ref.watch(tourEndProvider);
    if (end == null) return const SizedBox();
    return Material(
      color: Garage.yellow,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 8, 0),
        child: Row(children: [
          Expanded(child: Text(tr.tourBar, style: Type.strong.copyWith(color: Garage.onYellow))),
          TextButton(
            style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
            onPressed: end,
            child: Text(tr.tourEnd, style: Type.strong.copyWith(color: Garage.onYellow, decoration: TextDecoration.underline)),
          ),
        ]),
      ),
    );
  }
}

/// Sells nothing: a made-up price must never look like a real one.
class NoStore implements Store {
  @override
  String? get name => null;
  @override
  Uri get manageUrl => Uri.parse('https://apps.apple.com/account/subscriptions');
  @override
  Stream<List<Payment>> get payments => const Stream.empty();
  @override
  Future<List<ProOffer>> offers() async => const [];
  @override
  Future<void> buy(ProOffer offer, String userId) async {}
  @override
  Future<void> restore({bool ask = false}) async {}
  @override
  Future<void> confirm(Payment payment) async {}
}

class NoPush implements PushPlatform {
  @override
  Stream<String> get tokens => const Stream.empty();
  @override
  Stream<void> get received => const Stream.empty();
  @override
  Stream<String> opened() => const Stream.empty();
  @override
  Future<PushPermission> permission() async => PushPermission.unavailable;
  @override
  Future<PushPermission> ask() async => PushPermission.unavailable;
  @override
  Future<String?> token() async => null;
  @override
  Future<void> forget() async {}
  @override
  Future<void> openSettings() async {}
  @override
  Future<bool?> opensAlone() async => null;
  @override
  Future<void> askOpenAlone() async {}
}
