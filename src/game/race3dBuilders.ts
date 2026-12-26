import * as THREE from 'three';
import {
  HEAT_CIRCUIT_THEMES,
  ROAD_HALF_WIDTH_3D,
  sampleTrack3D,
  type CircuitTheme,
  type RaceItemType,
} from './raceEngine';

export interface SportsCarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  nitroFlames: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  nameSprite: THREE.Sprite;
  lastLabelKey: string;
}

export interface PickupRig {
  id: string;
  kind: RaceItemType;
  group: THREE.Group;
  iconGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  s: number;
  laneOffset: number;
}

export interface CircuitWorldRig {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  dispose: () => void;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTexture(theme: CircuitTheme, maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      // Base dark highway asphalt
      ctx.fillStyle = theme.asphalt;
      ctx.fillRect(0, 0, w, h);

      // Subtle center driving lanes tonal contrast
      ctx.fillStyle = theme.asphaltInner;
      ctx.fillRect(w * 0.1, 0, w * 0.8, h);

      // Subtle asphalt aggregate grain (deterministic PRNG-style pattern)
      for (let i = 0; i < 2400; i++) {
        const gx = ((i * 73) % w);
        const gy = ((i * 197 + Math.floor(i / 5) * 31) % h);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.07)';
        ctx.fillRect(gx, gy, 3, 4);
      }

      // Crisp solid outer shoulder lines
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.045, 0, w * 0.018, h);
      ctx.fillRect(w * 0.937, 0, w * 0.018, h);

      // 3-lane dashed dividers (left-center & right-center)
      ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
      const dashCount = 4;
      const dashStep = h / dashCount;
      for (let d = 0; d < dashCount; d++) {
        const y0 = d * dashStep + dashStep * 0.16;
        const dh = dashStep * 0.56;
        ctx.fillRect(w * 0.34, y0, w * 0.016, dh);
        ctx.fillRect(w * 0.644, y0, w * 0.016, dh);
      }
    },
    maxAnisotropy,
    1,
    1
  );
}

function createCurbTexture(theme: CircuitTheme, maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = theme.curbSecondary;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = theme.curbPrimary;
      ctx.fillRect(0, 0, w, h * 0.5);
      // Subtle bevel edge
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fillRect(0, 0, w * 0.1, h);
      ctx.fillRect(w * 0.9, 0, w * 0.1, h);
    },
    maxAnisotropy,
    1,
    1
  );
}

function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      const cols = 16;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(c * cw, r * ch, cw, ch);
        }
      }
    },
    maxAnisotropy
  );
}

function createGantryBannerTexture(theme: CircuitTheme, maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    1024,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e293b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Top & bottom glowing accent stripes
      ctx.fillStyle = theme.accent;
      ctx.fillRect(0, 0, w, 18);
      ctx.fillRect(0, h - 18, w, 18);

      // Side checkered flags
      const sq = 22;
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(24 + c * sq, 58 + r * sq, sq, sq);
          ctx.fillRect(w - 24 - (c + 1) * sq, 58 + r * sq, sq, sq);
        }
      }

      ctx.fillStyle = '#fde047';
      ctx.font = '900 56px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('EDUVERSE GRAND PRIX', w * 0.5, h * 0.42);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 32px sans-serif';
      ctx.fillText(theme.name.toUpperCase(), w * 0.5, h * 0.72);
    },
    maxAnisotropy
  );
}

