import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api_client.dart';
import 'config.dart';

enum SessionStatus { loading, signedOut, signedIn }

abstract interface class TokenStore {
  Future<Tokens?> read();
  Future<void> write(Tokens tokens);
  Future<void> clear();
}

/// Keychain / Keystore. Both tokens are credentials and are never logged.
class SecureTokenStore implements TokenStore {
  static const _storage = FlutterSecureStorage();

  @override
  Future<Tokens?> read() async {
    try {
      final access = await _storage.read(key: 'access');
      final refresh = await _storage.read(key: 'refresh');
      return access == null || refresh == null ? null : Tokens(access, refresh);
    } on PlatformException {
      // A restored backup can hold entries this device cannot decrypt.
      await _storage.deleteAll();
      return null;
    }
  }

  @override
  Future<void> write(Tokens tokens) async {
    await _storage.write(key: 'access', value: tokens.access);
    await _storage.write(key: 'refresh', value: tokens.refresh);
  }

  @override
  Future<void> clear() async {
    // The store also keeps the language and the colour picked on this phone.
    await _storage.delete(key: 'access');
    await _storage.delete(key: 'refresh');
  }
}

final tokenStoreProvider = Provider<TokenStore>((_) => SecureTokenStore());

final apiProvider = Provider<ApiClient>((ref) {
  // read, not watch: the session also reads this provider, and a dependency both ways is a cycle.
  final client = ApiClient(origin: AppConfig.apiOrigin, holder: ref.read(sessionProvider.notifier));
  ref.onDispose(client.close);
  return client;
});

final sessionProvider = NotifierProvider<SessionController, SessionStatus>(SessionController.new);

class SessionController extends Notifier<SessionStatus> implements TokenHolder {
  @override
  Tokens? tokens;

  @override
  SessionStatus build() {
    Future.microtask(_restore);
    return SessionStatus.loading;
  }

  Future<void> _restore() async {
    tokens = await ref.read(tokenStoreProvider).read();
    final dev = AppConfig.devRefreshToken;
    if (tokens == null && dev != null) tokens = Tokens('expired', dev);
    state = tokens == null ? SessionStatus.signedOut : SessionStatus.signedIn;
  }

  Future<void> signIn(String provider, Json credentials) async {
    await replaceTokens(await ref.read(apiProvider).tokensFrom('/auth/$provider', credentials));
    state = SessionStatus.signedIn;
  }

  /// The tokens leave this phone even when the server cannot be reached.
  Future<void> signOut() async {
    final current = tokens;
    if (current == null) return;
    try {
      await ref.read(apiProvider).post('/auth/logout', body: {'refreshToken': current.refresh});
    } on ApiError {
      // The refresh token expires on the server by itself.
    }
    await _forget();
  }

  /// [appleCode] lets the server also end the Apple sign-in, which Apple asks for.
  Future<void> deleteAccount({String? appleCode}) async {
    await ref.read(apiProvider).delete('/me', body: appleCode == null ? null : {'appleAuthorizationCode': appleCode});
    await _forget();
  }

  @override
  Future<void> replaceTokens(Tokens next) async {
    tokens = next;
    await ref.read(tokenStoreProvider).write(next);
  }

  @override
  Future<void> dropTokens(Tokens refused) async {
    if (tokens?.refresh == refused.refresh) await _forget();
  }

  Future<void> _forget() async {
    tokens = null;
    await ref.read(tokenStoreProvider).clear();
    state = SessionStatus.signedOut;
  }
}
