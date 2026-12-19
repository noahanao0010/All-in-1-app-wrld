import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildNaoIslandScene, type IslandSceneHandles } from './islandBuilder';
import { createProceduralTexturePack } from './proceduralTextures';
import {
  OVERVIEW_CAMERA,
  WORLD_DISTRICTS,
  getDistrictCamera,
  type DistrictId,
} from './worldData';
import { WORLD_IMAGES, WorldImage } from '../WorldAssets';

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _mouse = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function AppWorld3D({
  selectedDistrict,
  lightingMode,
  autoRotate,
  reducedMotion,
  onSelectDistrict,
  onHoverDistrict,
}: {
  selectedDistrict: DistrictId;
  lightingMode: 'day' | 'golden';
  autoRotate: boolean;
  reducedMotion: boolean;
  onSelectDistrict: (id: DistrictId) => void;
  onHoverDistrict?: (id: Exclude<DistrictId, 'overview'> | null) => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Store dynamic props in refs so React state updates never recreate WebGL context
  const onSelectRef = useRef(onSelectDistrict);
  const onHoverRef = useRef(onHoverDistrict);
  const lightingRef = useRef(lightingMode);
  const autoRotateRef = useRef(autoRotate);
  const reducedMotionRef = useRef(reducedMotion);
  const selectedRef = useRef<DistrictId>(selectedDistrict);
  const transitionActiveRef = useRef(false);
  const cameraGoalRef = useRef<{ pos: [number, number, number]; target: [number, number, number] }>({
    pos: OVERVIEW_CAMERA.position,
    target: OVERVIEW_CAMERA.target,
  });

  useEffect(() => {
    onSelectRef.current = onSelectDistrict;
    onHoverRef.current = onHoverDistrict;
  }, [onSelectDistrict, onHoverDistrict]);

  useEffect(() => {
    lightingRef.current = lightingMode;
  }, [lightingMode]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    selectedRef.current = selectedDistrict;
    const goal = getDistrictCamera(selectedDistrict);
    cameraGoalRef.current = { pos: goal.position, target: goal.target };
    transitionActiveRef.current = true;
  }, [selectedDistrict]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const isSoftwareGl = detectSoftwareGl();
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.98;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || 560;
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const skyColorDay = new THREE.Color(0xdceef8);
      const skyColorGolden = new THREE.Color(0xf4d2ae);
      scene.background = skyColorDay.clone();
      scene.fog = new THREE.Fog(0xdceef8, 36, 98);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 240);
      camera.position.set(...OVERVIEW_CAMERA.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...OVERVIEW_CAMERA.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.minDistance = 8.5;
      controls.maxDistance = 46;
      controls.minPolarAngle = 0.35;
      controls.maxPolarAngle = Math.PI / 2 - 0.12;
      controls.autoRotate = !isSoftwareGl && autoRotateRef.current && !reducedMotionRef.current;
      controls.autoRotateSpeed = 0.55;
      controls.update();

      // Cancel scripted camera fly-to the moment a visitor starts dragging manually
      const handleControlStart = () => {
        transitionActiveRef.current = false;
      };
      controls.addEventListener('start', handleControlStart);

      // Warm/Cool 3-point outdoor lighting rig
      const hemiLight = new THREE.HemisphereLight(0x9bd6f5, 0x5c4a33, 0.65);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff0cc, 2.35);
      keyLight.position.set(22, 28, 18);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 80;
      const d = 24;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x8ec5ff, 0.65);
      rimLight.position.set(-18, 12, -22);
      scene.add(rimLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const textures = createProceduralTexturePack(maxAniso);

      // Procedural gradient sky dome
      const skyDomeGeo = new THREE.SphereGeometry(120, 24, 16);
      const skyDomeMat = new THREE.MeshBasicMaterial({
        map: textures.skyDay,
        side: THREE.BackSide,
        fog: false,
      });
      const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
      scene.add(skyDome);

      const island: IslandSceneHandles = buildNaoIslandScene(textures);
      scene.add(island.root);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Raycasting on dedicated layer 1 proxies
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      let lastHoverCheck = 0;
      let pointerDownPos = { x: 0, y: 0 };

      const updateMouse = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 50) return;
        lastHoverCheck = now;
        updateMouse(e);
        raycaster.setFromCamera(_mouse, camera);
        const hits = raycaster.intersectObjects(island.hitMeshes, false);
        if (hits.length > 0) {
          const id = hits[0].object.userData.districtId as Exclude<DistrictId, 'overview'>;
          renderer.domElement.style.cursor = 'pointer';
          onHoverRef.current?.(id);
        } else {
          renderer.domElement.style.cursor = 'grab';
          onHoverRef.current?.(null);
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moved > 6) return; // drag/orbit, not click
        updateMouse(e);
        raycaster.setFromCamera(_mouse, camera);
        const hits = raycaster.intersectObjects(island.hitMeshes, false);
        if (hits.length > 0) {
          const id = hits[0].object.userData.districtId as Exclude<DistrictId, 'overview'>;
          onSelectRef.current(id);
        }
      };

      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const handleResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || 560;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let elapsed = 0;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const delta = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        elapsed += delta;

        // Lighting preset cross-fade
        const isGolden = lightingRef.current === 'golden';
        const targetBg = isGolden ? skyColorGolden : skyColorDay;
        if (scene.background instanceof THREE.Color) {
          scene.background.lerp(targetBg, Math.min(1, delta * 3));
        }
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.color.lerp(targetBg, Math.min(1, delta * 3));
        }
        skyDomeMat.map = isGolden ? textures.skyGolden : textures.skyDay;
        keyLight.color.setHex(isGolden ? 0xffd093 : 0xfff1d2);
        keyLight.position.set(isGolden ? -20 : 22, isGolden ? 15 : 28, isGolden ? 20 : 18);

        // Smooth camera fly-to with exponential damping
        if (transitionActiveRef.current) {
          _targetCamPos.set(...cameraGoalRef.current.pos);
          _targetLookAt.set(...cameraGoalRef.current.target);
          if (reducedMotionRef.current) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            transitionActiveRef.current = false;
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 4.2, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 4.2, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 4.2, delta);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 4.5, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 4.5, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 4.5, delta);
            if (
              camera.position.distanceTo(_targetCamPos) < 0.08 &&
              controls.target.distanceTo(_targetLookAt) < 0.06
            ) {
              transitionActiveRef.current = false;
            }
          }
        }

        // Gentle living world animations (paused if reducedMotion)
        if (!reducedMotionRef.current) {
          island.observatoryDome.rotation.y = Math.sin(elapsed * 0.25) * 0.55;
          island.beaconGroup.rotation.y = elapsed * 0.65;
          island.helperBot.position.y = 0.95 + Math.sin(elapsed * 2.2) * 0.14;
          island.helperBot.rotation.y = Math.sin(elapsed * 0.85) * 0.25;
          island.sailboat.position.y = 0.14 + Math.sin(elapsed * 1.4) * 0.08;
          island.sailboat.rotation.z = Math.sin(elapsed * 1.1) * 0.05;
          island.cloudsGroup.rotation.y = elapsed * 0.02;
          for (const puff of island.smokePuffs) {
            const p = (elapsed * 0.55 + puff.userData.phase) % 2.4;
            puff.position.y = 4.95 + p * 0.85;
            puff.scale.setScalar(0.85 + p * 0.22);
          }
        }

        // Update ground selection ring around focused building
        const activeId = selectedRef.current;
        if (activeId !== 'overview') {
          const pos = island.districtPositions.get(activeId);
          const def = WORLD_DISTRICTS.find((w) => w.id === activeId);
          if (pos && def) {
            island.selectionRing.visible = true;
            island.selectionRing.position.set(pos.x, pos.y + 0.08, pos.z);
            (island.selectionRing.material as THREE.MeshBasicMaterial).color.set(def.accent);
          }
        } else {
          island.selectionRing.visible = false;
        }

        controls.autoRotate =
          !isSoftwareGl &&
          autoRotateRef.current &&
          !reducedMotionRef.current &&
          !transitionActiveRef.current;
        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', handleControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        island.dispose();
        skyDomeGeo.dispose();
        skyDomeMat.dispose();
        textures.dispose();
        envTex.dispose();
        renderer.dispose();
      };
    } catch {
      setWebglFailed(true);
    }
  }, []);

  if (webglFailed) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#DCEEF8]">
        <WorldImage
          src={WORLD_IMAGES.hero}
          alt="NAO ONE sunlit pixel island world"
          className="h-full w-full object-cover"
        />
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-xl border border-[#DFD8C8] bg-white/95 px-4 py-2 text-xs font-medium text-[#1E2430] shadow-sm">
          3D WebGL is unavailable on this browser — showing illustrated island view.
        </div>
      </div>
    );
  }

  return <div ref={mountRef} className="h-full w-full touch-none" aria-label="Interactive 3D NAO ONE island world" />;
}
