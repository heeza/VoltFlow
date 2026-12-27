import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter_scene/scene.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:vector_math/vector_math.dart' as vm;

import '../../l10n/l10n.dart';
import 'garage_art.dart';

/// What the camera looks at. The order is the order of the buttons.
enum GarageView { money, battery, charging, control }

/// Where the camera stands: angles in radians, distance in metres.
class _Shot {
  const _Shot(this.yaw, this.pitch, this.distance, this.x, this.y, this.z, {required this.light});
  final double yaw, pitch, distance, x, y, z, light;
}

const _shots = {
  GarageView.money: _Shot(.13, .50, 21.6, -.22, .2, 1.95, light: 1),
  GarageView.battery: _Shot(-.74, .50, 18.2, 0, .35, .05, light: .30),
  GarageView.charging: _Shot(.96, .36, 18.4, .95, .3, -.2, light: 0),
  GarageView.control: _Shot(-.58, .13, 17.6, 0, .55, .1, light: 1),
};

/// A body colour: linear paint, metalness and roughness.
class CarPaint {
  const CarPaint(this.id, this.color, this.metallic, this.roughness);

  /// What the phone stores. Phones in use hold the Korean names, so these never change.
  final String id;
  final ui.Color color;
  final double metallic, roughness;

  String get name => switch (id) {
        '회색' => tr.grey,
        '검정' => tr.black,
        '파랑' => tr.blue,
        '빨강' => tr.red,
        _ => tr.white,
      };

  static const _storage = FlutterSecureStorage();
  static const _key = 'garage_paint';

  /// The colour picked on this phone. The server does not know the car's colour.
  static Future<CarPaint> saved() async {
    try {
      final name = await _storage.read(key: _key);
      return all.firstWhere((p) => p.id == name, orElse: () => all.first);
    } on Exception {
      return all.first;
    }
  }

  static Future<void> save(CarPaint paint) async {
    try {
      await _storage.write(key: _key, value: paint.id);
    } on Exception {
      // The colour still holds until the app closes.
    }
  }

  static const all = [
    CarPaint('흰색', ui.Color(0xFFE9EDEB), 0, .16),
    CarPaint('회색', ui.Color(0xFF3A4147), .6, .2),
    CarPaint('검정', ui.Color(0xFF0C0D0F), .1, .08),
    CarPaint('파랑', ui.Color(0xFF1B4A86), .55, .2),
    CarPaint('빨강', ui.Color(0xFF9F1016), .5, .2),
  ];
}

double _clamp(double x, [double a = 0, double b = 1]) => x < a ? a : (x > b ? b : x);
double _mix(double a, double b, double t) => a + (b - a) * t;
double _smooth(double t) => t * t * (3 - 2 * t);
vm.Vector3 _linear(ui.Color c) {
  double f(double v) => v <= .04045 ? v / 12.92 : math.pow((v + .055) / 1.055, 2.4).toDouble();
  return vm.Vector3(f(c.r), f(c.g), f(c.b));
}

/// The parking bay in 3D: the car, the paint on the floor, the lamps and the camera.
///
/// The screen sets the targets ([view], [money], [fill] and so on); [tick] moves everything towards them.
/// Lengths are metres. The car's nose points to +z and its middle stands on the origin.
class GarageScene {
  GarageScene._(this._art);

  static Future<GarageScene>? _loading;

  /// The scene is built once and kept, so coming back to the tab is instant.
  static Future<GarageScene> load() => _loading ??= _build().onError((error, stack) {
        _loading = null;
        return Future.error(error!, stack);
      });

  static Future<GarageScene> _build() async {
    await Scene.initializeStaticResources();
    final garage = GarageScene._(await GarageArt.draw())..paint = await CarPaint.saved();
    await garage._assemble();
    return garage;
  }

  final GarageArt _art;
  final scene = Scene();

  // ---- targets, set by the screen ----
  GarageView view = GarageView.money;
  double money = 0;
  double fill = 0;
  double health = 1;
  CarPaint paint = CarPaint.all.first;
  bool warm = false;
  bool still = false;

  /// Minutes painted as a clock in place of the money, or null.
  int? minutes;
  bool urgent = false;

  /// The text under the money.
  String caption = '';

  /// Whether an amount is painted on the floor at all.
  bool figure = true;

  /// The charger is feeding the car.
  /// Most lamps are out: the car is not connected.
  bool dimmed = false;
  bool plugged = false;

  /// The level the charging view aims for, 0 to 1. Up to there the bay is painted faintly.
  double goal = .8;

  void pulse() => _pulse = 1;
  void blink() => _flash = 1.6;

  // ---- touch ----
  double _dragYaw = 0, _dragPitch = 0, _spin = 0, _zoom = 1;
  bool _held = false;
  double _awake = 5;

