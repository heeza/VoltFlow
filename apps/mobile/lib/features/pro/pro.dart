import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/messages.dart';
import '../../core/providers.dart';
import '../../core/session.dart';
import 'store.dart';

final offersProvider = FutureProvider.autoDispose<List<ProOffer>>((ref) async {
  final store = ref.watch(storeProvider);
  final subscription = await ref.watch(subscriptionProvider.future);
  return subscription.stores.contains(store.name) ? store.offers() : const [];
}, retry: (_, _) => null);

class ProState {
  const ProState({this.busy = false, this.notice});
  final bool busy;

  /// What happened to the last payment, when the person has to know.
  final String? notice;
}

final proProvider = NotifierProvider<ProController, ProState>(ProController.new);

/// Hands every payment of this phone's store to the server, and confirms it to the store once the server has granted Pro.
class ProController extends Notifier<ProState> {
  static const _syncEvery = Duration(hours: 1);
  DateTime? _synced;

  /// True while a person waits for the answer; renewals and routine checks stay silent.
  bool _asked = false;
  bool _restoring = false;

  @override
  ProState build() {
    _synced = null;
    _asked = _restoring = false;
    if (ref.watch(sessionProvider) != SessionStatus.signedIn) return const ProState();
    final payments = ref.watch(storeProvider).payments.listen(_receive);
    ref.onDispose(payments.cancel);
    // Renewals reach the server through this app, so the store is asked again now and then.
    ref.listen(foregroundProvider, (_, visible) {
      if (!visible) return;
      // A trial can have ended while the app was away.
      ref.invalidate(subscriptionProvider);
      _sync();
    });
    Future.microtask(_sync);
    return const ProState();
  }

  Future<void> _sync() async {
    final now = ref.read(clockProvider)(), last = _synced;
    if (state.busy || (last != null && now.difference(last) < _syncEvery)) return;
    _synced = now;
    try {
      await ref.read(storeProvider).restore();
    } on Exception {
      _synced = null;
    }
  }

  Future<void> buy(ProOffer offer) => _ask(() async {
        final me = await ref.read(apiProvider).get('/me') as Json;
        await ref.read(storeProvider).buy(offer, me['id'] as String);
      });

  Future<void> restore() => _ask(() {
        _restoring = true;
        return ref.read(storeProvider).restore(ask: true);
      });

  Future<void> _ask(Future<void> Function() job) async {
    if (state.busy) return;
    _asked = true;
    state = const ProState(busy: true);
    try {
      await job();
    } on ApiError catch (error) {
      _answer(messageFor(error));
    } on PaymentOfAnotherAccount {
      _answer(_otherAccount);
    } on PlatformException {
      _answer(_failed);
    } on Exception {
      _answer(_failed);
    }
  }

  static String get _failed => tr.proFailed;
  static String get _otherAccount => tr.proOtherAccount;

  void _answer(String? notice) {
    if (!ref.mounted) return;
    final asked = _asked;
    _asked = _restoring = false;
    if (asked) state = ProState(notice: notice);
  }

  Future<void> _receive(List<Payment> payments) async {
    if (payments.isEmpty) return _restoring ? _answer(tr.proNotFound) : null;
    for (final payment in payments) {
      switch (payment.status) {
        case PaymentStatus.paid:
          await _deliver(payment);
        case PaymentStatus.pending:
          _answer(tr.proPending);
        case PaymentStatus.cancelled:
          _answer(null);
        case PaymentStatus.failed:
          if (payment.alreadyOwned) {
            _restoring = _asked;
            await ref.read(storeProvider).restore();
          } else {
            _answer(_failed);
          }
      }
      if (!ref.mounted) return;
    }
  }

  Future<void> _deliver(Payment payment) async {
    final store = ref.read(storeProvider);
    if (payment.over) {
      // Left unconfirmed, it would come back at every start and block a new purchase.
      await _confirm(store, payment);
      return _answer(tr.proOver);
    }
    try {
      await ref.read(apiProvider).post('/me/subscription/${store.name}', body: payment.body);
    } on ApiError catch (error) {
      _synced = null;
      return _answer(error.code == 'invalid_purchase'
          ? _otherAccount
          : tr.proUnverified);
    }
    await _confirm(store, payment);
    if (!ref.mounted) return;
    ref.invalidate(subscriptionProvider);
    // What the server leaves out without a plan.
    ref.invalidate(drivesProvider);
    ref.invalidate(batteryHealthProvider);
    ref.invalidate(alertsProvider);
    _answer(null);
  }

  Future<void> _confirm(Store store, Payment payment) async {
    try {
      await store.confirm(payment);
    } on Exception {
      _synced = null; // The next check delivers and confirms it again.
    }
  }
}
