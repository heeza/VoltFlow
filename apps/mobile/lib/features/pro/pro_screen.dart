import 'dart:ui' show lerpDouble;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../demo/tour.dart';
import '../../widgets/car.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import 'pro.dart';
import 'store.dart';

void openPro(BuildContext context) => Navigator.of(context, rootNavigator: true).push(MaterialPageRoute<void>(builder: (_) => const ProScreen()));

/// The way to Pro from a place where the free plan ends.
class ProLink extends ConsumerWidget {
  const ProLink({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!(ref.watch(subscriptionProvider).value?.free ?? false)) return const SizedBox();
    return Align(
      alignment: Alignment.centerLeft,
      child: TextButton(
        style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(48, 48)),
        onPressed: () => openPro(context),
        child: Text(tr.proLearn, style: Type.strong.copyWith(color: context.garage.ink, decoration: TextDecoration.underline)),
      ),
    );
  }
}

/// [ProLink] under a failure, when the failure is the plan's limit.
class PlanLimitLink extends StatelessWidget {
  const PlanLimitLink(this.problem, {super.key});
  final Object? problem;

  @override
  Widget build(BuildContext context) => switch (problem) { ApiError(isPlanLimit: true) => const ProLink(), _ => const SizedBox() };
}

/// A bay with PRO painted on its floor. The car drives in once Pro is on.
class ProScreen extends ConsumerStatefulWidget {
  const ProScreen({super.key});
  @override
  ConsumerState<ProScreen> createState() => _ProScreenState();
}

class _ProScreenState extends ConsumerState<ProScreen> {
  Term _term = Term.yearly;

  static List<String> get _included => [
    tr.proRecords,
    tr.proMonthly,
    tr.proBattery,
    tr.proAutomations,
    tr.proAlerts,
  ];