  /// Draws at full speed for a moment, for a change that comes without a touch.
  void wake() => _awake = math.max(_awake, 1.5);

  void hold() {
    _held = true;
    _spin = 0;
    _awake = 1.5;
  }

  void drag(double dx, double dy, double scale) {
    _dragYaw -= dx * .0085;
    _dragPitch = _clamp(_dragPitch + dy * .005, -.5, 1.1);
    _zoom = _clamp(_zoom / scale, .6, 1.25);
    _awake = 1.5;
  }

  void release(double velocity) {
    _held = false;
    _spin = -velocity * .0085;
  }

  void show(GarageView next) {
    view = next;
    _dragYaw = _dragYaw - (_dragYaw / (2 * math.pi)).round() * 2 * math.pi;
    _recentre = true;
    _spin = 0;
    _awake = 3;
  }

  /// Something is moving that deserves every frame the screen can show.
  bool get lively => _held || _awake > 0 || _intro < 5;

  // ---- parts ----
  final _solid = <FmatMaterial>[];
  final _shells = <FmatMaterial>[];
  late final FmatMaterial _paint, _seats, _drl, _red, _bay, _cable, _cells, _glass, _inside;
  late final EnvironmentMap _lightsOn, _lightsOff, _lightsFloor;
  late final PhysicallyBasedMaterial _floor;
  final _room = Node(name: 'room');
  final _back = Node(name: 'back wall');
  final _car = Node(name: 'car');
  final _ghost = Node(name: 'x-ray');
  final _pack = Node(name: 'battery');
  final _lamps = <({UnlitMaterial material, int row, Node node})>[];
  final _headlights = <Sprite>[], _taillights = <Sprite>[], _beams = <UnlitMaterial>[];
  late final Node _cableNode, _plug, _plateFront, _plateRear;
  late final Sprite _portGlow, _boxGlow;
  late final PointLight _chargeLight;
  late final UnlitMaterial _shadow;
  late final FloorMoney _figure;
  late final double _cableLength;

  Future<void> _assemble() async {
    final car = <String, List<Geometry>>{};
    void collect(Node node) {
      final mesh = node.mesh;
      if (mesh != null) (car[node.name] ??= []).addAll([for (final p in mesh.primitives) p.geometry]);
      node.children.forEach(collect);
    }

    final parts = await Future.wait<Object>([
      loadScene('assets/garage3d/car.glb'),
      EnvironmentMap.fromEquirectImageAsset(assetPath: 'assets/garage3d/lights_on.hdr'),
      EnvironmentMap.fromEquirectImageAsset(assetPath: 'assets/garage3d/lights_off.hdr'),
      // The tubes would burn white spots into the glossy floor, so it mirrors dimmer ones.
      EnvironmentMap.fromEquirectImageAsset(assetPath: 'assets/garage3d/lights_floor.hdr'),
      for (final name in ['bay', 'cable', 'cells', 'glass', 'inside']) loadFmatMaterial('assets/garage3d/$name.fmat'),
    ]);
    collect(parts[0] as Node);
    _lightsOn = parts[1] as EnvironmentMap;
    _lightsOff = parts[2] as EnvironmentMap;
    _lightsFloor = parts[3] as EnvironmentMap;
    _bay = parts[4] as FmatMaterial;
    _cable = parts[5] as FmatMaterial;
    _cells = parts[6] as FmatMaterial;
    _glass = parts[7] as FmatMaterial;
    _inside = parts[8] as FmatMaterial;

    scene
      ..environment = _lightsOn
      ..exposure = 1.32
      ..toneMapping = ToneMappingMode.aces
      ..add(_room)
      ..add(_car)
      ..add(_ghost)
      ..add(_pack);
    scene.fog
      ..enabled = true
      ..mode = FogMode.linear;

    _buildRoom();
    _buildCharger();
    await _buildCar(car);
    _figure = FloorMoney(_art, _room);
  }

  Node _add(Node parent, Geometry geometry, Material material, double x, double y, double z, {vm.Quaternion? turn}) {
    final node = Node(mesh: Mesh(geometry, material))..position = vm.Vector3(x, y, z);
    if (turn != null) node.rotation = turn;
    parent.add(node);
    return node;
  }

  static final _upright = vm.Quaternion.axisAngle(vm.Vector3(1, 0, 0), math.pi / 2);

  static PhysicallyBasedMaterial _surface(ui.Color color, double roughness, {TextureSource? map, TextureSource? grain}) {
    final c = _linear(color);
    return PhysicallyBasedMaterial()
      ..baseColorFactor = vm.Vector4(c.x, c.y, c.z, 1)
      ..baseColorTexture = map
      ..metallicRoughnessTexture = grain
      ..metallicFactor = 0
      ..roughnessFactor = roughness;
  }

