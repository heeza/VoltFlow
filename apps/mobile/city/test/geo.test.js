import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Along, frame, Roads, Route, tilesAlong } from '../src/geo.js';

const street = (cls, ...line) => ({ cls, line });

test('a corner between two reports follows the road, not the straight line', () => {
  const roads = Roads.of([street('primary', [0, 0], [300, 0]), street('primary', [300, 0], [300, 300])]);
  const line = roads.match([[5, 4, 0], [190, -6, 10], [305, 120, 20], [297, 290, 30]]);
  assert.ok(line.some(([x, z]) => Math.hypot(x - 300, z) < 1), 'goes through the crossing');
  const route = new Route(line);
  assert.ok(Math.abs(route.length - 585) < 25, `about 585 m, got ${route.length}`);
  for (let i = 1; i < line.length; i += 1) assert.ok(line[i][2] >= line[i - 1][2], 'time never runs back');
});

test('a side street that only touches a road is joined to it', () => {
  const roads = Roads.of([street('primary', [0, 0], [400, 0]), street('minor', [200, 1], [200, 200])]);
  const line = roads.match([[20, 0, 0], [150, 0, 10], [200, 80, 20], [200, 190, 30]]);
  assert.ok(new Route(line).length < 400);
});

test('without a map the reports themselves are the road', () => {
  const line = Roads.of([]).match([[0, 0, 0], [100, 0, 10], [200, 50, 20]]);
  assert.deepEqual(line, [[0, 0, 0], [100, 0, 10], [200, 50, 20]]);
});

test('the car keeps to the right of the middle of the road', () => {
  const north = new Route([[0, 0, 0], [0, -500, 50]]);
  assert.ok(north.at(250).x > 3, 'east of the middle when it drives north');
  assert.ok(Math.abs(north.at(250).speed - 10) < 0.5);
});

test('distance and place along the route', () => {
  const way = new Along([new Route([[0, 0, 0], [1000, 0, 100]])]);
  const hit = way.nearest(500, -80, 300);
  assert.ok(Math.abs(hit.s - 500) < 25 && Math.abs(hit.d - 85) < 8);
  assert.equal(way.nearest(500, 900, 300), null);
});

test('tiles come in the order they are reached', () => {
  const f = frame([37.4981, 127.0277]);
  const keys = tilesAlong([[0, 0], [6000, 0]], f, 0);
  assert.equal(keys.length, 2);
  assert.ok(Number(keys[1].split('/')[0]) > Number(keys[0].split('/')[0]));
});
