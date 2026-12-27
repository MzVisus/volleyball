import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';

/**
 * Shared procedural textures & components reused across all 3D Volleyball Venues:
 * - Official 30x8 3D Vertex-Wave Ripple Net + Red-White Striped Antennas
 * - Chain-Link Fence Texture
 * - Glowing LED Scoreboard Canvas Painter (Orange vs Blue + Set counter)
 * - Stylized Anime Cheering Spectator Silhouettes
 */

let _softCircleTex = null;
let _sakuraPetalTex = null;

/**
 * Shared soft radial circular glow particle texture (transparent rgba(0,0,0,0) background!)
 * Eliminates default square Three.js Points artifacts across all venues!
 */
export function getSoftCircleParticleTexture() {
  if (_softCircleTex) return _softCircleTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.78)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  _softCircleTex = new THREE.CanvasTexture(canvas);
  _softCircleTex.colorSpace = THREE.SRGBColorSpace;
  return _softCircleTex;
}

/**
 * Shared soft cherry-blossom petal texture (transparent rgba(0,0,0,0) background!)
 */
export function getSakuraPetalParticleTexture() {
  if (_sakuraPetalTex) return _sakuraPetalTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.save();
  ctx.translate(32, 34);
  const grad = ctx.createRadialGradient(0, -4, 3, 0, 0, 26);
  grad.addColorStop(0.0, 'rgba(255, 245, 248, 0.98)');
  grad.addColorStop(0.55, 'rgba(249, 168, 212, 0.92)');
  grad.addColorStop(1.0, 'rgba(244, 114, 182, 0.75)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 20);
  ctx.bezierCurveTo(22, 10, 24, -14, 9, -24);
  ctx.lineTo(0, -15);
  ctx.lineTo(-9, -24);
  ctx.bezierCurveTo(-24, -14, -22, 10, 0, 20);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  _sakuraPetalTex = new THREE.CanvasTexture(canvas);
  _sakuraPetalTex.colorSpace = THREE.SRGBColorSpace;
  return _sakuraPetalTex;
}

export function createNetGridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.90)';
  ctx.lineWidth = 2.2;
  for (let x = 0; x <= 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  for (let y = 0; y <= 64; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 2);
  return tex;
}

export function createStripedAntennaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const stripes = 18;
  const h = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#ffffff';
    ctx.fillRect(0, i * h, 32, h + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChainLinkTexture(repeatX = 18, repeatY = 5) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(215, 224, 232, 0.62)';
  ctx.lineWidth = 3.2;
  const step = 32;
  for (let x = -128; x <= 256; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 128, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Builds the standard 2.50m Volleyball Net with travelling 3D vertex-wave ripple & red-white antennas!
 */
export function buildSharedRippleNet(parentGroup, options = {}) {
  const {
    poleColor = 0xe2e8f0,
    padColor = null,
    tapeColor = 0xffffff,
  } = options;

  const netHeightSpan = COURT.NET_HEIGHT - COURT.NET_BOTTOM;
  const netWidth = COURT.WIDTH + 0.6;

  const netGeo = new THREE.PlaneGeometry(netWidth, netHeightSpan, 30, 8);
  const netBasePos = new Float32Array(netGeo.attributes.position.array);
  const netMat = new THREE.MeshStandardMaterial({
    map: createNetGridTexture(),
    transparent: true,
    side: THREE.DoubleSide,
    roughness: 0.78,
    alphaTest: 0.05,
  });
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.set(0, COURT.NET_BOTTOM + netHeightSpan / 2, 0);
  parentGroup.add(netMesh);

  const topTape = new THREE.Mesh(
    new THREE.BoxGeometry(netWidth, 0.08, 0.048),
    createCelMaterial({ color: tapeColor, bands: 2, rimStrength: 0.15, specStrength: 0.1 })
  );
  topTape.position.set(0, COURT.NET_HEIGHT - 0.04, 0);
  addInvertedHullOutline(topTape, { color: 0x090d16, thickness: 0.012, distanceScale: 0.0012 });
  parentGroup.add(topTape);

  const botTape = new THREE.Mesh(
    new THREE.BoxGeometry(netWidth, 0.05, 0.036),
    createCelMaterial({ color: 0xf1f5f9, bands: 2, rimStrength: 0.1 })
  );
  botTape.position.set(0, COURT.NET_BOTTOM, 0);
  addInvertedHullOutline(botTape, { color: 0x090d16, thickness: 0.01, distanceScale: 0.001 });
  parentGroup.add(botTape);

  const poleMat = createCelMaterial({
    color: poleColor,
    bands: 3,
    shadowTint: 0x26324d,
    rimStrength: 0.4,
    specStrength: 0.22,
  });
  const antennaMat = createCelMaterial({ map: createStripedAntennaTexture(), bands: 2, rimStrength: 0.22 });
  const poleH = COURT.NET_HEIGHT;

  [-1, 1].forEach((side) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, poleH, 14), poleMat);
    pole.position.set(side * (COURT.HALF_WIDTH + 0.55), poleH / 2, 0);
    pole.castShadow = true;
    addInvertedHullOutline(pole, { color: 0x090d16, thickness: 0.016, distanceScale: 0.0018 });
    parentGroup.add(pole);

    if (padColor !== null) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 1.5, 12),
        createCelMaterial({ color: padColor, bands: 2, rimStrength: 0.25 })
      );
      pad.position.set(side * (COURT.HALF_WIDTH + 0.55), 0.76, 0);
      addInvertedHullOutline(pad, { color: 0x090d16, thickness: 0.014, distanceScale: 0.0016 });
      parentGroup.add(pad);
    }

    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.8, 12), antennaMat);
    ant.position.set(side * COURT.HALF_WIDTH, COURT.NET_BOTTOM + 0.9, 0);
    addInvertedHullOutline(ant, { color: 0x090d16, thickness: 0.007, distanceScale: 0.001 });
    parentGroup.add(ant);
  });

  const state = {
    netMesh,
    netBasePos,
    netWidth,
    timer: 0,
    origin: new THREE.Vector2(0, 0),
    trigger(impactPos = null) {
      this.timer = 1.25;
      if (impactPos) {
        const netCenterY = (COURT.NET_HEIGHT + COURT.NET_BOTTOM) * 0.5;
        this.origin.set(
          THREE.MathUtils.clamp(impactPos.x, -this.netWidth * 0.48, this.netWidth * 0.48),
          THREE.MathUtils.clamp(impactPos.y - netCenterY, -0.45, 0.45)
        );
      } else {
        this.origin.set(0, 0.15);
      }
    },
    update(dt) {
      const posAttr = this.netMesh.geometry.attributes.position;
      const arr = posAttr.array;
      const halfW = this.netWidth * 0.5;
      if (this.timer > 0.001) {
        this.timer = Math.max(0, this.timer - dt * 1.45);
        const env = this.timer / 1.25;
        const phase = (1.25 - this.timer) * 28.0;
        const ox = this.origin.x;
        const oy = this.origin.y;
        for (let i = 0; i < arr.length; i += 3) {
          const bx = this.netBasePos[i];
          const by = this.netBasePos[i + 1];
          const edgePin = Math.max(0, 1 - Math.pow(Math.abs(bx) / halfW, 4));
          const dist = Math.hypot(bx - ox, by - oy);
          const wave = Math.sin(dist * 6.5 - phase) * Math.exp(-dist * 0.38);
          arr[i + 2] = wave * 0.14 * env * edgePin;
        }
        posAttr.needsUpdate = true;
      } else if (arr[2] !== 0) {
        for (let i = 2; i < arr.length; i += 3) arr[i] = 0;
        posAttr.needsUpdate = true;
      }
    },
  };
  return state;
}

export function addStandardCourtLines(parentGroup, lineColor = 0xffffff, lineWidth = 0.075, yPos = 0.008) {
  const lineMat = new THREE.MeshBasicMaterial({
    color: lineColor,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const addLine = (w, l, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, yPos, z);
    parentGroup.add(m);
  };
  addLine(COURT.WIDTH + lineWidth, lineWidth, 0, -COURT.HALF_LENGTH);
  addLine(COURT.WIDTH + lineWidth, lineWidth, 0, COURT.HALF_LENGTH);
  addLine(lineWidth, COURT.LENGTH, -COURT.HALF_WIDTH, 0);
  addLine(lineWidth, COURT.LENGTH, COURT.HALF_WIDTH, 0);
  addLine(COURT.WIDTH, lineWidth, 0, 0);
  addLine(COURT.WIDTH, lineWidth, 0, COURT.ATTACK_LINE);
  addLine(COURT.WIDTH, lineWidth, 0, -COURT.ATTACK_LINE);
}

export function createSharedScoreboardCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return {
    canvas,
    ctx,
    tex,
    draw(playerScore, oppScore, label = '3v3 MATCH', playerSets = 0, oppSets = 0, borderHex = '#f97316') {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, 640, 200);
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, 628, 188);

      ctx.fillStyle = '#facc15';
      ctx.font = '900 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${label}   •   SET  ${playerSets} - ${oppSets}`, 320, 36);

      ctx.fillStyle = '#f97316';
      ctx.font = '900 26px "Segoe UI", sans-serif';
      ctx.fillText('ORANGE (YOU)', 148, 76);
      ctx.fillStyle = '#ffedd5';
      ctx.font = '900 84px monospace';
      ctx.fillText(String(playerScore).padStart(2, '0'), 148, 160);

      ctx.fillStyle = '#facc15';
      ctx.font = '900 62px monospace';
      ctx.fillText(':', 320, 152);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '900 26px "Segoe UI", sans-serif';
      ctx.fillText('BLUE (AI)', 492, 76);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '900 84px monospace';
      ctx.fillText(String(oppScore).padStart(2, '0'), 492, 160);

      tex.needsUpdate = true;
    },
  };
}

/**
 * High-Performance Full-Body Stylized Spectator Controller (InstancedMesh):
 * - Replaces abstract sphere+box silhouettes with complete articulated anime humanoids:
 *   * Head (Sphere) + Sculpted Hair Cap (random Black / Brown / Blonde / Orange / Navy)
 *   * Rounded Capsule Upper Torso (varied team jerseys & casual shirts)
 *   * Articulated Left & Right UpperArm + LowerArm (resting naturally on lap/knees when seated, raised high waving when cheering!)
 *   * Articulated Left & Right Thighs + Shins (natural 90° seated bend on stadium bleacher steps; standing on front row / ground!)
 * - Dynamic Stand-Up Cheer: Seated spectators smoothly STAND UP from their bleacher seats, raise both arms high overhead,
 *   and ripple through a stadium Mexican Wave (波浪舞) on Spike / Monster Block / Service Ace / Deuce!
 * - Zero draw-call bloat: All 250+ spectators render in just ~12 batched InstancedMesh draw calls!
 */