  static UnlitMaterial _light(ui.Color color, {TextureSource? map, MaterialBlending? blending, double order = 0}) {
    final c = _linear(color);
    final material = UnlitMaterial(colorTexture: map)..baseColorFactor = vm.Vector4(c.x, c.y, c.z, 1);
    if (blending != null) {
      material
        ..alphaMode = AlphaMode.blend
        ..blending = blending;
    }
    return material..renderOrder = order;
  }

  void _buildRoom() {
    const wide = 2.95, near = 2.85, far = -2.95, middle = (near + far) / 2;
    final floor = _floor = _surface(const ui.Color(0xFF414A49), .66, grain: _art.grain)
      ..alphaMode = AlphaMode.blend
      ..renderOrder = -10
      ..metallicRoughnessTextureTransform = TextureTransform(scale: vm.Vector2(5, 7));
    floor.baseColorFactor = floor.baseColorFactor.clone()..w = .90;
    _add(_room, PlaneGeometry(width: 30, depth: 40), floor, 0, 0, -2);
    floor.environment = _lightsFloor;
    _bay.renderOrder = -9;
    _add(_room, PlaneGeometry(width: wide, depth: near - far), _bay, 0, .004, middle);

    final white = _surface(const ui.Color(0xFFEEF3F0), .5);
    void line(double w, double l, double x, double z) => _add(_room, PlaneGeometry(width: w, depth: l), white, x, .006, z);
    for (final side in const [-1.0, 1.0]) {
      line(.13, near - far + .07, side * (wide / 2 + .065), middle);
      line(.13, near - far, side * 4.5, middle);
      _add(_room, CuboidGeometry(vm.Vector3(.62, .11, .16)), _surface(const ui.Color(0xFFFFFFFF), .55, map: _art.curb), side * .72, .055, -2.42);
    }
    line(wide + .26, .13, 0, far);

    _shadow = _light(const ui.Color(0xFF000000), map: _art.shadow, blending: MaterialBlending.normal, order: -8);
    _add(_room, PlaneGeometry(width: 3.4, depth: 6.6), _shadow, 0, .009, 0);

    _room.add(_back);
    _add(_back, PlaneGeometry(width: 30, depth: 3.6), _surface(const ui.Color(0xFF6A7671), .85), 0, 1.8, -3.75, turn: _upright);
    _add(_back, PlaneGeometry(width: 30, depth: .62), _surface(const ui.Color(0xFF00764D), .6), 0, .95, -3.74, turn: _upright);
    final sign = _surface(const ui.Color(0xFFFFFFFF), .7, map: _art.sign)
      ..alphaMode = AlphaMode.blend
      ..renderOrder = -7;
    _add(_back, PlaneGeometry(width: 2.1, depth: .525), sign, -.1, .95, -3.73, turn: _upright);
    final concrete = _surface(const ui.Color(0xFF75827D), .8);
    final guard = _surface(const ui.Color(0xFFFFFFFF), .6, map: _art.guard);
    for (final x in const [-3.75, 4.1]) {
      _add(_room, CuboidGeometry(vm.Vector3(.7, 3.6, .7)), concrete, x, 1.8, -3);
      _add(_room, CuboidGeometry(vm.Vector3(.72, 1.1, .72)), guard, x, .75, -3);
    }
    final tube = CuboidGeometry(vm.Vector3(.13, .05, 2.2));
    for (final x in const [-2.1, 2.1]) {
      for (var row = 0; row < 5; row++) {
        final material = _light(const ui.Color(0xFF000000));
        _lamps.add((material: material, row: row, node: _add(_room, tube, material, x, 3.35, row * 3.0 - 7)));
      }
    }
  }

  static final _port = vm.Vector3(.845, .955, -2.03);

