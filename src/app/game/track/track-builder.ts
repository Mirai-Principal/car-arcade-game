import * as THREE from 'three';
import { AssetLoaderService } from '../services/asset-loader.service';
import { TrackSpline } from './track-spline';
import { TrackTheme } from './tracks.config';

export interface TrackBuildResult {
  group: THREE.Group;
  boostPadMaterials: THREE.MeshStandardMaterial[];
  boostPadTexture: THREE.CanvasTexture;
  propsPromise: Promise<void>;
  dispose: () => void;
}

function createAsphaltTexture(theme: TrackTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base dark asphalt
  ctx.fillStyle = theme.asphaltBaseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // White edge lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 0, 12, 512);
  ctx.fillRect(486, 0, 12, 512);

  // Slight dark shoulder tint
  ctx.fillStyle = theme.asphaltShoulderHex;
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(498, 0, 14, 512);

  // Dashed racing center line
  ctx.fillStyle = theme.asphaltCenterLineHex;
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(251, y + 18, 10, 68);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture(theme: TrackTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const stripeH = 64;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? theme.curbColorA : theme.curbColorB;
    ctx.fillRect(0, i * stripeH, 64, stripeH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const size = 32;
  for (let y = 0; y < 128; y += size) {
    for (let x = 0; x < 512; x += size) {
      const white = ((x / size) + (y / size)) % 2 === 0;
      ctx.fillStyle = white ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, size, size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGroundTexture(theme: TrackTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Arcade checkered terrain
  const half = 256;
  ctx.fillStyle = theme.groundColorA;
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = theme.groundColorB;
  ctx.fillRect(0, 0, half, half);
  ctx.fillRect(half, half, half, half);

  // Subtle organic speckles
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoostChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#082f49';
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 3; i++) {
    const baseY = 120 + i * 150;
    const grad = ctx.createLinearGradient(0, baseY - 60, 0, baseY + 60);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#3b82f6');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(32, baseY + 45);
    ctx.lineTo(128, baseY - 45);
    ctx.lineTo(224, baseY + 45);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRampTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#facc15';
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 28, 0);
    ctx.lineTo(i + 128 + 28, 256);
    ctx.lineTo(i + 128, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(
  track: TrackSpline,
  innerOffset: number,
  outerOffset: number,
  yInner: number,
  yOuter: number,
  uvRepeatLength: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const n = track.samples.length;
  for (let i = 0; i <= n; i++) {
    const s = track.samples[i % n];
    const dist = i === n ? track.totalLength : s.distance;
    const v = dist / uvRepeatLength;

    const ix = s.point.x + s.right.x * innerOffset;
    const iz = s.point.z + s.right.z * innerOffset;
    const ox = s.point.x + s.right.x * outerOffset;
    const oz = s.point.z + s.right.z * outerOffset;

    positions.push(ix, s.point.y + yInner, iz);
    uvs.push(0, v);

    positions.push(ox, s.point.y + yOuter, oz);
    uvs.push(1, v);
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // CCW upward-facing triangles
    indices.push(a, c, b);
    indices.push(b, c, d);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildWallGeometry(
  track: TrackSpline,
  lateralOffset: number,
  height: number,
  thickness: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const n = track.samples.length;
  const sideSign = lateralOffset >= 0 ? 1 : -1;
  const inner = lateralOffset - sideSign * (thickness * 0.5);
  const outer = lateralOffset + sideSign * (thickness * 0.5);

  const addQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    v0: number,
    v1: number,
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  };

  for (let i = 0; i < n; i++) {
    const s0 = track.samples[i];
    const s1 = track.samples[(i + 1) % n];
    const v0 = s0.distance / 14;
    const v1 = (i + 1 === n ? track.totalLength : s1.distance) / 14;

    const i0x = s0.point.x + s0.right.x * inner;
    const i0z = s0.point.z + s0.right.z * inner;
    const o0x = s0.point.x + s0.right.x * outer;
    const o0z = s0.point.z + s0.right.z * outer;

    const i1x = s1.point.x + s1.right.x * inner;
    const i1z = s1.point.z + s1.right.z * inner;
    const o1x = s1.point.x + s1.right.x * outer;
    const o1z = s1.point.z + s1.right.z * outer;

    const y0b = s0.point.y - 0.8;
    const y0t = s0.point.y + height;
    const y1b = s1.point.y - 0.8;
    const y1t = s1.point.y + height;

    // Top face
    addQuad([i0x, y0t, i0z], [o0x, y0t, o0z], [i1x, y1t, i1z], [o1x, y1t, o1z], v0, v1);
    // Inner face (facing track)
    addQuad([i0x, y0b, i0z], [i0x, y0t, i0z], [i1x, y1b, i1z], [i1x, y1t, i1z], v0, v1);
    // Outer face
    addQuad([o0x, y0t, o0z], [o0x, y0b, o0z], [o1x, y1t, o1z], [o1x, y1b, o1z], v0, v1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function buildTrack(
  track: TrackSpline,
  assetLoader: AssetLoaderService,
): TrackBuildResult {
  const group = new THREE.Group();
  const boostPadMaterials: THREE.MeshStandardMaterial[] = [];
  const { theme } = track.definition;
  let disposed = false;

  // 1. Terrain plane below road
  const groundMat = new THREE.MeshStandardMaterial({
    map: createGroundTexture(theme),
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), groundMat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  group.add(ground);

  // Decorative stylized hills around the horizon
  const hillMat = new THREE.MeshStandardMaterial({ color: theme.hillColorHex, roughness: 0.95 });
  for (const h of track.definition.hills) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(h.r, h.h, 12), hillMat);
    hill.position.set(h.x, h.h * 0.5 - 2, h.z);
    hill.receiveShadow = true;
    group.add(hill);
  }

  // 2. Road Embankment / Base skirt so elevated track sits solidly on the world
  const skirtMat = new THREE.MeshStandardMaterial({ color: theme.skirtColorHex, roughness: 0.9 });
  const leftSkirt = buildRibbonGeometry(track, -track.wallOffset - 7, -track.halfRoad, -4.5, 0.0, 20);
  const rightSkirt = buildRibbonGeometry(track, track.halfRoad, track.wallOffset + 7, 0.0, -4.5, 20);
  const leftSkirtMesh = new THREE.Mesh(leftSkirt, skirtMat);
  const rightSkirtMesh = new THREE.Mesh(rightSkirt, skirtMat);
  leftSkirtMesh.receiveShadow = true;
  rightSkirtMesh.receiveShadow = true;
  group.add(leftSkirtMesh, rightSkirtMesh);

  // Off-road shoulder inside the walls
  const shoulderMat = new THREE.MeshStandardMaterial({ color: theme.shoulderColorHex, roughness: 0.9 });
  const leftShoulder = buildRibbonGeometry(track, -track.wallOffset, -track.halfRoad - 1.3, 0.0, 0.02, 20);
  const rightShoulder = buildRibbonGeometry(track, track.halfRoad + 1.3, track.wallOffset, 0.02, 0.0, 20);
  const leftShoulderMesh = new THREE.Mesh(leftShoulder, shoulderMat);
  const rightShoulderMesh = new THREE.Mesh(rightShoulder, shoulderMat);
  leftShoulderMesh.receiveShadow = true;
  rightShoulderMesh.receiveShadow = true;
  group.add(leftShoulderMesh, rightShoulderMesh);

  // 3. Main Asphalt Road Ribbon
  const asphaltTex = createAsphaltTexture(theme);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const roadGeom = buildRibbonGeometry(track, -track.halfRoad, track.halfRoad, 0.08, 0.08, 22);
  const roadMesh = new THREE.Mesh(roadGeom, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 4. Themed Curbs on both edges
  const curbTex = createCurbTexture(theme);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const leftCurb = buildRibbonGeometry(track, -track.halfRoad - 1.4, -track.halfRoad, 0.06, 0.14, 16);
  const rightCurb = buildRibbonGeometry(track, track.halfRoad, track.halfRoad + 1.4, 0.14, 0.06, 16);
  const leftCurbMesh = new THREE.Mesh(leftCurb, curbMat);
  const rightCurbMesh = new THREE.Mesh(rightCurb, curbMat);
  leftCurbMesh.receiveShadow = true;
  rightCurbMesh.receiveShadow = true;
  group.add(leftCurbMesh, rightCurbMesh);

  // 5. Outer Racing Guardrail Walls
  const wallMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.55,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const leftWall = new THREE.Mesh(buildWallGeometry(track, -track.wallOffset, 1.55, 1.0), wallMat);
  const rightWall = new THREE.Mesh(buildWallGeometry(track, track.wallOffset, 1.55, 1.0), wallMat);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(leftWall, rightWall);

  // 6. Start / Finish Checkered Strip
  const startSample = track.getSampleAtT(0);
  const startStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth - 0.5, 5.2),
    new THREE.MeshStandardMaterial({
      map: createCheckerTexture(),
      roughness: 0.6,
    }),
  );
  startStrip.rotation.x = -Math.PI * 0.5;
  startStrip.rotation.z = -Math.atan2(startSample.tangent.x, startSample.tangent.z);
  startStrip.position.set(startSample.point.x, startSample.point.y + 0.14, startSample.point.z);
  startStrip.receiveShadow = true;
  group.add(startStrip);

  // 7. Boost Pads (emissive animated chevron pads)
  const boostTex = createBoostChevronTexture();
  for (const pad of track.boostPads) {
    const s = track.getSampleAtT(pad.t);
    const padMat = new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveMap: boostTex,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
    });
    boostPadMaterials.push(padMat);

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pad.width, pad.length), padMat);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    mesh.position.set(
      s.point.x + s.right.x * pad.lateralOffset,
      s.point.y + 0.16,
      s.point.z + s.right.z * pad.lateralOffset,
    );
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.rotation.x = -Math.PI * 0.5;
    group.add(mesh);
  }

  // 8. Jump Ramps (wedged geometry aligned with track tangent)
  const rampMat = new THREE.MeshStandardMaterial({
    map: createRampTexture(),
    emissive: new THREE.Color(0xf97316),
    emissiveIntensity: 0.22,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const lipGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  for (const ramp of track.ramps) {
    const s = track.getSampleAtT(ramp.t);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);

    // Build simple wedge geometry oriented facing +Z (low at -Z, high at +Z)
    const hw = ramp.width * 0.5;
    const hl = ramp.length * 0.5;
    const h = ramp.height;

    const wedgeVerts = new Float32Array([
      // Sloped top surface (from low back to high front)
      -hw, 0, -hl,   hw, 0, -hl,   -hw, h, hl,
      hw, 0, -hl,    hw, h, hl,    -hw, h, hl,
      // Front vertical drop face
      -hw, 0, hl,    -hw, h, hl,   hw, h, hl,
      -hw, 0, hl,    hw, h, hl,    hw, 0, hl,
      // Left side triangle
      -hw, 0, -hl,   -hw, h, hl,   -hw, 0, hl,
      // Right side triangle
      hw, 0, -hl,    hw, 0, hl,    hw, h, hl,
    ]);
    const wedgeUvs = new Float32Array([
      0, 0,  1, 0,  0, 1,
      1, 0,  1, 1,  0, 1,
      0, 0,  0, 1,  1, 1,
      0, 0,  1, 1,  1, 0,
      0, 0,  1, 1,  1, 0,
      0, 0,  1, 0,  1, 1,
    ]);
    const wedgeGeom = new THREE.BufferGeometry();
    wedgeGeom.setAttribute('position', new THREE.BufferAttribute(wedgeVerts, 3));
    wedgeGeom.setAttribute('uv', new THREE.BufferAttribute(wedgeUvs, 2));
    wedgeGeom.computeVertexNormals();

    const rampGroup = new THREE.Group();
    const wedgeMesh = new THREE.Mesh(wedgeGeom, rampMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.receiveShadow = true;
    rampGroup.add(wedgeMesh);

    // Bright yellow glow strip at launch lip
    const lipStrip = new THREE.Mesh(new THREE.BoxGeometry(ramp.width, 0.25, 0.45), lipGlowMat);
    lipStrip.position.set(0, h + 0.05, hl - 0.15);
    rampGroup.add(lipStrip);

    rampGroup.position.set(
      s.point.x + s.right.x * ramp.lateralOffset,
      s.point.y + 0.08,
      s.point.z + s.right.z * ramp.lateralOffset,
    );
    rampGroup.rotation.y = yaw;
    group.add(rampGroup);
  }

  // Track procedural resources created in buildTrack so they can be cleanly disposed on switch/destroy
  const proceduralGeometries = new Set<THREE.BufferGeometry>();
  const proceduralMaterials = new Set<THREE.Material>();
  const proceduralTextures = new Set<THREE.Texture>();

  group.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) proceduralGeometries.add(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const mat of mats) {
      proceduralMaterials.add(mat);
      const stdMat = mat as THREE.MeshStandardMaterial;
      if (stdMat.map) proceduralTextures.add(stdMat.map);
      if (stdMat.emissiveMap) proceduralTextures.add(stdMat.emissiveMap);
    }
  });

  // 9. Async placement of Kenney Racing Kit GLB Props around the circuit
  const propsPromise = populateTrackProps(group, track, assetLoader, () => disposed);

  const dispose = () => {
    disposed = true;
    for (const tex of proceduralTextures) tex.dispose();
    for (const mat of proceduralMaterials) mat.dispose();
    for (const geom of proceduralGeometries) geom.dispose();
    proceduralTextures.clear();
    proceduralMaterials.clear();
    proceduralGeometries.clear();
  };

  return { group, boostPadMaterials, boostPadTexture: boostTex, propsPromise, dispose };
}

async function populateTrackProps(
  group: THREE.Group,
  track: TrackSpline,
  assetLoader: AssetLoaderService,
  isDisposed: () => boolean,
): Promise<void> {
  const placeProp = async (
    file: string,
    t: number,
    lateralOffset: number,
    scale: number,
    extraYaw = 0,
    yOffset = -0.35,
  ) => {
    const model = await assetLoader.loadPropModel(file, scale);
    if (!model || isDisposed()) return;
    const s = track.getSampleAtT(t);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    model.position.set(
      s.point.x + s.right.x * lateralOffset,
      s.point.y + yOffset,
      s.point.z + s.right.z * lateralOffset,
    );
    model.rotation.y = yaw + extraYaw;
    group.add(model);
  };

  const tasks: Promise<void>[] = track.definition.props.map((p) =>
    placeProp(p.file, p.t, p.lateralOffset, p.scale, p.extraYaw ?? 0, p.yOffset ?? -0.35),
  );

  // Perimeter props scattered around the circuit (safely clear of road/walls)
  const { count, skipStartT, skipEndT, files, scales } = track.definition.perimeterProps;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    if (t < skipStartT || t > skipEndT) continue;
    const side = i % 2 === 0 ? 1 : -1;
    const lat = side * (track.wallOffset + 8 + ((i * 7) % 16));
    const idx = i % files.length;
    tasks.push(placeProp(files[idx], t, lat, scales[idx] ?? 6.0, (i * 1.1) % (Math.PI * 2), -0.35));
  }

  await Promise.all(tasks);
}
