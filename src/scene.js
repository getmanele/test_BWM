import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const MEDIUM_POSITIONS = [
  new THREE.Vector3(-3.45, 1.85, 0.85),
  new THREE.Vector3(3.55, 0.72, 1.15),
  new THREE.Vector3(-0.25, -3.05, 2.05),
];

const RADIUS = { hub: 1.78, priority: 1.02, discovered: 0.34 };

const tmpFrom = new THREE.Vector3();
const tmpTo = new THREE.Vector3();
const tmpStart = new THREE.Vector3();
const tmpEnd = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

function makeBackground() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createRadialGradient(512, 470, 40, 512, 512, 720);
  sky.addColorStop(0, '#1b2c44');
  sky.addColorStop(0.42, '#101826');
  sky.addColorStop(1, '#070b12');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 1024);
  const vignette = ctx.createRadialGradient(512, 512, 280, 512, 512, 740);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, 1024, 1024);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function placeDiscovered(index, existing) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const theta = golden * (index + attempt * 1.65) + 0.35;
    const radius = 5.35 + (index % 4) * 0.38 + attempt * 0.05;
    const y = Math.sin(theta * 1.7 + index) * 1.35;
    const pos = new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
    const clear = existing.every((point) => point.distanceTo(pos) > 2.35);
    if (clear) return pos;
  }
  const angle = index * golden;
  return new THREE.Vector3(Math.cos(angle) * 6.6, ((index % 5) - 2) * 0.45, Math.sin(angle) * 6.6);
}

function surfacePoint(origin, target, radius, out) {
  tmpDir.copy(target).sub(origin);
  const distance = tmpDir.length();
  if (distance < 0.001) return out.copy(origin);
  const gap = Math.min(radius + 0.08, distance * 0.45);
  return out.copy(origin).addScaledVector(tmpDir, gap / distance);
}

