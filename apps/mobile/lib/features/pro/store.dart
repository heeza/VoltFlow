import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'package:in_app_purchase_android/billing_client_wrappers.dart';
import 'package:in_app_purchase_android/in_app_purchase_android.dart';
import 'package:in_app_purchase_storekit/in_app_purchase_storekit.dart';

enum Term { yearly, monthly }

/// One way to pay for Pro, priced by the store.
class ProOffer {
  const ProOffer({required this.term, required this.price, required this.amount, required this.currency, this.trialDays, this.product});
  final Term term;

  /// The regular price as the store writes it.
  final String price;
  final double amount;
  final String currency;

  /// Free days before the first payment, when this person can have them.
  final int? trialDays;
  final ProductDetails? product;
}

enum PaymentStatus { paid, pending, cancelled, failed }

class Payment {
  const Payment({required this.status, this.body = const {}, this.over = false, this.alreadyOwned = false, this.raw});
  final PaymentStatus status;

  /// What the server needs to verify it.
  final Map<String, String> body;

  /// Expired or refunded: nothing to grant any more.
  final bool over;
  final bool alreadyOwned;
  final PurchaseDetails? raw;
}

/// The purchase began under another VoltFlow account and is still waiting for that account.
class PaymentOfAnotherAccount implements Exception {}

abstract interface class Store {
  /// 'apple' or 'google' as the server names them; null where nothing can be sold.
  String? get name;
  Uri get manageUrl;

  /// Payments as they happen, renewals, and the answer to [restore], which is empty when nothing was bought.
  Stream<List<Payment>> get payments;
  Future<List<ProOffer>> offers();
  Future<void> buy(ProOffer offer, String userId);

  /// Asks the store what this store account already pays for. [ask] may show the store's sign-in.
  Future<void> restore({bool ask = false});

  /// Tells the store that Pro was delivered. Google refunds a payment nobody confirmed within three days.
  Future<void> confirm(Payment payment);
}

final storeProvider = Provider<Store>((_) => PhoneStore());

class PhoneStore implements Store {
  /// Google Play has one product with a base plan for each term. The App Store has a product for each.
  static const playProduct = 'voltflow_pro';
  static const _playPlans = {'yearly': Term.yearly, 'monthly': Term.monthly};
  static const _appleProducts = {'voltflow_pro_yearly': Term.yearly, 'voltflow_pro_monthly': Term.monthly};
  static const _package = 'kr.voltflow.app';

  bool get _android => name == 'google';
  InAppPurchase get _plugin => InAppPurchase.instance;

  @override
  String? get name => kIsWeb
      ? null
      : switch (defaultTargetPlatform) {
          TargetPlatform.android => 'google',
          TargetPlatform.iOS => 'apple',
          _ => null,
        };

  @override
  Uri get manageUrl => Uri.parse(_android
      ? 'https://play.google.com/store/account/subscriptions?sku=$playProduct&package=$_package'
      : 'https://apps.apple.com/account/subscriptions');

  @override
  Stream<List<Payment>> get payments =>
      name == null ? const Stream.empty() : _plugin.purchaseStream.map((all) => [for (final p in all) _payment(p)]);

  @override
  Future<List<ProOffer>> offers() async {
    if (name == null || !await _plugin.isAvailable()) return const [];
    final found = (await _plugin.queryProductDetails(_android ? {playProduct} : _appleProducts.keys.toSet())).productDetails;
    final offers = <Term, ProOffer>{};
    for (final product in found) {
      final offer = product is GooglePlayProductDetails ? playOffer(product) : _appleOffer(product);
      if (offer == null) continue;
      // Play lists a base plan again for each offer this person can have. A free trial wins.
      if (offers[offer.term]?.trialDays == null) offers[offer.term] = offer;
    }
    return [for (final term in Term.values) ?offers[term]];
  }

  /// An App Store trial shows on Apple's own payment sheet; the plugin does not tell its length.
  ProOffer? _appleOffer(ProductDetails p) {
    final term = _appleProducts[p.id];
    return term == null ? null : ProOffer(term: term, price: p.price, amount: p.rawPrice, currency: p.currencyCode, product: p);
  }