  void _buildCharger() {
    const x = 2.35, y = 1.15, z = -3.58;
    _add(_back, CuboidGeometry(vm.Vector3(.42, .72, .2)), _surface(const ui.Color(0xFFF3F6F5), .35), x, y, z);
    _add(_back, PlaneGeometry(width: .34, depth: .5), _surface(const ui.Color(0xFF0A0F0D), .12), x, y + .06, z + .102, turn: _upright);
    _add(_back, PlaneGeometry(width: .22, depth: .035), _light(const ui.Color(0xFF16B67D)), x, y + .2, z + .106, turn: _upright);
    _boxGlow = _glow(_back, const ui.Color(0xFF1DFFAB), 1.3, 1.3, x, y + .2, z + .2);

    final path = CatmullRomPath([
      vm.Vector3(2.35, .85, -3.46), vm.Vector3(2.32, .35, -3.2), vm.Vector3(2.12, .05, -2.75), vm.Vector3(1.75, .045, -2.25),
      vm.Vector3(1.42, .22, -1.98), vm.Vector3(1.22, .75, -1.98), vm.Vector3(1.04, .965, -2.02), _port,
    ], alpha: .5);
    _cableLength = path.length;
    _cable.parameters.setFloat('reach', _cableLength);
    _cableNode = _add(_room, TubeGeometry(path, radius: .021, radialSegments: 10, stations: 90), _cable, 0, 0, 0);
    _plug = _add(_room, CapsuleGeometry(radius: .036, height: .13), _surface(const ui.Color(0xFFF1F4F3), .3), .95, .965, -2.03,
        turn: vm.Quaternion.axisAngle(vm.Vector3(0, 0, 1), math.pi / 2));
    _portGlow = _glow(_room, const ui.Color(0xFF1DFFAB), .9, .9, _port.x + .06, _port.y, _port.z);
    final tint = _linear(const ui.Color(0xFF1DFFAB));
    _chargeLight = PointLight(color: tint, intensity: 0, range: 6);
    _room.add(Node()
      ..position = vm.Vector3(1.9, .7, -2.6)
      ..addComponent(PointLightComponent(_chargeLight)));
  }

  Sprite _glow(Node parent, ui.Color color, double w, double h, double x, double y, double z) {
    final c = _linear(color);
    final sprite = Sprite(texture: _art.glow, width: w, height: h, color: vm.Vector4(c.x, c.y, c.z, 0), blending: MaterialBlending.additive);
    sprite.material.renderOrder = 6;
    parent.add(Node(mesh: sprite.mesh)..position = vm.Vector3(x, y, z));
    return sprite;
  }

  static void _shine(Sprite sprite, double amount) => sprite.color = sprite.color.clone()..w = amount;

  Future<FmatMaterial> _part(ui.Color color, double roughness, [double metallic = 0]) async {
    final material = await loadFmatMaterial('assets/garage3d/car.fmat');
    material.parameters
      ..setVec3('color', _linear(color))
      ..setFloat('roughness', roughness)
      ..setFloat('metallic', metallic);
    _solid.add(material);
    return material;
  }

  Future<FmatMaterial> _shell(double strength) async {
    final material = await loadFmatMaterial('assets/garage3d/shell.fmat');
    material.parameters.setFloat('strength', strength);
    _shells.add(material);
    return material;
  }

