import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:archive/archive_io.dart';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_client.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../demo/demo.dart';
import '../../l10n/l10n.dart';
import 'outing.dart';
import 'phone_photos.dart';

class DiaryPhoto {
  const DiaryPhoto(this.file, {this.taken, this.stop});
  DiaryPhoto.fromJson(Json j) : this(j['file'] as String, taken: DateTime.tryParse('${j['taken']}')?.toUtc(), stop: j['stop'] as String?);
  final String file;
  final DateTime? taken;

  /// Set when the owner put it at a stop by hand; otherwise the time decides.
  final String? stop;

  Json toJson() => {'file': file, 'taken': ?taken?.toIso8601String(), 'stop': ?stop};
}

/// What the owner keeps about the drives of one car. All of it stays on the phone.
class Diary {
  const Diary({this.photos = const [], this.lines = const {}, this.titles = const {}, this.names = const {}, this.found = const {}, this.drives = const {}});
  Diary.fromJson(Json j)
      : photos = [for (final p in j['photos'] as List) DiaryPhoto.fromJson(p as Json)],
        lines = Map.from(j['lines'] as Map),
        titles = Map.from(j['titles'] as Map),
        names = Map.from(j['names'] as Map),
        found = Map.from(j['found'] as Map),
        drives = Map.from(j['drives'] as Map);

  final List<DiaryPhoto> photos;

  /// By the drive that ended at the stop.
  final Map<String, String> lines;

  /// By the first drive of the outing.
  final Map<String, String> titles;

  /// What the owner calls a stop, and what the phone found: `{city, spot}`.
  final Map<String, String> names;
  final Map<String, dynamic> found;

  /// The drives of every outing that holds something, so that it still opens when the server no longer has them.
  final Map<String, dynamic> drives;

  Diary copyWith({List<DiaryPhoto>? photos, Map<String, String>? lines, Map<String, String>? titles, Map<String, String>? names, Map<String, dynamic>? found, Map<String, dynamic>? drives}) =>
      Diary(photos: photos ?? this.photos, lines: lines ?? this.lines, titles: titles ?? this.titles, names: names ?? this.names, found: found ?? this.found, drives: drives ?? this.drives);

  Json toJson() => {'version': 1, 'photos': photos, 'lines': lines, 'titles': titles, 'names': names, 'found': found, 'drives': drives};

  bool keeps(String driveId) => lines.containsKey(driveId) || names.containsKey(driveId) || photos.any((p) => p.stop == driveId);

  /// The photos of each stop, in the order they were taken.
  Map<String, List<DiaryPhoto>> placed(Outing outing, DateTime now) {
    final out = <String, List<DiaryPhoto>>{};
    for (final p in photos) {
      final stop = p.stop != null ? outing.visits.where((s) => s.leg.drives.any((d) => d.id == p.stop)).firstOrNull : p.taken == null ? null : stopAt(outing, p.taken!, now);
      if (stop != null) (out[stop.id] ??= []).add(p);
    }
    for (final list in out.values) {
      list.sort((a, b) => (a.taken ?? DateTime.utc(2100)).compareTo(b.taken ?? DateTime.utc(2100)));
    }
    return out;
  }
}

/// Thrown when a chosen file is not a diary.
class NotADiary implements Exception {}

/// Where the diaries of this phone live. Null where there is no such place, as in a browser.
final diaryRootProvider = FutureProvider<Directory?>((ref) async {
  if (kIsWeb) return null;
  try {
    // The sample car's diary stays apart from the real one.
    final name = ref.watch(demoProvider) == null ? 'diary' : 'sample-diary';
    return Directory('${await ref.watch(phonePhotosProvider).folder()}/$name');
  } on Exception {
    return null;
  }
}, retry: (_, _) => null);

class DiaryBook extends AsyncNotifier<Diary> {
  Directory? _folder;
  Future<void> _writing = Future.value();

  @override
  Future<Diary> build() async {
    final car = ref.watch(vehicleProvider.select((v) => v?.id)), root = await ref.watch(diaryRootProvider.future);
    _folder = car == null || root == null ? null : Directory('${root.path}/${car.replaceAll(RegExp('[^A-Za-z0-9-]'), '_')}');
    return _folder == null ? const Diary() : _read(_folder!);
  }

  static Future<Diary> _read(Directory folder) async {
    // The second name holds the state before the last write, in case the phone went out in the middle of it.
    for (final name in ['diary.json', 'diary.old']) {
      final file = File('${folder.path}/$name');
      if (!await file.exists()) continue;
      try {
        return Diary.fromJson(jsonDecode(await file.readAsString()) as Json);
      } on Object catch (error) {
        debugPrint('diary: $name is unreadable: ${error.runtimeType}');
      }
    }
    return const Diary();
  }

