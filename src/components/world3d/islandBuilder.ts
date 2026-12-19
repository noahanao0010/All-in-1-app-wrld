import * as THREE from 'three';
import type { ProceduralTexturePack } from './proceduralTextures';
import {
  WATER_LEVEL,
  WORLD_DISTRICTS,
  groundHeightAt,
  isOnLand,
  riverCenterZ,
  riverDistanceAt,
  type DistrictId,
} from './worldData';

export interface IslandSceneHandles {
  root: THREE.Group;
  hitMeshes: THREE.Mesh[];
  waterMesh: THREE.Mesh;
  observatoryDome: THREE.Object3D;
  beaconGroup: THREE.Object3D;
  helperBot: THREE.Object3D;
  sailboat: THREE.Object3D;
  cloudsGroup: THREE.Group;
  smokePuffs: THREE.Mesh[];
  selectionRing: THREE.Mesh;
  districtPositions: Map<Exclude<DistrictId, 'overview'>, THREE.Vector3>;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function trackGeo<T extends THREE.BufferGeometry>(list: THREE.BufferGeometry[], g: T): T {
  list.push(g);
  return g;
}

function trackMat<T extends THREE.Material>(list: THREE.Material[], m: T): T {
  list.push(m);
  return m;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function addContactShadow(
  parent: THREE.Object3D,
  radius: number,
  textures: ProceduralTexturePack,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
) {
  const geo = trackGeo(geos, new THREE.PlaneGeometry(radius * 2, radius * 2));
  const mat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.04;
  disc.renderOrder = 1;
  parent.add(disc);
}

function createHitProxy(
  id: Exclude<DistrictId, 'overview'>,
  width: number,
  height: number,
  depth: number,
  yOffset: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
): THREE.Mesh {
  const geo = trackGeo(geos, new THREE.BoxGeometry(width, height, depth));
  const mat = trackMat(mats, new THREE.MeshBasicMaterial({ visible: false }));
  const proxy = new THREE.Mesh(geo, mat);
  proxy.position.y = yOffset;
  proxy.userData.districtId = id;
  proxy.layers.set(1);
  return proxy;
}

export function buildNaoIslandScene(textures: ProceduralTexturePack): IslandSceneHandles {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const root = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];
  const smokePuffs: THREE.Mesh[] = [];
  const districtPositions = new Map<Exclude<DistrictId, 'overview'>, THREE.Vector3>();

  // Shared PBR material palette (distinct roughness/metalness contrast)
  const matPlaster = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.88, metalness: 0.0 }),
  );
  const matStone = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 0.86, metalness: 0.04 }),
  );
  const matStoneDark = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0x7b756b, roughness: 0.9, metalness: 0.05 }),
  );
  const matWood = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.82, metalness: 0.02 }),
  );
  const matTimberDark = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0x5c3922, roughness: 0.85, metalness: 0.02 }),
  );
  const matRoofAmber = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ map: textures.shinglesAmber, roughness: 0.72, metalness: 0.04 }),
  );
  const matRoofCobalt = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ map: textures.shinglesCobalt, roughness: 0.65, metalness: 0.12 }),
  );
  const matRoofTeal = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ map: textures.shinglesTeal, roughness: 0.36, metalness: 0.58 }),
  );
  const matRoofSlate = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ map: textures.shinglesSlate, roughness: 0.72, metalness: 0.14 }),
  );
  const matMetal = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xd1d8e0, roughness: 0.28, metalness: 0.85 }),
  );
  const matBrass = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xd4a445, roughness: 0.25, metalness: 0.88 }),
  );
  const matWhiteGloss = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.15 }),
  );
  const matCobalt = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0x1d5bd6, roughness: 0.42, metalness: 0.25 }),
  );
  const matMeadow = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0x257a4b, roughness: 0.58, metalness: 0.08 }),
  );
  const matWindowWarm = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: 0xffeba8,
      emissive: 0xffc65c,
      emissiveIntensity: 0.7,
      roughness: 0.18,
      metalness: 0.1,
    }),
  );
  const matGlassCyan = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: 0x99e2ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.4,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const matHazard = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xe6841c, roughness: 0.55, metalness: 0.08 }),
  );
  const matCobble = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      map: textures.cobble,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  // ---------------------------------------------------------------------------
  // 1. Sculpted Natural Island Terrain (continuous into ocean bed)
  // ---------------------------------------------------------------------------
  const terrainSize = 54;
  const terrainSegs = 76;
  const terrainGeo = trackGeo(geos, new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const dRiver = riverDistanceAt(x, z);
    if (y < 0.05) {
      tmpColor.setHex(0xc8b27c); // sandy seabed
    } else if (y < 0.58 || (dRiver < 1.9 && y < 1.0)) {
      tmpColor.setHex(0xe5cfa0); // warm beach sand
    } else if (y > 2.9) {
      tmpColor.setHex(0x8fa876); // breezy hilltop grass
    } else if (y > 2.2) {
      tmpColor.setHex(0x6eb55e); // sunlit slope grass
    } else {
      tmpColor.setHex(0x5fa952); // cozy meadow turf
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.grass,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // ---------------------------------------------------------------------------
  // 2. Expansive Sunlit Ocean extending smoothly into horizon fog
  // ---------------------------------------------------------------------------
  const waterGeo = trackGeo(geos, new THREE.CircleGeometry(140, 48));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: 0x228da6,
      map: textures.waterRipple,
      roughness: 0.24,
      metalness: 0.16,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // ---------------------------------------------------------------------------
  // 3. Central Plaza Cobblestones & Stepping Stone Walkways
  // ---------------------------------------------------------------------------
  const plazaDiscGeo = trackGeo(geos, new THREE.CylinderGeometry(3.8, 4.05, 0.14, 24));
  const plazaDisc = new THREE.Mesh(plazaDiscGeo, matCobble);
  plazaDisc.position.set(0, groundHeightAt(0, 0) + 0.04, 0);
  plazaDisc.receiveShadow = true;
  root.add(plazaDisc);

  // Winding stepping stones connecting Plaza to each district
  const stepStoneGeo = trackGeo(geos, new THREE.CylinderGeometry(0.45, 0.52, 0.12, 8));
  for (const d of WORLD_DISTRICTS) {
    if (d.id === 'plaza') continue;
    const [tx, tz] = d.position;
    const steps = 9;
    for (let s = 2; s < steps - 1; s++) {
      const t = s / (steps - 1);
      const px = tx * t;
      const pz = tz * t;
      const py = groundHeightAt(px, pz);
      if (py < 0.35) continue; // skip river gap where bridge sits
      const stone = new THREE.Mesh(stepStoneGeo, matCobble);
      stone.position.set(px, py + 0.04, pz);
      stone.scale.set(1 + (s % 2) * 0.15, 1, 0.9 + ((s + 1) % 2) * 0.15);
      stone.receiveShadow = true;
      root.add(stone);
    }
  }

  // Timber Footbridge crossing the river toward Domain Town
  const bridgeGroup = new THREE.Group();
  const bx = 4.6;
  const bz = riverCenterZ(bx);
  bridgeGroup.position.set(bx, WATER_LEVEL + 0.48, bz);
  bridgeGroup.rotation.y = 0.2;
  const deckGeo = trackGeo(geos, new THREE.BoxGeometry(1.9, 0.18, 4.8));
  const deck = new THREE.Mesh(deckGeo, matWood);
  deck.position.y = 0.38;
  bridgeGroup.add(deck);
  const railGeo = trackGeo(geos, new THREE.BoxGeometry(0.14, 0.12, 4.6));
  const postGeo = trackGeo(geos, new THREE.BoxGeometry(0.16, 0.95, 0.16));
  for (const side of [-0.85, 0.85]) {
    const rail = new THREE.Mesh(railGeo, matTimberDark);
    rail.position.set(side, 0.92, 0);
    bridgeGroup.add(rail);
    for (const pz of [-2.0, -0.7, 0.7, 2.0]) {
      const post = new THREE.Mesh(postGeo, matTimberDark);
      post.position.set(side, 0.56, pz);
      bridgeGroup.add(post);
    }
  }
  enableShadows(bridgeGroup, true, true);
  root.add(bridgeGroup);

  // ---------------------------------------------------------------------------
  // Helper to place a building group flush on terrain with contact shadow
  // ---------------------------------------------------------------------------
  function placeDistrict(
    id: Exclude<DistrictId, 'overview'>,
    group: THREE.Group,
    shadowRadius: number,
    hitBox: [number, number, number],
  ) {
    const def = WORLD_DISTRICTS.find((d) => d.id === id)!;
    const [x, z] = def.position;
    const y = groundHeightAt(x, z);
    group.position.set(x, y, z);
    addContactShadow(group, shadowRadius, textures, geos, mats);
    enableShadows(group, true, true);
    const proxy = createHitProxy(id, hitBox[0], hitBox[1], hitBox[2], hitBox[1] * 0.5, geos, mats);
    group.add(proxy);
    hitMeshes.push(proxy);
    districtPositions.set(id, new THREE.Vector3(x, y, z));
    root.add(group);
  }

  // ---------------------------------------------------------------------------
  // 4. Landmark 1: Village Plaza Fountain & Welcome Signpost
  // ---------------------------------------------------------------------------
  const plazaGroup = new THREE.Group();
  const fBase = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(1.55, 1.75, 0.45, 16)), matStone);
  fBase.position.y = 0.22;
  plazaGroup.add(fBase);
  const fWater = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(1.32, 1.32, 0.14, 16)), matGlassCyan);
  fWater.position.y = 0.42;
  plazaGroup.add(fWater);
  const fPillar = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.28, 0.36, 1.25, 12)), matStoneDark);
  fPillar.position.y = 0.95;
  plazaGroup.add(fPillar);
  const fTopBowl = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.68, 0.28, 0.28, 14)), matStone);
  fTopBowl.position.y = 1.56;
  plazaGroup.add(fTopBowl);
  const fFinial = new THREE.Mesh(trackGeo(geos, new THREE.OctahedronGeometry(0.26, 0)), matBrass);
  fFinial.position.y = 2.02;
  plazaGroup.add(fFinial);
  // Village lantern post
  const signPost = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.08, 0.1, 2.3, 8)), matTimberDark);
  signPost.position.set(2.3, 1.15, 1.7);
  plazaGroup.add(signPost);
  const lanternArm = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.65, 0.08, 0.08)), matTimberDark);
  lanternArm.position.set(2.55, 2.15, 1.7);
  plazaGroup.add(lanternArm);
  const lanternGlow = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.26, 0.32, 0.26)), matWindowWarm);
  lanternGlow.position.set(2.8, 1.9, 1.7);
  plazaGroup.add(lanternGlow);
  placeDistrict('plaza', plazaGroup, 2.6, [3.8, 3.0, 3.8]);

  // ---------------------------------------------------------------------------
  // 5. Landmark 2: Workshop (Maker Barn, Chimney, Awning & Anvil)
  // ---------------------------------------------------------------------------
  const workshopGroup = new THREE.Group();
  workshopGroup.rotation.y = 0.62;
  const wsBase = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(4.4, 0.45, 3.5)), matStoneDark);
  wsBase.position.y = 0.22;
  workshopGroup.add(wsBase);
  const wsBody = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(4.0, 2.25, 3.1)), matPlaster);
  wsBody.position.y = 1.55;
  workshopGroup.add(wsBody);
  // Corner timber framing
  const beamGeo = trackGeo(geos, new THREE.BoxGeometry(0.24, 2.35, 0.24));
  for (const sx of [-1.96, 1.96]) {
    for (const sz of [-1.52, 1.52]) {
      const b = new THREE.Mesh(beamGeo, matTimberDark);
      b.position.set(sx, 1.56, sz);
      workshopGroup.add(b);
    }
  }
  // Pitched beveled roof (ExtrudeGeometry gable)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.45, 0);
  gableShape.lineTo(0, 1.85);
  gableShape.lineTo(2.45, 0);
  gableShape.closePath();
  const wsRoofGeo = trackGeo(
    geos,
    new THREE.ExtrudeGeometry(gableShape, {
      depth: 3.7,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.08,
      bevelSegments: 2,
    }),
  );
  wsRoofGeo.center();
  const wsRoof = new THREE.Mesh(wsRoofGeo, matRoofAmber);
  wsRoof.position.set(0, 3.45, 0);
  wsRoof.rotation.y = Math.PI / 2;
  workshopGroup.add(wsRoof);
  // Double barn door + windows
  const wsDoor = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.1, 1.45, 0.14)), matWood);
  wsDoor.position.set(0, 1.15, 1.58);
  workshopGroup.add(wsDoor);
  const wsWinGeo = trackGeo(geos, new THREE.BoxGeometry(0.68, 0.68, 0.12));
  for (const wx of [-1.2, 1.2]) {
    const win = new THREE.Mesh(wsWinGeo, matWindowWarm);
    win.position.set(wx, 1.65, 1.57);
    workshopGroup.add(win);
  }
  // Awning over front entrance
  const awning = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.85, 0.14, 0.85)), matRoofAmber);
  awning.position.set(0, 2.02, 1.9);
  awning.rotation.x = 0.25;
  workshopGroup.add(awning);
  // Brick Chimney + rising smoke puffs
  const chimney = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.65, 1.85, 0.65)), matStone);
  chimney.position.set(-1.35, 3.85, -0.75);
  workshopGroup.add(chimney);
  const puffMat = trackMat(mats, new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 1.0 }));
  for (let p = 0; p < 3; p++) {
    const puff = new THREE.Mesh(trackGeo(geos, new THREE.SphereGeometry(0.24 + p * 0.08, 10, 8)), puffMat);
    puff.position.set(-1.35, 5.1 + p * 0.65, -0.75);
    puff.userData.baseY = 5.1 + p * 0.65;
    puff.userData.phase = p * 2.1;
    workshopGroup.add(puff);
    smokePuffs.push(puff);
  }
  placeDistrict('workshop', workshopGroup, 3.6, [5.0, 5.2, 4.4]);

  // ---------------------------------------------------------------------------
  // 6. Landmark 3: Launch Station (Octagon Pad, Truss Tower & Composite Rocket)
  // ---------------------------------------------------------------------------
  const launchGroup = new THREE.Group();
  const padBase = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(3.2, 3.55, 0.48, 8)), matStoneDark);
  padBase.position.y = 0.24;
  launchGroup.add(padBase);
  const padRing = new THREE.Mesh(trackGeo(geos, new THREE.TorusGeometry(2.4, 0.16, 10, 24)), matHazard);
  padRing.rotation.x = Math.PI / 2;
  padRing.position.y = 0.48;
  launchGroup.add(padRing);
  // Rocket body (LatheGeometry profile for sleek silhouette)
  const rocketProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.55, 0.0),
    new THREE.Vector2(0.68, 0.9),
    new THREE.Vector2(0.72, 2.7),
    new THREE.Vector2(0.62, 3.9),
    new THREE.Vector2(0.32, 4.75),
    new THREE.Vector2(0.0, 5.35),
  ];
  const rocketGeo = trackGeo(geos, new THREE.LatheGeometry(rocketProfile, 20));
  const rocketBody = new THREE.Mesh(rocketGeo, matWhiteGloss);
  rocketBody.position.set(0, 1.05, 0);
  launchGroup.add(rocketBody);
  // Nose cone cap accent
  const noseCap = new THREE.Mesh(trackGeo(geos, new THREE.ConeGeometry(0.62, 1.35, 18)), matCobalt);
  noseCap.position.set(0, 5.75, 0);
  launchGroup.add(noseCap);
  // 3 Booster fins
  const finGeo = trackGeo(geos, new THREE.BoxGeometry(0.16, 1.35, 0.85));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const fin = new THREE.Mesh(finGeo, matCobalt);
    fin.position.set(Math.sin(a) * 0.72, 1.45, Math.cos(a) * 0.72);
    fin.rotation.y = a;
    launchGroup.add(fin);
  }
  // Nozzle ring
  const nozzle = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.36, 0.56, 0.65, 16)), matMetal);
  nozzle.position.set(0, 0.82, 0);
  launchGroup.add(nozzle);
  // Glowing porthole window
  const porthole = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.28, 0.28, 0.14, 16)), matGlassCyan);
  porthole.rotation.x = Math.PI / 2;
  porthole.position.set(0, 3.65, 0.66);
  launchGroup.add(porthole);
  // Gantry Launch Tower alongside rocket
  const tower = new THREE.Group();
  tower.position.set(-1.75, 0.48, -0.8);
  const legGeo = trackGeo(geos, new THREE.CylinderGeometry(0.1, 0.1, 5.4, 8));
  for (const lx of [-0.36, 0.36]) {
    for (const lz of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(legGeo, matHazard);
      leg.position.set(lx, 2.7, lz);
      tower.add(leg);
    }
  }
  const deckPlateGeo = trackGeo(geos, new THREE.BoxGeometry(0.95, 0.12, 0.95));
  for (const y of [1.6, 3.1, 4.6]) {
    const plat = new THREE.Mesh(deckPlateGeo, matMetal);
    plat.position.y = y;
    tower.add(plat);
  }
  // Access walkway arm reaching toward rocket
  const arm = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.55, 0.16, 0.42)), matMetal);
  arm.position.set(0.95, 3.55, 0.55);
  arm.rotation.y = -0.35;
  tower.add(arm);
  launchGroup.add(tower);
  placeDistrict('launch', launchGroup, 4.1, [5.6, 7.0, 5.6]);

  // ---------------------------------------------------------------------------
  // 7. Landmark 4: Domain Town (Coastal Lighthouse & Route Flags)
  // ---------------------------------------------------------------------------
  const domainsGroup = new THREE.Group();
  const dtBase = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(2.15, 2.45, 0.5, 16)), matStone);
  dtBase.position.y = 0.25;
  domainsGroup.add(dtBase);
  const lhTier1 = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(1.18, 1.48, 1.9, 16)), matWhiteGloss);
  lhTier1.position.y = 1.42;
  domainsGroup.add(lhTier1);
  const lhStripe = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.98, 1.18, 1.25, 16)), matCobalt);
  lhStripe.position.y = 2.95;
  domainsGroup.add(lhStripe);
  const lhTier3 = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.84, 0.98, 1.05, 16)), matWhiteGloss);
  lhTier3.position.y = 4.05;
  domainsGroup.add(lhTier3);
  const balcony = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(1.12, 1.05, 0.18, 16)), matStoneDark);
  balcony.position.y = 4.62;
  domainsGroup.add(balcony);
  const lanternRoom = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.7, 0.7, 0.85, 14)), matGlassCyan);
  lanternRoom.position.y = 5.1;
  domainsGroup.add(lanternRoom);
  const lhRoof = new THREE.Mesh(trackGeo(geos, new THREE.ConeGeometry(0.98, 0.95, 16)), matRoofCobalt);
  lhRoof.position.y = 5.95;
  domainsGroup.add(lhRoof);
  // Rotating light beacon pair inside gallery
  const beaconGroup = new THREE.Group();
  beaconGroup.position.y = 5.12;
  const lighthouseBeamGeo = trackGeo(geos, new THREE.ConeGeometry(0.7, 3.4, 12, 1, true));
  lighthouseBeamGeo.rotateZ(-Math.PI / 2);
  lighthouseBeamGeo.translate(1.85, 0, 0);
  const beamMat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({
      color: 0xffe99a,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beaconGroup.add(new THREE.Mesh(lighthouseBeamGeo, beamMat));
  const beam2 = new THREE.Mesh(lighthouseBeamGeo, beamMat);
  beam2.rotation.y = Math.PI;
  beaconGroup.add(beam2);
  domainsGroup.add(beaconGroup);
  // Little side cottage representing mapped subdomain app
  const subHouse = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.5, 1.15, 1.35)), matPlaster);
  subHouse.position.set(1.85, 0.95, 0.65);
  domainsGroup.add(subHouse);
  const subRoof = new THREE.Mesh(trackGeo(geos, new THREE.ConeGeometry(1.32, 0.9, 4)), matRoofCobalt);
  subRoof.rotation.y = Math.PI / 4;
  subRoof.position.set(1.85, 1.95, 0.65);
  domainsGroup.add(subRoof);
  placeDistrict('domains', domainsGroup, 3.4, [4.8, 6.8, 4.4]);

  // ---------------------------------------------------------------------------
  // 8. Landmark 5: Observatory (Hilltop Tower, Rotating Copper/Teal Dome & Brass Scope)
  // ---------------------------------------------------------------------------
  const obsGroup = new THREE.Group();
  const obsBase = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(2.2, 2.45, 0.55, 18)), matStoneDark);
  obsBase.position.y = 0.27;
  obsGroup.add(obsBase);
  const obsBody = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(1.85, 2.02, 2.65, 18)), matPlaster);
  obsBody.position.y = 1.85;
  obsGroup.add(obsBody);
  const cornice = new THREE.Mesh(trackGeo(geos, new THREE.TorusGeometry(1.94, 0.16, 10, 24)), matStone);
  cornice.rotation.x = Math.PI / 2;
  cornice.position.y = 3.16;
  obsGroup.add(cornice);
  const obsDoor = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.88, 1.35, 0.2)), matWood);
  obsDoor.position.set(0, 1.2, 1.95);
  obsGroup.add(obsDoor);
  // Rotating dome assembly + protruding brass refractor telescope
  const observatoryDome = new THREE.Group();
  observatoryDome.position.y = 3.2;
  const domeGeo = trackGeo(geos, new THREE.SphereGeometry(1.88, 22, 16, 0, Math.PI * 2, 0, Math.PI / 2));
  const dome = new THREE.Mesh(domeGeo, matRoofTeal);
  observatoryDome.add(dome);
  const slit = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.62, 1.5, 1.6)), matStoneDark);
  slit.position.set(0, 0.92, 0.9);
  slit.rotation.x = -0.35;
  observatoryDome.add(slit);
  const scopeTube = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.22, 0.3, 2.4, 14)), matBrass);
  scopeTube.rotation.x = Math.PI / 3;
  scopeTube.position.set(0, 1.28, 1.8);
  observatoryDome.add(scopeTube);
  const lens = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.24, 0.24, 0.08, 14)), matGlassCyan);
  lens.rotation.x = Math.PI / 3;
  lens.position.set(0, 1.86, 2.82);
  observatoryDome.add(lens);
  obsGroup.add(observatoryDome);
  placeDistrict('observatory', obsGroup, 3.3, [4.8, 5.8, 4.8]);

  // ---------------------------------------------------------------------------
  // 9. Landmark 6: Archive House (Stone Vault Library & Crate Porch)
  // ---------------------------------------------------------------------------
  const archiveGroup = new THREE.Group();
  archiveGroup.rotation.y = -0.18;
  const arBase = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(4.0, 0.45, 3.2)), matStoneDark);
  arBase.position.y = 0.22;
  archiveGroup.add(arBase);
  const arWalls = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(3.6, 2.35, 2.8)), matStone);
  arWalls.position.y = 1.6;
  archiveGroup.add(arWalls);
  const arRoofShape = new THREE.Shape();
  arRoofShape.moveTo(-2.1, 0);
  arRoofShape.lineTo(0, 1.55);
  arRoofShape.lineTo(2.1, 0);
  arRoofShape.closePath();
  const arRoofGeo = trackGeo(
    geos,
    new THREE.ExtrudeGeometry(arRoofShape, {
      depth: 3.3,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    }),
  );
  arRoofGeo.center();
  const arRoof = new THREE.Mesh(arRoofGeo, matRoofSlate);
  arRoof.position.set(0, 3.4, 0);
  arRoof.rotation.y = Math.PI / 2;
  archiveGroup.add(arRoof);
  // Vault double oak door with brass rings
  const vaultDoor = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.25, 1.6, 0.16)), matTimberDark);
  vaultDoor.position.set(0, 1.24, 1.43);
  archiveGroup.add(vaultDoor);
  const brassHandleGeo = trackGeo(geos, new THREE.TorusGeometry(0.11, 0.03, 8, 12));
  for (const hx of [-0.2, 0.2]) {
    const h = new THREE.Mesh(brassHandleGeo, matBrass);
    h.position.set(hx, 1.2, 1.54);
    archiveGroup.add(h);
  }
  // Stacked backup crates beside the door
  const crateGeo = trackGeo(geos, new THREE.BoxGeometry(0.65, 0.65, 0.65));
  const c1 = new THREE.Mesh(crateGeo, matWood);
  c1.position.set(1.25, 0.76, 1.75);
  archiveGroup.add(c1);
  const c2 = new THREE.Mesh(crateGeo, matWood);
  c2.position.set(-1.35, 0.76, 1.72);
  archiveGroup.add(c2);
  const c3 = new THREE.Mesh(crateGeo, matWood);
  c3.scale.setScalar(0.8);
  c3.position.set(-1.28, 1.32, 1.72);
  archiveGroup.add(c3);
  placeDistrict('archive', archiveGroup, 3.2, [4.6, 4.8, 4.2]);

  // ---------------------------------------------------------------------------
  // 10. Landmark 7: Helper Bot Tower (Garden Kiosk & Friendly 3D CRT Mascot!)
  // ---------------------------------------------------------------------------
  const helperGroup = new THREE.Group();
  const hkDeck = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(2.15, 2.35, 0.38, 16)), matWood);
  hkDeck.position.y = 0.19;
  helperGroup.add(hkDeck);
  const hkPad = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(1.18, 1.26, 0.14, 16)), matMeadow);
  hkPad.position.y = 0.42;
  helperGroup.add(hkPad);
  // Corner pergola posts
  const pGeo = trackGeo(geos, new THREE.CylinderGeometry(0.09, 0.09, 3.05, 8));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const post = new THREE.Mesh(pGeo, matTimberDark);
    post.position.set(Math.cos(a) * 1.78, 1.9, Math.sin(a) * 1.78);
    helperGroup.add(post);
  }
  const gazeboRoof = new THREE.Mesh(trackGeo(geos, new THREE.ConeGeometry(2.35, 0.85, 8)), matMeadow);
  gazeboRoof.position.y = 3.8;
  helperGroup.add(gazeboRoof);
  // Adorable composite 3D Helper Bot mascot facing slightly toward overview camera
  const helperBot = new THREE.Group();
  helperBot.position.y = 0.95;
  helperBot.rotation.y = 0.45;
  const botTorso = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.92, 0.85, 0.72)), matWhiteGloss);
  botTorso.position.y = 0.55;
  helperBot.add(botTorso);
  const botBadge = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(0.36, 0.24, 0.08)), matMeadow);
  botBadge.position.set(0, 0.55, 0.38);
  helperBot.add(botBadge);
  const botHeadMat = [
    matWhiteGloss,
    matWhiteGloss,
    matWhiteGloss,
    matWhiteGloss,
    trackMat(mats, new THREE.MeshStandardMaterial({ map: textures.botFace, roughness: 0.25, metalness: 0.15 })),
    matWhiteGloss,
  ];
  const botHead = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.18, 0.92, 0.88)), botHeadMat);
  botHead.position.y = 1.5;
  helperBot.add(botHead);
  const antenna = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8)), matMetal);
  antenna.position.y = 2.15;
  helperBot.add(antenna);
  const antTip = new THREE.Mesh(trackGeo(geos, new THREE.SphereGeometry(0.14, 12, 10)), matGlassCyan);
  antTip.position.y = 2.42;
  helperBot.add(antTip);
  const armGeo = trackGeo(geos, new THREE.CapsuleGeometry(0.14, 0.36, 4, 8));
  const armL = new THREE.Mesh(armGeo, matCobalt);
  armL.position.set(-0.68, 0.62, 0);
  armL.rotation.z = 0.45;
  helperBot.add(armL);
  const armR = new THREE.Mesh(armGeo, matCobalt);
  armR.position.set(0.68, 0.72, 0.15);
  armR.rotation.z = -1.15;
  helperBot.add(armR);
  helperGroup.add(helperBot);
  placeDistrict('helper', helperGroup, 2.7, [3.8, 4.4, 3.8]);

  // ---------------------------------------------------------------------------
  // 11. Instanced Stylized Nature (Pine & Oak Trees + Coastal Boulders)
  // ---------------------------------------------------------------------------
  const rand = mulberry32(2026);
  const treeCoords: { x: number; z: number; y: number; s: number; pine: boolean }[] = [];
  const rockCoords: { x: number; z: number; y: number; s: number }[] = [];

  for (let i = 0; i < 160; i++) {
    const a = rand() * Math.PI * 2;
    const r = 4.2 + rand() * 14.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!isOnLand(x, z, 0.72) || riverDistanceAt(x, z) < 2.2) continue;

    // Keep clear of all 7 landmark buildings
    let clear = true;
    for (const d of WORLD_DISTRICTS) {
      if (Math.hypot(x - d.position[0], z - d.position[1]) < 4.5) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;

    if (treeCoords.length < 44) {
      treeCoords.push({ x, z, y: groundHeightAt(x, z), s: 0.84 + rand() * 0.34, pine: rand() > 0.42 });
    } else if (rockCoords.length < 18) {
      rockCoords.push({ x, z, y: groundHeightAt(x, z), s: 0.65 + rand() * 0.6 });
    }
  }

  // Instanced Trunks
  const trunkGeo = trackGeo(geos, new THREE.CylinderGeometry(0.18, 0.28, 1.25, 7));
  const trunkMat = trackMat(mats, new THREE.MeshStandardMaterial({ color: 0x6f4729, roughness: 0.92 }));
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  const pines = treeCoords.filter((t) => t.pine);
  const oaks = treeCoords.filter((t) => !t.pine);

  const pineGeo = trackGeo(geos, new THREE.ConeGeometry(0.95, 2.25, 7));
  const pineMat = trackMat(mats, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }));
  const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, Math.max(1, pines.length));
  pineMesh.castShadow = true;

  const oakGeo = trackGeo(geos, new THREE.DodecahedronGeometry(0.95, 1));
  const oakMat = trackMat(mats, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
  const oakMesh = new THREE.InstancedMesh(oakGeo, oakMat, Math.max(1, oaks.length));
  oakMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const pinePalette = [0x2d7a4a, 0x358754, 0x266c41];
  const oakPalette = [0x4c9e47, 0x62b254, 0x76be59];

  treeCoords.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 0.52 * t.s, t.z);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(idx, dummy.matrix);
  });
  pines.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 1.82 * t.s, t.z);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.set(t.s, t.s * 1.08, t.s);
    dummy.updateMatrix();
    pineMesh.setMatrixAt(idx, dummy.matrix);
    tint.setHex(pinePalette[idx % pinePalette.length]);
    pineMesh.setColorAt(idx, tint);
  });
  oaks.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 1.65 * t.s, t.z);
    dummy.rotation.set(idx * 0.2, idx * 0.9, 0);
    dummy.scale.set(t.s * 1.05, t.s * 0.9, t.s * 1.05);
    dummy.updateMatrix();
    oakMesh.setMatrixAt(idx, dummy.matrix);
    tint.setHex(oakPalette[idx % oakPalette.length]);
    oakMesh.setColorAt(idx, tint);
  });
  trunkMesh.instanceMatrix.needsUpdate = true;
  pineMesh.instanceMatrix.needsUpdate = true;
  if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
  oakMesh.instanceMatrix.needsUpdate = true;
  if (oakMesh.instanceColor) oakMesh.instanceColor.needsUpdate = true;
  trunkMesh.computeBoundingSphere();
  pineMesh.computeBoundingSphere();
  oakMesh.computeBoundingSphere();
  root.add(trunkMesh, pineMesh, oakMesh);

  // Coastal Boulders
  const rockGeo = trackGeo(geos, new THREE.DodecahedronGeometry(0.65, 0));
  const rockMat = trackMat(mats, new THREE.MeshStandardMaterial({ color: 0x999286, roughness: 0.95 }));
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, rockCoords.length));
  rockMesh.castShadow = true;
  rockCoords.forEach((r, idx) => {
    dummy.position.set(r.x, r.y + 0.16 * r.s, r.z);
    dummy.rotation.set(idx * 0.4, idx * 1.3, 0);
    dummy.scale.set(r.s * 1.2, r.s * 0.72, r.s);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(idx, dummy.matrix);
  });
  rockMesh.instanceMatrix.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  root.add(rockMesh);

  // ---------------------------------------------------------------------------
  // 12. Cozy Wooden Sailboat gently bobbing near Domain Town shore
  // ---------------------------------------------------------------------------
  const sailboat = new THREE.Group();
  sailboat.position.set(17.5, WATER_LEVEL + 0.16, 15.0);
  const hull = new THREE.Mesh(trackGeo(geos, new THREE.BoxGeometry(1.15, 0.45, 2.3)), matWood);
  sailboat.add(hull);
  const mast = new THREE.Mesh(trackGeo(geos, new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8)), matTimberDark);
  mast.position.set(0, 1.35, 0);
  sailboat.add(mast);
  const sailGeo = trackGeo(geos, new THREE.ConeGeometry(0.85, 1.85, 3));
  const sail = new THREE.Mesh(sailGeo, matWhiteGloss);
  sail.position.set(0, 1.55, 0.35);
  sail.scale.set(0.2, 1, 1);
  sailboat.add(sail);
  enableShadows(sailboat, true, true);
  root.add(sailboat);

  // ---------------------------------------------------------------------------
  // 13. Soft Layered Low-Poly Clouds drifting overhead
  // ---------------------------------------------------------------------------
  const cloudsGroup = new THREE.Group();
  const cloudMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0 }),
  );
  const cloudPositions: [number, number, number, number][] = [
    [-16, 14.5, -14, 1.2],
    [14, 16.0, -16, 1.0],
    [-20, 15.2, 12, 0.95],
    [19, 13.8, 10, 1.1],
    [0, 17.5, -22, 1.3],
  ];
  const cloudPuffGeo = trackGeo(geos, new THREE.SphereGeometry(1.4, 12, 10));
  for (const [cx, cy, cz, cs] of cloudPositions) {
    const cl = new THREE.Group();
    cl.position.set(cx, cy, cz);
    cl.scale.setScalar(cs);
    const p1 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p1.scale.set(1.3, 0.72, 1.0);
    const p2 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p2.position.set(1.2, -0.15, 0.15);
    p2.scale.set(0.95, 0.62, 0.85);
    const p3 = new THREE.Mesh(cloudPuffGeo, cloudMat);
    p3.position.set(-1.15, -0.18, -0.1);
    p3.scale.set(0.9, 0.6, 0.85);
    cl.add(p1, p2, p3);
    cloudsGroup.add(cl);
  }
  root.add(cloudsGroup);

  // ---------------------------------------------------------------------------
  // 14. Ground Selection Ring (shows clearly which district is focused/hovered)
  // ---------------------------------------------------------------------------
  const selGeo = trackGeo(geos, new THREE.RingGeometry(2.9, 3.35, 36));
  selGeo.rotateX(-Math.PI / 2);
  const selMat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const selectionRing = new THREE.Mesh(selGeo, selMat);
  selectionRing.visible = false;
  root.add(selectionRing);

  return {
    root,
    hitMeshes,
    waterMesh,
    observatoryDome,
    beaconGroup,
    helperBot,
    sailboat,
    cloudsGroup,
    smokePuffs,
    selectionRing,
    districtPositions,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