  Future<void> _buildCar(Map<String, List<Geometry>> car) async {
    const black = ui.Color(0xFF000000);
    _paint = await _part(paint.color, paint.roughness);
    _seats = await _part(const ui.Color(0xFFCFD0CB), .7);
    _drl = await _part(black, .2);
    _red = await _part(const ui.Color(0xFF3A0303), .2);
    final mirrorGlass = await _part(const ui.Color(0xFF070B0A), .04);
    final solid = <String, Material>{
      'body_paint': _paint, 'mirror_paint': _paint, 'seats': _seats, 'body_drl': _drl, 'body_red': _red, 'body_glass': _glass,
      'body_roof': await _part(const ui.Color(0xFF070A09), .05),
      'body_trim': await _part(const ui.Color(0xFF0B0F0E), .16),
      'body_clad': await _part(const ui.Color(0xFF2B3230), .55),
      'body_well': await _part(const ui.Color(0xFF050706), .95),
      'body_gap': await _part(const ui.Color(0xFF040505), .9),
      'body_lamp': await _part(const ui.Color(0xFF0A0E0D), .08),
      'tyre': await _part(const ui.Color(0xFF121514), .82),
      'wheel_dark': await _part(const ui.Color(0xFF16191A), .36, .35),
      'wheel_bright': await _part(const ui.Color(0xFFC9D0D0), .24, .95),
      'mirror_dark': await _part(const ui.Color(0xFF0B0F0E), .2),
      'dash': await _part(const ui.Color(0xFF1A1F1D), .7),
    };
    final strong = await _shell(1), soft = await _shell(.55);
    final ghosts = <String, Material>{
      for (final name in const ['body_paint', 'mirror_paint', 'body_lamp', 'wheel_bright']) name: strong,
      for (final name in const ['body_glass', 'body_roof', 'body_trim', 'tyre', 'seats', 'dash']) name: soft,
    };
    const lined = {'body_paint', 'body_trim', 'body_clad'};
    // The floor hides these in the mirror image.
    const unseen = {'seats', 'dash', 'body_gap', 'body_well', 'wheel_dark'};

    // The model is one half of the car with its nose at x = 0; the other half is the same mesh, mirrored.
    void half(Node parent, double side, Map<String, Material> materials, {bool lining = false, Set<String> skip = const {}}) {
      final body = Node()..scale = vm.Vector3(1, 1, side);
      for (final MapEntry(key: name, value: geometries) in car.entries) {
        final material = materials[name];
        if (material == null || skip.contains(name)) continue;
        final wheel = name.startsWith('tyre') || name.startsWith('wheel');
        for (final geometry in geometries) {
          if (wheel) {
            for (final x in const [.90, 3.94]) {
              _add(body, geometry, material, x, .355, -.815);
            }
          } else {
            _add(body, geometry, material, 0, 0, 0);
            if (lining && lined.contains(name)) _add(body, geometry, _inside, 0, 0, 0);
          }
        }
      }
      parent.add(body);
    }

    final turn = vm.Quaternion.axisAngle(vm.Vector3(0, 1, 0), math.pi / 2);
    Node placed(Node parent) {
      final node = Node()
        ..position = vm.Vector3(0, 0, 2.488)
        ..rotation = turn;
      parent.add(node);
      return node;
    }

    final body = placed(_car), rays = placed(_ghost);
    for (final side in const [1.0, -1.0]) {
      half(body, side, solid, lining: true);
      half(rays, side, ghosts);
    }
    // The wet-looking floor is translucent; what it mirrors is the car upside down below it.
    final below = Node()..scale = vm.Vector3(1, -1, 1);
    _car.add(below);
    final mirrored = placed(below);
    for (final side in const [1.0, -1.0]) {
      half(mirrored, side, {...solid, 'body_glass': mirrorGlass}, skip: unseen);
    }

    final plate = _surface(const ui.Color(0xFFFFFFFF), .5, map: _art.plate);
    final sheet = PlaneGeometry(width: .52, depth: .11);
    _plateFront = _add(_car, sheet, plate, 0, .475, 2.512, turn: _upright);
    _plateRear = _add(_car, sheet, plate, 0, .80, -2.44, turn: vm.Quaternion.axisAngle(vm.Vector3(0, 1, 0), math.pi) * _upright);

    for (final side in const [-1.0, 1.0]) {
      _headlights.add(_glow(_car, const ui.Color(0xFFEAF4FF), 1.15, .5, side * .76, .86, 2.31));
      _taillights.add(_glow(_car, const ui.Color(0xFFFF2A1C), 1.1, .45, side * .61, 1.03, -2.46));
      final beam = _light(const ui.Color(0xFFFFF3DA), map: _art.beam, blending: MaterialBlending.additive, order: -4);
      _beams.add(beam);
      _add(_room, PlaneGeometry(width: 1.7, depth: 4.6), beam, side * .72, .014, 4.75);
    }
    _headlights.add(_glow(_car, const ui.Color(0xFFDCEBFF), 2.6, .16, 0, .832, 2.53));

    final cells = InstancedMesh(geometry: CuboidGeometry(vm.Vector3(.205, .085, .108)), material: _cells);
    for (var row = 0; row < 18; row++) {
      for (var column = 0; column < 6; column++) {
        cells.addInstance(vm.Matrix4.translationValues((column - 2.5) * .225, .245, 1.128 - row * .128));
      }
    }
    _pack.add(Node()..addComponent(InstancedMeshComponent(cells)));
    final tray = await _part(const ui.Color(0xFF31403A), .4, .6);
    tray.parameters.setFloat('side', -1);
    _add(_pack, CuboidGeometry(vm.Vector3(1.44, .03, 2.42)), tray, 0, .185, .038);
  }

  // ---- motion ----
  double _time = 0, _intro = 0, _flash = 0, _pulse = 0;
  bool _recentre = false;
  double _lights = 0, _scan = 0, _wire = 0, _standby = 0, _level = 0, _won = 0, _left = 0, _glowing = 0, _aim = 0, _drlNow = 0;
  double _yaw = .95, _pitch = .12, _distance = 9.5, _x = 0, _y = .7, _z = 1.5, _dolly = 1;
  late vm.Vector3 _body = _linear(paint.color);
  late double _bodyMetal = paint.metallic, _bodyRough = paint.roughness;
  bool _dark = false;
  double _cut = 9;