function createSkyTexture(theme: CircuitTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Three.js SphereGeometry equator is at y = 256 (0.5). Chase-cam sees y = 165..256!
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(0.41, theme.skyTop);
    grad.addColorStop(0.485, theme.skyHorizon);
    grad.addColorStop(0.515, theme.fogColor);
    grad.addColorStop(1, theme.groundColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Crisp sunny painted clouds right in the visible chase-cam sky band (y = 212..246)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    const clouds = [
      [58, 224, 54, 11],
      [158, 218, 66, 13],
      [268, 226, 62, 12],
      [378, 219, 70, 14],
      [468, 228, 48, 10],
      [112, 236, 42, 8],
      [325, 235, 46, 9],
    ];
    for (const [cx, cy, rx, ry] of clouds) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    grad.addColorStop(0, 'rgba(10, 15, 28, 0.65)');
    grad.addColorStop(0.65, 'rgba(10, 15, 28, 0.32)');
    grad.addColorStop(1, 'rgba(10, 15, 28, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getSharedContactShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function ordinalLabel(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

export function updateNameplateSprite(
  rig: SportsCarRig,
  name: string,
  rank: number,
  isPlayer: boolean
): void {
  const key = `${name}|${rank}|${isPlayer ? 1 : 0}`;
  if (rig.lastLabelKey === key) return;
  rig.lastLabelKey = key;

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 320, 84);
    // Sleek slanted arcade placement pill (like ref 1's 1st/2nd/3rd tags!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(22, 16);
    ctx.lineTo(308, 16);
    ctx.lineTo(294, 68);
    ctx.lineTo(8, 68);
    ctx.closePath();
    ctx.fillStyle = isPlayer ? 'rgba(250, 204, 21, 0.94)' : 'rgba(15, 23, 42, 0.86)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = isPlayer ? '#0f172a' : rank === 1 ? '#facc15' : '#38bdf8';
    ctx.stroke();

    // Rank badge
    ctx.fillStyle = isPlayer ? '#0f172a' : rank === 1 ? '#facc15' : '#38bdf8';
    ctx.font = 'italic 900 28px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(ordinalLabel(rank), 26, 43);

    // Name
    ctx.fillStyle = isPlayer ? '#0f172a' : '#f8fafc';
    ctx.font = '800 24px sans-serif';
    const shortName = name.length > 13 ? `${name.slice(0, 12)}…` : name;
    ctx.fillText(shortName, 92, 43);
    ctx.restore();
  }

  const prevMap = rig.nameSprite.material.map;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  rig.nameSprite.material.map = tex;
  rig.nameSprite.material.needsUpdate = true;
  prevMap?.dispose();
}

/**
 * Builds a sleek 12-part procedural glossy 3D Sports Supercar facing -Z (rear bumper + twin nitro exhausts at +Z).
 */
export function buildSportsCar3D(
  bodyColorHex: string,
  stripeColorHex: string,
  plateCode: string,
  isPlayer: boolean,
  castShadow: boolean
): SportsCarRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyColorHex),
    metalness: 0.34,
    roughness: 0.16,
  });

  const stripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(stripeColorHex),
    metalness: 0.18,
    roughness: 0.28,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.35,
    roughness: 0.55,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    metalness: 0.65,
    roughness: 0.12,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.18,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: 0xff1e2d,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  // 1. Grounded radial contact shadow disc (always visible on software & GPU WebGL)
  const shadowGeo = new THREE.PlaneGeometry(3.2, 5.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSharedContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.05;
  group.add(shadowMesh);

  // 2. Main sculpted lower supercar hull
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.56, 4.55), paintMat);
  lowerBody.position.set(0, 0.54, 0);
  lowerBody.castShadow = castShadow;
  bodyGroup.add(lowerBody);

  // 3. Flared rear fenders / haunches (gives muscular supercar silhouette from behind!)
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.38, 1.85), paintMat);
  rearDeck.position.set(0, 0.78, 1.15);
  rearDeck.castShadow = castShadow;
  bodyGroup.add(rearDeck);

  // 4. Sloped aerodynamic front nose
  const frontHood = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.3, 1.6), paintMat);
  frontHood.position.set(0, 0.74, -1.35);
  frontHood.rotation.x = 0.12;
  frontHood.castShadow = castShadow;
  bodyGroup.add(frontHood);

  // 5. Twin racing stripes along hood, roof & rear deck
  for (const sx of [-0.2, 0.2]) {
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 4.42), stripeMat);
    hoodStripe.position.set(sx, 0.99, 0.05);
    bodyGroup.add(hoodStripe);
  }

  // 6. Aerodynamic cabin greenhouse + dark tinted fastback window
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.52, 2.05), paintMat);
  cabinRoof.position.set(0, 1.12, -0.05);
  cabinRoof.castShadow = castShadow;
  bodyGroup.add(cabinRoof);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.44, 1.15), glassMat);
  rearGlass.position.set(0, 1.07, 0.74);
  rearGlass.rotation.x = -0.34;
  bodyGroup.add(rearGlass);

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.92), glassMat);
  frontGlass.position.set(0, 1.06, -0.82);
  frontGlass.rotation.x = 0.38;
  bodyGroup.add(frontGlass);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.32, 1.55), glassMat);
  sideWindows.position.set(0, 1.1, -0.05);
  bodyGroup.add(sideWindows);

  // 7. Side mirrors
  for (const mx of [-1.1, 1.1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), paintMat);
    mirror.position.set(mx, 0.96, -0.58);
    bodyGroup.add(mirror);
  }

  // 8. Rear GT Wing Spoiler on dual carbon struts
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.09, 0.42), carbonMat);
  wingBlade.position.set(0, 1.24, 1.98);
  wingBlade.rotation.x = 0.1;
  wingBlade.castShadow = castShadow;
  bodyGroup.add(wingBlade);
  for (const wx of [-0.72, 0.72]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.24), carbonMat);
    strut.position.set(wx, 1.08, 1.94);
    bodyGroup.add(strut);
    const wingEnd = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.48), paintMat);
    wingEnd.position.set(wx < 0 ? -1.12 : 1.12, 1.24, 1.98);
    bodyGroup.add(wingEnd);
  }

  // 9. Rear diffuser, glowing crimson tail lights & license plate
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.26, 0.24), carbonMat);
  diffuser.position.set(0, 0.34, 2.24);
  bodyGroup.add(diffuser);

  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 160;
  plateCanvas.height = 48;
  const pCtx = plateCanvas.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = '#f8fafc';
    pCtx.fillRect(0, 0, 160, 48);
    pCtx.fillStyle = '#1d4ed8';
    pCtx.fillRect(0, 0, 22, 48);
    pCtx.fillStyle = '#0f172a';
    pCtx.font = '900 26px monospace';
    pCtx.textAlign = 'center';
    pCtx.textBaseline = 'middle';
    pCtx.fillText(plateCode, 90, 25);
  }
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.21),
    new THREE.MeshBasicMaterial({ map: plateTex })
  );
  plateMesh.position.set(0, 0.62, 2.31);
  bodyGroup.add(plateMesh);

  for (const tx of [-0.78, 0.78]) {
    const tailRing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.1), tailLightMat);
    tailRing.position.set(tx, 0.78, 2.26);
    bodyGroup.add(tailRing);

    const headLamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.1), headLightMat);
    headLamp.position.set(tx, 0.66, -2.26);
    bodyGroup.add(headLamp);
  }

  // 10. Quad Chrome Exhaust Pipes + Twin Electric-Blue Nitro Exhaust Flame Cones!
  const nitroFlames: THREE.Mesh[] = [];
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const exhaustXs = [-0.66, -0.44, 0.44, 0.66];
  for (const ex of exhaustXs) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.34, 2.34);
    bodyGroup.add(pipe);
  }

  // Twin primary nitro cones + bright glowing cyan core flares centered on left & right exhaust clusters
  for (const fx of [-0.55, 0.55]) {
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.85, 10, 1, false), outerFlameMat);
    outerCone.rotation.x = Math.PI / 2;
    outerCone.position.set(fx, 0.34, 3.28);
    outerCone.visible = false;
    bodyGroup.add(outerCone);
    nitroFlames.push(outerCone);

    const innerCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.2, 8, 1, false), innerFlameMat);
    innerCone.rotation.x = Math.PI / 2;
    innerCone.position.set(fx, 0.34, 2.95);
    innerCone.visible = false;
    bodyGroup.add(innerCone);
    nitroFlames.push(innerCone);

    const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), innerFlameMat);
    glowOrb.position.set(fx, 0.34, 2.5);
    glowOrb.visible = false;
    bodyGroup.add(glowOrb);
    nitroFlames.push(glowOrb);
  }

  // 11. 4 Chunky Racing Wheels + Metallic Silver Alloy Rims
  const wheels: THREE.Object3D[] = [];
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x14171f,
    roughness: 0.85,
    metalness: 0.05,
  });
  const wheelCoords: Array<[number, number, number]> = [
    [-1.12, 0.39, -1.35],
    [1.12, 0.39, -1.35],
    [-1.15, 0.41, 1.38],
    [1.15, 0.41, 1.38],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wx, wy, wz);
    const radius = wz > 0 ? 0.41 : 0.39;
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.36, 14), tireMat);
    tire.rotation.z = Math.PI / 2;
    wheelPivot.add(tire);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.38, 10),
      chromeMat
    );
    rim.rotation.z = Math.PI / 2;
    wheelPivot.add(rim);

    // Cross spoke bar so wheel rotation is clearly visible!
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, radius * 1.12), carbonMat);
    wheelPivot.add(spoke);

    group.add(wheelPivot);
    wheels.push(wheelPivot);
  }

  // 12. Shield Energy Bubble (toggled when Tameng Ilmu is active)
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.75, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.28,
      roughness: 0.15,
      depthWrite: false,
    })
  );
  shieldMesh.position.set(0, 0.95, 0);
  shieldMesh.scale.set(0.86, 0.68, 1.15);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // Floating arcade placement nameplate above the car (hidden for local player unless spectating)
  const spriteMat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const nameSprite = new THREE.Sprite(spriteMat);
  nameSprite.position.set(0, 2.38, 0);
  nameSprite.scale.set(2.55, 0.66, 1);
  nameSprite.visible = !isPlayer;
  group.add(nameSprite);

  return {
    group,
    bodyGroup,
    wheels,
    nitroFlames,
    shieldMesh,
    nameSprite,
    lastLabelKey: '',
  };
}