export function createCrowdController(
  parentGroup,
  palette = [0xf97316, 0x0284c7, 0xfacc15, 0x334155, 0xe11d48, 0x10b981, 0xf8fafc, 0x6366f1, 0x14b8a6],
  rimColor = 0xffe0a3
) {
  const hairPalette = [0x171a26, 0x222638, 0x5c3a21, 0x7c4a26, 0xdca83e, 0xea580c, 0x3b2a22];
  const skinPalette = [0xfde2c4, 0xf4caa6, 0xe7b68f, 0xd89f78];
  const pantsPalette = [0x1e293b, 0x0f172a, 0x334155, 0x263248, 0x3f3f46, 0x1e3a5f];
  const stickPalette = [0xf97316, 0x38bdf8, 0xfacc15, 0xf43f5e];

  const members = [];
  let built = false;
  let meshes = null;
  let cheerTimer = 0;
  let cheerIntensity = 0;
  let waveActive = false;
  let waveElapsed = 0;

  // Reusable math temporaries (zero per-frame GC pressure!)
  const dummy = new THREE.Object3D();
  const rootPos = new THREE.Vector3();
  const localPos = new THREE.Vector3();
  const rootQuat = new THREE.Quaternion();
  const partQuat = new THREE.Quaternion();
  const eulerTmp = new THREE.Euler();
  const yAxis = new THREE.Vector3(0, 1, 0);

  function buildInstancedLayers() {
    if (built) return;
    built = true;
    const count = members.length;
    if (count === 0) return;

    const makeCelInstMat = (rim = 0.28) =>
      createCelMaterial({
        color: 0xffffff,
        bands: 2,
        shadowTint: 0x1a2234,
        rimStrength: rim,
        rimColor,
      });

    // Lightweight sculpted geometries for every articulated body part
    const headGeo = new THREE.SphereGeometry(0.145, 8, 7);
    const hairGeo = new THREE.SphereGeometry(0.156, 8, 7, 0, Math.PI * 2, 0, Math.PI * 0.64);
    const torsoGeo = new THREE.CapsuleGeometry(0.145, 0.26, 4, 8);
    const upperArmGeo = new THREE.CapsuleGeometry(0.048, 0.18, 3, 6);
    const lowerArmGeo = new THREE.CapsuleGeometry(0.042, 0.17, 3, 6);
    const thighGeo = new THREE.CapsuleGeometry(0.064, 0.24, 3, 6);
    const shinGeo = new THREE.CapsuleGeometry(0.052, 0.27, 3, 6);
    const stickGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.34, 6);

    const skinMat = makeCelInstMat(0.20);
    const hairMat = makeCelInstMat(0.32);
    const outfitMat = makeCelInstMat(0.34);
    const pantsMat = makeCelInstMat(0.16);
    const stickMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const createLayer = (geo, mat) => {
      const im = new THREE.InstancedMesh(geo, mat, count);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      parentGroup.add(im);
      return im;
    };

    meshes = {
      head: createLayer(headGeo, skinMat),
      hair: createLayer(hairGeo, hairMat),
      torso: createLayer(torsoGeo, outfitMat),
      lUpper: createLayer(upperArmGeo, outfitMat),
      lLower: createLayer(lowerArmGeo, skinMat),
      rUpper: createLayer(upperArmGeo, outfitMat),
      rLower: createLayer(lowerArmGeo, skinMat),
      lThigh: createLayer(thighGeo, pantsMat),
      lShin: createLayer(shinGeo, pantsMat),
      rThigh: createLayer(thighGeo, pantsMat),
      rShin: createLayer(shinGeo, pantsMat),
      stick: createLayer(stickGeo, stickMat),
    };

    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const m = members[i];
      col.setHex(m.skinHex);
      meshes.head.setColorAt(i, col);
      meshes.lLower.setColorAt(i, col);
      meshes.rLower.setColorAt(i, col);

      col.setHex(m.hairHex);
      meshes.hair.setColorAt(i, col);

      col.setHex(m.shirtHex);
      meshes.torso.setColorAt(i, col);
      meshes.lUpper.setColorAt(i, col);
      meshes.rUpper.setColorAt(i, col);

      col.setHex(m.pantsHex);
      meshes.lThigh.setColorAt(i, col);
      meshes.lShin.setColorAt(i, col);
      meshes.rThigh.setColorAt(i, col);
      meshes.rShin.setColorAt(i, col);

      col.setHex(m.stickHex);
      meshes.stick.setColorAt(i, col);
    }

    Object.values(meshes).forEach((im) => {
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
  }

  function setPartTransform(im, idx, lx, ly, lz, rx, ry, rz, sx, sy, sz) {
    localPos.set(lx, ly, lz).applyQuaternion(rootQuat).add(rootPos);
    eulerTmp.set(rx, ry, rz, 'YXZ');
    partQuat.setFromEuler(eulerTmp);
    dummy.position.copy(localPos);
    dummy.quaternion.copy(rootQuat).multiply(partQuat);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    im.setMatrixAt(idx, dummy.matrix);
  }

  return {
    get count() {
      return members.length;
    },
    spawn(x, y, z, faceYaw, stickProb = 0.25, posture = 'auto') {
      // Auto-detect seated on elevated bleacher tiers (y > 0.35), with ~16% front-row fans standing!
      const isSeated =
        posture === 'seated'
          ? true
          : posture === 'standing'
          ? false
          : y > 0.35 && !(y < 0.72 && Math.random() < 0.22);

      // Floor-seated (sitting directly on ground/grass/sand/apron at y < 0.28) vs elevated bleacher/bench seated!
      const isFloorSeated = isSeated && y < 0.28;

      const scaleH = 0.85 + Math.random() * 0.26;
      const scaleW = 0.86 + Math.random() * 0.26;
      members.push({
        x,
        baseY: y,
        z,
        baseYaw: faceYaw + (Math.random() - 0.5) * 0.34, // Natural organic heading variation!
        isSeated,
        isFloorSeated,
        hasStick: Math.random() < stickProb,
        shirtHex: palette[Math.floor(Math.random() * palette.length)],
        hairHex: hairPalette[Math.floor(Math.random() * hairPalette.length)],
        skinHex: skinPalette[Math.floor(Math.random() * skinPalette.length)],
        pantsHex: pantsPalette[Math.floor(Math.random() * pantsPalette.length)],
        stickHex: stickPalette[Math.floor(Math.random() * stickPalette.length)],
        scaleH,
        scaleW,
        torsoLean: (Math.random() - 0.42) * 0.14, // Some lean forward eagerly, some sit/stand relaxed
        legSplay: 0.14 + Math.random() * 0.20, // Natural seated knee-splay variety
        angle: Math.atan2(z, x),
        phase: Math.random() * Math.PI * 2,
        chatPhase: Math.random() * Math.PI * 2,
        speed: 0.95 + Math.random() * 1.25,
        chatSpeed: 0.55 + Math.random() * 0.95,
        standProgress: isSeated ? 0.0 : 1.0,
      });
    },
    /**
     * Spawns an organic 2-to-3-row spectator gallery along a court sideline or baseline:
     * - Closer to the court = denser & mostly SEATED (Row 0: ~86% seated on ground/bench, tight friend clusters)
     * - Middle row behind = medium density & mostly STANDING (Row 1: ~90% standing peering over Row 0)
     * - Further back = sparser casual STANDING onlookers (Row 2: scattered small clusters)
     * - Irregular friend-group clustering, natural spacing jitter, depth offset & yaw variation (zero robotic grids!)
     */
    spawnOrganicGallery(opts = {}) {
      const {
        axis = 'z', // 'z' = sideline running along Z; 'x' = baseline running along X
        range = [-9.5, 9.5],
        frontCoord = 8.4, // Coordinate of Row 0 (closest to court)
        outwardSign = 1, // +1 or -1 direction moving AWAY from court for deeper rows
        faceYaw = -Math.PI / 2,
        baseY = 0,
        rows = 3,
        rowSpacing = 0.96,
        rowDensities = [0.84, 0.58, 0.30],
        rowBaseSteps = [0.92, 1.12, 1.48],
        stickProb = 0.22,
        rowPostures = ['seated', 'standing', 'standing'],
      } = opts;

      const [minPos, maxPos] = range;
      const span = maxPos - minPos;

      for (let r = 0; r < rows; r++) {
        const density = rowDensities[r] ?? Math.max(0.2, 0.8 - r * 0.25);
        const baseStep = rowBaseSteps[r] ?? 1.0 + r * 0.25;
        const primaryPosture = rowPostures[r] || (r === 0 ? 'seated' : 'standing');
        const depthCenter = frontCoord + outwardSign * r * rowSpacing;

        // Organic cursor walk with friend-huddle clusters (2-4 friends tight together) + random breathing gaps!
        let pos = minPos + Math.random() * 0.85;
        let clusterRemaining = 0;

        while (pos <= maxPos - 0.2) {
          // Slight natural concentration toward the center (near the net / mid-court action!)
          const centerNorm = 1.0 - Math.abs((pos - (minPos + maxPos) * 0.5) / Math.max(1, span * 0.5));
          const localDensity = THREE.MathUtils.clamp(density * (0.76 + centerNorm * 0.42), 0.15, 0.96);

          if (clusterRemaining <= 0) {
            if (Math.random() > localDensity) {
              // Natural irregular empty gap between spectator groups
              pos += baseStep * (0.95 + Math.random() * 1.15);
              continue;
            }
            clusterRemaining = 1 + Math.floor(Math.random() * (r === 0 ? 4 : r === 1 ? 3 : 2));
          }

          // Depth jitter increases gently in back rows so standing onlookers look totally natural!
          const depthJitter = (Math.random() - 0.5) * (0.24 + r * 0.14);
          const alongJitter = (Math.random() - 0.5) * 0.24;
          const depthCoord = depthCenter + depthJitter;
          const alongCoord = THREE.MathUtils.clamp(pos + alongJitter, minPos, maxPos);

          // Row 0 is mostly seated (~86% seated, ~14% standing); Row 1 mostly standing (~90% standing, ~10% seated)
          let posture = primaryPosture;
          if (primaryPosture === 'seated' && Math.random() < 0.14) posture = 'standing';
          else if (primaryPosture === 'standing' && r === 1 && Math.random() < 0.10) posture = 'seated';

          // Subtle natural look-toward-court-center angle blend!
          const px = axis === 'z' ? depthCoord : alongCoord;
          const pz = axis === 'z' ? alongCoord : depthCoord;
          const toCenterYaw = Math.atan2(-px, -pz);
          // Blend 30% toward center of court + 70% perpendicular facing so outer fans turn slightly inward!
          let diff = toCenterYaw - faceYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const naturalYaw = faceYaw + diff * (0.22 + Math.random() * 0.20);

          this.spawn(px, baseY, pz, naturalYaw, stickProb * (1.0 - r * 0.12), posture);

          clusterRemaining--;
          // Tighter spacing inside a friend cluster, wider step after finishing a cluster!
          pos += clusterRemaining > 0 ? baseStep * (0.66 + Math.random() * 0.34) : baseStep * (1.05 + Math.random() * 0.85);
        }
      }
    },
    triggerCheer(intensity = 1.0, triggerWave = false) {
      cheerTimer = Math.max(cheerTimer, 2.25 + intensity * 0.85);
      cheerIntensity = Math.min(1.6, Math.max(cheerIntensity, intensity));
      if (triggerWave || intensity >= 1.25) {
        waveActive = true;
        waveElapsed = 0;
      }
    },
    update(dt, elapsed) {
      if (!built) buildInstancedLayers();
      if (!meshes || members.length === 0) return;

      const cheering = cheerTimer > 0;
      if (cheering) {
        cheerTimer = Math.max(0, cheerTimer - dt);
        waveElapsed += dt;
        if (cheerTimer <= 0) {
          cheerIntensity = 0;
          waveActive = false;
        }
      }
      const cheerBlend = cheering ? Math.min(1, cheerTimer / 0.55) : 0;

      for (let i = 0; i < members.length; i++) {
        const c = members[i];
        // Smoothly stand up from bleacher seat when cheering, then sit back down afterward!
        const targetStand = c.isSeated ? (cheerBlend > 0.12 ? 1.0 : 0.0) : 1.0;
        c.standProgress = THREE.MathUtils.lerp(c.standProgress, targetStand, Math.min(1, dt * 6.5));
        const st = c.standProgress; // 0 = seated on bleacher step, 1 = standing upright!

        const idleSway = Math.sin(elapsed * c.speed + c.phase) * 0.065 * (1 - cheerBlend * 0.6);
        const chatYaw = Math.sin(elapsed * c.chatSpeed + c.chatPhase) * 0.20 * (1 - cheerBlend);

        let waveBoost = 0;
        if (waveActive && cheerBlend > 0.01) {
          const wavePos = (c.angle + Math.PI) / (Math.PI * 2);
          const waveFront = (waveElapsed * 0.65) % 1.35;
          const dist = Math.abs(wavePos - waveFront);
          waveBoost = Math.exp(-dist * dist * 26.0) * 0.36;
        }

        const cheerJump =
          cheerBlend > 0.01
            ? Math.abs(Math.sin(elapsed * (9.2 + (c.speed - 1.1) * 1.8) + c.phase)) * 0.22 * cheerIntensity * cheerBlend +
              waveBoost * cheerBlend
            : 0;

        const sh = c.scaleH;
        const sw = c.scaleW;

        // Seated hip sits right on bleacher step OR flat ground (floor-seated); standing rises smoothly upright!
        const footAnchorY = c.isSeated && !c.isFloorSeated ? c.baseY - 0.36 : c.baseY;
        const seatedHipY = c.isFloorSeated ? c.baseY + 0.14 * sh : c.baseY + 0.13 * sh;
        const hipY = THREE.MathUtils.lerp(seatedHipY, footAnchorY + 0.78 * sh, st) + cheerJump;
        const rootZOff = c.isSeated ? st * 0.12 : 0; // Slight forward step when rising from seat

        rootPos.set(
          c.x + Math.sin(c.baseYaw) * rootZOff,
          hipY,
          c.z + Math.cos(c.baseYaw) * rootZOff
        );
        rootQuat.setFromAxisAngle(yAxis, c.baseYaw + chatYaw * 0.35);

        // 1. Torso (tilts gently side-to-side while chatting/swaying + natural forward/back lean variety!)
        const torsoY = 0.28 * sh;
        const leanX = (c.torsoLean || 0) * (1.0 - cheerBlend * 0.6);
        setPartTransform(meshes.torso, i, 0, torsoY, 0, leanX, 0, idleSway, 1.18 * sw, sh, 0.72 * sw);

        // 2. Head & Sculpted Hair Cap (turns slightly toward neighbor during idle chatting!)
        const headY = 0.66 * sh;
        const headX = -Math.sin(idleSway) * 0.28 * sh;
        const headZ = Math.sin(leanX) * 0.24 * sh;
        setPartTransform(meshes.head, i, headX, headY, 0.01 + headZ, leanX * 0.4, chatYaw * 0.85, idleSway * 0.5, sw, sh, sw);
        setPartTransform(
          meshes.hair,
          i,
          headX,
          headY + 0.03 * sh,
          -0.015 + headZ,
          -0.22 + leanX * 0.4,
          chatYaw * 0.85,
          idleSway * 0.5,
          1.05 * sw,
          1.06 * sh,
          1.08 * sw
        );

        // 3. Legs:
        //    - Floor-seated (baseY < 0.28): natural cross-legged / knees-bent floor sit resting ON ground (ZERO floor clipping!)
        //    - Bleacher/bench seated: thighs horizontal forward + shins 90° vertical down
        //    - Standing: straight upright!
        const splay = (c.legSplay || 0.18) * (1.0 - st);
        if (c.isFloorSeated) {
          const thighPitch = THREE.MathUtils.lerp(Math.PI * 0.36, 0.0, st);
          const thighMidY = THREE.MathUtils.lerp(0.05 * sh, -0.18 * sh, st);
          const thighMidZ = THREE.MathUtils.lerp(0.15 * sh, 0.0, st);
          const shinPitch = THREE.MathUtils.lerp(-Math.PI * 0.22, 0.0, st);
          const shinMidY = THREE.MathUtils.lerp(-0.04 * sh, -0.54 * sh, st);
          const shinMidZ = THREE.MathUtils.lerp(0.32 * sh, 0.0, st);

          setPartTransform(meshes.lThigh, i, (-0.115 - splay * 0.14) * sw, thighMidY, thighMidZ, thighPitch, -splay, 0, sw, sh, sw);
          setPartTransform(meshes.rThigh, i, (0.115 + splay * 0.14) * sw, thighMidY, thighMidZ, thighPitch, splay, 0, sw, sh, sw);
          setPartTransform(meshes.lShin, i, (-0.10 - splay * 0.08) * sw, shinMidY, shinMidZ, shinPitch, splay * 0.65, 0, sw, sh, sw);
          setPartTransform(meshes.rShin, i, (0.10 + splay * 0.08) * sw, shinMidY, shinMidZ, shinPitch, -splay * 0.65, 0, sw, sh, sw);
        } else {
          const thighPitch = THREE.MathUtils.lerp(Math.PI * 0.48, 0.0, st);
          const thighMidY = THREE.MathUtils.lerp(0.0, -0.18 * sh, st);
          const thighMidZ = THREE.MathUtils.lerp(0.17 * sh, 0.0, st);
          const shinMidY = THREE.MathUtils.lerp(-0.22 * sh, -0.54 * sh, st);
          const shinMidZ = THREE.MathUtils.lerp(0.35 * sh, 0.0, st);

          setPartTransform(meshes.lThigh, i, -0.095 * sw, thighMidY, thighMidZ, thighPitch, 0, 0, sw, sh, sw);
          setPartTransform(meshes.rThigh, i, 0.095 * sw, thighMidY, thighMidZ, thighPitch, 0, 0, sw, sh, sw);
          setPartTransform(meshes.lShin, i, -0.095 * sw, shinMidY, shinMidZ, 0, 0, 0, sw, sh, sw);
          setPartTransform(meshes.rShin, i, 0.095 * sw, shinMidY, shinMidZ, 0, 0, 0, sw, sh, sw);
        }

        // 4. Articulated Upper & Lower Arms (Seated: resting comfortably forward on lap/knees | Cheering: raised high waving!)
        const armWave = cheerBlend > 0.01 ? Math.sin(elapsed * 12.5 + c.phase) * 0.34 * cheerBlend : 0;
        const shY = 0.44 * sh;

        // Left Arm
        const lUpX = THREE.MathUtils.lerp(-0.22 * sw, -0.27 * sw, cheerBlend) + headX * 0.4;
        const lUpY = THREE.MathUtils.lerp(shY - 0.12 * sh, shY + 0.14 * sh, cheerBlend);
        const lUpZ = THREE.MathUtils.lerp(c.isSeated && st < 0.5 ? 0.08 : 0.02, 0.06, cheerBlend);
        const lUpRotX = THREE.MathUtils.lerp(c.isSeated && st < 0.5 ? -0.45 : -0.08, -0.25, cheerBlend);
        const lUpRotZ = THREE.MathUtils.lerp(0.14 + idleSway, 2.75 + armWave, cheerBlend);
        setPartTransform(meshes.lUpper, i, lUpX, lUpY, lUpZ, lUpRotX, 0, lUpRotZ, sw, sh, sw);

        const lLoX = THREE.MathUtils.lerp(-0.18 * sw, -0.34 * sw + Math.sin(armWave) * 0.08, cheerBlend) + headX * 0.4;
        const lLoY = THREE.MathUtils.lerp(
          c.isSeated && st < 0.5 ? 0.12 * sh : shY - 0.34 * sh,
          shY + 0.38 * sh,
          cheerBlend
        );
        const lLoZ = THREE.MathUtils.lerp(c.isSeated && st < 0.5 ? 0.24 * sh : 0.05, 0.10, cheerBlend);
        const lLoRotX = THREE.MathUtils.lerp(c.isSeated && st < 0.5 ? Math.PI * 0.42 : -0.18, -0.12, cheerBlend);
        const lLoRotZ = THREE.MathUtils.lerp(-0.12, 2.9 + armWave * 1.15, cheerBlend);
        setPartTransform(meshes.lLower, i, lLoX, lLoY, lLoZ, lLoRotX, 0, lLoRotZ, sw, sh, sw);

        // Right Arm
        const rUpX = THREE.MathUtils.lerp(0.22 * sw, 0.27 * sw, cheerBlend) + headX * 0.4;
        const rUpY = lUpY;
        const rUpZ = lUpZ;
        const rUpRotX = lUpRotX;
        const rUpRotZ = THREE.MathUtils.lerp(-0.14 + idleSway, -2.75 - armWave, cheerBlend);
        setPartTransform(meshes.rUpper, i, rUpX, rUpY, rUpZ, rUpRotX, 0, rUpRotZ, sw, sh, sw);

        const rLoX = THREE.MathUtils.lerp(0.18 * sw, 0.34 * sw - Math.sin(armWave) * 0.08, cheerBlend) + headX * 0.4;
        const rLoY = lLoY;
        const rLoZ = lLoZ;
        const rLoRotX = lLoRotX;
        const rLoRotZ = THREE.MathUtils.lerp(0.12, -2.9 - armWave * 1.15, cheerBlend);
        setPartTransform(meshes.rLower, i, rLoX, rLoY, rLoZ, rLoRotX, 0, rLoRotZ, sw, sh, sw);

        // 5. Optional Glowing Cheer Stick held in Right Hand!
        if (c.hasStick) {
          const stY = THREE.MathUtils.lerp(rLoY + 0.06, rLoY + 0.22 * sh, cheerBlend);
          const stZ = THREE.MathUtils.lerp(rLoZ + 0.14, rLoZ + 0.04, cheerBlend);
          setPartTransform(meshes.stick, i, rLoX, stY, stZ, rLoRotX, 0, rLoRotZ, 1, 1, 1);
        } else {
          setPartTransform(meshes.stick, i, 0, -999, 0, 0, 0, 0, 0.0001, 0.0001, 0.0001);
        }
      }

      Object.values(meshes).forEach((im) => {
        im.instanceMatrix.needsUpdate = true;
      });
    },
  };
}

/**
 * Smooth Atmospheric Scattering Sky Shader Dome + Soft Halo Sun Disc & Lens Glow
 * (Zero hard flat geometric discs pasted on the sky!)
 */
export function createSkyShaderDome(options = {}) {
  const {
    radius = 96,
    zenithColor = 0x1e3a8a,
    midColor = 0x60a5fa,
    horizonColor = 0xfef3c7,
    sunColor = 0xfff3b0,
    sunGlowColor = 0xf97316,
    sunDirection = new THREE.Vector3(-0.36, 0.22, -0.9),
    sunSize = 0.032,
    sunGlowPower = 8.0,
    sunIntensity = 1.0,
    showSun = true,
  } = options;

  const uniforms = {
    uZenith: { value: new THREE.Color(zenithColor) },
    uMid: { value: new THREE.Color(midColor) },
    uHorizon: { value: new THREE.Color(horizonColor) },
    uSunColor: { value: new THREE.Color(sunColor) },
    uSunGlowColor: { value: new THREE.Color(sunGlowColor) },
    uSunDir: { value: sunDirection.clone().normalize() },
    uSunSize: { value: sunSize },
    uSunGlowPower: { value: sunGlowPower },
    uSunIntensity: { value: showSun ? sunIntensity : 0.0 },
    uWeatherDim: { value: 0.0 },
    uOvercast: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDir;
      uniform float uSunSize;
      uniform float uSunGlowPower;
      uniform float uSunIntensity;
      uniform float uWeatherDim;
      uniform float uOvercast;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);
        float tLow = smoothstep(-0.04, 0.26, h);
        float tHigh = smoothstep(0.22, 0.85, h);
        vec3 sky = mix(uHorizon, uMid, tLow);
        sky = mix(sky, uZenith, tHigh);

        // Soft Mie / Rayleigh scattering glow around sun direction
        if (uSunIntensity > 0.001) {
          float cosTheta = max(dot(dir, normalize(uSunDir)), 0.0);
          float wideScatter = pow(cosTheta, uSunGlowPower) * 0.52;
          float innerHalo = pow(cosTheta, 72.0) * 0.85;
          float sunDisc = smoothstep(1.0 - uSunSize * 0.08, 1.0 - uSunSize * 0.025, cosTheta);
          float horizonHaze = exp(-abs(h - 0.05) * 6.5) * pow(cosTheta, 2.2) * 0.34;
          vec3 sunContrib = uSunGlowColor * (wideScatter + horizonHaze) + uSunColor * (innerHalo + sunDisc * 1.35);
          sky += sunContrib * uSunIntensity * (1.0 - uOvercast * 0.78);
        }

        // Smooth overcast & weather dimming blend
        vec3 graySky = vec3(dot(sky, vec3(0.299, 0.587, 0.114))) * vec3(0.86, 0.92, 1.02);
        sky = mix(sky, graySky * 0.72, uOvercast);
        sky *= (1.0 - uWeatherDim * 0.35);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 24), mat);
  mesh.frustumCulled = false;

  // Optional soft additive lens-flare halo sprite right over sun direction (soft feathered, ZERO sharp edges!)
  let flareSprite = null;
  if (showSun) {
    const fc = document.createElement('canvas');
    fc.width = 256;
    fc.height = 256;
    const fctx = fc.getContext('2d');
    const grad = fctx.createRadialGradient(128, 128, 4, 128, 128, 126);
    grad.addColorStop(0.0, 'rgba(255, 252, 232, 0.95)');
    grad.addColorStop(0.18, 'rgba(255, 224, 150, 0.62)');
    grad.addColorStop(0.48, 'rgba(251, 146, 60, 0.22)');
    grad.addColorStop(1.0, 'rgba(251, 146, 60, 0.0)');
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 256, 256);
    const flareTex = new THREE.CanvasTexture(fc);
    flareTex.colorSpace = THREE.SRGBColorSpace;
    const sMat = new THREE.SpriteMaterial({
      map: flareTex,
      transparent: true,
      opacity: 0.72 * sunIntensity,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    flareSprite = new THREE.Sprite(sMat);
    const dNorm = sunDirection.clone().normalize().multiplyScalar(radius * 0.86);
    flareSprite.position.copy(dNorm);
    flareSprite.scale.set(28, 28, 1);
    mesh.add(flareSprite);
  }

  return { mesh, uniforms, flareSprite };
}