  void tick(double seconds) {
    final dt = math.min(seconds, .05);
    double damp(double from, double to, double speed) => still ? to : _mix(from, to, 1 - math.exp(-speed * dt));
    _time += dt;
    _intro += still ? 9 : dt;
    _awake = math.max(0, _awake - dt);
    final shot = _shots[view]!;
    final charging = view == GarageView.charging, battery = view == GarageView.battery, control = view == GarageView.control;

    // Lamps come on one after another, then flicker once.
    _lights = damp(_lights, shot.light * (dimmed ? .35 : 1) * _smooth(_clamp((_intro - .35) / 1.6)), 3);
    final (cameraY, cameraZ) = _moveCamera(shot, dt, damp);
    final lampsSeen = _clamp((3.15 - cameraY) * 1.6);
    for (final lamp in _lamps) {
      final on = _clamp((_intro - .25 - (4 - lamp.row) * .22) * 9);
      final flicker = _intro < 1.6 && on > 0 && on < 1 && math.sin(_intro * 90) < 0 ? .25 : 1.0;
      final v = (_intro < 2 ? on * flicker : .03 + _lights * 1.15) * lampsSeen;
      lamp.node.visible = lampsSeen > .01;
      lamp.material.baseColorFactor = vm.Vector4(v, v, v, 1);
    }

    final dark = _lights <= .12;
    if (dark != _dark) {
      scene.environment = dark ? _lightsOff : _lightsOn;
      _floor.environment = dark ? _lightsOff : _lightsFloor;
    }
    _dark = dark;
    scene.environmentIntensity = dark ? 1.1 * _mix(1, .7, _lights / .12) : _mix(.10, 1, (_lights - .12) / .88);
    scene.environmentTransform = vm.Matrix3.rotationY(
        (still ? 0 : .10 * math.sin(_time * .22)) + (1 - _smooth(_clamp(_intro / 3))) * 1.6 + _dragYaw * .06);
    final haze = _mix(.35, 1, _lights);
    scene.fog.color = vm.Vector3(.0030 * haze, .0052 * haze, .0044 * haze);

    // The scan: paint disappears from the nose back, and the battery stays.
    _scan = still ? (battery ? 1 : 0) : _clamp(_scan + (battery ? dt : -dt) / 1.15);
    _cut = _scan <= 0 ? 9 : _mix(2.75, -2.75, _smooth(_scan));
    for (final material in [..._solid, _glass, _inside, ..._shells, _cells]) {
      material.parameters.setFloat('cut', _cut);
    }
    _ghost.visible = _pack.visible = _scan > 0;
    _plateFront.visible = _cut > 2.5;
    _plateRear.visible = _cut > -2.4;

    final target = _linear(paint.color), blend = still ? 1.0 : 1 - math.exp(-5 * dt);
    _body = _body + (target - _body) * blend;
    _bodyMetal = damp(_bodyMetal, paint.metallic, 5);
    _bodyRough = damp(_bodyRough, paint.roughness, 5);
    _paint.parameters
      ..setVec3('color', _body)
      ..setFloat('metallic', _bodyMetal)
      ..setFloat('roughness', _bodyRough);
    _seats.parameters.setVec3('emissive', warm ? vm.Vector3(.30, .10, .03) : vm.Vector3.zero());

    _glowing = damp(_glowing, charging ? (plugged ? 1 : .35) : (battery ? .45 : 0), 2.5);
    _pulse = damp(_pulse, 0, 1.8);
    _level = damp(_level, _intro > .9 ? fill : 0, 1.7);
    _bay.parameters
      ..setFloat('fill', _level)
      ..setFloat('light', _lights)
      ..setFloat('time', _time)
      ..setFloat('pulse', _pulse)
      ..setFloat('goal', charging ? _aim = damp(_aim, math.max(goal, fill), 4) : _aim = damp(_aim, fill, 4))
      ..setFloat('glow', _glowing * .42);
    _cells.parameters
      ..setFloat('rows', fill * 18 * _smooth(_clamp(_scan * 1.6 - .5)))
      ..setFloat('lost', ((1 - health) * 108).roundToDouble())
      ..setFloat('time', _time);
    _shadow.baseColorFactor = vm.Vector4(0, 0, 0, _mix(.95, .35, _scan));

    _won = damp(_won, _intro > 1.1 ? money : 0, _intro < 4 ? 1.9 : (charging ? 9 : 6));
    if ((_won - money).abs() < .02) _won = money;
    // A new minute rolls over; a clock that appears starts at its time.
    _left = minutes == null ? 0 : _left == 0 || (_left - minutes!).abs() < .02 ? minutes!.toDouble() : damp(_left, minutes!.toDouble(), 5);
    _figure.update(
      value: _won, minutes: minutes == null ? null : _left, urgent: urgent, caption: caption, shown: control || battery || !figure ? 0 : 1, night: charging, light: _lights, step: (a, b) => damp(a, b, 5));

    _charge(charging, damp);
    _lamplight(charging, battery, control, damp, dt);
    _back.visible = cameraZ > -3.6;
  }

  void _charge(bool charging, double Function(double, double, double) damp) {
    _wire = damp(_wire, charging && plugged ? 1 : 0, 2.6);
    _standby = damp(_standby, charging ? 1 : 0, 2.6);
    final beat = .75 + .25 * math.sin(_time * 3.2);
    _cable.parameters
      ..setFloat('shown', _wire * 1.12)
      ..setFloat('time', _time);
    _cableNode.visible = _wire > .02;
    _plug.visible = _wire > .86;
    _shine(_portGlow, _clamp((_wire - .75) * 4) * beat);
    _shine(_boxGlow, math.max(_wire * beat, _standby * .5) * .9);
    // Without a cable the charger still lights the bay, evenly.
    _chargeLight.intensity = math.max(_wire * beat, _standby * .55) * 10;
  }

