import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'core/providers.dart';
import 'core/session.dart';
import 'core/theme.dart';
import 'features/auth/login_screen.dart';
import 'features/onboarding/connect_tesla_screen.dart';
import 'features/pro/pro.dart';
import 'features/push/push.dart';
import 'features/shell.dart';
import 'l10n/l10n.dart';
import 'widgets/common.dart';

class VoltFlowApp extends ConsumerWidget {
  const VoltFlowApp({super.key, this.messenger});
  final GlobalKey<ScaffoldMessengerState>? messenger;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final language = ref.watch(languageProvider);
    return MaterialApp(
      title: 'VoltFlow',
      scaffoldMessengerKey: messenger,
      debugShowCheckedModeBanner: false,
      locale: localeOf(language),
      supportedLocales: [for (final tag in languages.keys) localeOf(tag)],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      builder: (context, child) => Retranslate(language, child: child!),
      theme: garageTheme(Garage.light),
      darkTheme: garageTheme(Garage.dark),
      home: const _Home(),
    );
  }
}

class _Home extends ConsumerWidget {
  const _Home();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Sheets and pages above this one belong to the account that just left.
    ref.listen(sessionProvider, (_, next) {
      if (next == SessionStatus.signedOut) Navigator.of(context).popUntil((route) => route.isFirst);
    });
    // Registers this phone while signed in and withdraws it after signing out, whatever screen is open.
    ref.listen(pushProvider, (_, _) {});
    ref.listen(proProvider, (_, _) {});
    return switch (ref.watch(sessionProvider)) {
      SessionStatus.loading => const ColoredBox(color: Color(0xFF0D1513)),
      SessionStatus.signedOut => const LoginScreen(),
      SessionStatus.signedIn => _garage(context, ref),
    };
  }

  Widget _garage(BuildContext context, WidgetRef ref) {
    final vehicles = ref.watch(vehiclesProvider);
    if (vehicles.value case final list?) return list.isEmpty ? const ConnectTeslaScreen() : const Shell();
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Loaded(vehicles, builder: (_) => const SizedBox(), onRetry: () => ref.invalidate(vehiclesProvider)),
        ),
      ),
    );
  }
}