/**
 * 3D Wind Indicator Pole + Fluttering Wind Ribbons (風向標與飄動絲帶)
 * Visually points downwind and ripples proportionally to wind speed!
 */
export function createWindIndicator(parentGroup, x = 6.2, z = -3.8) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);

  const poleMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, rimStrength: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 3.35, 8), poleMat);
  pole.position.y = 1.675;
  addInvertedHullOutline(pole, { color: 0x090d16, thickness: 0.01, distanceScale: 0 });
  root.add(pole);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), createCelMaterial({ color: 0xf97316, bands: 2 }));
  cap.position.y = 3.38;
  root.add(cap);

  // Rotating wind vane pivot at top of pole
  const vanePivot = new THREE.Group();
  vanePivot.position.y = 3.24;
  root.add(vanePivot);

  // Small directional arrow bar on top
  const arrowRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.65, 6), poleMat);
  arrowRod.rotation.x = Math.PI / 2;
  arrowRod.position.z = 0.25;
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), createCelMaterial({ color: 0xfacc15, bands: 2 }));
  arrowTip.rotation.x = Math.PI / 2;
  arrowTip.position.z = 0.62;
  vanePivot.add(arrowRod, arrowTip);

  // Two high-visibility segmented fabric wind ribbons (orange & white) that droop at 0 wind and stream straight out in strong wind!
  const ribbons = [];
  [
    { yOff: -0.06, color: 0xf97316, width: 0.13, len: 1.25 },
    { yOff: -0.22, color: 0x38bdf8, width: 0.10, len: 1.05 },
  ].forEach((cfg, idx) => {
    const geo = new THREE.PlaneGeometry(cfg.len, cfg.width, 10, 1);
    geo.translate(cfg.len * 0.5, 0, 0); // Anchor at x=0
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, cfg.yOff, 0);
    // Plane extends along +X locally -> rotate -PI/2 around Y so it streams along +Z (downwind!)
    mesh.rotation.y = -Math.PI / 2;
    vanePivot.add(mesh);
    ribbons.push({
      mesh,
      basePos: new Float32Array(geo.attributes.position.array),
      len: cfg.len,
      phase: idx * 1.9,
    });
  });

  parentGroup.add(root);

  return {
    root,
    update(elapsed, windVec) {
      const spd = windVec ? Math.hypot(windVec.x, windVec.z) : 0;
      const strength = THREE.MathUtils.clamp(spd / 5.8, 0, 1);
      if (spd > 0.05) {
        const targetYaw = Math.atan2(windVec.x, windVec.z);
        vanePivot.rotation.y = targetYaw;
      }
      ribbons.forEach((rb) => {
        const posAttr = rb.mesh.geometry.attributes.position;
        const arr = posAttr.array;
        const freq = 4.2 + strength * 12.5;
        const waveAmp = 0.025 + strength * 0.13;
        const droop = (1.0 - strength) * 0.72; // Droops downward when calm, flies horizontally when windy!
        for (let i = 0; i < arr.length; i += 3) {
          const bx = rb.basePos[i];
          const by = rb.basePos[i + 1];
          const frac = THREE.MathUtils.clamp(bx / rb.len, 0, 1);
          arr[i] = bx * (0.38 + 0.62 * strength);
          arr[i + 1] = by - droop * frac * frac * rb.len + Math.sin(elapsed * freq - frac * 6.5 + rb.phase) * waveAmp * frac * 0.45;
          arr[i + 2] = Math.sin(elapsed * freq - frac * 7.5 + rb.phase) * waveAmp * frac;
        }
        posAttr.needsUpdate = true;
      });
    },
  };
}

/**
 * Ambient Gliding Wild Birds (for Alpine & Wilderness venues with zero spectators!)
 */
export function createAmbientBirds(parentGroup, count = 8, baseAltitude = 14, radius = 26) {
  const birdMat = createCelMaterial({ color: 0xf8fafc, bands: 2, shadowTint: 0x334155, side: THREE.DoubleSide });
  const birds = [];
  for (let i = 0; i < count; i++) {
    const b = new THREE.Group();
    const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.16), birdMat);
    lWing.geometry.translate(-0.23, 0, 0);
    const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.16), birdMat);
    rWing.geometry.translate(0.23, 0, 0);
    b.add(lWing, rWing);
    parentGroup.add(b);
    birds.push({
      group: b,
      lWing,
      rWing,
      angle: (i / count) * Math.PI * 2 + Math.random() * 0.6,
      radius: radius * (0.72 + Math.random() * 0.58),
      alt: baseAltitude + (Math.random() - 0.5) * 6.5,
      speed: 0.18 + Math.random() * 0.14,
      flapSpeed: 5.5 + Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return {
    update(dt, elapsed) {
      birds.forEach((b) => {
        b.angle += dt * b.speed;
        const x = Math.cos(b.angle) * b.radius;
        const z = Math.sin(b.angle) * b.radius - 4;
        const y = b.alt + Math.sin(elapsed * 0.9 + b.phase) * 1.4;
        b.group.position.set(x, y, z);
        b.group.rotation.y = -b.angle;
        const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.45;
        b.lWing.rotation.z = flap;
        b.rWing.rotation.z = -flap;
      });
    },
  };
}

let _coniferBoughTex = null;
let _snowPeakDetailTex = null;
let _snowPeakBumpTex = null;

/**
 * Generates a lacy, feathered spruce/fir conifer bough texture (256x256, transparent background)
 * modeled after real alpine conifer forests: dark central woody stem with downward-sweeping
 * feathery pine-needle fronds and natural airy sky gaps!
 */
function getConiferBoughTexture() {
  if (_coniferBoughTex) return _coniferBoughTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Dark central woody horizontal-to-drooping branch spine (runs left [trunk] -> right [tip])
  ctx.strokeStyle = 'rgba(34, 24, 18, 0.92)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 6.0;
  ctx.beginPath();
  ctx.moveTo(6, 72);
  ctx.quadraticCurveTo(124, 92, 244, 146);
  ctx.stroke();

  // Secondary woody sub-twigs radiating forward & drooping slightly downward
  ctx.lineWidth = 2.6;
  const twigs = [
    [34, 77, 74, 34],
    [46, 80, 96, 152],
    [88, 88, 142, 46],
    [98, 92, 148, 178],
    [142, 104, 194, 72],
    [152, 108, 198, 188],
    [192, 122, 232, 106],
    [196, 126, 228, 182],
  ];
  twigs.forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 6, x1, y1);
    ctx.stroke();
  });

  // Draw hundreds of fine downward-hanging & fanning feathery pine needles along the branch & sub-twigs!
  const needlePalette = ['#0f2410', '#183516', '#22471b', '#2f5e22', '#42762a', '#598d31', '#74a33c'];
  ctx.lineCap = 'round';

  const drawNeedleFan = (cx, cy, spreadLen, droopBias, count, brightBias = 0) => {
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const ang = -Math.PI * 0.42 + t * Math.PI * 1.15 + droopBias + (Math.random() - 0.5) * 0.25;
      const len = spreadLen * (0.45 + Math.random() * 0.72);
      const ex = cx + Math.cos(ang) * len;
      const ey = cy + Math.sin(ang) * len + len * 0.22; // Natural downward gravity drape of spruce needles!
      const colIdx = Math.min(
        needlePalette.length - 1,
        Math.max(0, Math.floor((Math.random() * 0.72 + brightBias) * needlePalette.length))
      );
      ctx.strokeStyle = needlePalette[colIdx];
      ctx.lineWidth = 1.4 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + (Math.random() - 0.5) * 6, cy + (Math.random() - 0.5) * 6);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  };

  // Dense feathery needles along main branch spine (tapering smoothly toward the delicate tip)
  for (let s = 0; s < 16; s++) {
    const f = s / 15;
    const bx = THREE.MathUtils.lerp(18, 240, f);
    const by = 72 + f * f * 74 + f * 12;
    const fanSize = THREE.MathUtils.lerp(42, 18, f);
    drawNeedleFan(bx, by, fanSize, 0.22, 18, f * 0.24);
  }

  // Drooping sub-fronds hanging beneath the bough (gives the signature shaggy spruce curtain silhouette!)
  twigs.forEach(([x0, y0, x1, y1], idx) => {
    const isLower = y1 > y0;
    for (let k = 1; k <= 4; k++) {
      const f = k / 4;
      const px = THREE.MathUtils.lerp(x0, x1, f);
      const py = THREE.MathUtils.lerp(y0, y1, f);
      drawNeedleFan(px, py, isLower ? 30 : 24, isLower ? 0.48 : 0.08, 14, idx * 0.03 + (isLower ? 0.04 : 0.22));
    }
  });

  _coniferBoughTex = new THREE.CanvasTexture(canvas);
  _coniferBoughTex.colorSpace = THREE.SRGBColorSpace;
  return _coniferBoughTex;
}

/**
 * Photo-Accurate Tall Slender Alpine Conifer / Spruce-Fir Tree (參考針葉林實景重製):
 * - Straight tall slender dark-bark trunk extending almost to the spire tip (visible through airy branch gaps!)
 * - 12 tapering whorls of outward-spreading, gently drooping feathery spruce bough cards (InstancedMesh)
 * - Razor-slender vertical needle-spire top crown instead of chunky solid cones!
 */
export function createPineTree(height = 8.5, foliageColor = 0xffffff) {
  const tree = new THREE.Group();
  const hScale = height / 8.5;

  // 1. Tall, straight, slender dark-brown alpine spruce trunk running cleanly up the spine
  const trunkMat = createCelMaterial({ color: 0x2f2119, bands: 2, shadowTint: 0x120c09, rimStrength: 0.12 });
  const trunkH = height * 0.96;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025 * hScale, 0.19 * hScale, trunkH, 7),
    trunkMat
  );
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  tree.add(trunk);

  // 2. Single-side plane anchored at x=0 (trunk attachment) extending outward to +X (bough tip)
  const boughGeo = new THREE.PlaneGeometry(1.0, 0.72);
  boughGeo.translate(0.46, -0.10, 0);

  // Subtle color tint support (defaults to natural full-spectrum texture greens when white/near-white)
  const tintColor = new THREE.Color(foliageColor);
  // Keep rich conifer texture colors bright rather than over-darkening when callers pass deep pine hex!
  const lum = tintColor.r * 0.299 + tintColor.g * 0.587 + tintColor.b * 0.114;
  if (lum < 0.45) {
    tintColor.lerp(new THREE.Color(0xdcf5cc), 0.72);
  }

  const boughMat = new THREE.MeshLambertMaterial({
    map: getConiferBoughTexture(),
    color: tintColor,
    alphaTest: 0.26,
    side: THREE.DoubleSide,
    emissive: 0x162b12,
    emissiveIntensity: 0.22,
  });

  // Collect all radial bough transforms across 12 tapering tiers + vertical crown spire tip
  const transforms = [];
  const tiers = 12;
  const baseStart = height * 0.17;
  const crownSpan = height * 0.80;

  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1); // 0 = lowest wide boughs, 1 = delicate narrow top spire
    const y = baseStart + f * crownSpan + (Math.random() - 0.5) * 0.16 * hScale;
    // Narrow graceful alpine spruce taper profile (much taller & slimmer than toy cones!)
    const boughLen = THREE.MathUtils.lerp(2.25, 0.36, Math.pow(f, 0.86)) * hScale * (0.88 + Math.random() * 0.24);
    const boughWidth = THREE.MathUtils.lerp(1.45, 0.42, Math.pow(f, 0.82)) * hScale;
    const branchesInTier = f > 0.78 ? 4 : 5 + (t % 2);
    const tierPhase = t * 1.18 + Math.random() * 0.4;

    for (let b = 0; b < branchesInTier; b++) {
      const yaw = tierPhase + (b / branchesInTier) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
      // Lower boughs droop more heavily downward; upper spire twigs lift slightly upward!
      const droopZ = THREE.MathUtils.lerp(-0.28, 0.24, f) + (Math.random() - 0.5) * 0.12;
      // Slight axial roll so cards show layered 3D volume from all viewing angles (side & top-down!)
      const rollX = (b % 2 === 0 ? 1 : -1) * (0.28 + Math.random() * 0.26);
      transforms.push({
        pos: new THREE.Vector3(0, y, 0),
        rot: new THREE.Euler(rollX, yaw, droopZ, 'YXZ'),
        scale: new THREE.Vector3(boughLen, boughWidth, 1),
      });
    }
  }

  // Slender delicate vertical needle-spire crown apex (2 crossed vertical sprays at the very top!)
  for (let s = 0; s < 2; s++) {
    transforms.push({
      pos: new THREE.Vector3(0, height * 0.93, 0),
      rot: new THREE.Euler(0, s * Math.PI * 0.5 + 0.3, Math.PI * 0.48, 'YXZ'),
      scale: new THREE.Vector3(0.85 * hScale, 0.46 * hScale, 1),
    });
  }

  const im = new THREE.InstancedMesh(boughGeo, boughMat, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((tr, i) => {
    dummy.position.copy(tr.pos);
    dummy.rotation.copy(tr.rot);
    dummy.scale.copy(tr.scale);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = true;
  tree.add(im);

  return tree;
}

/**
 * Deterministic 2D Smooth Value Noise + Ridged Multifractal FBM Helpers
 * Used for intricately sculpted snow peaks & Taiwan alpine bamboo-grass ridges!
 */
export function hash2D(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x, y, octaves = 5) {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, y * freq) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return val / norm;
}

export function ridgedFbm2D(x, y, octaves = 5) {
  let val = 0;
  let amp = 0.52;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = 1.0 - Math.abs(valueNoise2D(x * freq, y * freq) * 2.0 - 1.0);
    n = n * n * weight;
    weight = THREE.MathUtils.clamp(n * 1.85, 0.25, 1.0);
    val += n * amp;
    norm += amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return val / norm;
}

/**
 * High-Detail Glacial Snow Flutes & Exposed Rock Striation Maps (512x512) for Snow Peaks!
 */
function getSnowPeakTextures() {
  if (_snowPeakDetailTex && _snowPeakBumpTex) {
    return { map: _snowPeakDetailTex, bumpMap: _snowPeakBumpTex };
  }

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cCtx = colorCanvas.getContext('2d');
  cCtx.fillStyle = '#e8eff8';
  cCtx.fillRect(0, 0, 512, 512);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Carve crisp downward-running glacial snow flutes, wind-sculpted ribs & rocky cliff fissures!
  for (let i = 0; i < 680; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 28 + Math.random() * 95;
    const drift = (Math.random() - 0.5) * 24;
    const isBrightRib = i % 2 === 0;

    cCtx.strokeStyle = isBrightRib
      ? `rgba(255, 255, 255, ${0.18 + Math.random() * 0.22})`
      : `rgba(82, 114, 168, ${0.14 + Math.random() * 0.20})`;
    cCtx.lineWidth = 1.2 + Math.random() * 3.2;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.quadraticCurveTo(x + drift * 0.5, y + len * 0.5, x + drift, y + len);
    cCtx.stroke();

    bCtx.strokeStyle = isBrightRib ? 'rgba(235, 235, 235, 0.36)' : 'rgba(24, 24, 24, 0.40)';
    bCtx.lineWidth = 1.5 + Math.random() * 3.5;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + drift * 0.5, y + len * 0.5, x + drift, y + len);
    bCtx.stroke();
  }

  // Fine wind-blown snow & jagged crag micro-grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 185 + Math.floor(Math.random() * 70);
    cCtx.fillStyle = `rgba(${v},${Math.min(255, v + 6)},255,0.16)`;
    cCtx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 5);
    const bv = 70 + Math.floor(Math.random() * 140);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bCtx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 5);
  }

  _snowPeakDetailTex = new THREE.CanvasTexture(colorCanvas);
  _snowPeakDetailTex.wrapS = THREE.RepeatWrapping;
  _snowPeakDetailTex.wrapT = THREE.RepeatWrapping;
  _snowPeakDetailTex.repeat.set(6, 4);
  _snowPeakDetailTex.colorSpace = THREE.SRGBColorSpace;

  _snowPeakBumpTex = new THREE.CanvasTexture(bumpCanvas);
  _snowPeakBumpTex.wrapS = THREE.RepeatWrapping;
  _snowPeakBumpTex.wrapT = THREE.RepeatWrapping;
  _snowPeakBumpTex.repeat.set(6, 4);

  return { map: _snowPeakDetailTex, bumpMap: _snowPeakBumpTex };
}

/**
 * Photo-Accurate Jagged Himalayan / Glacial Snow-Capped Mountain Massif (參考雪山實景重製):
 * - Single continuous high-resolution sculpted geometry (ZERO Z-fighting!)
 * - Razor-sharp soaring pyramidal central spire + serrated flanking sub-peaks & dramatic arêtes
 * - Deeply carved vertical glacial flutes (couloirs) with crisp high-contrast sunlit pure snow-white,
 *   cobalt-glacial blue deep shadows, and sharp dark charcoal granite ribs poking through steep cliffs!
 */