  void _lamplight(bool charging, bool battery, bool control, double Function(double, double, double) damp, double dt) {
    _flash = math.max(0, _flash - dt);
    final double? blink = _flash > 0 ? (math.sin(_flash * 18) > 0 ? 1 : .05) : null;
    _drlNow = damp(_drlNow, _intro < 1.5 || charging ? 0 : (battery ? .25 : .9), 4);
    final front = blink ?? _drlNow, rear = blink ?? (charging ? .6 : .45);
    _drl.parameters.setVec3('emissive', vm.Vector3(.05 + front * 2.2, .05 + front * 2.3, .055 + front * 2.45));
    _red.parameters.setVec3('emissive', vm.Vector3(.2 + rear * 1.7, .004 + rear * .012, .004 + rear * .012));
    final seen = _cut > 2.4 ? 1.0 : 0.0;
    for (final (i, sprite) in _headlights.indexed) {
      _shine(sprite, front * (i == 2 ? .5 : .42) * seen);
    }
    for (final sprite in _taillights) {
      _shine(sprite, rear * .34 * (_cut > -2.4 ? 1 : 0));
    }
    final beam = (blink ?? 0) * .5 + (control ? .16 : 0);
    for (final material in _beams) {
      material.baseColorFactor = vm.Vector4(1, .9, .7, beam);
    }
  }

  (double, double) _moveCamera(_Shot shot, double dt, double Function(double, double, double) damp) {
    if (_recentre) {
      _dragYaw = damp(_dragYaw, 0, 4);
      _dragPitch = damp(_dragPitch, 0, 4);
      _zoom = damp(_zoom, 1, 4);
      if (_held || _dragYaw.abs() + _dragPitch.abs() < .002) _recentre = false;
    }
    if (!_held) {
      _dragYaw += _spin * dt;
      _spin *= math.exp(-4 * dt);
    }
    final speed = _intro < 3.6 ? 1.35 : 2.7;
    _yaw = damp(_yaw, shot.yaw + (still ? 0 : .045 * math.sin(_time * .35)), speed);
    _pitch = damp(_pitch, shot.pitch, speed);
    _distance = damp(_distance, shot.distance, speed);
    _x = damp(_x, shot.x, speed);
    _y = damp(_y, shot.y, speed);
    _z = damp(_z, shot.z, speed);
    final yaw = _yaw + _dragYaw, pitch = _clamp(_pitch + _dragPitch, .045, 1.45);
    _far = _distance * _zoom * _dolly;
    _eye = vm.Vector3(_x + math.sin(yaw) * math.cos(pitch) * _far, _y + math.sin(pitch) * _far, _z + math.cos(yaw) * math.cos(pitch) * _far);
    scene.fog
      ..start = _far - 1
      ..end = _far + 17;
    return (_eye.y, _eye.z);
  }

  double _far = 12;
  vm.Vector3 _eye = vm.Vector3(0, 4, 12);

  /// The picture keeps its scale when the sheet below covers part of the screen: [visible] of [whole] is drawn.
  PerspectiveCamera camera({required double width, required double visible, required double whole}) {
    // A wide car on a narrow phone needs a step back.
    _dolly = _clamp(.50 / (width / visible), .85, 1.5);
    return PerspectiveCamera(
      position: _eye,
      target: vm.Vector3(_x, _y, _z),
      fovRadiansY: 2 * math.atan(math.tan(math.pi / 12) * visible / whole),
      fovNear: 1,
      fovFar: 60,
    );
  }
}

/// The amount of money painted on the floor, or the time left as '12:30'. Its digits roll like a counter.
class FloorMoney {
  FloorMoney(this._art, Node room) {
    Node flat(double w, double d, UnlitMaterial material) {
      final node = Node(mesh: Mesh(PlaneGeometry(width: w, depth: d), material));
      return node;
    }

    UnlitMaterial ink(TextureSource map) {
      final material = UnlitMaterial(colorTexture: map)
        ..alphaMode = AlphaMode.blend
        ..renderOrder = -5;
      _inks.add(material);
      return material;
    }

    for (var i = 0; i < 6; i++) {
      final material = ink(_art.digits);
      _digits.add((node: flat(.48, 1.28, material), material: material));
    }
    _comma = flat(.2, 1.28, ink(_art.comma));
    _colon = flat(.2, 1.28, ink(_art.colon));
    _unit = flat(.52, 1.28, ink(_art.unit));
    for (final node in [..._digits.map((d) => d.node), _comma, _colon, _unit]) {
      _row.add(node);
    }
    _captionInk = UnlitMaterial(colorTexture: _art.blank)
      ..alphaMode = AlphaMode.blend
      ..renderOrder = -5;
    _captionNode = flat(3.0, .44, _captionInk);
    room
      ..add(_row)
      ..add(_captionNode);
  }

