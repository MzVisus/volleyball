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
  const lineMat = new THREE.MeshBasicMaterial({ color: lineColor });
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
 * Reusable stylized Anime Crowd Silhouette Controller (idle sway -> collective jump & cheer!)
 */
export function createCrowdController(parentGroup, palette = [0x151e34, 0x1e293b, 0x262142], rimColor = 0xffe0a3) {
  const headGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const bodyGeo = new THREE.BoxGeometry(0.42, 0.58, 0.24);
  const armGeo = new THREE.BoxGeometry(0.11, 0.44, 0.11);
  const stickGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.34, 6);

  const mats = palette.map((c) => createCelMaterial({ color: c, bands: 2, shadowTint: 0x0b0f19, rimStrength: 0.36, rimColor }));
  const stickMats = [0xf97316, 0x38bdf8, 0xfacc15].map((c) => new THREE.MeshBasicMaterial({ color: c }));

  const members = [];
  let cheerTimer = 0;
  let cheerIntensity = 0;

  return {
    spawn(x, y, z, faceYaw, stickProb = 0.25) {
      const person = new THREE.Group();
      const mat = mats[Math.floor(Math.random() * mats.length)];

      const torso = new THREE.Mesh(bodyGeo, mat);
      torso.position.y = 0.32;
      const head = new THREE.Mesh(headGeo, mat);
      head.position.y = 0.78;

      const lArm = new THREE.Group();
      lArm.position.set(-0.27, 0.55, 0);
      const lMesh = new THREE.Mesh(armGeo, mat);
      lMesh.position.y = -0.18;
      lArm.add(lMesh);

      const rArm = new THREE.Group();
      rArm.position.set(0.27, 0.55, 0);
      const rMesh = new THREE.Mesh(armGeo, mat);
      rMesh.position.y = -0.18;
      rArm.add(rMesh);

      if (Math.random() < stickProb) {
        const stick = new THREE.Mesh(stickGeo, stickMats[Math.floor(Math.random() * stickMats.length)]);
        stick.position.set(0, -0.42, 0.04);
        rArm.add(stick);
      }

      person.add(torso, head, lArm, rArm);
      person.position.set(x, y, z);
      person.rotation.y = faceYaw;
      parentGroup.add(person);

      members.push({
        group: person,
        lArm,
        rArm,
        baseY: y,
        phase: Math.random() * Math.PI * 2,
        speed: 1.8 + Math.random() * 1.2,
      });
    },
    triggerCheer(intensity = 1.0) {
      cheerTimer = Math.max(cheerTimer, 1.85 + intensity * 0.7);
      cheerIntensity = Math.min(1.5, Math.max(cheerIntensity, intensity));
    },
    update(dt, elapsed) {
      const cheering = cheerTimer > 0;
      if (cheering) {
        cheerTimer = Math.max(0, cheerTimer - dt);
        if (cheerTimer <= 0) cheerIntensity = 0;
      }
      const blend = cheering ? Math.min(1, cheerTimer / 0.45) : 0;

      for (let i = 0; i < members.length; i++) {
        const c = members[i];
        const idleBob = Math.sin(elapsed * c.speed + c.phase) * 0.032;
        if (blend > 0.01) {
          const jump = Math.abs(Math.sin(elapsed * 12.5 + c.phase)) * 0.34 * cheerIntensity * blend;
          const wave = Math.sin(elapsed * 16.0 + c.phase) * 0.32 * blend;
          c.group.position.y = c.baseY + idleBob + jump;
          c.lArm.rotation.z = THREE.MathUtils.lerp(0.08, -2.75 + wave, blend);
          c.rArm.rotation.z = THREE.MathUtils.lerp(-0.08, 2.75 - wave, blend);
        } else {
          c.group.position.y = c.baseY + idleBob;
          c.lArm.rotation.z = 0.08 + Math.sin(elapsed * c.speed + c.phase) * 0.05;
          c.rArm.rotation.z = -0.08 - Math.sin(elapsed * c.speed + c.phase) * 0.05;
        }
      }
    },
  };
}

/**
 * Helper to create a stylized cel-shaded tropical palm tree (used in CampusNightCourt & SunsetBeachCourt!)
 */
export function createAnimePalmTree(height = 8.5, trunkColor = 0x5c4033, leafColor = 0x166534) {
  const tree = new THREE.Group();
  const trunkMat = createCelMaterial({ color: trunkColor, bands: 2, rimStrength: 0.2 });
  const leafMat = createCelMaterial({ color: leafColor, bands: 2, rimStrength: 0.35, side: THREE.DoubleSide });

  const segs = 5;
  const segH = height / segs;
  let curX = 0;
  for (let i = 0; i < segs; i++) {
    const rBot = 0.24 - i * 0.028;
    const rTop = 0.21 - i * 0.028;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 8), trunkMat);
    const tilt = i * 0.06;
    curX += Math.sin(tilt) * segH * 0.35;
    seg.position.set(curX, segH * (i + 0.5), 0);
    seg.rotation.z = -tilt;
    addInvertedHullOutline(seg, { color: 0x090d16, thickness: 0.018, distanceScale: 0.001 });
    tree.add(seg);
  }

  const crown = new THREE.Group();
  crown.position.set(curX, height, 0);
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.7, 4), leafMat);
    frond.scale.set(1.0, 1.0, 0.24);
    frond.position.set(Math.cos(ang) * 1.2, -0.18, Math.sin(ang) * 1.2);
    frond.rotation.z = -Math.PI * 0.38;
    frond.rotation.y = -ang;
    crown.add(frond);
  }
  tree.add(crown);
  return { tree, crown };
}