  @override
  Widget build(BuildContext context) {
    final subscription = ref.watch(subscriptionProvider);
    final current = subscription.value;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: tr.back, icon: const VfIconView(VfIcon.back), onPressed: () => Navigator.pop(context)),
        title: const Text('VoltFlow Pro'),
      ),
      body: ListView(padding: EdgeInsets.zero, children: [
        _ProBay(parked: current?.paid ?? false),
        SafeArea(
          top: false,
          minimum: const EdgeInsets.only(bottom: 24),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (current != null && current.paid)
                ..._subscribed(context, current)
              else ...[
                ..._before(context, current),
                const SizedBox(height: 14),
                _list(current),
                const SizedBox(height: 24),
                Loaded(subscription, onRetry: () => ref.invalidate(subscriptionProvider), builder: (_) => _sale(context)),
              ],
            ]),
          ),
        ),
      ]),
    );
  }

  /// Where the person stands before paying: not started, in the trial, or cut off.
  List<Widget> _before(BuildContext context, Subscription? current) {
    final (title, text) = switch (current) {
      Subscription(trial: true, :final expiresAt?) => (
          tr.noticeTrial(n: current.trialDaysLeft(ref.watch(clockProvider)())),
          tr.proTrialBody(date: fullDate(expiresAt)),
        ),
      Subscription(cutOff: true) => (tr.proReconnect, tr.proReconnectBody),
      Subscription(trialAvailable: true) => (tr.proTry, tr.proTryBody),
      _ => (tr.proKeep, null),
    };
    return [
      Prose(title, style: Type.title),
      if (text != null) ...[const SizedBox(height: 6), Prose(text, style: Type.body.copyWith(color: context.garage.sub))],
    ];
  }

  Widget _list(Subscription? current) => Column(children: [
        InfoRow(
          divider: false,
          title: tr.proControl,
          detail: switch (current) {
            Subscription(free: false, :final commands?, :final wakes?) => tr.proUsed(used: commands.used, limit: commands.limit, wakesUsed: wakes.used, wakesLimit: wakes.limit),
            Subscription(:final commands?, :final wakes?) => tr.proLimits(limit: commands.limit, wakesLimit: wakes.limit),
            _ => null,
          },
          trailing: _check,
        ),
        for (final title in _included) InfoRow(title: title, trailing: _check),
      ]);

  static const _check = VfIconView(VfIcon.check, size: 22, color: Garage.green);

  List<Widget> _subscribed(BuildContext context, Subscription current) {
    final until = current.expiresAt;
    return [
      Text(current.plan == 'FOUNDERS' ? tr.proHasFounders : tr.proHas, style: Type.title),
      if (until != null) ...[
        const SizedBox(height: 6),
        Prose(tr.proUntil(date: fullDate(until)),
            style: Type.body.copyWith(color: context.garage.sub)),
      ],
      const SizedBox(height: 14),
      _list(current),
      const SizedBox(height: 20),
      if (ref.watch(storeProvider).name != null)
        BigButton.quiet(context, tr.proManage, onPressed: () => launchUrl(ref.read(storeProvider).manageUrl, mode: LaunchMode.externalApplication)),
    ];
  }

  Widget _sale(BuildContext context) {
    final pro = ref.watch(proProvider);
    final offers = ref.watch(offersProvider);
    final sub = Type.small.copyWith(color: context.garage.sub);
    return Loaded(offers, onRetry: () => ref.invalidate(offersProvider), builder: (all) {
      if (all.isEmpty && ref.watch(tourEndProvider) != null) return Prose(tr.proTour, style: Type.body.copyWith(color: context.garage.sub));
      if (all.isEmpty) return Prose(tr.proNoOffers, style: Type.body.copyWith(color: context.garage.sub));
      final chosen = all.firstWhere((o) => o.term == _term, orElse: () => all.first);
      final monthly = all.where((o) => o.term == Term.monthly).firstOrNull;
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final offer in all) ...[
          _OfferTile(offer, monthly: monthly, selected: offer == chosen, onTap: pro.busy ? null : () => setState(() => _term = offer.term)),
          const SizedBox(height: 10),
        ],
        const SizedBox(height: 10),
        SheetProblem(pro.notice),
        BigButton(
          chosen.trialDays == null ? tr.proStart(price: _pricePer(chosen)) : tr.proStartFree(n: chosen.trialDays!),
          busy: pro.busy,
          onPressed: () => ref.read(proProvider.notifier).buy(chosen),
        ),
        const SizedBox(height: 12),
        Prose(
            [
              if (chosen.trialDays != null) tr.proAfterTrial(price: _pricePer(chosen)),
              chosen.term == Term.yearly ? tr.proRenewsYearly : tr.proRenewsMonthly,
            ].join(' '),
            style: sub),
        const SizedBox(height: 4),
        Wrap(spacing: 20, children: [
          _link(tr.proRestore, pro.busy ? null : ref.read(proProvider.notifier).restore),
          _link(tr.terms, () => launchUrl(Uri.parse(AppConfig.termsUrl))),
          _link(tr.privacy, () => launchUrl(Uri.parse(AppConfig.privacyUrl))),
        ]),
      ]);
    });
  }

  Widget _link(String label, VoidCallback? onTap) => TextButton(
        style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(48, 48)),
        onPressed: onTap,
        child: Text(label, style: Type.body.copyWith(color: context.garage.ink, decoration: TextDecoration.underline)),
      );
}

String _price(ProOffer offer) => offer.currency == 'KRW' ? won(offer.amount) : offer.price;
String _pricePer(ProOffer offer) => offer.term == Term.yearly ? tr.perYear(price: _price(offer)) : tr.perMonth(price: _price(offer));

class _OfferTile extends StatelessWidget {
  const _OfferTile(this.offer, {required this.monthly, required this.selected, required this.onTap});
  final ProOffer offer;
  final ProOffer? monthly;
  final bool selected;
  final VoidCallback? onTap;