  final GarageArt _art;
  final _row = Node(name: 'money');
  final _digits = <({Node node, UnlitMaterial material})>[];
  final _inks = <UnlitMaterial>[];
  late final Node _comma, _colon, _unit, _captionNode;
  late final UnlitMaterial _captionInk;
  double _opacity = 0;
  String? _caption;
  bool _night = false, _clock = false;

  static final _sideways = vm.Quaternion.axisAngle(vm.Vector3(0, 1, 0), math.pi / 2);

  void update({
    required double value, required double? minutes, required bool urgent, required String caption, required double shown, required bool night, required double light,
    required double Function(double from, double to) step,
  }) {
    // The figure lies in front of the car by day and beside it at night. It moves, and turns into a clock, while it cannot be seen.
    final clock = minutes != null, moved = (night != _night || clock != _clock) && shown > 0;
    _opacity = step(_opacity, moved ? 0 : shown);
    if (moved && _opacity < .06) {
      _night = night;
      _clock = clock;
    }
    final seen = _opacity > .01;
    _row.visible = _captionNode.visible = seen;
    if (!seen) return;

    _row
      ..position = _night ? vm.Vector3(2.45, .012, .75) : vm.Vector3(0, .012, 3.95)
      ..rotation = _night ? _sideways : vm.Quaternion.identity();
    _captionNode
      ..position = _night ? vm.Vector3(3.42, .012, .75) : vm.Vector3(0, .012, 4.98)
      ..rotation = _night ? _sideways : vm.Quaternion.identity();
    final white = _night ? 1.5 : _mix(.12, 1.25, light);
    for (final ink in _inks) {
      ink.baseColorFactor = vm.Vector4(white, white, white, _opacity * .95);
    }
    _captionInk.baseColorFactor = _clock && urgent ? vm.Vector4(1.7, .42, .02, _opacity) : _night ? vm.Vector4(.03, 1.1, .5, _opacity) : vm.Vector4(1.0, .50, .004, _opacity);
    if (caption != _caption) {
      _caption = caption;
      _art.caption(caption).then((texture) {
        if (_caption == caption) _captionInk.baseColorTexture = texture;
      });
    }
    _colon.visible = _clock;
    if (!_clock) {
      _roll(value);
    } else if (minutes != null) {
      _tell(minutes);
    }
  }

  void _show(int i, double shown, double x) {
    final digit = _digits[i];
    digit.material.baseColorTextureTransform = TextureTransform(offset: vm.Vector2(0, shown / 11), scale: vm.Vector2(1, 1 / 11));
    digit.node.position = vm.Vector3(x, 0, 0);
  }

  void _tell(double minutes) {
    const wide = .43, colon = .2;
    final whole = (minutes + 1e-6).floor(), hours = whole ~/ 60, count = hours > 9 ? 4 : 3;
    _unit.visible = _comma.visible = false;
    var x = (count * wide + colon) / 2;
    for (final (i, digit) in _digits.indexed) {
      digit.node.visible = i < count;
      if (i >= count) continue;
      if (i == 2) {
        _colon.position = vm.Vector3(x - colon / 2, 0, 0);
        x -= colon;
      }
      final shown = switch (i) {
        0 => whole % 10 + _clamp(minutes - whole),
        1 => (whole % 60 ~/ 10).toDouble(),
        2 => (hours % 10).toDouble(),
        _ => (hours ~/ 10).toDouble(),
      };
      _show(i, shown, x - wide / 2);
      x -= wide;
    }
  }

  void _roll(double value) {
    const wide = .43;
    final count = math.min(6, math.max(1, (value + 1e-6).floor().toString().length));
    var x = (count * wide + (count > 3 ? .14 : 0) + .5) / 2;
    _unit.position = vm.Vector3(x - .25, 0, 0);
    x -= .5;
    _unit.visible = true;
    _comma.visible = count > 3;
    for (final (i, digit) in _digits.indexed) {
      digit.node.visible = i < count;
      if (i >= count) continue;
      if (i == 3) {
        _comma.position = vm.Vector3(x - .05, 0, 0);
        x -= .14;
      }
      final place = math.pow(10, i).toDouble(), raw = value / place;
      final below = i == 0 ? raw - raw.floor() : (value % place) / place;
      final roll = i == 0 ? below : _clamp((below - (1 - 1 / place)) * place);
      _show(i, raw.floor() % 10 + roll, x - wide / 2);
      x -= wide;
    }
  }
}