export function createSculptedSnowMountainRange(options = {}) {
  const {
    width = 148,
    depth = 46,
    heightScale = 44,
    segX = 128,
    segZ = 42,
    heroOffsetX = 0.14, // Slightly right-of-center spire like reference photo (or negative for left!)
    baseY = -4.0,
    fogAffected = true,
    sunDir = new THREE.Vector3(-0.62, 0.55, 0.56),
  } = options;

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const count = pos.count;
  const sunNorm = sunDir.clone().normalize();

  // Store ridge sharpness metadata per vertex for crisp rock/snow/shadow shading
  const ridgeMeta = new Float32Array(count);
  const fluteMeta = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / (width * 0.5); // -1 .. +1
    const nz = z / (depth * 0.5); // -1 .. +1

    // Sharp triangular-exponential Z ridge spine (creates a real knife-edge alpine skyline instead of a soft hill!)
    const ridgeSpineZ = Math.sin(nx * 3.1 + 0.5) * 0.16 + Math.cos(nx * 6.5) * 0.06;
    const distFromSpine = Math.abs(nz - ridgeSpineZ);
    const envZ = Math.pow(Math.max(0, 1.0 - distFromSpine * 1.18), 1.38);
    const edgeFadeX = Math.pow(Math.max(0, 1.0 - Math.pow(Math.abs(nx), 4.2)), 1.2);

    // Iconic multi-peak silhouette matching the uploaded Snow Mountain photo:
    // 1. Soaring razor-sharp central pyramidal summit spire
    const dMain = Math.abs(nx - heroOffsetX);
    const mainSpire = Math.exp(-Math.pow(dMain / 0.24, 1.35)) * 1.0 + Math.exp(-Math.pow(dMain / 0.085, 1.15)) * 0.34;
    // 2. Crisp jagged flanking left peak (matching the dramatic left shoulder pinnacle in photo!)
    const dLeft = Math.abs(nx - (heroOffsetX - 0.40));
    const leftPeak = Math.exp(-Math.pow(dLeft / 0.18, 1.35)) * 0.72 + Math.exp(-Math.pow(dLeft / 0.07, 1.2)) * 0.18;
    // 3. Serrated far-left shoulder ridge
    const dFarL = Math.abs(nx - (heroOffsetX - 0.72));
    const farLeftRidge = Math.exp(-Math.pow(dFarL / 0.20, 1.4)) * 0.48;
    // 4. Jagged right buttress spire & descending rocky ridge
    const dRight = Math.abs(nx - (heroOffsetX + 0.28));
    const rightSpire = Math.exp(-Math.pow(dRight / 0.15, 1.3)) * 0.66;
    const dFarR = Math.abs(nx - (heroOffsetX + 0.56));
    const farRightRidge = Math.exp(-Math.pow(dFarR / 0.22, 1.45)) * 0.44;

    const macroSilhouette = Math.max(mainSpire, leftPeak, farLeftRidge, rightSpire, farRightRidge);

    // Deeply sculpted ridged multifractal crags + vertical glacial flutes (couloirs running down slopes!)
    const ridgedCrags = ridgedFbm2D(nx * 6.2 + 3.1, nz * 4.5 + 1.7, 5);
    const sharpArrete = ridgedFbm2D(nx * 14.5 + 1.4, nz * 2.2 + 8.3, 4); // Vertical ribs/flutes!
    const microFlutes = ridgedFbm2D(nx * 28.0 + nz * 4.0, nz * 7.5, 3);

    // Sculpt branching rocky ribs radiating down from the peaks
    const verticalFluteCarve = (sharpArrete - 0.42) * 0.22 + (microFlutes - 0.45) * 0.085;
    const cragBoost = (ridgedCrags - 0.35) * 0.34;

    const normHeight = Math.max(0, macroSilhouette * (0.76 + cragBoost + verticalFluteCarve)) * envZ * edgeFadeX;
    const y = baseY + normHeight * heightScale;
    pos.setY(i, y);

    ridgeMeta[i] = normHeight;
    fluteMeta[i] = sharpArrete;
  }

  geo.computeVertexNormals();
  const normAttr = geo.attributes.normal;
  const colors = new Float32Array(count * 3);

  const colSnowSun = new THREE.Color(0xffffff);       // Dazzling pure sunlit Himalayan snow
  const colSnowMid = new THREE.Color(0xdceaff);       // Bright alpine snow face
  const colGlacialShadow = new THREE.Color(0x4c71b0); // Crisp electric cobalt-blue shadow flutes (key to Image 1!)
  const colDeepShadow = new THREE.Color(0x284378);    // Deep icy blue couloir crevices
  const colDarkGranite = new THREE.Color(0x233042);   // Sharp exposed charcoal rock striations on sheer ribs
  const colBaseHaze = new THREE.Color(0x6b89b8);      // Soft alpine lower mist
  const nVec = new THREE.Vector3();
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    nVec.fromBufferAttribute(normAttr, i).normalize();

    const ny = Math.abs(nVec.y); // 1 = flat, < 0.58 = sheer vertical rock face
    const sunDot = nVec.dot(sunNorm); // >0 = sunlit blazing white, <0 = deep cobalt shadow
    const hFrac = THREE.MathUtils.clamp((y - baseY) / heightScale, 0, 1.2);
    const flute = fluteMeta[i];
    const rockNoise = fbm2D(x * 0.14 + 4.2, z * 0.14 - 2.1, 3);

    // 1. Dramatic sun-vs-shadow glacial snow base (crisp cobalt shadow vs blazing snow white!)
    const lightBlend = THREE.MathUtils.smoothstep(sunDot, -0.32, 0.52);
    if (lightBlend < 0.45) {
      tmp.copy(colDeepShadow).lerp(colGlacialShadow, lightBlend / 0.45);
    } else if (lightBlend < 0.78) {
      tmp.copy(colGlacialShadow).lerp(colSnowMid, (lightBlend - 0.45) / 0.33);
    } else {
      tmp.copy(colSnowMid).lerp(colSnowSun, (lightBlend - 0.78) / 0.22);
    }

    // Deepen glacial shadow inside concave flutes
    if (flute < 0.38 && lightBlend < 0.75) {
      tmp.lerp(colDeepShadow, (0.38 - flute) * 0.85);
    }

    // 2. Expose sharp dark charcoal granite/slate cliff ribs where slopes are near-vertical!
    const sheerFactor = THREE.MathUtils.smoothstep(0.64 - ny, 0.0, 0.26);
    const rockExposure = sheerFactor * THREE.MathUtils.smoothstep(rockNoise, 0.34, 0.72) * (1.0 - lightBlend * 0.35);
    if (rockExposure > 0.02) {
      tmp.lerp(colDarkGranite, Math.min(0.88, rockExposure * 1.15));
    }

    // 3. Soft lower alpine mist fade at the very foot of the massif
    const baseFade = THREE.MathUtils.smoothstep(hFrac, 0.0, 0.18);
    tmp.lerp(colBaseHaze, (1.0 - baseFade) * 0.62);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const { map, bumpMap } = getSnowPeakTextures();
  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.95,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
    flatShading: false,
    side: THREE.FrontSide,
    fog: fogAffected,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

let _broadleafTexDay = null;
let _broadleafTexNight = null;
let _crossedFoliageGeo = null;

function getCrossedFoliageClusterGeo() {
  if (_crossedFoliageGeo) return _crossedFoliageGeo;
  const p1 = new THREE.PlaneGeometry(1, 1);
  const p2 = new THREE.PlaneGeometry(1, 1);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(1, 1);
  p3.rotateX(Math.PI * 0.34);

  const geos = [p1, p2, p3];
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;
  geos.forEach((g) => {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(u.getX(i), u.getY(i));
    }
    const idx = g.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vOff);
    }
    vOff += p.count;
  });
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  _crossedFoliageGeo = merged;
  return merged;
}

function getBroadleafFoliageTexture(isNight = false) {
  if (!isNight && _broadleafTexDay) return _broadleafTexDay;
  if (isNight && _broadleafTexNight) return _broadleafTexNight;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Delicate dark inner twig branches visible through airy leaf gaps
  ctx.strokeStyle = isNight ? 'rgba(26, 24, 20, 0.85)' : 'rgba(54, 42, 30, 0.80)';
  ctx.lineCap = 'round';
  for (let t = 0; t < 5; t++) {
    const ang = (t / 5) * Math.PI * 2 + 0.4;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(128, 134);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang + 0.2) * 42,
      128 + Math.sin(ang + 0.2) * 42,
      128 + Math.cos(ang) * 84,
      128 + Math.sin(ang) * 84
    );
    ctx.stroke();
  }

  // Natural photo-matched broadleaf green leaf shades (deep interior shadow -> lush green -> sunlit olive rim!)
  const palette = isNight
    ? ['#112416', '#18331f', '#1e4226', '#285230', '#162e1c']
    : ['#1d3b19', '#2b5221', '#3b6a28', '#56802d', '#7da038', '#a8bc4e'];

  // Layer 110 individual pointed oval broadleaf leaves (dense core, feathery sunlit gaps around outer rim!)
  for (let i = 0; i < 110; i++) {
    const rNorm = Math.pow(Math.random(), 0.72);
    const rad = rNorm * 102;
    const ang = Math.random() * Math.PI * 2;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const lw = 7 + Math.random() * 6.5;
    const lh = 13 + Math.random() * 9;
    // Outer & upper leaves catch warm olive-gold backlighting just like the photo!
    const colIdx =
      rNorm > 0.58 && ly < 145
        ? Math.min(palette.length - 1, Math.floor(palette.length * 0.5 + Math.random() * (palette.length * 0.5)))
        : Math.floor(Math.random() * Math.max(2, palette.length - 2));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (Math.random() - 0.5) * 1.2);
    ctx.fillStyle = palette[colIdx];
    ctx.beginPath();
    ctx.moveTo(0, -lh * 0.55);
    ctx.quadraticCurveTo(lw * 0.65, 0, 0, lh * 0.55);
    ctx.quadraticCurveTo(-lw * 0.65, 0, 0, -lh * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (isNight) _broadleafTexNight = tex;
  else _broadleafTexDay = tex;
  return tex;
}

/**
 * Photo-Accurate Realistic Broadleaf Canopy Tree (modeled after user's reference tree photo!):
 * - Sturdy dark-bark curving trunk forking organically at ~2.2m into 5 spreading upward boughs
 * - Full, airy, rounded broadleaf dome canopy built from crossed alpha-cutout leafy foliage sprays
 *   so daylight filters gently through the feathery perimeter leaves and branch forks remain visible!
 */
export function createBroadleafTree(scale = 1.0, options = {}) {
  const { isNight = false } = options;
  const tree = new THREE.Group();

  const barkMat = createCelMaterial({
    color: isNight ? 0x2a221c : 0x3f3126,
    bands: 2,
    shadowTint: 0x16110d,
    rimStrength: 0.14,
  });

  const makeBranch = (pts, r0, r1, rSeg = 6, tSeg = 6) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x * scale, y * scale, z * scale)));
    const geo = new THREE.TubeGeometry(curve, tSeg, 1.0, rSeg, false);
    const pos = geo.attributes.position;
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= tSeg; i++) {
      const t = i / tSeg;
      const rad = THREE.MathUtils.lerp(r0, r1, t) * scale;
      curve.getPointAt(t, center);
      for (let j = 0; j <= rSeg; j++) {
        const idx = i * (rSeg + 1) + j;
        v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(rad).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, barkMat);
    m.castShadow = true;
    return m;
  };

  // 1. Sturdy gnarled upright trunk forking into wide umbrella-dome crown
  tree.add(
    makeBranch(
      [
        [0, 0, 0],
        [0.08, 1.0, -0.05],
        [-0.04, 2.05, 0.04],
        [0.02, 2.95, 0],
      ],
      0.34,
      0.21,
      7,
      6
    )
  );

  // 2. 5 spreading upward primary boughs + fine crown fork
  const foliagePoints = [];
  for (let b = 0; b < 5; b++) {
    const ang = (b / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const reach = 2.4 + Math.random() * 0.85;
    const tipY = 4.6 + Math.random() * 1.1;
    const mid = [dx * reach * 0.48, 3.45 + Math.random() * 0.4, dz * reach * 0.48];
    const tip = [dx * reach, tipY, dz * reach];
    tree.add(makeBranch([[0, 2.3 + (b % 2) * 0.35, 0], mid, tip], 0.15, 0.045, 5, 5));

    // Place leafy clusters hugging the bough mid, outer rim & upper shoulder for a natural lush dome!
    foliagePoints.push([tip[0], tip[1], tip[2], 2.25 + Math.random() * 0.45]);
    foliagePoints.push([mid[0] * 1.35, mid[1] + 0.85, mid[2] * 1.35, 2.1 + Math.random() * 0.35]);
    foliagePoints.push([tip[0] * 0.82, tip[1] + 1.05, tip[2] * 0.82, 2.0 + Math.random() * 0.4]);
  }
  // Full rounded top dome clusters
  foliagePoints.push([0, 6.2, 0, 2.55]);
  foliagePoints.push([0.65, 5.75, -0.55, 2.15]);
  foliagePoints.push([-0.65, 5.7, 0.55, 2.15]);

  // 3. Batch all leafy crossed-card clusters into a single lightweight InstancedMesh per tree!
  const foliageGeo = getCrossedFoliageClusterGeo();
  const foliageMat = new THREE.MeshLambertMaterial({
    map: getBroadleafFoliageTexture(isNight),
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    emissive: isNight ? 0x0b1f12 : 0x263f16,
    emissiveIntensity: isNight ? 0.18 : 0.24,
  });
  const im = new THREE.InstancedMesh(foliageGeo, foliageMat, foliagePoints.length);
  const dummy = new THREE.Object3D();
  foliagePoints.forEach(([fx, fy, fz, sz], idx) => {
    dummy.position.set(fx * scale, fy * scale, fz * scale);
    dummy.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * Math.PI, (Math.random() - 0.5) * 0.35);
    dummy.scale.setScalar(sz * scale);
    dummy.updateMatrix();
    im.setMatrixAt(idx, dummy.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = true;
  tree.add(im);

  return tree;
}

let _lushLawnTex = null;
let _lushLawnBumpTex = null;

/**
 * Photo-Accurate Ultra-Fine Plush Short-Pile Turf Carpet Texture (512x512, seamless tiling):
 * - Matches dense, ultra-fine, evenly packed wall-to-wall short artificial/manicured grass carpet:
 *   30,000 tiny micro-needles in harmonious sunlit emerald-to-lime shades with crisp velvety micro-grain!
 */
export function getLushLawnTexture(repeatX = 16, repeatY = 16) {
  if (!_lushLawnTex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Deep plush emerald turf backing
    ctx.fillStyle = '#2d5c10';
    ctx.fillRect(0, 0, 512, 512);

    // 30,000 ultra-fine tiny 2–5px grass micro-fibers packed wall-to-wall for a plush velvety carpet!
    const bladeColors = ['#244d0c', '#316612', '#3f7e17', '#50961e', '#65ae27', '#7dc433', '#98d646'];
    ctx.lineCap = 'round';
    for (let i = 0; i < 30000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const len = 1.8 + Math.random() * 3.8;
      const ang = Math.random() * Math.PI * 2;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      const col = bladeColors[Math.floor(Math.pow(Math.random(), 0.80) * bladeColors.length)];
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.65 + Math.random() * 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }

    _lushLawnTex = new THREE.CanvasTexture(canvas);
    _lushLawnTex.wrapS = THREE.RepeatWrapping;
    _lushLawnTex.wrapT = THREE.RepeatWrapping;
    _lushLawnTex.colorSpace = THREE.SRGBColorSpace;
    _lushLawnTex.anisotropy = 8;
  }

  const clone = _lushLawnTex.clone();
  clone.repeat.set(repeatX, repeatY);
  clone.needsUpdate = true;
  return clone;
}

/**
 * Matching Ultra-Fine Plush Turf Micro-Relief BumpMap (512x512)
 */
export function getLushLawnBumpTexture(repeatX = 16, repeatY = 16) {
  if (!_lushLawnBumpTex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#505050';
    ctx.fillRect(0, 0, 512, 512);
    ctx.lineCap = 'round';
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const len = 1.8 + Math.random() * 3.6;
      const ang = Math.random() * Math.PI * 2;
      const v = Math.floor(80 + Math.random() * 172);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 0.7 + Math.random() * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    _lushLawnBumpTex = new THREE.CanvasTexture(canvas);
    _lushLawnBumpTex.wrapS = THREE.RepeatWrapping;
    _lushLawnBumpTex.wrapT = THREE.RepeatWrapping;
  }
  const clone = _lushLawnBumpTex.clone();
  clone.repeat.set(repeatX, repeatY);
  clone.needsUpdate = true;
  return clone;
}

/**
 * School Gym Rolling Volleyball Cart (排球車) filled with balls
 */
export function createBallCart(parentGroup, x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const frameMat = createCelMaterial({ color: 0x94a3b8, bands: 2 });
  const bagMat = createCelMaterial({ color: 0x0284c7, bands: 2, shadowTint: 0x0f172a });
  const ballMatA = createCelMaterial({ color: 0xfacc15, bands: 2 });
  const ballMatB = createCelMaterial({ color: 0x38bdf8, bands: 2 });

  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.56, 0.74), bagMat);
  bag.position.y = 0.66;
  addInvertedHullOutline(bag, { color: 0x090d16, thickness: 0.015, distanceScale: 0 });
  g.add(bag);

  [[-0.36, -0.36], [-0.36, 0.36], [0.36, -0.36], [0.36, 0.36]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.94, 6), frameMat);
    leg.position.set(lx, 0.47, lz);
    g.add(leg);
  });

  // 5 volleyballs peeking out of top of cart
  [[-0.17, 0.96, -0.14], [0.16, 0.96, -0.15], [-0.15, 0.96, 0.16], [0.17, 0.96, 0.15], [0, 1.08, 0]].forEach(
    ([bx, by, bz], i) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), i % 2 === 0 ? ballMatA : ballMatB);
      b.position.set(bx, by, bz);
      g.add(b);
    }
  );
  parentGroup.add(g);
  return g;
}

/**
 * Metal Folding Chair (折疊椅) for School Gym & Street Warehouse sidelines
 */
export function createFoldingChair(parentGroup, x, z, rotY = 0, seatHex = 0x334155) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const metal = createCelMaterial({ color: 0x94a3b8, bands: 2 });
  const pad = createCelMaterial({ color: seatHex, bands: 2 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.42), pad);
  seat.position.y = 0.44;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.05), pad);
  back.position.set(0, 0.74, -0.19);
  g.add(seat, back);
  [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.45, 6), metal);
    leg.position.set(lx, 0.225, lz);
    g.add(leg);
  });
  parentGroup.add(g);
  return g;
}

let _palmFrondTex = null;
let _palmBarkTex = null;
let _archedFrondGeo = null;

function getPalmBarkTexture() {
  if (_palmBarkTex) return _palmBarkTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#786653';
  ctx.fillRect(0, 0, 128, 256);
  // Iconic horizontal coconut-palm trunk leaf-scar rings!
  for (let y = 0; y < 256; y += 10) {
    ctx.fillStyle = y % 20 === 0 ? 'rgba(42, 32, 22, 0.34)' : 'rgba(220, 206, 185, 0.16)';
    ctx.fillRect(0, y, 128, 3);
  }
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(38,28,18,0.16)' : 'rgba(210,196,174,0.12)';
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 4 + Math.random() * 10, 2);
  }
  _palmBarkTex = new THREE.CanvasTexture(canvas);
  _palmBarkTex.wrapS = THREE.RepeatWrapping;
  _palmBarkTex.wrapT = THREE.RepeatWrapping;
  _palmBarkTex.repeat.set(1, 5);
  _palmBarkTex.colorSpace = THREE.SRGBColorSpace;
  return _palmBarkTex;
}