  /// '한 달에 4,083원꼴, 30% 저렴'
  String? get _detail {
    if (offer.term != Term.yearly || offer.currency != 'KRW') return null;
    final month = offer.amount / 12, full = monthly?.currency == 'KRW' ? monthly!.amount : 0;
    final off = full > month ? ((1 - month / full) * 100).floor() : 0;
    final about = tr.proAbout(price: won(month));
    return off > 0 ? tr.proCheaper(text: about, n: off) : about;
  }

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      child: Material(
        color: g.panel,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: selected ? Garage.green : g.line, width: selected ? 3 : 1, strokeAlign: BorderSide.strokeAlignInside),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(offer.term == Term.yearly ? tr.year : tr.month, style: Type.section),
                  if (_detail != null) Text(_detail!, style: Type.small.copyWith(color: g.sub)),
                ]),
              ),
              const SizedBox(width: 12),
              Text(_price(offer), style: Type.figure.copyWith(fontSize: 24)),
            ]),
          ),
        ),
      ),
    );
  }
}

class _ProBay extends StatelessWidget {
  const _ProBay({required this.parked});
  final bool parked;

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return Semantics(
      label: 'VoltFlow Pro',
      excludeSemantics: true,
      child: SizedBox(
        height: 236,
        child: ClipRect(
          child: TweenAnimationBuilder<double>(
            tween: Tween(end: parked ? 1 : 0),
            duration: still ? Duration.zero : const Duration(milliseconds: 1100),
            curve: Curves.easeOutCubic,
            builder: (context, there, _) => LayoutBuilder(builder: (context, box) {
              const car = 176.0;
              return Stack(clipBehavior: Clip.none, children: [
                Positioned.fill(child: CustomPaint(painter: _FloorPainter(context.garage, there))),
                if (there > 0)
                  Positioned(
                    left: (box.maxWidth - car) / 2,
                    width: car,
                    // Nose in from the lower edge, stopping short of the lettering.
                    top: 128 + (1 - there) * 130,
                    child: const CarView(),
                  ),
              ]);
            }),
          ),
        ),
      ),
    );
  }
}

/// Green epoxy, white bay lines and letters stretched the way road paint is.
class _FloorPainter extends CustomPainter {
  _FloorPainter(this.g, this.there);
  final Garage g;

  /// 0 for an empty bay, 1 with the car in it. The letters fill an empty bay.
  final double there;

  @override
  void paint(Canvas canvas, Size size) {
    final area = Offset.zero & size;
    canvas.drawRect(area, Paint()..color = g.floor);
    final width = size.width > 420 ? 372.0 : size.width - 48;
    final bay = Rect.fromLTWH((size.width - width) / 2, 0, width, size.height);
    canvas.drawRect(
        bay,
        Paint()
          ..shader = LinearGradient(
            colors: g.isDark ? const [Color(0xFF0B6A4A), Color(0xFF085039)] : const [Color(0xFF00A06A), Color(0xFF008A5B)],
          ).createShader(bay));
    final paint = Paint()..color = g.isDark ? const Color(0xFFD5DFDA) : Colors.white;
    canvas.drawRect(Rect.fromLTWH(bay.left, 0, 7, size.height), paint);
    canvas.drawRect(Rect.fromLTWH(bay.right - 7, 0, 7, size.height), paint);
    canvas.drawRect(Rect.fromLTWH(bay.left, 0, bay.width, 7), paint);
    final text = TextPainter(
      text: TextSpan(
          text: 'PRO',
          style: TextStyle(fontFamily: 'Wanted Sans', fontSize: 88, height: 1, letterSpacing: 4, fontWeight: FontWeight.w900, color: paint.color)),
      textDirection: TextDirection.ltr,
    )..layout();
    canvas.save();
    final wide = lerpDouble((bay.width - 72) / text.width, 1, there)!;
    canvas.translate((size.width - text.width * wide) / 2 + 2 * wide, lerpDouble(28, 22, there)!);
    canvas.scale(wide, lerpDouble(2.05, 1.18, there)!);
    text.paint(canvas, Offset.zero);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_FloorPainter old) => old.g != g || old.there != there;
}
