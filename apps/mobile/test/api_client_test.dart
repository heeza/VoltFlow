import 'dart:async';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:voltflow/core/api_client.dart';

import 'support.dart';

class Holder implements TokenHolder {
  @override
  Tokens? tokens = const Tokens('old', 'refresh-1');
  @override
  Future<void> replaceTokens(Tokens next) async => tokens = next;
  @override
  Future<void> dropTokens(Tokens refused) async {
    if (tokens?.refresh == refused.refresh) tokens = null;
  }
}

void main() {
  late Holder holder;
  Answer onlyNew(Call call) => call.token == 'new' ? ok({'path': call.path}) : refuse(401, 'unauthorized');
  ApiClient client(FakeServer server) => ApiClient(origin: 'http://server', holder: holder, client: server);

  setUp(() => holder = Holder());

  test('parallel requests with an expired token share one refresh', () async {
    final server = FakeServer({
      'GET /a': onlyNew,
      'GET /b': onlyNew,
      'POST /auth/refresh': (_) async {
        await Future<void>.delayed(const Duration(milliseconds: 5));
        return ok({'accessToken': 'new', 'refreshToken': 'refresh-2'});
      },
    });
    final api = client(server);
    expect(await Future.wait([api.get('/a'), api.get('/b')]), [{'path': '/a'}, {'path': '/b'}]);
    final refreshes = server.to('POST /auth/refresh').toList();
    expect(refreshes, hasLength(1));
    expect(refreshes.single.body, {'refreshToken': 'refresh-1'});
    expect(refreshes.single.token, isNull);
    expect(holder.tokens!.refresh, 'refresh-2');
  });

  test('a late 401 for the old token does not spend the new refresh token', () async {
    final slow = Completer<Answer>();
    var first = true;
    final server = FakeServer({
      'GET /fast': onlyNew,
      'GET /slow': (call) {
        if (!first) return onlyNew(call);
        first = false;
        return slow.future;
      },
      'POST /auth/refresh': (_) => ok({'accessToken': 'new', 'refreshToken': 'refresh-2'}),
    });
    final api = client(server);
    final late = api.get('/slow');
    await api.get('/fast');
    slow.complete(refuse(401, 'unauthorized'));
    expect(await late, {'path': '/slow'});
    expect(server.to('POST /auth/refresh'), hasLength(1));
  });

  test('a refused refresh token signs out', () async {
    final server = FakeServer({'GET /a': onlyNew, 'POST /auth/refresh': (_) => refuse(401, 'invalid_refresh_token')});
    await expectLater(client(server).get('/a'), throwsA(ApiError.signedOut));
    expect(holder.tokens, isNull);
  });

  test('a failing or rate limited refresh keeps the session', () async {
    for (final status in [429, 503]) {
      final server = FakeServer({'GET /a': onlyNew, 'POST /auth/refresh': (_) => refuse(status, 'busy')});
      await expectLater(client(server).get('/a'), throwsA(isA<ApiError>().having((e) => e.status, 'status', status)));
      expect(holder.tokens!.refresh, 'refresh-1');
    }
  });

  test('no network is reported as offline, and a server error keeps its code and feature', () async {
    final server = FakeServer({'POST /x': (_) => refuse(402, 'plan_limit', feature: 'automationRules')});
    final api = client(server);
    await expectLater(api.post('/x', body: {}), throwsA(isA<ApiError>().having((e) => e.feature, 'feature', 'automationRules')));
    server.offline = true;
    await expectLater(api.post('/x', body: {}), throwsA(ApiError.offline));
  });

  test('leaving the live stream closes its connection although no event comes', () async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    addTearDown(() => server.close(force: true));
    final arrived = Completer<Socket>();
    server.listen((request) async => arrived.complete(await request.response.detachSocket()));
    final api = ApiClient(origin: 'http://127.0.0.1:${server.port}', holder: holder);
    final leave = Completer<void>();
    final ended = expectLater(api.events('/live', abort: leave.future), emitsError(ApiError.offline));
    final socket = await arrived.future;
    await Future<void>.delayed(const Duration(milliseconds: 100)); // The answer's head reaches the app.
    leave.complete();
    await socket.drain<void>().onError<SocketException>((_, _) {}).timeout(const Duration(seconds: 5));
    socket.destroy();
    await ended;
  });
}
