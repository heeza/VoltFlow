import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:voltflow/app.dart';
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/providers.dart';
import 'package:voltflow/core/session.dart';
import 'package:voltflow/features/diary/diary.dart';
import 'package:voltflow/features/diary/outing.dart';
import 'package:voltflow/features/diary/phone_photos.dart';
import 'package:voltflow/features/pro/store.dart';
import 'package:voltflow/features/auth/social_sign_in.dart';
import 'package:voltflow/features/push/push_platform.dart';

/// 2026-12-23 18:00 in Korea.
final now = DateTime.utc(2026, 12, 23, 9);
String at(Duration before) => now.subtract(before).toIso8601String();

class MemoryTokens implements TokenStore {
  MemoryTokens([this.saved]);
  Tokens? saved;
  @override
  Future<Tokens?> read() async => saved;
  @override
  Future<void> write(Tokens tokens) async => saved = tokens;
  @override
  Future<void> clear() async => saved = null;
}

typedef Call = ({String method, String path, Map<String, String> query, dynamic body, String? token});
typedef Answer = ({int status, Object? body});

Answer ok(Object? body) => (status: 200, body: body);
Answer refuse(int status, String error, {String? feature}) => (status: status, body: {'error': error, 'feature': ?feature});

/// A server that answers from [routes], keyed 'METHOD /path'. An unknown route fails the test.
class FakeServer extends http.BaseClient {
  FakeServer(this.routes);
  final Map<String, FutureOr<Answer> Function(Call)> routes;
  final calls = <Call>[];
  bool offline = false;

  Iterable<Call> to(String route) => calls.where((c) => '${c.method} ${c.path}' == route);

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (offline) throw http.ClientException('no network');
    final path = request.url.path.replaceFirst('/api/v1', '');
    // The live stream stays open and silent.
    if (path.endsWith('/live')) return http.StreamedResponse(StreamController<List<int>>().stream, 200);
    final text = (request as http.Request).body;
    final Call call = (
      method: request.method,
      path: path,
      query: request.url.queryParameters,
      body: text.isEmpty ? null : jsonDecode(text),
      token: request.headers['Authorization']?.replaceFirst('Bearer ', ''),
    );
    calls.add(call);
    final route = routes['${call.method} $path'] ?? (throw TestFailure('Unexpected request: ${call.method} $path'));
    final answer = await route(call);
    return http.StreamedResponse(
        Stream.value(utf8.encode(answer.body == null ? '' : jsonEncode(answer.body))), answer.status);
  }
}

Map<String, FutureOr<Answer> Function(Call)> garage({
  Json state = const {},
  Json vehicle = const {},
  String plan = 'PRO',
  Json subscription = const {},
  Map<String, FutureOr<Answer> Function(Call)> more = const {},
}) =>
    {
      'GET /vehicles': (_) => ok([
            {'id': 'car', 'displayName': '모델 Y', 'virtualKeyPaired': true, 'telemetryEnabled': true, ...vehicle},
          ]),
      'GET /vehicles/car/state': (_) => ok({
            'state': 'ONLINE_IDLE', 'lastSeenAt': at(const Duration(minutes: 1)), 'batteryLevel': 72, 'estRangeKm': 312,
            'locked': true, 'sentryMode': true, 'insideTempC': 21, 'outsideTempC': 3, ...state,
          }),
      'GET /vehicles/car/charging-bay': (_) => ok({'bay': null}),
      'GET /vehicles/car/warranty': (_) => ok({'today': '2026-12-23', 'deliveredOn': null, 'odometerKm': null, 'kmPerDay': null, 'coverages': [], 'signs': [], 'faults': []}),
      'GET /vehicles/car/insurance': (_) => ok({'today': '2026-12-23', 'targetKm': 500, 'ratesAsOf': '2026-12-07', 'plan': null}),
      'GET /me/subscription': (_) => ok({'plan': plan, 'expires_at': null, 'stores': <String>[], ...subscription}),
      'GET /alerts/unread-count': (_) => ok({'count': 0}),
      'GET /locations': (_) => ok([]),
      'GET /me/location-consent': (_) => ok({'status': 'AGREED', 'changedAt': at(const Duration(days: 3))}),
      'GET /kr-charging/providers': (_) => ok([]),
      ...more,
    };

