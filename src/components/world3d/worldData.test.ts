import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OVERVIEW_CAMERA,
  WORLD_DISTRICTS,
  getDistrictCamera,
  groundHeightAt,
  isOnLand,
  riverDistanceAt,
} from './worldData.ts';

test('all 7 world districts are grounded safely on solid island land', () => {
  assert.equal(WORLD_DISTRICTS.length, 7);
  for (const district of WORLD_DISTRICTS) {
    const [x, z] = district.position;
    const h = groundHeightAt(x, z);
    assert.ok(
      isOnLand(x, z, 0.8),
      `District ${district.id} at (${x}, ${z}) has ground height ${h.toFixed(2)}, expected >= 0.8`,
    );
    assert.ok(
      riverDistanceAt(x, z) > 1.8,
      `District ${district.id} at (${x}, ${z}) is too close to the river`,
    );
  }
});

test('districts do not overlap each other', () => {
  for (let i = 0; i < WORLD_DISTRICTS.length; i++) {
    for (let j = i + 1; j < WORLD_DISTRICTS.length; j++) {
      const a = WORLD_DISTRICTS[i];
      const b = WORLD_DISTRICTS[j];
      const dist = Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]);
      assert.ok(
        dist >= 6.0,
        `Districts ${a.id} and ${b.id} are too close (${dist.toFixed(2)} units)`,
      );
    }
  }
});

test('getDistrictCamera returns valid elevated vantage points', () => {
  const overview = getDistrictCamera('overview');
  assert.deepEqual(overview, OVERVIEW_CAMERA);

  for (const d of WORLD_DISTRICTS) {
    const cam = getDistrictCamera(d.id);
    assert.ok(cam.position[1] > cam.target[1], `Camera for ${d.id} must sit above its target`);
    const horizDist = Math.hypot(
      cam.position[0] - cam.target[0],
      cam.position[2] - cam.target[2],
    );
    assert.ok(horizDist >= 6 && horizDist <= 20, `Camera distance for ${d.id} out of range`);
  }
});

test('island height drops cleanly below water beyond shoreline', () => {
  assert.ok(groundHeightAt(0, 0) > 1.4, 'center plateau should be well above sea level');
  assert.ok(groundHeightAt(32, 0) < 0, 'far ocean east should be submerged');
  assert.ok(groundHeightAt(0, 32) < 0, 'far ocean south should be submerged');
});
