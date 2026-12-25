import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:in_app_purchase_android/billing_client_wrappers.dart';
import 'package:in_app_purchase_android/in_app_purchase_android.dart';
import 'package:voltflow/features/pro/store.dart';

import 'support.dart';

const yearly = ProOffer(term: Term.yearly, price: '₩49,000', amount: 49000, currency: 'KRW');
const monthly = ProOffer(term: Term.monthly, price: '₩5,900', amount: 5900, currency: 'KRW');
const paid = Payment(status: PaymentStatus.paid, body: {'purchaseToken': 'tok', 'productId': 'voltflow_pro'});

class FakeStore implements Store {
  FakeStore({this.all = const [yearly, monthly], this.owned = const []});
  final List<ProOffer> all;
  List<Payment> owned;
  Object? refusal;
  final events = StreamController<List<Payment>>.broadcast();
  final bought = <(Term, String)>[];
  final confirmed = <Payment>[];
  int restores = 0;

  @override
  String? get name => 'google';
  @override
  Uri get manageUrl => Uri.parse('https://example.com');
  @override
  Stream<List<Payment>> get payments => events.stream;
  @override
  Future<List<ProOffer>> offers() async => all;
  @override
  Future<void> buy(ProOffer offer, String userId) async {
    if (refusal != null) throw refusal!;
    bought.add((offer.term, userId));
  }

  @override
  Future<void> restore({bool ask = false}) async {
    restores++;
    events.add(owned);
  }

  @override
  Future<void> confirm(Payment payment) async => confirmed.add(payment);
}