  String pathOf(DiaryPhoto photo) => '${_folder!.path}/${photo.file}';

  Future<void> _keep(Diary next) {
    state = AsyncData(next);
    final folder = _folder;
    if (folder == null) return Future.value();
    final text = jsonEncode(next);
    // One write at a time, in order. A failed one must not stop the next.
    return _writing = _writing.catchError((_) {}).then((_) async {
      await folder.create(recursive: true);
      final file = File('${folder.path}/diary.json'), fresh = File('${folder.path}/diary.new');
      await fresh.writeAsString(text, flush: true);
      if (await file.exists()) await file.rename('${folder.path}/diary.old');
      await fresh.rename(file.path);
    });
  }

  Map<String, dynamic> _with(Outing outing) => {..._now.drives, for (final d in outing.drives) d.id: d.toJson()};
  Diary get _now => state.value ?? const Diary();

  static Map<String, String> _set(Map<String, String> all, String key, String text) {
    final next = {...all};
    text.trim().isEmpty ? next.remove(key) : next[key] = text;
    return next;
  }

  Future<void> write(Outing outing, String stop, String text) => _keep(_now.copyWith(lines: _set(_now.lines, stop, text), drives: _with(outing)));
  Future<void> rename(Outing outing, String stop, String text) => _keep(_now.copyWith(names: _set(_now.names, stop, text.trim()), drives: _with(outing)));
  Future<void> retitle(Outing outing, String text) => _keep(_now.copyWith(titles: _set(_now.titles, outing.id, text.trim()), drives: _with(outing)));

  /// Takes the chosen photos over into the app. With [stop] they all go there, otherwise each goes where its time says.
  Future<({Set<String> added, int left})> add(Outing outing, List<Picked> picked, {String? stop, void Function(int done)? onProgress}) async {
    final phone = ref.read(phonePhotosProvider), folder = _folder!, now = ref.read(clockProvider)();
    await folder.create(recursive: true);
    final photos = [..._now.photos], added = <String>{};
    var left = 0;
    Object? failure;
    for (final (i, p) in picked.indexed) {
      onProgress?.call(i);
      if (stop == null && (p.taken == null || stopAt(outing, p.taken!, now) == null)) {
        left++;
        continue;
      }
      final fresh = File('${folder.path}/new.jpg');
      try {
        await phone.save(p.ref, fresh.path);
        final name = '${sha1.convert(await fresh.readAsBytes())}.jpg';
        await fresh.rename('${folder.path}/$name');
        // The same photo once more only moves.
        photos
          ..removeWhere((old) => old.file == name)
          ..add(DiaryPhoto(name, taken: p.taken, stop: stop));
        added.add(name);
      } on Exception catch (error) {
        failure = error;
      }
    }
    if (added.isEmpty && failure != null) throw failure;
    if (added.isNotEmpty) await _keep(_now.copyWith(photos: photos, drives: _with(outing)));
    return (added: added, left: left);
  }

  Future<void> remove(DiaryPhoto photo) async {
    await _keep(_now.copyWith(photos: [for (final p in _now.photos) if (p.file != photo.file) p]));
    final file = File(pathOf(photo));
    if (await file.exists()) await file.delete();
  }

  final _asked = <String>{};

  /// Asks the phone what the places of an outing are called, once each. Places with a name of the owner's are not asked for.
  Future<void> findNames(Outing outing) async {
    final phone = ref.read(phonePhotosProvider);
    final found = <String, dynamic>{};
    for (final s in outing.visits) {
      final point = s.point;
      if (point == null || s.place != null || _now.names.containsKey(s.id) || _now.found.containsKey(s.id) || !_asked.add(s.id)) continue;
      try {
        final name = await phone.name(point.lat, point.lng, languageTag);
        if (name.city != null || name.spot != null) found[s.id] = {'city': name.city, 'spot': name.spot};
      } on Exception {
        // Without a connection the stop stays nameless until the next look.
        _asked.remove(s.id);
      }
      if (!ref.mounted) return;
    }
    if (found.isNotEmpty) await _keep(_now.copyWith(found: {..._now.found, ...found}));
  }

  /// The owner no longer wants the car's places kept: only times, distances, photos and words stay.
  static Future<void> forgetPlaces(Directory root) async {
    if (!await root.exists()) return;
    await for (final folder in root.list()) {
      if (folder is! Directory) continue;
      final diary = await _read(folder), file = File('${folder.path}/diary.json');
      final next = diary.copyWith(found: const {}, drives: {
        for (final MapEntry(:key, :value) in diary.drives.entries)
          key: {...value as Map, 'startLat': null, 'startLng': null, 'endLat': null, 'endLng': null},
      });
      await file.writeAsString(jsonEncode(next), flush: true);
      final old = File('${folder.path}/diary.old');
      if (await old.exists()) await old.delete();
    }
  }