/**
 * Builds the 3 glowing 3D on-track collectible pickup meshes directly inspired by balapan_4:
 * - 'turbo': Glowing electric-blue 3D Lightning Bolt + glowing cyan asphalt aura ring
 * - 'bomb': Glossy dark/red 3D Bomb canister with glowing crimson ring + golden fuse spark
 * - 'shield': Spinning golden coin / shield emblem with glowing golden floor ring
 */
export function buildTrackPickup3D(
  id: string,
  kind: RaceItemType,
  s: number,
  laneOffset: number
): PickupRig {
  const group = new THREE.Group();
  const iconGroup = new THREE.Group();
  iconGroup.position.y = 1.45;
  iconGroup.scale.setScalar(1.28);
  group.add(iconGroup);

  const ringColor = kind === 'turbo' ? 0x38bdf8 : kind === 'bomb' ? 0xf43f5e : 0xfacc15;
  const ringMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Pulsing ground energy ring right on the asphalt
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.72, 24), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.09;
  group.add(ringMesh);

  const innerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 20),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = 0.08;
  group.add(innerDisc);

  if (kind === 'turbo') {
    // Glowing 3D Electric Blue Lightning Bolt!
    const boltShape = new THREE.Shape();
    boltShape.moveTo(0.15, 0.95);
    boltShape.lineTo(-0.52, 0.05);
    boltShape.lineTo(-0.04, 0.05);
    boltShape.lineTo(-0.34, -0.95);
    boltShape.lineTo(0.55, 0.16);
    boltShape.lineTo(0.06, 0.16);
    boltShape.closePath();

    const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    boltGeo.center();

    const boltMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 1.9,
      metalness: 0.3,
      roughness: 0.18,
    });
    const boltMesh = new THREE.Mesh(boltGeo, boltMat);
    boltMesh.scale.set(1.15, 1.15, 1.15);
    iconGroup.add(boltMesh);

    // Cyan vertical glow halo behind bolt
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.06, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    iconGroup.add(halo);
  } else if (kind === 'bomb') {
    // Glowing Crimson Bomb / Hazard Orb with metallic cap & bright golden fuse spark!
    const bombBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.55,
        roughness: 0.22,
      })
    );
    iconGroup.add(bombBody);

    const redBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.69, 0.11, 8, 18),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 1.7,
        roughness: 0.2,
      })
    );
    redBand.rotation.x = Math.PI / 2;
    iconGroup.add(redBand);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.26, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
    );
    cap.position.y = 0.68;
    iconGroup.add(cap);

    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 2.2,
      })
    );
    spark.position.set(0.12, 0.98, 0);
    iconGroup.add(spark);
  } else {
    // Spinning Golden Coin / Shield Emblem (just like the golden 'C' coins in balapan_4!)
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xb45309,
      emissiveIntensity: 0.55,
      metalness: 0.78,
      roughness: 0.2,
    });
    const coinDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.2, 20), goldMat);
    coinDisc.rotation.x = Math.PI / 2;
    iconGroup.add(coinDisc);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.09, 8, 22),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xd97706,
        emissiveIntensity: 0.6,
        metalness: 0.85,
        roughness: 0.18,
      })
    );
    iconGroup.add(rim);

    // Center shield diamond badge
    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.2,
      })
    );
    emblem.scale.set(1, 1.2, 0.45);
    iconGroup.add(emblem);
  }

  return { id, kind, group, iconGroup, ringMesh, s, laneOffset };
}