/**
 * Generates a realistic feathered Coconut Palm Frond CanvasTexture (256x512, transparent background!)
 * matching the uploaded tropical beach palm photo: central olive rachis with 54 pairs of sharp slender pinnate leaflets!
 */
function getPalmFrondTexture() {
  if (_palmFrondTex) return _palmFrondTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  // Central woody olive-green rachis stem running bottom (y=508, crown base) -> top (y=12, frond tip)
  ctx.strokeStyle = '#6c7c32';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 508);
  ctx.lineTo(128, 16);
  ctx.stroke();

  const leafCols = ['#1b4d1b', '#25611f', '#317525', '#428a2c', '#579d33', '#70ad3d'];
  const pairs = 56;
  for (let i = 0; i < pairs; i++) {
    const f = i / (pairs - 1); // 0 = base near trunk, 1 = delicate pointed tip
    const y = THREE.MathUtils.lerp(484, 22, f);
    // Natural pinnate palm frond silhouette: narrow near trunk -> wide sweeping mid-frond -> tapered tip!
    const env = Math.sin(Math.pow(f, 0.72) * Math.PI);
    const len = (18 + env * 104) * (0.90 + Math.random() * 0.16);
    const sweepUp = THREE.MathUtils.lerp(28, 56, f);

    [-1, 1].forEach((side) => {
      const colIdx = Math.min(leafCols.length - 1, Math.floor((f * 0.45 + Math.random() * 0.55) * leafCols.length));
      ctx.strokeStyle = leafCols[colIdx];
      ctx.lineWidth = THREE.MathUtils.lerp(3.4, 1.5, f);
      ctx.beginPath();
      ctx.moveTo(128 + side * 2, y);
      const midX = 128 + side * len * 0.56;
      const midY = y - sweepUp * 0.58;
      const tipX = 128 + side * len;
      const tipY = y - sweepUp + env * 14; // Delicate gravity droop at leaflet tips!
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.stroke();
    });
  }

  _palmFrondTex = new THREE.CanvasTexture(canvas);
  _palmFrondTex.colorSpace = THREE.SRGBColorSpace;
  return _palmFrondTex;
}

function getArchedPalmFrondGeometry() {
  if (_archedFrondGeo) return _archedFrondGeo;
  // Curved 3D V-folded arched frond ribbon (length 3.6m, width 1.55m) arching gracefully outward & drooping at tip!
  const geo = new THREE.PlaneGeometry(1.55, 3.6, 4, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // across leaflet width (-0.775 .. +0.775)
    const yOrig = pos.getY(i); // -1.8 (base) .. +1.8 (tip)
    const t = (yOrig + 1.8) / 3.6; // 0 = crown base -> 1 = frond tip
    // Parabolic outward arch along +Z, rising gently then drooping gracefully downward along Y!
    const zOut = t * 3.45;
    const yArch = Math.sin(t * Math.PI * 0.85) * 0.78 - t * t * 0.88;
    // Slight V-fold along width so leaflets hang naturally downward on both sides of the central rachis!
    const vDroop = -Math.abs(x) * 0.24 * (0.4 + 0.6 * t);
    pos.setXYZ(i, x, yArch + vDroop, zOut);
  }
  geo.computeVertexNormals();
  _archedFrondGeo = geo;
  return geo;
}

/**
 * Photo-Accurate Tropical Coconut Palm Tree (參考熱帶沙灘椰子樹實景重製):
 * - Gently curving ringed gray-brown trunk with flared root base & brown coconut cluster under the crown
 * - 12 gracefully arched 3D feathery pinnate palm fronds (alpha-cutout leaflets letting sky shine through!)
 */
export function createAnimePalmTree(height = 8.5, trunkColor = 0x8a7560, leafColor = 0xffffff) {
  const tree = new THREE.Group();
  const hScale = height / 8.5;

  const trunkMat = new THREE.MeshStandardMaterial({
    map: getPalmBarkTexture(),
    color: trunkColor,
    roughness: 0.90,
    metalness: 0.0,
  });

  // Natural curving ringed trunk using tapered TubeGeometry along a gentle coastal wind curve!
  const curveLeanX = (0.45 + Math.random() * 0.65) * hScale;
  const curveLeanZ = (Math.random() - 0.5) * 0.45 * hScale;
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(curveLeanX * 0.22, height * 0.28, curveLeanZ * 0.25),
    new THREE.Vector3(curveLeanX * 0.62, height * 0.64, curveLeanZ * 0.65),
    new THREE.Vector3(curveLeanX, height, curveLeanZ),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const tSegs = 10;
  const rSegs = 8;
  const trunkGeo = new THREE.TubeGeometry(curve, tSegs, 1.0, rSegs, false);
  const tPos = trunkGeo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tSegs; i++) {
    const t = i / tSegs;
    const rad = THREE.MathUtils.lerp(0.27, 0.13, Math.pow(t, 0.72)) * hScale;
    curve.getPointAt(t, center);
    for (let j = 0; j <= rSegs; j++) {
      const idx = i * (rSegs + 1) + j;
      v.fromBufferAttribute(tPos, idx).sub(center).multiplyScalar(rad).add(center);
      tPos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  trunkGeo.computeVertexNormals();
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = true;
  tree.add(trunkMesh);

  // Crown group anchored right at trunk apex (preserved as `{ tree, crown }` for wind sway!)
  const crown = new THREE.Group();
  crown.position.copy(pts[3]);

  // Cluster of dark-brown coconuts tucked neatly under the frond bases!
  const cocoMat = createCelMaterial({ color: 0x4a2f1b, bands: 2, shadowTint: 0x24140a });
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14 * hScale, 7, 6), cocoMat);
    coco.position.set(Math.cos(a) * 0.22 * hScale, -0.18 * hScale, Math.sin(a) * 0.22 * hScale);
    crown.add(coco);
  }

  // Keep feathery frond texture bright & sunlit even when legacy callers pass a dark hex tint!
  const tint = new THREE.Color(leafColor);
  const lum = tint.r * 0.299 + tint.g * 0.587 + tint.b * 0.114;
  if (lum < 0.45) tint.lerp(new THREE.Color(0xecffd6), 0.78);

  const frondMat = new THREE.MeshLambertMaterial({
    map: getPalmFrondTexture(),
    color: tint,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    emissive: 0x1a3314,
    emissiveIntensity: 0.18,
  });
  const frondGeo = getArchedPalmFrondGeometry();

  // 13 gracefully layered arched fronds: 4 tall sky-reaching crown shoots + 5 sweeping mid fronds + 4 drooping lower fronds!
  const tiers = [
    { count: 4, pitch: -0.62, scale: 0.88, yOff: 0.14 },
    { count: 5, pitch: -0.18, scale: 1.08, yOff: 0.04 },
    { count: 4, pitch: 0.22, scale: 1.0, yOff: -0.06 },
  ];
  tiers.forEach((tier, tIdx) => {
    for (let i = 0; i < tier.count; i++) {
      const yaw = (i / tier.count) * Math.PI * 2 + tIdx * 0.68 + (Math.random() - 0.5) * 0.26;
      const frond = new THREE.Mesh(frondGeo, frondMat);
      frond.position.y = tier.yOff * hScale;
      frond.rotation.order = 'YXZ';
      frond.rotation.y = yaw;
      frond.rotation.x = tier.pitch + (Math.random() - 0.5) * 0.14;
      const sc = tier.scale * hScale * (0.90 + Math.random() * 0.22);
      frond.scale.setScalar(sc);
      frond.castShadow = true;
      crown.add(frond);
    }
  });

  tree.add(crown);
  return { tree, crown };
}

/**
 * Official Volleyball Match Staff & Court-Side Officials System (全國大賽與劇情模式官方裁判組):
 * - mainRef    : 主審（1st Referee）standing atop elevated padded Referee Stand overlooking the net
 * - secondRef  : 副審（2nd Referee）standing opposite by the other net pole watching net & center line
 * - scorerTable: 三席坐姿紀錄台裁判（紀錄員／助理紀錄員／計分翻牌員）seated on chairs behind the Scorer's Table
 *                with manual flip scoreboard, scoresheet binders & laptop!
 * - lineJudges : 4 Corner Line Judges（司線員）holding bright red-and-yellow checkered signal flags at all 4 court corners,
 *                raising/angling flags cleanly when points are scored!
 */