  @visibleForTesting
  static ProOffer? playOffer(GooglePlayProductDetails p) {
    final details = p.productDetails.subscriptionOfferDetails?[p.subscriptionIndex ?? 0];
    final term = _playPlans[details?.basePlanId];
    if (details == null || term == null) return null;
    final first = details.pricingPhases.first, regular = details.pricingPhases.last;
    final free = details.pricingPhases.length > 1 && first.priceAmountMicros == 0 ? _days(first.billingPeriod, first.billingCycleCount) : null;
    // Only the regular price and a free trial are described on the screen, so other discounts are not sold.
    if (details.pricingPhases.length > (free == null ? 1 : 2)) return null;
    return ProOffer(
        term: term, price: regular.formattedPrice, amount: regular.priceAmountMicros / 1e6, currency: regular.priceCurrencyCode, trialDays: free, product: p);
  }

  /// 'P14D', 'P2W', 'P1M'
  static int? _days(String period, int cycles) {
    final match = RegExp(r'^P(\d+)([DWM])$').firstMatch(period);
    if (match == null) return null;
    return int.parse(match[1]!) * switch (match[2]) { 'W' => 7, 'M' => 30, _ => 1 } * (cycles < 1 ? 1 : cycles);
  }

  @override
  Future<void> buy(ProOffer offer, String userId) async {
    // The server accepts a payment only for the account it was made for.
    final account = _android ? sha256.convert(utf8.encode(userId.toLowerCase())).toString() : userId;
    final product = offer.product!;
    try {
      final started = await _plugin.buyNonConsumable(
          purchaseParam: product is GooglePlayProductDetails
              ? GooglePlayPurchaseParam(productDetails: product, applicationUserName: account, offerToken: product.offerToken)
              : PurchaseParam(productDetails: product, applicationUserName: account));
      if (!started) throw PlatformException(code: 'not_started');
    } on PlatformException catch (error) {
      if (error.code == 'storekit_duplicate_product_object') throw PaymentOfAnotherAccount();
      rethrow;
    }
  }

  @override
  Future<void> restore({bool ask = false}) async {
    if (name == null) return;
    if (ask && !_android) await _plugin.getPlatformAddition<InAppPurchaseStoreKitPlatformAddition>().sync();
    await _plugin.restorePurchases();
  }

  @override
  Future<void> confirm(Payment payment) => _plugin.completePurchase(payment.raw!);

  Payment _payment(PurchaseDetails p) {
    final proof = p.verificationData.serverVerificationData;
    var status = switch (p.status) {
      PurchaseStatus.purchased || PurchaseStatus.restored => PaymentStatus.paid,
      PurchaseStatus.pending => PaymentStatus.pending,
      PurchaseStatus.canceled => PaymentStatus.cancelled,
      PurchaseStatus.error => PaymentStatus.failed,
    };
    if (p is GooglePlayPurchaseDetails) {
      // A restored purchase can still be waiting for a cash payment.
      if (p.billingClientPurchase.purchaseState == PurchaseStateWrapper.pending) status = PaymentStatus.pending;
      return Payment(status: status, body: {'purchaseToken': proof, 'productId': p.productID}, raw: p);
    }
    return Payment(
      status: status,
      body: {'signedTransactionInfo': proof},
      over: p is SK2PurchaseDetails && status == PaymentStatus.paid && _isOver(p),
      alreadyOwned: p.error?.message == '${BillingResponse.itemAlreadyOwned}',
      raw: p,
    );
  }

  static bool _isOver(SK2PurchaseDetails p) {
    final expires = int.tryParse(p.expirationDate ?? '');
    if (expires != null && expires <= DateTime.now().millisecondsSinceEpoch) return true;
    try {
      return (jsonDecode(p.verificationData.localVerificationData) as Map)['revocationDate'] != null;
    } on FormatException {
      return false;
    }
  }
}