/**
 * Helper to extrude a smooth closed ribbon strip along the 3D circuit between lateral offsets [a, b].
 */
function buildClosedRibbonGeometry(
  samples: number,
  leftOffset: number,
  rightOffset: number,
  heightLeft: number,
  heightRight: number,
  uvRepeatV: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= samples; i++) {
    const s = (i % samples) / samples;
    const f = sampleTrack3D(s);
    const vCoord = (i / samples) * uvRepeatV;

    // Left vertex
    positions.push(
      f.x + f.rx * leftOffset + f.ux * heightLeft,
      f.y + f.ry * leftOffset + f.uy * heightLeft,
      f.z + f.rz * leftOffset + f.uz * heightLeft
    );
    normals.push(f.ux, f.uy, f.uz);
    uvs.push(0, vCoord);

    // Right vertex
    positions.push(
      f.x + f.rx * rightOffset + f.ux * heightRight,
      f.y + f.ry * rightOffset + f.uy * heightRight,
      f.z + f.rz * rightOffset + f.uz * heightRight
    );
    normals.push(f.ux, f.uy, f.uz);
    uvs.push(1, vCoord);

    if (i < samples) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an impressive Stone Arch Tunnel spanning the full 3-lane highway (like balapan_4!).
 */
function buildStoneTunnel(sCenter: number, theme: CircuitTheme): THREE.Group {
  const tunnelGroup = new THREE.Group();
  const stoneColor = theme.biome === 'desert' ? 0xb47b49 : theme.biome === 'golden' ? 0x92623a : 0x7c746a;
  const mossColor = theme.biome === 'desert' ? 0xd9a96c : 0x3f8f46;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: stoneColor,
    roughness: 0.92,
    metalness: 0.04,
  });
  const topCapMat = new THREE.MeshStandardMaterial({
    color: mossColor,
    roughness: 0.9,
  });

  // 5 consecutive stone arch ribs forming a 32m tunnel on the expanded circuit!
  const ribOffsets = [-0.006, -0.003, 0, 0.003, 0.006];
  const archRadius = ROAD_HALF_WIDTH_3D + 2.6;

  for (const ds of ribOffsets) {
    const f = sampleTrack3D(sCenter + ds);
    const ribHolder = new THREE.Group();
    ribHolder.position.set(f.x, f.y - 0.5, f.z);

    // Align holder to track frame (right, up, -forward)
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(f.rx, f.ry, f.rz),
      new THREE.Vector3(f.ux, f.uy, f.uz),
      new THREE.Vector3(-f.tx, -f.ty, -f.tz)
    );
    ribHolder.quaternion.setFromRotationMatrix(m);

    const archMesh = new THREE.Mesh(
      new THREE.TorusGeometry(archRadius, 2.35, 8, 18, Math.PI),
      stoneMat
    );
    archMesh.scale.set(1.02, 0.85, 1.3);
    ribHolder.add(archMesh);

    const hillCap = new THREE.Mesh(
      new THREE.TorusGeometry(archRadius + 1.5, 1.6, 6, 14, Math.PI * 0.84),
      topCapMat
    );
    hillCap.rotation.z = Math.PI * 0.08;
    hillCap.scale.set(1.06, 0.84, 1.45);
    ribHolder.add(hillCap);

    tunnelGroup.add(ribHolder);
  }

  return tunnelGroup;
}