export function createMatchOfficialsSystem(parentGroup, config = {}) {
  const {
    mainRef = true,
    secondRef = true,
    lineJudges = false,
    scorerTable = false,
    mainRefSide = -1, // -1: Left net pole (x = -5.7), +1: Right net pole (x = +5.75)
    refStandHeight = 1.34,
    buildRefStand = false,
    buildTableProp = false,
  } = config;

  const root = new THREE.Group();
  parentGroup.add(root);

  const skinMat = createCelMaterial({ color: 0xf6cfb0, bands: 2, shadowTint: 0x8a5b46, rimStrength: 0.16 });
  const hairDarkMat = createCelMaterial({ color: 0x181c28, bands: 2, rimStrength: 0.25 });
  const hairBrownMat = createCelMaterial({ color: 0x3b281c, bands: 2, rimStrength: 0.25 });
  const refPoloMat = createCelMaterial({ color: 0xf8fafc, bands: 2, shadowTint: 0x94a3b8, rimStrength: 0.28 });
  const refCollarMat = createCelMaterial({ color: 0x1e3a8a, bands: 2 });
  const tablePoloMat = createCelMaterial({ color: 0xe0f2fe, bands: 2, shadowTint: 0x64748b, rimStrength: 0.25 });
  const lineJudgePoloMat = createCelMaterial({ color: 0x1e3a8a, bands: 2, shadowTint: 0x0f172a, rimStrength: 0.28 });
  const navyPantsMat = createCelMaterial({ color: 0x0f172a, bands: 2, shadowTint: 0x020617, rimStrength: 0.15 });
  const shoeMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
  const lanyardMat = createCelMaterial({ color: 0xef4444, bands: 2 });
  const steelMat = createCelMaterial({ color: 0xcbd5e1, bands: 2, rimStrength: 0.35 });
  const padMat = createCelMaterial({ color: 0x0284c7, bands: 2, shadowTint: 0x0c4a6e });
  const chairMat = createCelMaterial({ color: 0x1e293b, bands: 2 });

  // Bright Red & Yellow Line Judge Signal Flag texture (經典排球司線旗!)
  const flagCanvas = document.createElement('canvas');
  flagCanvas.width = 64;
  flagCanvas.height = 64;
  const fCtx = flagCanvas.getContext('2d');
  fCtx.fillStyle = '#ef4444';
  fCtx.fillRect(0, 0, 64, 64);
  fCtx.fillStyle = '#facc15';
  fCtx.fillRect(0, 0, 32, 32);
  fCtx.fillRect(32, 32, 32, 32);
  fCtx.strokeStyle = '#ffffff';
  fCtx.lineWidth = 4;
  fCtx.strokeRect(2, 2, 60, 60);
  const flagTex = new THREE.CanvasTexture(flagCanvas);
  flagTex.colorSpace = THREE.SRGBColorSpace;
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide });

  const animatedOfficials = [];

  /**
   * Builds a crisp articulated anime official figure (standing or seated on chair, with optional signal flag)
   */
  const buildOfficialFigure = ({ shirtMat, hairMat, seated = false, holdFlag = false, addLanyard = false }) => {
    const fig = new THREE.Group();
    const hipY = seated ? 0.50 : 0.84;

    // Legs (Standing straight vs Seated cleanly on chair!)
    const thighGeo = new THREE.CapsuleGeometry(0.068, 0.26, 4, 8);
    const shinGeo = new THREE.CapsuleGeometry(0.056, 0.30, 4, 8);
    const shoeGeo = new THREE.BoxGeometry(0.11, 0.07, 0.22);

    [-1, 1].forEach((side) => {
      const lx = side * 0.105;
      const thigh = new THREE.Mesh(thighGeo, navyPantsMat);
      const shin = new THREE.Mesh(shinGeo, navyPantsMat);
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      if (seated) {
        thigh.rotation.x = Math.PI * 0.48;
        thigh.position.set(lx, hipY - 0.02, 0.18);
        shin.position.set(lx, hipY - 0.24, 0.36);
        shoe.position.set(lx, 0.04, 0.40);
      } else {
        thigh.position.set(lx, hipY - 0.21, 0);
        shin.position.set(lx, hipY - 0.56, 0);
        shoe.position.set(lx, 0.04, 0.04);
      }
      fig.add(thigh, shin, shoe);
    });

    // Upper torso (Official Polo Shirt + Navy Collar + Badge)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.30, 4, 10), shirtMat);
    torso.scale.set(1.16, 1.0, 0.74);
    torso.position.y = hipY + 0.28;
    torso.castShadow = true;
    addInvertedHullOutline(torso, { color: 0x090d16, thickness: 0.012, distanceScale: 0 });
    fig.add(torso);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.07, 10), refCollarMat);
    collar.position.y = hipY + 0.50;
    fig.add(collar);

    // Official Chest Referee Emblem Patch
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.08, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    badge.position.set(0.08, hipY + 0.36, 0.13);
    fig.add(badge);

    if (addLanyard) {
      const cord = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.19, 0.02), lanyardMat);
      cord.position.set(0, hipY + 0.38, 0.13);
      const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 6), steelMat);
      whistle.rotation.z = Math.PI / 2;
      whistle.position.set(0, hipY + 0.28, 0.145);
      fig.add(cord, whistle);
    }

    // Head Pivot (gently scans across the court during rallies!)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, hipY + 0.65, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), skinMat);
    addInvertedHullOutline(head, { color: 0x090d16, thickness: 0.01, distanceScale: 0 });
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.156, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    hair.position.set(0, 0.025, -0.015);
    hair.rotation.x = -0.22;
    headPivot.add(head, hair);
    fig.add(headPivot);

    // Left & Right Articulated 3-Joint Arms (Shoulder -> Upper -> Elbow -> Lower -> Open Palm Hand!)
    // Local coords: +Y = UP, +Z = FORWARD (chest/whistle), +X = armPosX, -X = armNegX
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.23, hipY + 0.44, 0);

      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.050, 0.18, 4, 8), shirtMat);
      upper.position.y = -0.12;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.24, 0);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.18, 4, 8), skinMat);
      lower.position.y = -0.11;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.115, 0.028), skinMat);
      hand.position.set(0, -0.24, 0);
      elbow.add(lower, hand);
      shoulder.add(elbow);

      if (seated) {
        shoulder.rotation.x = -0.52;
        elbow.rotation.x = -0.78;
      } else {
        shoulder.rotation.x = -0.12;
        elbow.rotation.x = -0.16;
      }
      fig.add(shoulder);
      return { shoulder, elbow, hand };
    };
    const negXArm = makeArm(-1); // at x = -0.23
    const posXArm = makeArm(1);  // at x = +0.23

    // Optional Red-Yellow Line Judge Signal Flag held cleanly along forearm extension (-Y from hand)!
    // Wherever posXArm points, the checkered flag extends straight in that exact direction:
    //  - Ball IN  (界內): Arm + Flag angle 45° DOWN toward court floor!
    //  - Ball OUT (界外): Arm + Flag raise STRAIGHT UP vertically!
    //  - TOUCH    (觸球): Flag raised overhead + other palm taps top of flag!
    let flagPivot = null;
    if (holdFlag) {
      flagPivot = new THREE.Group();
      flagPivot.position.set(0, -0.25, 0);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.62, 6), steelMat);
      handle.position.set(0, -0.28, 0);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.36), flagMat);
      cloth.position.set(0, -0.44, 0.19);
      cloth.rotation.y = Math.PI / 2;
      flagPivot.add(handle, cloth);
      posXArm.elbow.add(flagPivot);
    }

    return { group: fig, headPivot, negXArm, posXArm, flagPivot };
  };

  // === 1. 主審（1st Referee）+ Optional Elevated Stand ===
  if (mainRef) {
    const refX = mainRefSide < 0 ? -5.7 : 5.75;
    const faceYaw = mainRefSide < 0 ? Math.PI / 2 : -Math.PI / 2;
    if (buildRefStand) {
      const stand = new THREE.Group();
      stand.position.set(refX, 0, 0);
      const plat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.72), steelMat);
      plat.position.y = refStandHeight;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.72), padMat);
      guard.position.set(mainRefSide < 0 ? 0.34 : -0.34, refStandHeight + 0.46, 0);
      stand.add(plat, guard);
      [[-0.3, -0.3], [-0.3, 0.3], [0.3, -0.3], [0.3, 0.3]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, refStandHeight, 8), steelMat);
        leg.position.set(lx, refStandHeight * 0.5, lz);
        stand.add(leg);
      });
      root.add(stand);
    }
    const r1 = buildOfficialFigure({ shirtMat: refPoloMat, hairMat: hairDarkMat, seated: false, addLanyard: true });
    r1.group.position.set(refX, refStandHeight + 0.04, 0);
    r1.group.rotation.y = faceYaw;
    root.add(r1.group);
    animatedOfficials.push({ role: 'main_ref', ...r1, phase: 0.2 });
  }

  // === 2. 副審（2nd Referee）standing opposite the 1st Referee beside the other net pole ===
  if (secondRef) {
    const r2Side = -mainRefSide;
    const r2X = r2Side * 5.65;
    const r2Yaw = r2Side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const r2 = buildOfficialFigure({ shirtMat: refPoloMat, hairMat: hairBrownMat, seated: false, addLanyard: true });
    r2.group.position.set(r2X, 0, 0.22);
    r2.group.rotation.y = r2Yaw;
    root.add(r2.group);
    animatedOfficials.push({ role: 'second_ref', ...r2, phase: 1.7 });
  }

  // === 3. 三席坐姿紀錄台裁判（Scorer's Table — 3 Seated Officials + Tabletop Match Equipment）===
  if (scorerTable) {
    const tblSide = -mainRefSide; // Placed behind the 2nd Referee (x = +7.2 in AnimeVolleyballGym!)
    const tblX = tblSide * 7.2;
    const seatX = tblSide * 7.98;
    const faceYaw = tblSide > 0 ? -Math.PI / 2 : Math.PI / 2;

    if (buildTableProp) {
      const table = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.78, 3.6),
        createCelMaterial({ color: 0x1e293b, bands: 2, shadowTint: 0x090d16 })
      );
      table.position.set(tblX, 0.39, 0);
      root.add(table);
    }

    // Tabletop Match Equipment: Manual Flip Scoreboard, Scoresheet Clipboards & Match Laptop!
    const flipBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 0.56),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    flipBase.position.set(tblX, 0.91, 0);
    const flipCardA = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.18), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    flipCardA.position.set(tblX, 0.92, -0.14);
    const flipCardB = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.18), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    flipCardB.position.set(tblX, 0.92, 0.14);
    root.add(flipBase, flipCardA, flipCardB);

    [-1.08, 1.08].forEach((cz) => {
      const sheet = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.02, 0.42),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      );
      sheet.position.set(tblX, 0.80, cz);
      root.add(sheet);
    });

    // 3 Seated Table Officials (紀錄員 / 助理紀錄員 / 計分翻牌員) with folding chairs!
    [-1.12, 0.0, 1.12].forEach((sz, idx) => {
      // Official folding chair behind table
      const chair = new THREE.Group();
      chair.position.set(seatX, 0, sz);
      chair.rotation.y = faceYaw;
      const seatPad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), chairMat);
      seatPad.position.y = 0.46;
      const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.05), chairMat);
      backPad.position.set(0, 0.78, -0.20);
      chair.add(seatPad, backPad);
      [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.46, 6), steelMat);
        leg.position.set(lx, 0.23, lz);
        chair.add(leg);
      });
      root.add(chair);

      const official = buildOfficialFigure({
        shirtMat: idx === 1 ? refPoloMat : tablePoloMat,
        hairMat: idx % 2 === 0 ? hairDarkMat : hairBrownMat,
        seated: true,
        addLanyard: idx === 1,
      });
      official.group.position.set(seatX, 0, sz);
      official.group.rotation.y = faceYaw + (idx - 1) * 0.08;
      root.add(official.group);
      animatedOfficials.push({ role: 'table_official', ...official, phase: 0.8 + idx * 1.1 });
    });
  }

  // === 4. 斜對角雙司線員（2 Official Diagonal Line Judges with Red-Yellow Checkered Flags）===
  if (lineJudges) {
    const corners = [
      { x: -5.65, z: -10.25, yaw: Math.PI * 0.22 }, // Far-left corner (covers left sideline & far endline)
      { x: 5.65, z: 10.25, yaw: -Math.PI * 0.78 },   // Near-right opposite diagonal corner (covers right sideline & near endline)
    ];
    corners.forEach((c, idx) => {
      const lj = buildOfficialFigure({
        shirtMat: lineJudgePoloMat,
        hairMat: idx % 2 === 0 ? hairDarkMat : hairBrownMat,
        seated: false,
        holdFlag: true,
      });
      lj.group.position.set(c.x, 0, c.z);
      lj.group.rotation.y = c.yaw;
      root.add(lj.group);
      animatedOfficials.push({ role: 'line_judge', ...lj, phase: idx * 1.6 });
    });
  }

  /**
   * Official FIVB Hand Signal & Line Judge Flag State Machine:
   * - signalType: 'idle' | 'serve_auth' | 'team_point' | 'in' | 'out' | 'touch_out' |
   *               'net_touch' | 'block_fault' | 'over_net' | 'four_hits' | 'replay' | 'match_end'
   * - scoringTeam: 'player' (world +Z) | 'opp' (world -Z)
   * - landingSide: 'player' | 'opp' (used for Ball IN downward floor point)
   */
  let signalType = 'idle';
  let signalElapsed = 0;
  let signalDuration = 0;
  let signalTeam = 'player';
  let signalLandingSide = 'opp';

  const lerpArm = (arm, sx, sy, sz, ex, ey, ez, rate) => {
    arm.shoulder.rotation.x = THREE.MathUtils.lerp(arm.shoulder.rotation.x, sx, rate);
    arm.shoulder.rotation.y = THREE.MathUtils.lerp(arm.shoulder.rotation.y, sy, rate);
    arm.shoulder.rotation.z = THREE.MathUtils.lerp(arm.shoulder.rotation.z, sz, rate);
    arm.elbow.rotation.x = THREE.MathUtils.lerp(arm.elbow.rotation.x, ex, rate);
    arm.elbow.rotation.y = THREE.MathUtils.lerp(arm.elbow.rotation.y, ey, rate);
    arm.elbow.rotation.z = THREE.MathUtils.lerp(arm.elbow.rotation.z, ez, rate);
  };

  return {
    root,
    /**
     * Trigger an authentic FIVB official gesture!
     * Supports both new structured signature `triggerSignal(type, team, meta)`
     * and legacy numeric `triggerSignal(1 | -1)` calls gracefully.
     */
    triggerSignal(typeOrSide = 'in', scoringTeam = 'player', meta = {}) {
      if (typeof typeOrSide === 'number') {
        signalType = 'in';
        signalTeam = typeOrSide >= 0 ? 'player' : 'opp';
        signalLandingSide = signalTeam === 'player' ? 'opp' : 'player';
        signalElapsed = 0;
        signalDuration = 2.4;
        return;
      }
      signalType = typeOrSide || 'in';
      signalTeam = scoringTeam === 'opp' ? 'opp' : 'player';
      signalLandingSide = meta?.landingSide || (signalTeam === 'player' ? 'opp' : 'player');
      signalElapsed = 0;
      signalDuration =
        signalType === 'serve_auth'
          ? 1.45
          : signalType === 'match_end'
          ? 4.0
          : 2.55;
    },
    update(dt, elapsed) {
      if (signalDuration > 0) {
        signalElapsed += dt;
        if (signalElapsed >= signalDuration) {
          signalType = 'idle';
          signalElapsed = 0;
          signalDuration = 0;
        }
      }
      const active = signalType !== 'idle' && signalDuration > 0;
      const rate = Math.min(1, dt * 13);

      // Map world court side ('player' = +Z, 'opp' = -Z) to Main Ref's local +X / -X axis!
      // When mainRefSide = -1 (x=-5.7, yaw=+PI/2): local +X = world -Z (opp), local -X = world +Z (player).
      // When mainRefSide = +1 (x=+5.75, yaw=-PI/2): local +X = world +Z (player), local -X = world -Z (opp).
      const teamLocalSign = mainRefSide * (signalTeam === 'player' ? 1 : -1);
      const landLocalSign = mainRefSide * (signalLandingSide === 'player' ? 1 : -1);

      for (const o of animatedOfficials) {
        // Attentive head scanning tracking rallies across the court!
        o.headPivot.rotation.y = Math.sin(elapsed * 1.1 + o.phase) * 0.24 * (active ? 0.25 : 1.0);

        if (o.role === 'main_ref') {
          // Default calm standing attention pose
          let pS = [-0.10, 0, 0.08];
          let pE = [-0.15, 0, 0];
          let nS = [-0.10, 0, -0.08];
          let nE = [-0.15, 0, 0];

          if (active) {
            if (signalType === 'serve_auth') {
              // Chart 1 Row 1 Left (發球): Extend arm toward serving side -> sweep forearm across chest!
              const sweepP = THREE.MathUtils.clamp((signalElapsed - 0.42) / 0.48, 0, 1);
              const sweepEase = sweepP * sweepP * (3 - 2 * sweepP);
              if (teamLocalSign > 0) {
                // +X arm extends out horizontally (+1.55), then sweeps horizontally across chest!
                pS = [-0.25 - sweepEase * 1.15, 0, THREE.MathUtils.lerp(1.55, -0.25, sweepEase)];
                pE = [-0.10 - sweepEase * 0.95, 0, -sweepEase * 1.25];
              } else {
                // -X arm extends out horizontally (-1.55), then sweeps horizontally across chest!
                nS = [-0.25 - sweepEase * 1.15, 0, THREE.MathUtils.lerp(-1.55, 0.25, sweepEase)];
                nE = [-0.10 - sweepEase * 0.95, 0, sweepEase * 1.25];
              }
            } else if (signalType === 'match_end') {
              // Chart 2 Row 1 Left (一局或一場結束): Both arms crossed in an X across chest!
              pS = [-1.05, 0, 0.28];
              pE = [-0.45, 0, -1.48];
              nS = [-1.05, 0, -0.28];
              nE = [-0.45, 0, 1.48];
            } else if (signalType === 'team_point' || signalElapsed < 0.62) {
              // Phase 1 of EVERY scoring call — Chart 1 Row 2 Left (球隊發球):
              // Extend arm horizontally toward the scoring / next-serving team!
              if (teamLocalSign > 0) {
                pS = [-0.08, 0, 1.56];
                pE = [0, 0, 0];
              } else {
                nS = [-0.08, 0, -1.56];
                nE = [0, 0, 0];
              }
            } else if (signalType === 'in') {
              // Phase 2 — Chart 1 Row 4 Right (界內球): Extend arm 45° downward pointing to in-bounds floor!
              if (landLocalSign > 0) {
                pS = [-0.34, 0, 0.78];
                pE = [0, 0, 0];
              } else {
                nS = [-0.34, 0, -0.78];
                nE = [0, 0, 0];
              }
            } else if (signalType === 'out') {
              // Phase 2 — Chart 1 Row 5 Right (界外球): Both forearms vertical in front of shoulders, palms facing back!
              pS = [-1.28, 0, 0.16];
              pE = [-1.58, 0, 0];
              nS = [-1.28, 0, -0.16];
              nE = [-1.58, 0, 0];
            } else if (signalType === 'touch_out') {
              // Phase 2 — Chart 2 Row 4 Right (打手出界 / 觸手出界):
              // Hold one hand vertical at forehead height, brush other palm vertically across fingertips!
              const brush = Math.sin((signalElapsed - 0.62) * 11.5);
              nS = [-2.25, 0, -0.42];
              nE = [-0.55, 0, 0.68];
              pS = [-2.42 + brush * 0.34, 0, 0.48];
              pE = [-0.42 - brush * 0.22, 0, -0.78];
            } else if (signalType === 'net_touch') {
              // Chart 2 Row 1 Right (觸網): Arm extends straight forward pointing at the net!
              if (teamLocalSign > 0) {
                nS = [-1.48, 0, -0.12];
                nE = [0, 0, 0];
              } else {
                pS = [-1.48, 0, 0.12];
                pE = [0, 0, 0];
              }
            } else if (signalType === 'block_fault') {
              // Chart 1 Row 2 Right (攔網犯規): Both arms raised straight vertically overhead, palms forward!
              pS = [-3.04, 0, 0.08];
              pE = [0, 0, 0];
              nS = [-3.04, 0, -0.08];
              nE = [0, 0, 0];
            } else if (signalType === 'over_net') {
              // Chart 2 Row 2 Right (過網擊球): One forearm held flat horizontally above net, palm down!
              pS = [-1.62, 0, 0.25];
              pE = [-0.15, 0, -1.35];
            } else if (signalType === 'four_hits') {
              // Four Hits (四次擊球): Raise single forearm vertically beside head!
              pS = [-1.95, 0, 0.22];
              pE = [-1.05, 0, 0];
            } else if (signalType === 'replay') {
              // Chart 2 Row 3 Right (爭球): Both forearms raised with thumbs up!
              pS = [-0.72, 0, 0.26];
              pE = [-1.42, 0, 0];
              nS = [-0.72, 0, -0.26];
              nE = [-1.42, 0, 0];
            }
          }

          lerpArm(o.posXArm, pS[0], pS[1], pS[2], pE[0], pE[1], pE[2], rate);
          lerpArm(o.negXArm, nS[0], nS[1], nS[2], nE[0], nE[1], nE[2], rate);
        } else if (o.role === 'second_ref') {
          let pS = [-0.12, 0, 0.08];
          let pE = [-0.20, 0, 0];
          let nS = [-0.12, 0, -0.08];
          let nE = [-0.20, 0, 0];
          if (active) {
            if (signalType === 'match_end') {
              pS = [-1.05, 0, 0.28];
              pE = [-0.45, 0, -1.48];
              nS = [-1.05, 0, -0.28];
              nE = [-0.45, 0, 1.48];
            } else if (signalType === 'net_touch') {
              pS = [-1.45, 0, 0.12];
              pE = [0, 0, 0];
            } else if (signalType === 'block_fault') {
              pS = [-3.02, 0, 0.08];
              pE = [0, 0, 0];
              nS = [-3.02, 0, -0.08];
              nE = [0, 0, 0];
            }
          }
          lerpArm(o.posXArm, pS[0], pS[1], pS[2], pE[0], pE[1], pE[2], rate);
          lerpArm(o.negXArm, nS[0], nS[1], nS[2], nE[0], nE[1], nE[2], rate);
        } else if (o.role === 'line_judge') {
          // === OFFICIAL FIVB LINE JUDGE FLAG SIGNALS ===
          // - IN (界內 / Inside)  : Flag points 45° DOWNWARD toward inside court floor!
          // - OUT (界外 / Out)    : Flag raises STRAIGHT UP vertically toward sky!
          // - TOUCH (觸手 / Touch): Flag raises overhead + OTHER hand palm taps top of the flag!
          const idleSway = Math.sin(elapsed * 1.5 + o.phase) * 0.03;
          let pS = [-0.16 + idleSway, 0, 0.08];
          let pE = [-0.12, 0, 0];
          let nS = [-0.12, 0, -0.08];
          let nE = [-0.16, 0, 0];

          if (active) {
            if (signalType === 'in') {
              // INSIDE -> Flag points decisively 45° DOWNWARD toward court floor!
              pS = [-0.74, 0, -0.10];
              pE = [0, 0, 0];
            } else if (signalType === 'out') {
              // OUT -> Flag raises STRAIGHT UP vertically to the sky!
              pS = [-3.08, 0, 0.04];
              pE = [0, 0, 0];
            } else if (signalType === 'touch_out') {
              // BALL TOUCHED (觸球手勢) -> Raise flag high + tap/place other palm directly on top of flag!
              const tap = Math.sin(signalElapsed * 10.5) * 0.14;
              pS = [-2.52, 0, -0.14];
              pE = [-0.14, 0, 0];
              nS = [-2.56 + tap, 0, 0.56];
              nE = [-0.42 + tap * 0.5, 0, 0.52];
            }
          }
          lerpArm(o.posXArm, pS[0], pS[1], pS[2], pE[0], pE[1], pE[2], rate);
          lerpArm(o.negXArm, nS[0], nS[1], nS[2], nE[0], nE[1], nE[2], rate);
        } else if (o.role === 'table_official') {
          // Seated table officials jot scores & flip scoreboard cards when points happen!
          const jot = active ? -0.22 : 0;
          lerpArm(
            o.posXArm,
            -0.54 + Math.sin(elapsed * 2.2 + o.phase) * 0.07 + jot,
            0,
            0.05,
            -0.78,
            0,
            0,
            rate
          );
        }
      }
    },
    dispose() {
      parentGroup.remove(root);
    },
  };
}

/**
 * Unified Soft Atmospheric Perspective Rolling Hills Ring (遠景柔和霧感丘陵)
 * - Strictly ZERO pure-black (#000000) or harsh blood-red camouflage vertex patches!
 * - Uses silky-smooth height + radial distance gradient with high roughness (0.95), metalness 0.0,
 *   proper computeVertexNormals(), polygonOffset (zero Z-fighting), and gentle atmospheric sky-haze
 *   emissive lift so even backlit slopes stay airy & natural while blending cleanly into scene.fog!
 */