/// Without this the test font draws every letter as a square, twice as wide as the real one.
Future<void> loadAppFont() async {
  final loader = FontLoader('Wanted Sans')..addFont(rootBundle.load('assets/fonts/WantedSansVariable.ttf'));
  await loader.load();
}

/// Starts the whole app against [server], signed in unless [tokens] is replaced.
Future<MemoryTokens> pumpApp(WidgetTester tester, FakeServer server, {MemoryTokens? tokens, PushPlatform? phone, Store? store, SocialSignIn? social, Size size = const Size(390, 844)}) async {
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final saved = tokens ?? MemoryTokens(const Tokens('access', 'refresh'));
  await tester.pumpWidget(ProviderScope(
    overrides: [
      tokenStoreProvider.overrideWithValue(saved),
      if (phone != null) pushPlatformProvider.overrideWithValue(phone),
      if (social != null) socialSignInProvider.overrideWithValue(social),
      if (store != null) storeProvider.overrideWithValue(store),
      clockProvider.overrideWithValue(() => now),
      // Files need the real clock; test/diary_test.dart has it.
      diaryRootProvider.overrideWith((_) async => null),
      apiProvider.overrideWith((ref) => ApiClient(origin: 'http://server', holder: ref.read(sessionProvider.notifier), client: server)),
    ],
    child: const VoltFlowApp(),
  ));
  await tester.pumpAndSettle();
  return saved;
}

/// A phone with [photos], whose saved picture is the file in [picture].
class FakePhotos extends PhonePhotos {
  FakePhotos(this.root, {this.photos = const [], this.picture});
  final Directory root;
  List<Picked> photos;
  String? Function(String ref)? picture;
  String? backup;

  @override
  Future<String> folder() async => root.path;
  @override
  Future<List<Picked>> pick() async => photos;
  @override
  Future<void> save(String ref, String path) async {
    final from = picture?.call(ref);
    from == null ? File(path).writeAsStringSync('photo $ref') : File(from).copySync(path);
  }

  @override
  Future<String?> open() async => backup;
  @override
  Future<({String? city, String? spot})> name(double lat, double lng, String language) async => switch (lat) {
        // A map service answers in the language it is asked in.
        _ when language != 'ko' => (city: null, spot: null),
        > 37.9 => (city: '강릉시', spot: '주문진읍'),
        > 37.79 => (city: '강릉시', spot: '초당동'),
        > 37.75 => (city: '강릉시', spot: '견소동'),
        _ => (city: '평창군', spot: '대관령면'),
      };
}

/// The sample car's day at the sea with photos, words and names, without a file: tests without a real clock can't read one.
class KeptDiary extends DiaryBook {
  @override
  Future<Diary> build() async => Diary(
        photos: [for (final (i, stop) in ['sea0', 'sea0', 'sea0', 'sea1', 'sea2', 'sea2'].indexed) DiaryPhoto('$i.jpg', taken: now, stop: stop)],
        lines: const {'sea0': 'Schönes Wetter.'},
        found: const {
          'sea0': {'city': 'Gangneung-si', 'spot': 'Jumunjin-eup'}, 'sea1': {'city': 'Gangneung-si', 'spot': 'Chodang-dong'},
          'sea2': {'city': 'Gangneung-si', 'spot': 'Gyeonso-dong'}, 'sea3': {'city': 'Pyeongchang-gun', 'spot': 'Daegwallyeong-myeon'},
        },
      );
  @override
  String pathOf(DiaryPhoto photo) => '/nowhere/${photo.file}';
  @override
  Future<void> findNames(Outing outing) async {}
}