/**
 * Builds the entire themed 3D Circuit World (Road, Curbs, Guardrails, Sky Dome, Start Gantry, Tunnels & Instanced Scenery).
 */
export function buildCircuitWorld3D(
  themeId: string,
  maxAnisotropy: number,
  receiveShadow: boolean
): CircuitWorldRig {
  const theme = HEAT_CIRCUIT_THEMES[themeId] ?? HEAT_CIRCUIT_THEMES['heat-1'];
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const trackDispose = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // 1. Sky Dome (expanded radius for the ~2,550m circuit!)
  const skyTex = trackDispose(createSkyTexture(theme));
  const skyGeo = trackDispose(new THREE.SphereGeometry(780, 24, 16));
  const skyMat = trackDispose(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // 2. Vast Biome Ground Plane safely below lowest track point (prevents any z-fighting!)
  const groundGeo = trackDispose(new THREE.PlaneGeometry(2600, 2600));
  const groundMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.groundColor),
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -8.5;
  groundMesh.receiveShadow = receiveShadow;
  group.add(groundMesh);

  const SAMPLES = 360;

  // 3. Highway Asphalt Ribbon Deck
  const asphaltTex = trackDispose(createAsphaltTexture(theme, maxAnisotropy));
  const roadGeo = trackDispose(
    buildClosedRibbonGeometry(SAMPLES, -ROAD_HALF_WIDTH_3D, ROAD_HALF_WIDTH_3D, 0.02, 0.02, 165)
  );
  const roadMat = trackDispose(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.82,
      metalness: 0.06,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = receiveShadow;
  group.add(roadMesh);

  // 4. Left & Right Striped Racing Curbs
  const curbTex = trackDispose(createCurbTexture(theme, maxAnisotropy));
  const curbMat = trackDispose(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  const leftCurbGeo = trackDispose(
    buildClosedRibbonGeometry(
      SAMPLES,
      -(ROAD_HALF_WIDTH_3D + 1.5),
      -ROAD_HALF_WIDTH_3D,
      0.16,
      0.04,
      320
    )
  );
  const rightCurbGeo = trackDispose(
    buildClosedRibbonGeometry(
      SAMPLES,
      ROAD_HALF_WIDTH_3D,
      ROAD_HALF_WIDTH_3D + 1.5,
      0.04,
      0.16,
      320
    )
  );
  group.add(new THREE.Mesh(leftCurbGeo, curbMat));
  group.add(new THREE.Mesh(rightCurbGeo, curbMat));

  // 5. Roadside Sloped Terrain Embankments (seamlessly grounds the raised 3D road!)
  const bankMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.grassDark),
      roughness: 0.95,
    })
  );
  const leftBankGeo = trackDispose(
    buildClosedRibbonGeometry(
      SAMPLES,
      -(ROAD_HALF_WIDTH_3D + 32),
      -(ROAD_HALF_WIDTH_3D + 1.45),
      -9.2,
      0.1,
      40
    )
  );
  const rightBankGeo = trackDispose(
    buildClosedRibbonGeometry(
      SAMPLES,
      ROAD_HALF_WIDTH_3D + 1.45,
      ROAD_HALF_WIDTH_3D + 32,
      0.1,
      -9.2,
      40
    )
  );
  group.add(new THREE.Mesh(leftBankGeo, bankMat));
  group.add(new THREE.Mesh(rightBankGeo, bankMat));

  // 6. Metallic Highway Guardrails along both sides
  const railMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.72,
      roughness: 0.32,
    })
  );
  const leftRailGeo = trackDispose(
    buildClosedRibbonGeometry(
      SAMPLES,
      -(ROAD_HALF_WIDTH_3D + 2.1),
      -(ROAD_HALF_WIDTH_3D + 1.75),
      1.15,
      0.62,
      1
    )
  );
  const rightRailGeo = trackDispose(
    buildClosedRibbonGeometry(
      SAMPLES,
      ROAD_HALF_WIDTH_3D + 1.75,
      ROAD_HALF_WIDTH_3D + 2.1,
      0.62,
      1.15,
      1
    )
  );
  group.add(new THREE.Mesh(leftRailGeo, railMat));
  group.add(new THREE.Mesh(rightRailGeo, railMat));

  // Instanced guardrail posts
  const postCount = 220;
  const postGeo = trackDispose(new THREE.BoxGeometry(0.22, 1.2, 0.22));
  const postMat = trackDispose(
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.5 })
  );
  const postsInst = new THREE.InstancedMesh(postGeo, postMat, postCount * 2);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const f = sampleTrack3D(i / postCount);
    const sideOff = ROAD_HALF_WIDTH_3D + 1.85;
    dummy.position.set(f.x - f.rx * sideOff, f.y + 0.55, f.z - f.rz * sideOff);
    dummy.rotation.set(0, Math.atan2(f.tx, f.tz), 0);
    dummy.updateMatrix();
    postsInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(f.x + f.rx * sideOff, f.y + 0.55, f.z + f.rz * sideOff);
    dummy.updateMatrix();
    postsInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  postsInst.instanceMatrix.needsUpdate = true;
  group.add(postsInst);

  // 7. Start / Finish Checkered Strip & Overhead Gantry Arch at s = 0
  const startF = sampleTrack3D(0);
  const startFrame = new THREE.Group();
  startFrame.position.set(startF.x, startF.y, startF.z);
  const startBasis = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(startF.rx, startF.ry, startF.rz),
    new THREE.Vector3(startF.ux, startF.uy, startF.uz),
    new THREE.Vector3(-startF.tx, -startF.ty, -startF.tz)
  );
  startFrame.quaternion.setFromRotationMatrix(startBasis);

  const checkerTex = trackDispose(createCheckeredTexture(maxAnisotropy));
  const checkerMesh = new THREE.Mesh(
    trackDispose(new THREE.PlaneGeometry(ROAD_HALF_WIDTH_3D * 2, 4.4)),
    trackDispose(new THREE.MeshBasicMaterial({ map: checkerTex }))
  );
  checkerMesh.rotation.x = -Math.PI / 2;
  checkerMesh.position.y = 0.08;
  startFrame.add(checkerMesh);

  // Gantry Pillars & Banner
  const pillarMat = trackDispose(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.3 })
  );
  const pillarGeo = trackDispose(new THREE.BoxGeometry(1.1, 10.5, 1.1));
  for (const px of [-(ROAD_HALF_WIDTH_3D + 2.2), ROAD_HALF_WIDTH_3D + 2.2]) {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, 5.1, 0);
    startFrame.add(pillar);
  }

  const bannerTex = trackDispose(createGantryBannerTexture(theme, maxAnisotropy));
  const bannerBox = new THREE.Mesh(
    trackDispose(new THREE.BoxGeometry(ROAD_HALF_WIDTH_3D * 2 + 5.6, 2.8, 1.1)),
    trackDispose(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35 }))
  );
  bannerBox.position.set(0, 9.2, 0);
  startFrame.add(bannerBox);

  // Glowing green start lights under gantry
  const greenLampMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 2.2,
    })
  );
  for (let l = -2; l <= 2; l++) {
    const lamp = new THREE.Mesh(trackDispose(new THREE.SphereGeometry(0.32, 10, 8)), greenLampMat);
    lamp.position.set(l * 2.4, 7.55, 0.55);
    startFrame.add(lamp);
  }
  group.add(startFrame);

  // 8. Yellow-Black CHECKPOINT Gantry Arches along the expanded circuit (inspired by balapan_5!)
  const checkpointTex = trackDispose(
    makeCanvasTexture(
      1024,
      192,
      (ctx, w, h) => {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, 0, w, h);
        const sq = 24;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#0f172a' : '#facc15';
            ctx.fillRect(c * sq, r * sq, sq, sq);
            ctx.fillRect(w - (c + 1) * sq, r * sq, sq, sq);
          }
        }
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 72px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CHECKPOINT', w * 0.5, h * 0.52);
      },
      maxAnisotropy
    )
  );
  const checkpointBannerMat = trackDispose(
    new THREE.MeshStandardMaterial({ map: checkpointTex, roughness: 0.38 })
  );
  const checkpointBannerGeo = trackDispose(
    new THREE.BoxGeometry(ROAD_HALF_WIDTH_3D * 2 + 5.6, 2.2, 0.9)
  );

  for (const cpS of [0.06, 0.28, 0.54, 0.78]) {
    const cf = sampleTrack3D(cpS);
    const cpGroup = new THREE.Group();
    cpGroup.position.set(cf.x, cf.y, cf.z);
    const cpBasis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(cf.rx, cf.ry, cf.rz),
      new THREE.Vector3(cf.ux, cf.uy, cf.uz),
      new THREE.Vector3(-cf.tx, -cf.ty, -cf.tz)
    );
    cpGroup.quaternion.setFromRotationMatrix(cpBasis);

    for (const px of [-(ROAD_HALF_WIDTH_3D + 2.2), ROAD_HALF_WIDTH_3D + 2.2]) {
      const pMesh = new THREE.Mesh(pillarGeo, pillarMat);
      pMesh.position.set(px, 5.1, 0);
      cpGroup.add(pMesh);
    }
    const cpBanner = new THREE.Mesh(checkpointBannerGeo, checkpointBannerMat);
    cpBanner.position.set(0, 8.8, 0);
    cpGroup.add(cpBanner);
    group.add(cpGroup);
  }

  // 9. Three Iconic Stone Arch Tunnels along the expanded circuit!
  group.add(buildStoneTunnel(0.16, theme));
  group.add(buildStoneTunnel(0.44, theme));
  group.add(buildStoneTunnel(0.86, theme));

  // 10. Instanced Biome-Specific Roadside Scenery across the expanded ~2,550m map!
  const sceneryCount = 112;
  if (theme.biome === 'desert') {
    // Sandstone Canyon Mesas + Stylized Green Cacti (ref 1 & ref 2!)
    const mesaGeo = trackDispose(new THREE.CylinderGeometry(9, 16, 22, 7));
    const mesaMat = trackDispose(
      new THREE.MeshStandardMaterial({ color: 0xc28653, roughness: 0.92 })
    );
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, 44);
    for (let i = 0; i < 44; i++) {
      const s = (i + 0.35) / 44;
      const f = sampleTrack3D(s);
      const side = i % 2 === 0 ? 1 : -1;
      const dist = ROAD_HALF_WIDTH_3D + 26 + ((i * 19) % 34);
      dummy.position.set(f.x + f.rx * side * dist, f.y + 4, f.z + f.rz * side * dist);
      dummy.scale.set(0.8 + (i % 4) * 0.35, 0.7 + (i % 3) * 0.55, 0.85 + ((i + 1) % 3) * 0.3);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.instanceMatrix.needsUpdate = true;
    group.add(mesas);

    // Stylized branching desert cacti along the highway shoulders (matching ref #1!)
    const cactusGeo = trackDispose(new THREE.CapsuleGeometry(0.65, 3.8, 5, 8));
    const cactusArmGeo = trackDispose(new THREE.CapsuleGeometry(0.42, 1.5, 4, 7));
    const cactusMat = trackDispose(
      new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.8 })
    );
    const cacti = new THREE.InstancedMesh(cactusGeo, cactusMat, sceneryCount);
    const cactiArms = new THREE.InstancedMesh(cactusArmGeo, cactusMat, sceneryCount * 2);
    for (let i = 0; i < sceneryCount; i++) {
      const s = (i + 0.1) / sceneryCount;
      const f = sampleTrack3D(s);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = ROAD_HALF_WIDTH_3D + 6.5 + ((i * 7) % 16);
      const cx = f.x + f.rx * side * dist;
      const cy = f.y + 0.8;
      const cz = f.z + f.rz * side * dist;
      const sc = 0.85 + (i % 3) * 0.2;
      const yaw = i * 0.8;

      dummy.position.set(cx, cy, cz);
      dummy.scale.set(sc, sc * (0.9 + (i % 3) * 0.18), sc);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      cacti.setMatrixAt(i, dummy.matrix);

      // Left & right cactus arms
      const ax = Math.cos(yaw) * 0.95 * sc;
      const az = Math.sin(yaw) * 0.95 * sc;
      dummy.position.set(cx + ax, cy + 0.7 * sc, cz + az);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.set(0, yaw, -0.45);
      dummy.updateMatrix();
      cactiArms.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(cx - ax, cy + 0.25 * sc, cz - az);
      dummy.rotation.set(0, yaw, 0.45);
      dummy.updateMatrix();
      cactiArms.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    cacti.instanceMatrix.needsUpdate = true;
    cactiArms.instanceMatrix.needsUpdate = true;
    group.add(cacti);
    group.add(cactiArms);
  } else if (theme.biome === 'city') {
    // Low-poly Sunny City Skyline Towers + Parkway Trees (ref 3!)
    const towerGeo = trackDispose(new THREE.BoxGeometry(10, 26, 10));
    const towerMat = trackDispose(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.2 })
    );
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, 36);
    const cityColors = [0xf8fafc, 0xbae6fd, 0xfef3c7, 0xc7d2fe, 0x94a3b8];
    const tmpColor = new THREE.Color();
    for (let i = 0; i < 36; i++) {
      const s = (i + 0.2) / 36;
      const f = sampleTrack3D(s);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = ROAD_HALF_WIDTH_3D + 22 + ((i * 13) % 26);
      const hScale = 0.65 + (i % 5) * 0.42;
      dummy.position.set(f.x + f.rx * side * dist, f.y + 11 * hScale - 4, f.z + f.rz * side * dist);
      dummy.scale.set(0.8 + (i % 3) * 0.35, hScale, 0.8 + ((i + 1) % 3) * 0.35);
      dummy.rotation.set(0, Math.atan2(f.tx, f.tz), 0);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(cityColors[i % cityColors.length]);
      towers.setColorAt(i, tmpColor);
    }
    towers.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    group.add(towers);

    // Park trees
    const treeGeo = trackDispose(new THREE.ConeGeometry(2.2, 6.2, 7));
    const treeMat = trackDispose(
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.84 })
    );
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, sceneryCount);
    for (let i = 0; i < sceneryCount; i++) {
      const s = i / sceneryCount;
      const f = sampleTrack3D(s);
      const side = i % 2 === 0 ? 1 : -1;
      const dist = ROAD_HALF_WIDTH_3D + 7 + ((i * 5) % 10);
      dummy.position.set(f.x + f.rx * side * dist, f.y + 2.2, f.z + f.rz * side * dist);
      dummy.scale.set(1, 0.9 + (i % 3) * 0.25, 1);
      dummy.rotation.set(0, i, 0);
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
    }
    trees.instanceMatrix.needsUpdate = true;
    group.add(trees);
  } else {
    // Lush Valley / Tropical / Golden Championship Trees & Hills
    const trunkGeo = trackDispose(new THREE.CylinderGeometry(0.45, 0.65, 3.2, 6));
    const trunkMat = trackDispose(
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 })
    );
    const canopyGeo = trackDispose(new THREE.DodecahedronGeometry(2.6, 0));
    const canopyMat = trackDispose(
      new THREE.MeshStandardMaterial({
        color: theme.biome === 'golden' ? 0xd97706 : 0x16a34a,
        roughness: 0.82,
      })
    );
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, sceneryCount);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, sceneryCount);
    for (let i = 0; i < sceneryCount; i++) {
      const s = (i + 0.15) / sceneryCount;
      const f = sampleTrack3D(s);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = ROAD_HALF_WIDTH_3D + 7.5 + ((i * 11) % 24);
      const scale = 0.85 + (i % 4) * 0.22;

      dummy.position.set(f.x + f.rx * side * dist, f.y + 0.8, f.z + f.rz * side * dist);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(f.x + f.rx * side * dist, f.y + 3.6 * scale, f.z + f.rz * side * dist);
      dummy.scale.set(scale, scale * 0.95, scale);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    group.add(trunks);
    group.add(canopies);
  }

  return {
    group,
    skyMesh,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