export function createAtmosphericHillsRing({
  innerRadius = 56,
  outerRadius = 128,
  baseHeight = 10.5,
  northBoost = 5.5,
  heightVariance = 1.0,
  northCutoutWidth = 0.0, // Optional angular cutout centered on -Z (north) to keep lake / Mt. Fuji corridor open!
  footColor = 0x8c6d53,
  midColor = 0x64748b,
  peakColor = 0x7c859e,
  hazeEmissive = 0x263244,
  hazeEmissiveIntensity = 0.24,
  phaseOffset = 0.5,
  segAng = 104,
  segRad = 14,
  polygonOffsetFactor = 2,
  polygonOffsetUnits = 2,
} = {}) {
  const positions = [];
  const colors = [];
  const indices = [];

  const cFoot = new THREE.Color(footColor);
  const cMid = new THREE.Color(midColor);
  const cPeak = new THREE.Color(peakColor);
  const tmp = new THREE.Color();

  const maxEstH = Math.max(8, baseHeight + Math.max(0, northBoost) + 6.5 * heightVariance);

  for (let ir = 0; ir <= segRad; ir++) {
    const tr = ir / segRad; // 0 = inner foot, 1 = outer horizon edge
    const r = THREE.MathUtils.lerp(innerRadius, outerRadius, tr);
    const envR = Math.pow(Math.max(0, Math.sin(tr * Math.PI)), 1.16);

    for (let ia = 0; ia <= segAng; ia++) {
      const ang = (ia / segAng) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;

      const backLift = Math.max(0, -Math.sin(ang)) * northBoost;
      let undulate =
        baseHeight +
        backLift +
        (Math.sin(ang * 3.0 + phaseOffset) * 3.8 +
          Math.cos(ang * 5.0 - phaseOffset * 1.4) * 2.4 +
          Math.sin(ang * 8.0 + tr * 2.2) * 1.1) *
          heightVariance;

      // Smoothly carve a scenic open corridor centered on North (-Z, ang = 3*PI/2) when requested (e.g. Mt. Fuji!)
      if (northCutoutWidth > 0.01) {
        let dNorth = Math.abs(ang - Math.PI * 1.5);
        if (dNorth > Math.PI) dNorth = Math.PI * 2 - dNorth;
        const openFactor = THREE.MathUtils.smoothstep(dNorth, northCutoutWidth * 0.42, northCutoutWidth);
        undulate *= openFactor;
      }

      const y = -1.0 + Math.max(0, undulate) * envR;
      positions.push(x, y, z);

      // Silky-smooth elevation & distance atmospheric perspective gradient (ZERO blotchy camouflage!)
      const hNorm = THREE.MathUtils.clamp((y + 1.0) / Math.max(1, maxEstH), 0, 1);
      if (hNorm < 0.40) {
        tmp.copy(cFoot).lerp(cMid, THREE.MathUtils.smoothstep(hNorm, 0.0, 0.40));
      } else {
        tmp.copy(cMid).lerp(cPeak, THREE.MathUtils.smoothstep(hNorm, 0.40, 0.92));
      }
      // Subtle extra atmospheric air-veil toward the far outer horizon
      if (tr > 0.54) {
        tmp.lerp(cPeak, THREE.MathUtils.smoothstep(tr, 0.54, 1.0) * 0.42);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const rowLen = segAng + 1;
  for (let ir = 0; ir < segRad; ir++) {
    for (let ia = 0; ia < segAng; ia++) {
      const a = ir * rowLen + ia;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
    emissive: new THREE.Color(hazeEmissive),
    emissiveIntensity: hazeEmissiveIntensity,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Reusable Procedural Taiwanese Rice Paddy Texture (golden harvest or lush young green rice rows!)
 */
export function createRicePaddyTexture(goldenTone = true) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = goldenTone ? '#c9be2c' : '#7ea838';
  ctx.fillRect(0, 0, 512, 512);
  const cols = goldenTone
    ? ['#e6dc4a', '#d4c32e', '#a3b528', '#ede56b', '#8e9f24']
    : ['#9bc448', '#6e992d', '#b8cf46', '#5b8524'];
  for (let i = 0; i < 6200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.strokeStyle = cols[i % cols.length];
    ctx.lineWidth = 1.2 + Math.random() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2 + Math.random() * 3, y - (6 + Math.random() * 9));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Reusable Modern Taiwanese Townhouse (現代質感透天別墅 — Style A 米白石材 / Style B 淺灰木格柵車庫露台)
 */
export function createTaiwanTownhouse(kind = 'A', scale = 1.0) {
  const beigeWallMat = new THREE.MeshStandardMaterial({ color: 0xdad1c3, roughness: 0.86, metalness: 0.02 });
  const grayWallMat = new THREE.MeshStandardMaterial({ color: 0xd5dade, roughness: 0.86, metalness: 0.02 });
  const charcoalStoneMat = new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.84, metalness: 0.05 });
  const roofTrimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
  const woodAccentMat = new THREE.MeshStandardMaterial({ color: 0xa16a38, roughness: 0.76 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x452b1e, roughness: 0.82 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x263445, roughness: 0.28, metalness: 0.35 });
  const balcGlassMat = new THREE.MeshStandardMaterial({
    color: 0x94b8c9,
    transparent: true,
    opacity: 0.48,
    roughness: 0.25,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 });
  const patioMat = new THREE.MeshStandardMaterial({ color: 0xb7bcc2, roughness: 0.90 });

  const g = new THREE.Group();

  if (kind === 'A') {
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(10.8, 10.6, 8.8), beigeWallMat);
    mainBody.position.set(0, 5.3, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.45, 9.2), roofTrimMat);
    roof.position.set(0, 10.8, 0);
    g.add(mainBody, roof);

    const portal = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 2.2), charcoalStoneMat);
    portal.position.set(1.2, 1.9, 5.0);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.8, 0.2), darkWoodMat);
    door.position.set(1.2, 1.45, 6.08);
    g.add(portal, door);

    [4.9, 8.2].forEach((wy) => {
      const recess = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.45), woodAccentMat);
      recess.position.set(-2.6, wy, 4.35);
      const win = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.9, 0.16), glassMat);
      win.position.set(-2.6, wy, 4.56);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.26, 0.65), beigeWallMat);
      frame.position.set(-2.6, wy + 1.18, 4.5);
      g.add(recess, win, frame);
    });
    const gWin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.3, 0.2), glassMat);
    gWin.position.set(-2.8, 1.6, 4.46);
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.4, 0.22), ironMat);
    louver.position.set(0.45, 6.9, 4.46);
    g.add(gWin, louver);

    const rWin3 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 0.2), glassMat);
    rWin3.position.set(3.2, 8.2, 4.46);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.0, 0.1), balcGlassMat);
    balcRail.position.set(3.2, 7.2, 5.45);
    const balcSlab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 1.25), beigeWallMat);
    balcSlab.position.set(3.2, 6.65, 4.95);
    const eaveCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 1.45), woodAccentMat);
    eaveCanopy.position.set(3.2, 9.55, 5.05);
    g.add(rWin3, balcRail, balcSlab, eaveCanopy);

    const yard = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.08, 14.5), patioMat);
    yard.position.set(0, 0.02, 2.0);
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.35, 0.35), charcoalStoneMat);
    lowWall.position.set(5.6, 0.68, 7.2);
    g.add(yard, lowWall);
  } else {
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(9.2, 7.6, 8.2), grayWallMat);
    rightWing.position.set(2.4, 3.8, -0.4);
    const rightRoof = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.42, 8.9), roofTrimMat);
    rightRoof.position.set(2.4, 7.82, -0.4);
    rightRoof.rotation.z = -0.05;
    g.add(rightWing, rightRoof);

    const centerBlock = new THREE.Mesh(new THREE.BoxGeometry(5.8, 8.8, 8.0), grayWallMat);
    centerBlock.position.set(-2.4, 4.4, -0.6);
    g.add(centerBlock);

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-3.1, 0);
    gableShape.lineTo(3.1, 0);
    gableShape.lineTo(0, 2.2);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 8.2, bevelEnabled: false });
    gableGeo.translate(0, 0, -4.1);
    const gableMesh = new THREE.Mesh(gableGeo, grayWallMat);
    gableMesh.position.set(-2.4, 8.75, -0.6);
    g.add(gableMesh);

    [-1, 1].forEach((s) => {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.26, 8.8), roofTrimMat);
      slope.position.set(-2.4 + s * 1.6, 9.9, -0.6);
      slope.rotation.z = s * -0.62;
      g.add(slope);
    });

    const carportRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.48, 7.4), grayWallMat);
    carportRoof.position.set(-5.8, 3.65, 1.4);
    const woodCeiling = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.12, 7.0), woodAccentMat);
    woodCeiling.position.set(-5.8, 3.38, 1.4);
    const leftCarWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.6, 7.2), grayWallMat);
    leftCarWall.position.set(-9.2, 1.8, 1.4);
    g.add(carportRoof, woodCeiling, leftCarWall);

    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.45, 0.22), woodAccentMat);
      slat.position.set(-3.2, 1.72, 4.75 - i * 0.45);
      g.add(slat);
    }

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.08), ironMat);
    railTop.position.set(-5.8, 4.95, 5.02);
    const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 7.2), ironMat);
    railSide.position.set(-9.35, 4.95, 1.4);
    g.add(railTop, railSide);
    for (let rx = -9.2; rx <= -2.3; rx += 0.55) {
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.08, 0.05), ironMat);
      picket.position.set(rx, 4.42, 5.02);
      g.add(picket);
    }

    const suvBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.85, 4.2), ironMat);
    suvBody.position.set(-6.1, 0.72, 1.5);
    const suvTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 2.3), glassMat);
    suvTop.position.set(-6.1, 1.42, 1.3);
    g.add(suvBody, suvTop);

    [-0.6, 1.2, 3.0, 4.8].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.75, 0.16), glassMat);
      w.position.set(wx, 5.2, 3.74);
      g.add(w);
    });
    const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 0.18), glassMat);
    entryGlass.position.set(2.8, 1.55, 3.74);
    g.add(entryGlass);

    const yard = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.08, 13.5), patioMat);
    yard.position.set(-1.2, 0.02, 2.2);
    g.add(yard);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Reusable Lively Tournament Sideline Props (排球推車＋計分翻牌架＋選手休息遮陽棚與長椅)
 * Gives outdoor courts authentic match-day energy without obstructing gameplay or sightlines!
 */
export function createMatchSidelineProps(
  parentGroup,
  {
    canopyColor = 0x2563eb,
    trimColor = 0xf8fafc,
    benchWoodColor = 0x9c5a2c,
    cartCanvasColor = 0x1d4ed8,
  } = {}
) {
  const root = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.45, metalness: 0.55 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.82, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: benchWoodColor, roughness: 0.86 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: cartCanvasColor, roughness: 0.88 });
  const coolerMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 });

  // Procedural Mikasa-style Blue & Yellow Volleyball Texture for Balls inside Ball Carts!
  const ballTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 42, 32);
    ctx.fillRect(64, 32, 44, 32);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 62);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.65 });
  const ballGeo = new THREE.SphereGeometry(0.105, 10, 8);

  // 1. Helper: Loaded Collapsible Volleyball Ball Cart (裝滿排球的折疊推車!)
  const buildBallCart = (x, z, rotY = 0) => {
    const cg = new THREE.Group();
    cg.position.set(x, 0.01, z);
    cg.rotation.y = rotY;

    // 4 foldable aluminum legs + small caster wheels
    [
      [-0.36, -0.36],
      [0.36, -0.36],
      [-0.36, 0.36],
      [0.36, 0.36],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 6), metalMat);
      leg.position.set(lx, 0.48, lz);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.024, 8), darkMetalMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(lx, 0.035, lz);
      cg.add(leg, wheel);
    });
    // Cross X-braces
    const braceA = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.025, 0.025), metalMat);
    braceA.position.set(0, 0.42, 0.36);
    braceA.rotation.z = 0.72;
    const braceB = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.025, 0.025), metalMat);
    braceB.position.set(0, 0.42, -0.36);
    braceB.rotation.z = -0.72;
    cg.add(braceA, braceB);

    // Canvas hammock basket
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.76), canvasMat);
    basket.position.y = 0.72;
    cg.add(basket);

    // 10 Volleyballs piled naturally inside the cart!
    const offsets = [
      [-0.22, 0.94, -0.20],
      [0.02, 0.95, -0.22],
      [0.24, 0.94, -0.18],
      [-0.20, 0.95, 0.05],
      [0.05, 0.96, 0.04],
      [0.24, 0.94, 0.10],
      [-0.16, 0.95, 0.24],
      [0.10, 0.95, 0.24],
      [-0.06, 1.09, -0.06],
      [0.14, 1.08, 0.08],
    ];
    offsets.forEach(([bx, by, bz], idx) => {
      const b = new THREE.Mesh(ballGeo, ballMat);
      b.position.set(bx, by, bz);
      b.rotation.set(idx * 1.1, idx * 0.8, idx * 0.5);
      cg.add(b);
    });
    root.add(cg);
  };

  // Place 2 ball carts cleanly at court corners (outside playable area & bench walkways)
  buildBallCart(-9.6, 10.8, 0.35);
  buildBallCart(9.8, -10.5, -0.45);

  // 2. Sideline Tabletop Flip Scoreboard Stand (計分翻牌架 — standing neatly beside the court net line!)
  const buildFlipScoreboard = (x, z, rotY = 0) => {
    const fg = new THREE.Group();
    fg.position.set(x, 0.01, z);
    fg.rotation.y = rotY;

    // Folding aluminum scorer table
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 0.68), trimMat);
    top.position.y = 0.78;
    fg.add(top);
    [
      [-0.68, -0.26],
      [0.68, -0.26],
      [-0.68, 0.26],
      [0.68, 0.26],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.78, 6), metalMat);
      leg.position.set(lx, 0.39, lz);
      fg.add(leg);
    });

    // Crisp Flip-Card Scoreboard Canvas
    const flipTex = (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 128);
      // Left score card (Red)
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(14, 18, 84, 94);
      // Right score card (Blue)
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(158, 18, 84, 94);
      // Center set cards (White)
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(106, 26, 18, 40);
      ctx.fillRect(132, 26, 18, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 56px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('18', 56, 86);
      ctx.fillText('16', 200, 86);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 26px monospace';
      ctx.fillText('1', 115, 56);
      ctx.fillText('1', 141, 56);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.16), darkMetalMat);
    board.position.set(0, 1.03, 0);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.40),
      new THREE.MeshBasicMaterial({ map: flipTex })
    );
    face.position.set(0, 1.03, 0.085);
    fg.add(board, face);
    root.add(fg);
  };
  buildFlipScoreboard(8.5, 0.0, -Math.PI / 2);

  // 3. Tournament Pop-Up Sunshade Canopy Tents (選手休息遮陽棚＋長椅＋冰桶水箱)
  const buildTeamShadeTent = (x, z, rotY = 0) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0.01, z);
    tg.rotation.y = rotY;

    const w = 3.2;
    const d = 4.6;
    const h = 2.45;

    // 4 steel tent legs
    [
      [-w * 0.48, -d * 0.48],
      [w * 0.48, -d * 0.48],
      [-w * 0.48, d * 0.48],
      [w * 0.48, d * 0.48],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, h, 6), metalMat);
      leg.position.set(lx, h * 0.5, lz);
      tg.add(leg);
    });

    // Valance skirt & pitched pyramid tent roof
    const valance = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.34, d + 0.06), trimMat);
    valance.position.y = h - 0.12;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.05, 4), canopyMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1.0, d / Math.max(w, d));
    roof.position.y = h + 0.52;
    roof.castShadow = true;
    tg.add(valance, roof);

    // Rest bench + orange team water cooler jug tucked beneath the tent!
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 3.2), woodMat);
    benchSeat.position.set(0.35, 0.46, 0);
    [-1.2, 1.2].forEach((bz) => {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.08), darkMetalMat);
      bl.position.set(0.35, 0.22, bz);
      tg.add(bl);
    });
    const cooler = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 0.50, 10), coolerMat);
    cooler.position.set(0.35, 0.26, -1.85);
    const coolerLid = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.07, 10), trimMat);
    coolerLid.position.set(0.35, 0.53, -1.85);
    tg.add(benchSeat, cooler, coolerLid);

    root.add(tg);
  };

  // Place 2 team shade canopy tents cleanly along the right outer sideline behind the benches!
  buildTeamShadeTent(10.6, -5.2, 0);
  buildTeamShadeTent(10.6, 5.2, 0);

  parentGroup.add(root);
  return root;
}

/**
 * Procedural Feathery Wild Grass & Meadow Shrub Foliage Texture (Photo #1 自然野生草叢貼圖)
 * Transparent background with dozens of curving fine grass blades, wild meadow leaves & sunlit feathery sprigs!
 */