void main() {
  setUpAll(loadAppFont);

  /// A server that turns the account to Pro once it accepts a purchase.
  ({FakeServer server, List<String> log}) sale({Answer? verdict, List<String> stores = const ['google'], bool pro = false}) {
    var plan = pro ? 'PRO' : 'FREE';
    final log = <String>[];
    Object body() => {'plan': plan, 'expires_at': plan == 'FREE' ? null : '2027-12-24T03:00:00.000Z', 'stores': stores};
    return (
      log: log,
      server: FakeServer(garage(more: {
        'GET /me': (_) => ok({'id': 'user-1'}),
        'GET /me/subscription': (_) => ok(body()),
        'GET /notification-preferences': (_) => ok({'types': {}, 'quietHours': null}),
        'POST /me/subscription/google': (call) {
          log.add(call.body['purchaseToken'] as String);
          if (verdict != null) return verdict;
          plan = 'PRO';
          return ok(body());
        },
      })),
    );
  }

  Future<void> open(WidgetTester tester, FakeServer server, FakeStore store, {Size size = const Size(390, 1500)}) async {
    await pumpApp(tester, server, store: store, size: size);
    await tester.tap(find.text('모델 Y'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('설정'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('요금제'), 200, scrollable: find.byType(Scrollable).last);
    await tester.ensureVisible(find.text('요금제'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('요금제'));
    await tester.pumpAndSettle();
  }

  testWidgets('buying: the store takes the money, the server grants Pro, and only then the store is told', (tester) async {
    final (:server, :log) = sale();
    final store = FakeStore();
    await open(tester, server, store);
    expect(find.text('한 달에 4,083원꼴, 30% 저렴'), findsOneWidget);
    await tester.tap(find.text('한 달'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('한 달에 5,900원으로 시작하기'));
    await tester.pump();
    expect(store.bought, [(Term.monthly, 'user-1')]);
    expect(store.confirmed, isEmpty);
    store.events.add([paid]);
    await tester.pumpAndSettle();
    expect(log, ['tok']);
    expect(store.confirmed, [paid]);
    expect(find.text('Pro를 쓰고 있습니다'), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('2027년 12월 24일까지')), findsOneWidget);
  });

  testWidgets('Pro can be bought during the trial, which says that it charges nothing', (tester) async {
    final server = FakeServer(garage(subscription: {
      'expires_at': now.add(const Duration(days: 8, hours: 5)).toIso8601String(), 'trial': true, 'trialAvailable': false, 'stores': ['google'],
      'usage': {
        'commands': {'used': 12, 'limit': 500},
        'wakes': {'used': 3, 'limit': 40},
      },
    }, more: {
      'GET /notification-preferences': (_) => ok({'types': {}, 'quietHours': null}),
    }));
    await open(tester, server, FakeStore());
    expect(find.bySemanticsLabel(RegExp('무료 체험이 9일 남았습니다')), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('자동으로 결제되지 않습니다')), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('이번 달 조작 12/500번, 깨우기 3/40번')), findsOneWidget);
    expect(find.text('1년에 49,000원으로 시작하기'), findsOneWidget);
  });

  testWidgets('a payment the server could not check is not confirmed, and the next start delivers it', (tester) async {
    final (:server, :log) = sale(verdict: refuse(503, 'account_storage_unavailable'));
    final store = FakeStore();
    await open(tester, server, store);
    await tester.tap(find.text('1년에 49,000원으로 시작하기'));
    await tester.pump();
    store.events.add([paid]);
    await tester.pumpAndSettle();
    expect(log, hasLength(1));
    expect(store.confirmed, isEmpty);
    expect(find.textContaining('돈은 다시 내지 않아도 됩니다'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());

    final again = sale();
    final later = FakeStore(owned: [paid]);
    await open(tester, again.server, later);
    expect(again.log, ['tok']);
    expect(later.confirmed, [paid]);
    expect(find.text('Pro를 쓰고 있습니다'), findsOneWidget);
  });

  testWidgets('cancelling says nothing; waiting for approval and a refusal are explained', (tester) async {
    final (:server, :log) = sale();
    final store = FakeStore();
    await open(tester, server, store);
    final button = find.text('1년에 49,000원으로 시작하기');
    await tester.tap(button);
    await tester.pump();
    store.events.add([const Payment(status: PaymentStatus.cancelled)]);
    await tester.pumpAndSettle();
    expect(button, findsOneWidget);
    await tester.tap(button);
    await tester.pump();
    store.events.add([const Payment(status: PaymentStatus.pending)]);
    await tester.pumpAndSettle();
    expect(find.textContaining('승인을 기다리고'), findsOneWidget);
    store.refusal = PlatformException(code: 'x');
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(find.textContaining('결제를 처리하지 못했습니다'), findsOneWidget);
    expect(log, isEmpty);
  });

  testWidgets('restoring finds nothing, or finds a subscription of another account', (tester) async {
    final (:server, log: _) = sale(verdict: refuse(400, 'invalid_purchase'));
    final store = FakeStore();
    await open(tester, server, store);
    await tester.tap(find.text('구매 복원하기'));
    await tester.pumpAndSettle();
    expect(find.textContaining('구독을 찾지 못했습니다'), findsOneWidget);
    store.owned = [paid];
    await tester.tap(find.text('구매 복원하기'));
    await tester.pumpAndSettle();
    expect(find.textContaining('다른 VoltFlow 계정에서 결제했습니다'), findsOneWidget);
    expect(store.confirmed, isEmpty);
  });

  testWidgets('an expired payment is cleared without asking the server', (tester) async {
    final (:server, :log) = sale();
    const over = Payment(status: PaymentStatus.paid, over: true);
    final store = FakeStore(owned: [over]);
    await pumpApp(tester, server, store: store);
    expect(store.confirmed, [over]);
    expect(log, isEmpty);
  });

  testWidgets('nothing is sold when the server cannot verify this store', (tester) async {
    final (:server, log: _) = sale(stores: const ['apple']);
    await open(tester, server, FakeStore());
    expect(find.textContaining('시작하기'), findsNothing);
    expect(find.bySemanticsLabel(RegExp('지금은 이 폰에서 구독할 수 없습니다')), findsOneWidget);
  });

  testWidgets('a trial states its length and the price after it', (tester) async {
    final (:server, log: _) = sale();
    const trial = ProOffer(term: Term.yearly, price: '₩49,000', amount: 49000, currency: 'KRW', trialDays: 14);
    await open(tester, server, FakeStore(all: const [trial, monthly]));
    expect(find.text('14일 무료로 시작하기'), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('무료 기간이 끝나면 1년에 49,000원이 결제됩니다')), findsOneWidget);
  });

  testWidgets('the page fits a small phone with large text', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.6;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    final (:server, log: _) = sale();
    await open(tester, server, FakeStore(), size: const Size(320, 568));
    await tester.scrollUntilVisible(find.text('구매 복원하기'), 200, scrollable: find.byType(Scrollable).last);
  });

  group('Google Play offers', () {
    ProOffer? offer(String plan, List<PricingPhaseWrapper> phases) => PhoneStore.playOffer(GooglePlayProductDetails.fromProductDetails(ProductDetailsWrapper(
          description: '', name: '', productId: PhoneStore.playProduct, productType: ProductType.subs, title: '',
          subscriptionOfferDetails: [SubscriptionOfferDetailsWrapper(basePlanId: plan, offerTags: const [], offerIdToken: 't', pricingPhases: phases)],
        )).single);
    PricingPhaseWrapper phase(int won, String period, {int cycles = 0}) => PricingPhaseWrapper(
        billingCycleCount: cycles, billingPeriod: period, formattedPrice: '₩$won', priceAmountMicros: won * 1000000, priceCurrencyCode: 'KRW',
        recurrenceMode: cycles == 0 ? RecurrenceMode.infiniteRecurring : RecurrenceMode.finiteRecurring);

    test('the regular price is shown even when a free trial comes first', () {
      final trial = offer('yearly', [phase(0, 'P2W', cycles: 1), phase(49000, 'P1Y')])!;
      expect([trial.term, trial.amount, trial.trialDays], [Term.yearly, 49000, 14]);
      final plain = offer('monthly', [phase(5900, 'P1M')])!;
      expect([plain.term, plain.amount, plain.trialDays], [Term.monthly, 5900, null]);
    });

    test('unknown base plans and discounts the screen cannot describe are left out', () {
      expect(offer('weekly', [phase(1900, 'P1W')]), isNull);
      expect(offer('monthly', [phase(1000, 'P1M', cycles: 3), phase(5900, 'P1M')]), isNull);
    });
  });
}
