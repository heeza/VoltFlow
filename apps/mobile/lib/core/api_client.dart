import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../l10n/l10n.dart';

/// What went wrong, as the server's stable `error` code. [messageFor] in messages.dart turns it into a sentence.
class ApiError implements Exception {
  const ApiError(this.code, {this.status, this.feature});

  /// No answer arrived, so it is unknown whether the request took effect.
  static const offline = ApiError('offline');
  static const signedOut = ApiError('signed_out', status: 401);

  final String code;
  final int? status;

  /// Set with `plan_limit`: the feature the current plan does not include.
  final String? feature;

  bool get isPlanLimit => code == 'plan_limit';

  @override
  String toString() => 'ApiError($code, $status)';
}

class Tokens {
  const Tokens(this.access, this.refresh);
  final String access;
  final String refresh;

  static Tokens fromJson(Map<String, dynamic> json) =>
      Tokens(json['accessToken'] as String, json['refreshToken'] as String);
}

/// Where the current tokens live. The session controller implements it.
abstract interface class TokenHolder {
  Tokens? get tokens;
  Future<void> replaceTokens(Tokens tokens);

  /// The server no longer accepts [refused]. Ignored when newer tokens are already in place.
  Future<void> dropTokens(Tokens refused);
}

typedef Json = Map<String, dynamic>;

class ApiClient {
  ApiClient({required this.origin, required this.holder, http.Client? client}) : _http = client ?? http.Client();

  final String origin;
  final TokenHolder holder;
  final http.Client _http;
  Future<void>? _refreshing;

  static const _timeout = Duration(seconds: 20);

  /// A command can wake nothing, but Tesla itself may take a while to answer.
  static const commandTimeout = Duration(seconds: 45);

  Uri _uri(String path, [Map<String, String?>? query]) {
    final set = {for (final e in (query ?? const {}).entries) if (e.value != null) e.key: e.value!};
    final uri = Uri.parse('$origin/api/v1$path');
    return set.isEmpty ? uri : uri.replace(queryParameters: set);
  }

  Future<dynamic> get(String path, {Map<String, String?>? query}) => _send('GET', path, query: query);
  Future<dynamic> post(String path, {Object? body, Duration timeout = _timeout}) =>
      _send('POST', path, body: body, timeout: timeout);
  Future<dynamic> patch(String path, Object body) => _send('PATCH', path, body: body);
  Future<dynamic> put(String path, Object body) => _send('PUT', path, body: body);
  Future<dynamic> delete(String path, {Object? body}) => _send('DELETE', path, body: body);

  /// Sign-in and refresh carry no bearer token.
  Future<Tokens> tokensFrom(String path, Json body) async =>
      Tokens.fromJson(_decode(await _dispatch('POST', _uri(path), body: body)) as Json);

  Future<dynamic> _send(String method, String path,
      {Map<String, String?>? query, Object? body, Duration timeout = _timeout}) async {
    final used = _requireTokens();
    final uri = _uri(path, query);
    var response = await _dispatch(method, uri, body: body, token: used.access, timeout: timeout);
    if (response.statusCode == 401) {
      await _refresh(used);
      response = await _dispatch(method, uri, body: body, token: _requireTokens().access, timeout: timeout);
    }
    return _decode(response);
  }

  /// Server-sent events. Completes when the server or the network closes the stream; the caller reconnects.
  /// [abort] closes the connection at once. Only dropping the stream would keep it open until the next event.
  Stream<Json> events(String path, {Future<void>? abort}) async* {
    var used = _requireTokens();
    var response = await _open(path, used.access, abort);
    if (response.statusCode == 401) {
      await _refresh(used);
      used = _requireTokens();
      response = await _open(path, used.access, abort);
    }
    if (response.statusCode != 200) throw ApiError('http_${response.statusCode}', status: response.statusCode);
    final data = StringBuffer();
    try {
      await for (final line in response.stream.transform(utf8.decoder).transform(const LineSplitter())) {
        if (line.startsWith('data:')) {
          data.write(line.substring(5).trimLeft());
        } else if (line.isEmpty && data.isNotEmpty) {
          final event = jsonDecode(data.toString());
          data.clear();
          if (event is Json) yield event;
        }
      }
    } on http.ClientException {
      throw ApiError.offline;
    }
  }

  Future<http.StreamedResponse> _open(String path, String token, Future<void>? abort) async {
    final request = http.AbortableRequest('GET', _uri(path), abortTrigger: abort)
      ..headers.addAll({'Authorization': 'Bearer $token', 'Accept': 'text/event-stream'});
    try {
      return await _http.send(request).timeout(_timeout);
    } on Exception {
      throw ApiError.offline;
    }
  }

  Tokens _requireTokens() => holder.tokens ?? (throw ApiError.signedOut);

  /// Refresh tokens work once, so parallel 401s must share a single refresh call.
  Future<void> _refresh(Tokens used) {
    if (holder.tokens != null && holder.tokens!.access != used.access) return Future.value();
    return _refreshing ??= _doRefresh(used).whenComplete(() => _refreshing = null);
  }

  Future<void> _doRefresh(Tokens used) async {
    try {
      await holder.replaceTokens(await tokensFrom('/auth/refresh', {'refreshToken': used.refresh}));
    } on ApiError catch (error) {
      // Only a refusal ends the session. Being offline or rate limited must not sign anyone out.
      if (error.status != 401) rethrow;
      await holder.dropTokens(used);
      throw ApiError.signedOut;
    }
  }

  Future<http.Response> _dispatch(String method, Uri uri, {Object? body, String? token, Duration timeout = _timeout}) async {
    final request = http.Request(method, uri);
    request.headers['Accept-Language'] = languageTag;
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json; charset=utf-8';
      request.body = jsonEncode(body);
    }
    try {
      return await _http.send(request).then(http.Response.fromStream).timeout(timeout);
    } on Exception {
      throw ApiError.offline;
    }
  }

  dynamic _decode(http.Response response) {
    dynamic body;
    try {
      body = response.bodyBytes.isEmpty ? null : jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      body = null;
    }
    if (response.statusCode >= 200 && response.statusCode < 300) return body;
    final json = body is Json ? body : const <String, dynamic>{};
    final code = json['error'];
    throw ApiError(code is String ? code : 'http_${response.statusCode}',
        status: response.statusCode, feature: json['feature'] as String?);
  }

  void close() => _http.close();
}