export function createScene(viewport, state, { onSelect }) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nodes = [];
  const links = [];
  const pickables = [];
  let selectedId = null;
  let frame = 0;
  let resumeTimer = 0;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch {
    viewport.insertAdjacentHTML(
      'beforeend',
      '<p class="webgl-error">WebGL недоступен в этом браузере.</p>',
    );
    return { select() {}, addDiscovered() {}, removeNode() {}, destroy() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.addEventListener('webglcontextlost', (event) => event.preventDefault());
  viewport.appendChild(renderer.domElement);

  const labelLayer = new CSS2DRenderer();
  labelLayer.domElement.className = 'labels';
  viewport.appendChild(labelLayer.domElement);

  const scene = new THREE.Scene();
  scene.background = makeBackground();
  scene.environmentIntensity = 0.42;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0.35, 1.25, 14.6);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.05, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 0.42;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.65;
  controls.minDistance = 8;
  controls.maxDistance = 24;
  controls.minPolarAngle = 0.38;
  controls.maxPolarAngle = Math.PI - 0.38;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.46, 0.68);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  scene.add(new THREE.AmbientLight(0x8eafd4, 0.28));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(6.5, 7.5, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd0ff, 1.5);
  rim.position.set(-8, 2.5, -5);
  scene.add(rim);
  const hubLight = new THREE.PointLight(0x2ee6c7, 18, 16, 2);
  scene.add(hubLight);

  const shellGeometry = new THREE.SphereGeometry(1, 64, 48);
  const hint = document.getElementById('hint');

  function createNode(source, position) {
    const radius = RADIUS[source.tier === 'priority' ? 'priority' : source.tier === 'hub' ? 'hub' : 'discovered'];
    const tier = source.tier;
    const anchor = new THREE.Group();
    anchor.position.copy(position);
    const bob = new THREE.Group();
    anchor.add(bob);

    const color = new THREE.Color(source.color);
    const shell = new THREE.Mesh(
      shellGeometry,
      new THREE.MeshPhysicalMaterial({
        color,
        emissive: color,
        emissiveIntensity: tier === 'hub' ? 0.34 : tier === 'priority' ? 0.18 : 0.14,
        roughness: 0.16,
        metalness: 0.18,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.85,
      }),
    );
    shell.scale.setScalar(radius);
    shell.userData.id = source.id;
    bob.add(shell);
    pickables.push(shell);

    const labelEl = document.createElement('div');
    labelEl.className = `label label-${tier}`;
    const main = document.createElement('span');
    main.className = 'label-main';
    main.textContent = source.name;
    labelEl.appendChild(main);
    if (source.sub) {
      const sub = document.createElement('span');
      sub.className = 'label-sub';
      sub.textContent = source.sub;
      labelEl.appendChild(sub);
    }
    const label = new CSS2DObject(labelEl);
    bob.add(label);

    const light = new THREE.PointLight(color, tier === 'hub' ? 0 : 1.1, 6.5, 2);
    bob.add(light);

    scene.add(anchor);
    const node = {
      id: source.id,
      tier,
      radius,
      anchor,
      bob,
      shell,
      labelEl,
      phase: nodes.length * 0.9 + 0.4,
      baseEmissive: shell.material.emissiveIntensity,
    };
    nodes.push(node);
    return node;
  }

  function occupied() {
    return nodes.map((node) => node.anchor.position);
  }

  const hub = createNode(
    { id: 'bwm', name: 'BWM', sub: '', tier: 'hub', color: '#2FE0C5' },
    new THREE.Vector3(0, 0, 0),
  );
  hub.shell.material.emissiveIntensity = 0.34;
  hub.baseEmissive = 0.34;

  state.priority.forEach((source, index) => {
    createNode(source, MEDIUM_POSITIONS[index] ?? placeDiscovered(index, occupied()));
  });

  [...state.discovered, ...state.userAdded].forEach((source, index) => {
    createNode(source, placeDiscovered(index, occupied()));
  });

  const radialMaterial = new THREE.LineBasicMaterial({
    color: 0xb7d7ff,
    transparent: true,
    opacity: 0.32,
  });
  const sideMaterial = new THREE.LineBasicMaterial({
    color: 0x9fb6d8,
    transparent: true,
    opacity: 0.16,
  });

  function addLink(from, to, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(geometry, material);
    scene.add(line);
    links.push({ from, to, line });
  }

  function rebuildLinks() {
    for (const link of links) {
      scene.remove(link.line);
      link.line.geometry.dispose();
    }
    links.length = 0;
    const center = nodes.find((node) => node.id === 'bwm');
    const priority = nodes.filter((node) => node.tier === 'priority');
    const outer = nodes.filter((node) => node.tier === 'discovered');
    for (const node of nodes) {
      if (node !== center) addLink(center, node, radialMaterial);
    }
    for (const node of priority) {
      const nearest = [...outer].sort(
        (a, b) => a.anchor.position.distanceTo(node.anchor.position)
          - b.anchor.position.distanceTo(node.anchor.position),
      );
      nearest.slice(0, 2).forEach((other) => addLink(node, other, sideMaterial));
    }
  }

  rebuildLinks();

  function select(id) {
    selectedId = id;
    for (const node of nodes) {
      const active = node.id === id;
      node.shell.material.emissiveIntensity = active ? Math.min(node.baseEmissive + 0.55, 1.15) : node.baseEmissive;
      node.shell.scale.setScalar(node.radius * (active ? 1.07 : 1));
      node.labelEl.classList.toggle('is-selected', active);
    }
    if (hint) {
      const node = nodes.find((entry) => entry.id === id);
      hint.textContent = node
        ? `${node.labelEl.querySelector('.label-main').textContent} · тяните, чтобы вращать`
        : 'Тяните мышью, чтобы вращать';
    }
  }

  function addDiscovered(source) {
    createNode(source, placeDiscovered(nodes.length, occupied()));
    rebuildLinks();
  }

  function removeNode(id) {
    const index = nodes.findIndex((node) => node.id === id);
    if (index < 0) return;
    const node = nodes[index];
    const pickIndex = pickables.indexOf(node.shell);
    if (pickIndex >= 0) pickables.splice(pickIndex, 1);
    scene.remove(node.anchor);
    node.shell.material.dispose();
    nodes.splice(index, 1);
    if (selectedId === id) select(null);
    rebuildLinks();
  }

  const pointer = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  let gesture = null;

  function pick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    return hits[0]?.object.userData.id ?? null;
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    gesture = { x: event.clientX, y: event.clientY, id: pick(event) };
  }

  function onPointerUp(event) {
    if (!gesture) return;
    const distance = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y);
    if (distance < 6) onSelect(gesture.id);
    gesture = null;
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    renderer.domElement.classList.add('is-dragging');
  });
  controls.addEventListener('end', () => {
    renderer.domElement.classList.remove('is-dragging');
    if (reduceMotion) return;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      controls.autoRotate = true;
    }, 1400);
  });

  function resize() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    labelLayer.setSize(width, height);
    composer.setSize(width, height);
    bloom.setSize(width, height);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(viewport);
  resize();

  function updateLinks() {
    for (const link of links) {
      link.from.bob.getWorldPosition(tmpFrom);
      link.to.bob.getWorldPosition(tmpTo);
      surfacePoint(tmpFrom, tmpTo, link.from.radius, tmpStart);
      surfacePoint(tmpTo, tmpFrom, link.to.radius, tmpEnd);
      const positions = link.line.geometry.attributes.position.array;
      positions[0] = tmpStart.x;
      positions[1] = tmpStart.y;
      positions[2] = tmpStart.z;
      positions[3] = tmpEnd.x;
      positions[4] = tmpEnd.y;
      positions[5] = tmpEnd.z;
      link.line.geometry.attributes.position.needsUpdate = true;
    }
  }

  function updateLabelVisibility() {
    for (const node of nodes) {
      node.shell.getWorldPosition(tmpFrom);
      tmpDir.copy(tmpFrom).sub(camera.position);
      const distance = tmpDir.length() || 1;
      tmpDir.multiplyScalar(1 / distance);
      raycaster.set(camera.position, tmpDir);
      raycaster.far = distance - node.radius * 0.25;
      const hits = raycaster.intersectObjects(pickables, false);
      const blocked = node.id !== selectedId && hits.some((hit) => {
        const blocker = nodes.find((entry) => entry.shell === hit.object);
        return blocker && blocker.radius > node.radius * 1.2;
      });
      node.labelEl.style.visibility = blocked ? 'hidden' : 'visible';
    }
    raycaster.far = Infinity;
  }

  const clock = new THREE.Clock();
  function tick() {
    frame = requestAnimationFrame(tick);
    const t = clock.getElapsedTime();
    if (!reduceMotion) {
      for (const node of nodes) {
        node.bob.position.y = Math.sin(t * 0.85 + node.phase) * (node.tier === 'hub' ? 0.06 : 0.11);
      }
      hubLight.intensity = 16 + Math.sin(t * 1.4) * 2.5;
    }
    updateLabelVisibility();
    updateLinks();
    controls.update();
    composer.render();
    labelLayer.render(scene, camera);
  }
  tick();

  function destroy() {
    cancelAnimationFrame(frame);
    clearTimeout(resumeTimer);
    resizeObserver.disconnect();
    controls.dispose();
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    shellGeometry.dispose();
    radialMaterial.dispose();
    sideMaterial.dispose();
    scene.background.dispose();
    scene.environment?.dispose();
    composer.dispose();
    renderer.dispose();
    renderer.domElement.remove();
    labelLayer.domElement.remove();
  }

  return { select, addDiscovered, removeNode, destroy };
}