  /// One file with everything in it, for keeping somewhere else.
  Future<File> pack() async {
    await _writing;
    final folder = _folder!, out = await Directory.systemTemp.createTemp('diary');
    final day = DateTime.now().toIso8601String().substring(0, 10), path = '${out.path}/voltflow-diary-$day.zip';
    final zip = ZipFileEncoder()..create(path, level: ZipFileEncoder.store);
    zip.addArchiveFile(ArchiveFile.string('diary.json', jsonEncode(_now)));
    for (final p in _now.photos) {
      final file = File('${folder.path}/${p.file}');
      if (await file.exists()) await zip.addFile(file, p.file);
    }
    await zip.close();
    return File(path);
  }

  /// Puts what a file from [pack] holds next to what is here already. What is here wins. Returns the number of new photos.
  Future<int> unpack(String path) async {
    final folder = _folder!, input = InputFileStream(path);
    try {
      final Archive zip;
      final Diary old;
      try {
        zip = ZipDecoder().decodeStream(input);
        old = Diary.fromJson(jsonDecode(utf8.decode(zip.findFile('diary.json')!.content)) as Json);
      } on Object {
        throw NotADiary();
      }
      await folder.create(recursive: true);
      final here = {for (final p in _now.photos) p.file}, photos = [..._now.photos];
      for (final p in old.photos) {
        // The names are ours; anything else could write outside the folder.
        if (here.contains(p.file) || !RegExp(r'^[0-9a-f]{40}\.jpg$').hasMatch(p.file)) continue;
        final bytes = zip.findFile(p.file)?.content;
        if (bytes == null) continue;
        await File('${folder.path}/${p.file}').writeAsBytes(bytes);
        photos.add(p);
      }
      final added = photos.length - here.length;
      await _keep(Diary(
        photos: photos,
        lines: {...old.lines, ..._now.lines}, titles: {...old.titles, ..._now.titles}, names: {...old.names, ..._now.names},
        found: {...old.found, ..._now.found}, drives: {...old.drives, ..._now.drives},
      ));
      return added;
    } finally {
      await input.close();
    }
  }
}

final diaryProvider = AsyncNotifierProvider<DiaryBook, Diary>(DiaryBook.new, retry: (_, _) => null);

/// Erases every diary on this phone, once the account is gone. To be taken while the screen still stands.
Future<void> Function() diaryEraser(WidgetRef ref) {
  final container = ProviderScope.containerOf(ref.context, listen: false);
  return () async {
    final root = await container.read(diaryRootProvider.future);
    if (root != null && await root.exists()) await root.delete(recursive: true);
    container.invalidate(diaryProvider);
  };
}

/// Goes with withdrawing the consent to the car's location.
Future<void> forgetDiaryPlaces(WidgetRef ref) async {
  final root = await ref.read(diaryRootProvider.future);
  if (root != null) await DiaryBook.forgetPlaces(root);
  ref.invalidate(diaryProvider);
}

/// The outings of the drives loaded so far and of everything kept, newest first.
final outingsProvider = Provider.autoDispose<List<Outing>>((ref) {
  final diary = ref.watch(diaryProvider).value ?? const Diary(), places = ref.watch(placesProvider).value ?? const <Place>[];
  final loaded = ref.watch(drivesProvider).value?.items ?? const <Drive>[];
  return outingsOf([for (final d in diary.drives.values) Drive.fromJson(d as Json), ...loaded], places, kept: diary.keeps);
});

/// What a stop is called: the owner's word, the saved place, or what the phone found.
String stopName(Stop stop, Diary diary) =>
    diary.names[stop.id] ?? stop.place?.name ?? _found(diary, stop, 'spot') ?? _found(diary, stop, 'city') ?? tr.diaryStop;

String? _found(Diary diary, Stop stop, String part) => (diary.found[stop.id] as Map?)?[part] as String?;

String outingTitle(Outing outing, Diary diary) {
  if (diary.titles[outing.id] case final own?) return own;
  final far = outing.farthest;
  if (far == null) return tr.diaryDay;
  final city = _found(diary, far, 'city');
  final place = diary.names[far.id] ?? far.place?.name ?? (outing.trip && city != null ? shortCity(city) : _found(diary, far, 'spot') ?? city);
  if (place == null) return tr.diaryDay;
  return outing.days > 1 ? tr.diaryDaysAt(place: place, n: outing.days) : tr.diaryVisited(place: place);
}

/// '강릉시' is '강릉' when people talk about where they went.
String shortCity(String city) => RegExp(r'^([가-힣]{2,}?)(특별자치시|특별시|광역시|시|군)$').firstMatch(city)?.group(1) ?? city;
