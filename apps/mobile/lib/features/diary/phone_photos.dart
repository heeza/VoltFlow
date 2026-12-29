import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// A chosen photo. [ref] is worth something only to the phone's side, until the next choice.
typedef Picked = ({String ref, DateTime? taken});

final phonePhotosProvider = Provider<PhonePhotos>((_) => PhonePhotos());

/// The phone's own photo picker, file picker and place names (Photos.kt, Photos.swift).
/// The picker shows the app only what the owner chooses, so no permission is asked for.
class PhonePhotos {
  static const _channel = MethodChannel('kr.voltflow.app/photos');

  /// The app's private folder. It is removed with the app.
  Future<String> folder() async => (await _channel.invokeMethod<String>('folder'))!;

  Future<List<Picked>> pick() async => [
        for (final p in await _channel.invokeListMethod<Map<dynamic, dynamic>>('pick') ?? const [])
          (ref: p['ref'] as String, taken: switch (p['taken']) { final int ms => DateTime.fromMillisecondsSinceEpoch(ms, isUtc: true), _ => null }),
      ];

  /// Writes the photo to [path], upright, at most 1800 pixels long and without the place it was taken.
  Future<void> save(String ref, String path) => _channel.invokeMethod('save', {'ref': ref, 'path': path});

  /// A copy of a file the owner picks, or null.
  Future<String?> open() => _channel.invokeMethod('open');

  /// The names of the city and of the neighbourhood there, as the phone's map service knows them.
  Future<({String? city, String? spot})> name(double lat, double lng, String language) async {
    final found = await _channel.invokeMapMethod<String, String?>('name', {'lat': lat, 'lng': lng, 'language': language});
    return (city: found?['city'], spot: found?['spot']);
  }
}