const _wildGrassBushTexCache = {};
function getWildGrassBushTexture(season = 'spring') {
  if (_wildGrassBushTexCache[season]) return _wildGrassBushTexCache[season];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const palettes = {
    spring: ['#2d5a1c', '#3d7324', '#4f8c28', '#65a30d', '#84cc16', '#a3d93b', '#bef264'],
    autumn: ['#3b4c1e', '#526324', '#6d782a', '#8c7d32', '#a88a3a', '#b86828', '#8c3b1e'],
  };
  const pal = palettes[season] || palettes.spring;

  // 1. Dense arching wild grass blades radiating organically upward from the ground base (y = 252)
  for (let i = 0; i < 115; i++) {
    const baseX = 36 + Math.random() * 184;
    const h = 95 + Math.random() * 145;
    const lean = (baseX - 128) * (0.45 + Math.random() * 0.65) + (Math.random() - 0.5) * 65;
    const col = pal[Math.floor(Math.random() * pal.length)];
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.0 + Math.random() * 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, 252);
    ctx.quadraticCurveTo(baseX + lean * 0.42, 252 - h * 0.62, baseX + lean, 252 - h);
    ctx.stroke();

    // Delicate leafy wild-herb side leaflets along ~45% of the taller stems (Photo #1 lush wild brush look!)
    if (i % 2 === 0) {
      ctx.fillStyle = pal[Math.min(pal.length - 1, Math.floor(Math.random() * pal.length) + 1)];
      for (let k = 0; k < 4; k++) {
        const t = 0.35 + k * 0.16;
        const lx = baseX + lean * t * 0.72;
        const ly = 252 - h * t;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((k % 2 === 0 ? 0.55 : -0.55) + (Math.random() - 0.5) * 0.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, 7 + Math.random() * 6, 2.8 + Math.random() * 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 2. Soft sunlit wildflower/leaf-tip highlights near top of bush
  for (let i = 0; i < 42; i++) {
    const lx = 40 + Math.random() * 176;
    const ly = 45 + Math.random() * 145;
    ctx.fillStyle = pal[pal.length - 1 - (i % 2)];
    ctx.beginPath();
    ctx.ellipse(lx, ly, 5 + Math.random() * 5, 2.4 + Math.random() * 2.0, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _wildGrassBushTexCache[season] = tex;
  return tex;
}

/**
 * Builds a 3-Plane Star-Crossed Foliage Clump Geometry (bottom-anchored at y = 0!)
 * Renders fluffy, airy, natural wild-grass bushes from every 360° angle without geometric sphere/cone blobs!
 */
function buildCrossedGrassClumpGeometry() {
  const planes = [0, Math.PI / 3, (2 * Math.PI) / 3].map((ang) => {
    const g = new THREE.PlaneGeometry(1.0, 1.0);
    g.translate(0, 0.5, 0);
    g.rotateY(ang);
    return g;
  });
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;
  planes.forEach((g) => {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(u.getX(i), u.getY(i));
    }
    const idx = g.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vOff);
    }
    vOff += p.count;
  });
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Reusable Natural Smooth River & Lakeshore Pebbles (Photo #2 鵝卵石／河邊湖邊平滑石頭群!)
 * Multi-tone oval pebbles (slate blue-gray, charcoal granite, pale gray, creamy white quartz, warm beige stone)
 * scattered organically in dense clusters along lakeshores, streams & ponds!
 */
export function createRiverPebbleBank(parentGroup, spots = [], seedBase = 19) {
  if (!spots || spots.length === 0) return null;
  let s = seedBase * 7919 + 104729;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Authentic Photo #2 river cobblestone palette (slate blue-gray, charcoal, pale gray, warm tan, white quartz!)
  const pebblePalette = [
    0x64748b, // Slate blue-gray river stone
    0x7c8794, // Smooth medium gray cobble
    0x4b5563, // Dark wet charcoal granite
    0x9ca3af, // Pale ash gray stone
    0xd6d3cd, // Warm off-white / cream quartz pebble
    0xb8a99a, // Warm river-sand beige stone
    0x8a8680, // Weathered mottled gray-brown
    0xe5e7eb, // Bright smooth white pebble accent
  ];

  const pebbleGeo = new THREE.SphereGeometry(1.0, 9, 7);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.04,
  });

  const im = new THREE.InstancedMesh(pebbleGeo, pebbleMat, spots.length);
  im.frustumCulled = false;
  im.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  spots.forEach((sp, idx) => {
    const baseR = sp.r || (0.14 + rand() * 0.24);
    const sx = baseR * (0.95 + rand() * 0.65);
    const sz = baseR * (0.72 + rand() * 0.55);
    const sy = baseR * (0.34 + rand() * 0.24); // Smooth flattened river-cobble profile!
    const yBase = typeof sp.y === 'number' ? sp.y : 0.0;

    dummy.position.set(sp.x, yBase + sy * 0.62, sp.z);
    dummy.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    im.setMatrixAt(idx, dummy.matrix);

    tmpCol.setHex(pebblePalette[Math.floor(rand() * pebblePalette.length)]);
    // Subtle per-pebble lightness variation for natural realism
    tmpCol.offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    im.setColorAt(idx, tmpCol);
  });

  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  parentGroup.add(im);
  return im;
}

/**
 * Procedural Lacy Broadleaf Foliage Spray Texture (Photo #1 大傘冠闊葉樹通透樹冠葉簇貼圖!)
 * Neutral-luminance fine twigs + airy clustered deciduous leaves with sky-filtering gaps so per-instance colors
 * tint cleanly into sunlit spring greens OR rich autumn orange / gold / copper / birch-tan!
 */
let _broadleafSprayTex = null;
function getBroadleafFoliageSprayTexture() {
  if (_broadleafSprayTex) return _broadleafSprayTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Delicate dark woody inner twig forks visible through the airy canopy gaps (Photo #1!)
  ctx.strokeStyle = 'rgba(42, 30, 22, 0.85)';
  ctx.lineCap = 'round';
  for (let b = 0; b < 7; b++) {
    const a = (b / 7) * Math.PI * 2 + 0.3;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(128, 134);
    ctx.quadraticCurveTo(128 + Math.cos(a + 0.22) * 48, 130 + Math.sin(a + 0.22) * 48, 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
    ctx.stroke();
  }

  // Soft interior foliage shade backing (kept lacy at rim so sky peeks through!)
  const haze = ctx.createRadialGradient(128, 128, 12, 128, 128, 96);
  haze.addColorStop(0.0, 'rgba(180, 180, 180, 0.42)');
  haze.addColorStop(0.62, 'rgba(155, 155, 155, 0.16)');
  haze.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.fill();

  // ~135 crisp small oval deciduous leaves layered with sunlit highlight & deep canopy shadow tones
  const tones = ['#7d7d7d', '#9c9c9c', '#b8b8b8', '#d4d4d4', '#ececec', '#ffffff'];
  for (let i = 0; i < 135; i++) {
    const rNorm = Math.pow(Math.random(), 0.72);
    const rad = rNorm * 102;
    const ang = Math.random() * Math.PI * 2;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const rx = 8.5 + Math.random() * 8.5;
    const ry = 4.2 + Math.random() * 4.5;
    // Upper/outer leaves catch brighter sun; lower/inner leaves stay slightly deeper!
    const shadeIdx = Math.min(tones.length - 1, Math.max(0, Math.floor((1 - ly / 256) * 4.2 + Math.random() * 2.4)));
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = tones[shadeIdx];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _broadleafSprayTex = new THREE.CanvasTexture(c);
  _broadleafSprayTex.colorSpace = THREE.SRGBColorSpace;
  return _broadleafSprayTex;
}

/**
 * Procedural Tall Evergreen Conifer / Spruce Spire Texture (Photo #2 高聳深綠針葉林／雲杉貼圖!)
 * Jagged drooping pine-needle boughs tapering cleanly to a sharp dark-green evergreen spire tip!
 */
let _coniferSpireTex = null;
function getConiferSpireTexture() {
  if (_coniferSpireTex) return _coniferSpireTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  // Slender dark-brown central pine trunk running up the core
  ctx.fillStyle = '#332218';
  ctx.fillRect(122, 68, 12, 444);

  const spruceCols = ['#142912', '#1c3818', '#254820', '#2f5927', '#3c6b30'];

  // Layer 28 drooping jagged evergreen bough tiers from bottom skirt (y=465) tapering to pointed spire apex (y=12)!
  for (let tier = 0; tier < 28; tier++) {
    const t = tier / 27; // 0 = bottom wide skirt, 1 = crisp top spire tip
    const ty = 468 - t * 448;
    const halfSpan = Math.max(8, (1.0 - Math.pow(t, 0.92)) * 104 + Math.sin(tier * 2.7) * 7);
    const droop = (1.0 - t) * 26 + 4;

    // Draw feathery drooping needle sprays fanning left & right from the trunk
    for (let side = -1; side <= 1; side += 2) {
      const subBranches = 3 + Math.floor((1 - t) * 3);
      for (let b = 0; b < subBranches; b++) {
        const bf = (b + 1) / subBranches;
        const bx = 128 + side * halfSpan * bf;
        const by = ty + droop * bf * (0.75 + Math.random() * 0.45);
        const col = spruceCols[Math.min(spruceCols.length - 1, Math.floor((b / subBranches) * 3 + t * 2))];

        ctx.strokeStyle = col;
        ctx.lineWidth = 4.5 + (1 - t) * 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(128, ty - 2);
        ctx.quadraticCurveTo(128 + side * halfSpan * bf * 0.55, ty + droop * bf * 0.35, bx, by);
        ctx.stroke();

        // Fine jagged evergreen needle tufts bristling outward along each bough!
        const needles = 5 + Math.floor((1 - t) * 5);
        ctx.lineWidth = 2.4;
        for (let n = 0; n < needles; n++) {
          const nf = (n + 0.5) / needles;
          const nx = 128 + side * halfSpan * bf * nf;
          const ny = ty + droop * bf * nf * 0.85;
          ctx.strokeStyle = spruceCols[(tier + n + b) % spruceCols.length];
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(nx + side * (5 + Math.random() * 7), ny - (4 + Math.random() * 7));
          ctx.moveTo(nx, ny);
          ctx.lineTo(nx + side * (4 + Math.random() * 6), ny + (5 + Math.random() * 8));
          ctx.stroke();
        }
      }
    }
  }

  // Crisp pointed spruce leader tip at very top
  ctx.fillStyle = '#254820';
  ctx.beginPath();
  ctx.moveTo(128, 6);
  ctx.lineTo(138, 38);
  ctx.lineTo(118, 38);
  ctx.closePath();
  ctx.fill();

  _coniferSpireTex = new THREE.CanvasTexture(c);
  _coniferSpireTex.colorSpace = THREE.SRGBColorSpace;
  return _coniferSpireTex;
}

/**
 * Builds a centered 3-Plane Crossed Foliage Cluster Geometry (for Photo #1 airy dome broadleaf crowns!)
 */
function buildCenteredCrossedCardGeometry() {
  const p1 = new THREE.PlaneGeometry(1, 1);
  const p2 = new THREE.PlaneGeometry(1, 1);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(1, 1);
  p3.rotateX(Math.PI * 0.36);

  const geos = [p1, p2, p3];
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;
  geos.forEach((g) => {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(u.getX(i), u.getY(i));
    }
    const idx = g.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vOff);
    }
    vOff += p.count;
  });
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Reusable Outer Woodland Ring:
 * - Photo #1 Broad Airy Dome-Shaped Deciduous Trees (diverging trunk/limbs + lacy sky-filtering foliage canopy!)
 * - Optional Photo #2 Towering Evergreen Conifer / Spruce Forest (針葉林, coniferRatio > 0) rising proudly above!
 * - Plus Natural Feathery Wild Grass Bushes & Meadow Tufts bridging smoothly into the Midground Hills!
 */
export function createOuterFoothillWoodlandAndBushes(
  parentGroup,
  {
    innerRadius = 38,
    outerRadius = 68,
    treeCount = 54,
    coniferRatio = 0.0,     // 0.0 = 100% Photo #1 broad dome trees; ~0.42 = mixed Photo #2 conifers + Photo #1 broadleaves!
    bushCount = 260,
    tuftCount = 340,
    season = 'spring',      // 'spring' | 'autumn'
    northCutoutWidth = 0.0, // Keeps Lake Kawaguchiko / Mt. Fuji corridor clear on -Z!
    excludeZones = [],      // [{ x, z, rx, rz }] rectangular keep-outs for buildings / ponds / trails
    treeColors = [0x4f7f26, 0x5c8f2c, 0x3f6e24, 0x6ea034, 0x467324],
    bushColors = [0xd9f99d, 0xbef264, 0xecfccb, 0xa3e635],
    tuftColors = [0xd9f99d, 0xf7fee7, 0xbef264],
    seedBase = 17,
  } = {}
) {
  const root = new THREE.Group();
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  let s = seedBase * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const isExcluded = (x, z, ang) => {
    if (northCutoutWidth > 0.01) {
      let dNorth = Math.abs(ang - Math.PI * 1.5);
      if (dNorth > Math.PI) dNorth = Math.PI * 2 - dNorth;
      if (dNorth < northCutoutWidth) return true;
    }
    for (const ez of excludeZones) {
      if (Math.abs(x - ez.x) < ez.rx && Math.abs(z - ez.z) < ez.rz) return true;
    }
    return false;
  };

  // 1. Separate outer tree placements into Photo #1 Broad Dome Deciduous Trees & Photo #2 Tall Conifers!
  const broadleafTrees = [];
  const coniferTrees = [];
  for (let i = 0; i < treeCount * 3 && broadleafTrees.length + coniferTrees.length < treeCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = innerRadius + Math.sqrt(rand()) * (outerRadius - innerRadius);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (isExcluded(x, z, ang)) continue;

    if (coniferRatio > 0 && rand() < coniferRatio) {
      // Photo #2 Tall Evergreen Spruce / Fir towering ~35-50% taller above the broadleaf skyline!
      coniferTrees.push({
        x,
        z,
        h: 12.0 + rand() * 7.5,
        w: 4.8 + rand() * 2.6,
        yaw: rand() * Math.PI * 2,
        tint: 0.88 + rand() * 0.24,
      });
    } else {
      // Photo #1 Broad Airy Dome-Shaped Deciduous Tree (wide sweeping umbrella silhouette!)
      broadleafTrees.push({
        x,
        z,
        h: 8.2 + rand() * 4.6,
        crownR: 3.4 + rand() * 1.9,
        colHex: treeColors[Math.floor(rand() * treeColors.length)],
        yaw: rand() * Math.PI * 2,
      });
    }
  }

  // === A. Photo #1 Broad Airy Dome-Shaped Deciduous Trees (Trunk + 4 Diverging Limbs + 9 Lacy Foliage Sprays!) ===
  if (broadleafTrees.length > 0) {
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.94 });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.0, 6);
    const limbGeo = new THREE.CylinderGeometry(0.08, 0.16, 1.0, 5);
    const sprayGeo = buildCenteredCrossedCardGeometry();
    const sprayMat = new THREE.MeshLambertMaterial({
      map: getBroadleafFoliageSprayTexture(),
      alphaTest: 0.24,
      side: THREE.DoubleSide,
    });

    const trunksIm = new THREE.InstancedMesh(trunkGeo, barkMat, broadleafTrees.length);
    const limbsIm = new THREE.InstancedMesh(limbGeo, barkMat, broadleafTrees.length * 4);
    const spraysPerTree = 9;
    const spraysIm = new THREE.InstancedMesh(sprayGeo, sprayMat, broadleafTrees.length * spraysPerTree);
    trunksIm.frustumCulled = false;
    limbsIm.frustumCulled = false;
    spraysIm.frustumCulled = false;

    const upVec = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    broadleafTrees.forEach((tp, idx) => {
      const trunkH = tp.h * 0.34;
      dummy.position.set(tp.x, trunkH * 0.5, tp.z);
      dummy.rotation.set(0, tp.yaw, 0);
      dummy.scale.set(1, trunkH, 1);
      dummy.updateMatrix();
      trunksIm.setMatrixAt(idx, dummy.matrix);

      // 4 Diverging Main Limbs radiating upward & outward from the trunk fork (visible beneath dome like Photo #1!)
      for (let b = 0; b < 4; b++) {
        const ba = tp.yaw + (b / 4) * Math.PI * 2 + (rand() - 0.5) * 0.45;
        const limbLen = tp.crownR * (0.95 + rand() * 0.25);
        const dx = Math.cos(ba) * limbLen * 0.68;
        const dy = limbLen * 0.74;
        const dz = Math.sin(ba) * limbLen * 0.68;
        dirVec.set(dx, dy, dz).normalize();
        quat.setFromUnitVectors(upVec, dirVec);
        dummy.position.set(tp.x + dx * 0.5, trunkH * 0.90 + dy * 0.5, tp.z + dz * 0.5);
        dummy.quaternion.copy(quat);
        dummy.scale.set(1, limbLen, 1);
        dummy.updateMatrix();
        limbsIm.setMatrixAt(idx * 4 + b, dummy.matrix);
      }

      // 9 Lacy Airy Foliage Clusters forming Photo #1's unmistakable wide rounded umbrella dome!
      // 5 outer skirt clusters + 3 mid-upper dome clusters + 1 rounded crown apex
      const clusterSpecs = [
        [0, 0.0, 0.88, 0.96, 1.06], // Crown top center
        [1, 0.0, 0.46, 0.72, 0.96],
        [1, 2.09, 0.46, 0.74, 0.94],
        [1, 4.18, 0.46, 0.70, 0.96],
        [2, 0.4, 0.82, 0.44, 0.90],
        [2, 1.65, 0.86, 0.40, 0.88],
        [2, 2.9, 0.84, 0.46, 0.92],
        [2, 4.15, 0.82, 0.42, 0.88],
        [2, 5.4, 0.85, 0.45, 0.90],
      ];
      const baseCrownY = trunkH + tp.crownR * 0.15;
      const domeH = tp.h - baseCrownY;
      clusterSpecs.forEach(([, angOff, rFrac, yFrac, sFrac], ci) => {
        const a = tp.yaw + angOff + (rand() - 0.5) * 0.25;
        const cx = tp.x + Math.cos(a) * tp.crownR * rFrac;
        const cz = tp.z + Math.sin(a) * tp.crownR * rFrac;
        const cy = baseCrownY + domeH * yFrac + (rand() - 0.5) * 0.35;
        const sz = tp.crownR * (1.12 + rand() * 0.24) * sFrac;
        dummy.position.set(cx, cy, cz);
        dummy.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI, (rand() - 0.5) * 0.28);
        dummy.scale.set(sz, sz * 0.88, sz);
        dummy.updateMatrix();
        spraysIm.setMatrixAt(idx * spraysPerTree + ci, dummy.matrix);

        // Subtle sunlit crown lightness gradient (top brighter, underside slightly deeper!)
        tmpCol.setHex(tp.colHex);
        tmpCol.offsetHSL((rand() - 0.5) * 0.02, 0, (yFrac - 0.55) * 0.10);
        spraysIm.setColorAt(idx * spraysPerTree + ci, tmpCol);
      });
    });

    trunksIm.instanceMatrix.needsUpdate = true;
    limbsIm.instanceMatrix.needsUpdate = true;
    spraysIm.instanceMatrix.needsUpdate = true;
    if (spraysIm.instanceColor) spraysIm.instanceColor.needsUpdate = true;
    root.add(trunksIm, limbsIm, spraysIm);
  }

  // === B. Photo #2 Tall Evergreen Conifers / Spruces (針葉林 — Crossed Feathery Spire Cards!) ===
  if (coniferTrees.length > 0) {
    const coniferGeo = buildCrossedGrassClumpGeometry(); // Bottom-anchored 3-plane star-crossed card!
    const coniferMat = new THREE.MeshLambertMaterial({
      map: getConiferSpireTexture(),
      alphaTest: 0.24,
      side: THREE.DoubleSide,
    });
    const coniferIm = new THREE.InstancedMesh(coniferGeo, coniferMat, coniferTrees.length);
    coniferIm.frustumCulled = false;

    coniferTrees.forEach((ct, idx) => {
      dummy.position.set(ct.x, -0.05, ct.z);
      dummy.rotation.set((rand() - 0.5) * 0.06, ct.yaw, (rand() - 0.5) * 0.06);
      dummy.scale.set(ct.w, ct.h, ct.w);
      dummy.updateMatrix();
      coniferIm.setMatrixAt(idx, dummy.matrix);
      tmpCol.setRGB(ct.tint, ct.tint, ct.tint);
      coniferIm.setColorAt(idx, tmpCol);
    });
    coniferIm.instanceMatrix.needsUpdate = true;
    if (coniferIm.instanceColor) coniferIm.instanceColor.needsUpdate = true;
    root.add(coniferIm);
  }

  // 2. Photo #1 Authentic Wild Meadow Grass Bushes & Tall Feathery Shrubs (自然野生草叢 — Crossed Foliage Cards!)
  const clumpGeo = buildCrossedGrassClumpGeometry();
  const clumpTex = getWildGrassBushTexture(season);
  const clumpMat = new THREE.MeshLambertMaterial({
    map: clumpTex,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
  });

  const bushSpots = [];
  // Generate natural clustered wild-grass drifts (matching Photo #1 dense lush meadow brush along trails & tree bases!)
  for (let i = 0; i < bushCount * 3 && bushSpots.length < bushCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.max(17.5, (innerRadius - 18) + rand() * (outerRadius - innerRadius + 20));
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (Math.abs(x) < 15.8 && Math.abs(z) < 19.5) continue;
    if (isExcluded(x, z, ang)) continue;
    bushSpots.push({
      x,
      z,
      w: 1.55 + rand() * 2.15,
      h: 0.95 + rand() * 1.35,
      yaw: rand() * Math.PI * 2,
      colHex: bushColors[Math.floor(rand() * bushColors.length)],
    });
  }

  // Lower denser wild-grass tufts carpeting the lawn edge & between bushes
  for (let i = 0; i < tuftCount * 3 && bushSpots.length < bushCount + tuftCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 17.5 + rand() * (outerRadius - 15);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (Math.abs(x) < 14.5 && Math.abs(z) < 18.2) continue;
    if (isExcluded(x, z, ang)) continue;
    bushSpots.push({
      x,
      z,
      w: 0.85 + rand() * 1.15,
      h: 0.45 + rand() * 0.65,
      yaw: rand() * Math.PI * 2,
      colHex: tuftColors[Math.floor(rand() * tuftColors.length)],
    });
  }

  if (bushSpots.length > 0) {
    const grassIm = new THREE.InstancedMesh(clumpGeo, clumpMat, bushSpots.length);
    grassIm.frustumCulled = false;

    bushSpots.forEach((bp, idx) => {
      dummy.position.set(bp.x, -0.02, bp.z);
      dummy.rotation.set((rand() - 0.5) * 0.14, bp.yaw, (rand() - 0.5) * 0.14);
      dummy.scale.set(bp.w, bp.h, bp.w);
      dummy.updateMatrix();
      grassIm.setMatrixAt(idx, dummy.matrix);
      tmpCol.setHex(bp.colHex);
      grassIm.setColorAt(idx, tmpCol);
    });
    grassIm.instanceMatrix.needsUpdate = true;
    if (grassIm.instanceColor) grassIm.instanceColor.needsUpdate = true;
    root.add(grassIm);
  }

  parentGroup.add(root);
  return root;
}
