import * as THREE from 'three';
import { COURT, PHYSICS } from './constants.js';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';

function createVolleyballTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  const bands = [
    { color: '#0369a1', offset: 0 },
    { color: '#facc15', offset: 85 },
    { color: '#ffffff', offset: 170 },
    { color: '#0369a1', offset: 256 },
    { color: '#facc15', offset: 341 },
    { color: '#ffffff', offset: 426 },
  ];

  bands.forEach((b) => {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.moveTo(b.offset, 0);
    ctx.lineTo(b.offset + 86, 0);
    ctx.lineTo(b.offset + 146, 256);
    ctx.lineTo(b.offset + 60, 256);
    ctx.closePath();
    ctx.fill();
  });

  // Crisp anime ink panel seams on the volleyball
  ctx.strokeStyle = 'rgba(11, 15, 25, 0.72)';
  ctx.lineWidth = 5;
  for (let x = 0; x <= 512; x += 85.33) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 60, 256);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural Anime Floor Crack + Manga Impact Starburst Decal Texture!
function createFloorCrackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Bright warm anime starburst flash core
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 175);
  grad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 138, 0, 0.68)');
  grad.addColorStop(0.65, 'rgba(255, 59, 0, 0.22)');
  grad.addColorStop(1, 'rgba(255, 59, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 175, 0, Math.PI * 2);
  ctx.fill();

  // Sharp jagged black anime floor cracks radiating from impact center
  ctx.strokeStyle = 'rgba(10, 14, 24, 0.94)';
  ctx.lineCap = 'round';
  const crackCount = 11;
  for (let i = 0; i < crackCount; i++) {
    const baseAng = (i / crackCount) * Math.PI * 2 + (i % 2) * 0.14;
    const len = 135 + ((i * 47) % 95);
    ctx.lineWidth = i % 2 === 0 ? 7 : 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let px = cx;
    let py = cy;
    const segs = 4;
    for (let s = 1; s <= segs; s++) {
      const r = (len * s) / segs;
      const jitter = (s % 2 === 0 ? 1 : -1) * 0.16;
      px = cx + Math.cos(baseAng + jitter) * r;
      py = cy + Math.sin(baseAng + jitter) * r;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Fine white highlight edge along major cracks for comic pop
    if (i % 2 === 0) {
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy + 2);
      ctx.lineTo(cx + Math.cos(baseAng) * (len * 0.62), cy + Math.sin(baseAng) * (len * 0.62));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(10, 14, 24, 0.94)';
    }
  }

  // Impact crater core ring
  ctx.strokeStyle = 'rgba(10, 14, 24, 0.9)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BallPhysics {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    this.pos = new THREE.Vector3(0, PHYSICS.BALL_RADIUS + 0.02, 5.5);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.omega = new THREE.Vector3(0, 0, 0);
    this.active = false;
    this.heldBy = null;
    this.lastTouchTeam = null;
    this.lastTouchRole = null;
    this.shotType = 'normal'; // 'normal' | 'float' | 'spike' | 'tip'
    this.isFloat = false;
    this.floatPhase = 0;
    this.floatElapsed = 0;
    this.flightElapsed = 0; // Tracks elapsed flight time for late-breaking Topspin drop!
    this.floatVertBias = 0; // Random upward rise (+) or sudden post-net drop (-)
    this.floatTrait = 'sway'; // 'rise' | 'drop' | 'sway'
    this.floatLaunchZ = 0;
    this.netTouchedThisFlight = false;
    this.floorBounced = false;
    this.trailColor = new THREE.Color(0xffffff);
    this.trailStyle = 'pass'; // 'pass' | 'spin' | 'float' | 'perfect_fire'
    this.trailSpinHex = 0x38bdf8;
    this.trailPower = 1.0;
    this.trailAnimTime = 0;

    // 3D Cel-Shaded Anime Volleyball + Crisp Black Inverted-Hull Ink Outline!
    const geo = new THREE.SphereGeometry(PHYSICS.BALL_RADIUS, 28, 20);
    const mat = createCelMaterial({
      map: createVolleyballTexture(),
      bands: 3,
      shadowTint: 0x384375,
      highlightBoost: 1.18,
      rimStrength: 0.65,
      rimColor: 0xfff3c4,
      rimThreshold: 0.52,
      specStrength: 0.32,
      specThreshold: 0.90,
      emissive: 0x1e293b,
      emissiveIntensity: 0.14,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.copy(this.pos);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    addInvertedHullOutline(this.mesh, { color: 0x090d16, thickness: 0.012, distanceScale: 0.0022 });
    scene.add(this.mesh);

    // Outer Aura Halo around the ball (color shifts with spin/power!)
    const auraGeo = new THREE.SphereGeometry(PHYSICS.BALL_RADIUS * 1.32, 18, 14);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.auraMesh = new THREE.Mesh(auraGeo, auraMat);
    this.mesh.add(this.auraMesh);

    // Floor Shadow Disc
    const shGeo = new THREE.CircleGeometry(PHYSICS.BALL_RADIUS * 1.25, 24);
    const shMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(shGeo, shMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.012;
    scene.add(this.shadowMesh);

    // Pulsing 3D Landing Target Ring on court floor
    const ringGeo = new THREE.RingGeometry(0.28, 0.44, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.landingRing = new THREE.Mesh(ringGeo, ringMat);
    this.landingRing.rotation.x = -Math.PI / 2;
    this.landingRing.position.y = 0.016;
    this.landingRing.visible = false;
    scene.add(this.landingRing);

    const innerGeo = new THREE.CircleGeometry(0.12, 20);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    this.landingDot = new THREE.Mesh(innerGeo, innerMat);
    this.landingDot.rotation.x = -Math.PI / 2;
    this.landingDot.position.y = 0.018;
    this.landingDot.visible = false;
    scene.add(this.landingDot);

    // === 1. Multi-Layer Anime Dynamic Trail Renderer ===
    // - ribbonH / ribbonV: Core glowing trail (white airflow -> electric/gold spin -> blazing orange-red flame!)
    // - helixRibbon: 3D spiral vortex ribbon for cut-shots (side-spin / topspin) & fiery spikes!
    // - mangaInkA / mangaInkB: Pure jet-black NormalBlending comic speed-lines interwoven with Perfect Spike flames!
    this.trailCount = 44;
    this.trailHistory = [];
    this.ribbonH = this._createRibbonMesh(THREE.AdditiveBlending, 0.92);
    this.ribbonV = this._createRibbonMesh(THREE.AdditiveBlending, 0.92);
    this.helixRibbon = this._createRibbonMesh(THREE.AdditiveBlending, 0.95);
    this.mangaInkA = this._createRibbonMesh(THREE.NormalBlending, 0.94);
    this.mangaInkB = this._createRibbonMesh(THREE.NormalBlending, 0.94);
    scene.add(
      this.ribbonH.mesh,
      this.ribbonV.mesh,
      this.helixRibbon.mesh,
      this.mangaInkA.mesh,
      this.mangaInkB.mesh
    );

    // === 2. Glowing Predicted Trajectory Arc Beads (larger & brighter for receive readability!) ===
    this.arcBeadCount = 22;
    this.arcBeads = [];
    const beadGeo = new THREE.SphereGeometry(0.068, 10, 10);
    for (let i = 0; i < this.arcBeadCount; i++) {
      const beadMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.visible = false;
      scene.add(bead);
      this.arcBeads.push(bead);
    }

    // === 2b. Pre-Aim Serve Parabolic Arc Beads (visible before & during serve toss!) ===
    this.serveArcCount = 22;
    this.serveArcBeads = [];
    const sBeadGeo = new THREE.SphereGeometry(0.058, 8, 8);
    for (let i = 0; i < this.serveArcCount; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(sBeadGeo, sMat);
      m.visible = false;
      scene.add(m);
      this.serveArcBeads.push(m);
    }

    // === 3. Impact Shockwave Ring (expands cleanly whenever ball is hit!) ===
    const shockGeo = new THREE.RingGeometry(0.14, 0.24, 28);
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shockRing = new THREE.Mesh(shockGeo, shockMat);
    this.shockRing.visible = false;
    scene.add(this.shockRing);
    this.shockTimer = 0;

    // === 3b. Horizontal Floor-Slam Shockwave Rings + Anime Floor Crack Decal (釘地板衝擊波＋裂紋!) ===
    this.floorShockGroup = new THREE.Group();
    const fOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.floorShockOuter = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.42, 36), fOuterMat);
    this.floorShockOuter.rotation.x = -Math.PI / 2;
    this.floorShockOuter.position.y = 0.025;

    const fInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.floorShockInner = new THREE.Mesh(new THREE.RingGeometry(0.10, 0.22, 32), fInnerMat);
    this.floorShockInner.rotation.x = -Math.PI / 2;
    this.floorShockInner.position.y = 0.028;

    const crackMat = new THREE.MeshBasicMaterial({
      map: createFloorCrackTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.floorCrackMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.95), crackMat);
    this.floorCrackMesh.rotation.x = -Math.PI / 2;
    this.floorCrackMesh.position.y = 0.021;

    this.floorShockGroup.add(this.floorCrackMesh, this.floorShockOuter, this.floorShockInner);
    this.floorShockGroup.visible = false;
    scene.add(this.floorShockGroup);
    this.floorShockTimer = 0;
    this.floorCrackTimer = 0;
    this.floorSlamScale = 1.0;

    // === 4. 3D Floating Rectangular Strike-Point Frame (Top = Deep ⬆, Bottom = Steep Down ⬇!) ===
    this.strikePointHalo = new THREE.Group();
    const frameW = 0.54;
    const frameH = 0.64;
    const barThick = 0.026;
    const topBarMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const botBarMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sideBarMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameW + barThick, barThick, barThick), topBarMat);
    topBar.position.y = frameH / 2;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(frameW + barThick, barThick, barThick), botBarMat);
    botBar.position.y = -frameH / 2;
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(barThick, frameH, barThick), sideBarMat);
    leftBar.position.x = -frameW / 2;
    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(barThick, frameH, barThick), sideBarMat);
    rightBar.position.x = frameW / 2;
    const midBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameW * 0.85, barThick * 0.45, barThick * 0.45),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.strikePointHalo.add(topBar, botBar, leftBar, rightBar, midBar);
    this.strikePointHalo.visible = false;
    scene.add(this.strikePointHalo);

    this.predictedLanding = {
      valid: false,
      pos: new THREE.Vector3(),
      time: 0,
      inBounds: true,
    };

    this.onFloorHit = null;
    this.onFloorBounce = null;
    this.onNetHit = null;
  }

  _createRibbonMesh(blending = THREE.AdditiveBlending, opacity = 0.92) {
    const vertCount = this.trailCount * 2;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices = [];
    for (let i = 0; i < this.trailCount - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      blending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh, positions, colors };
  }

  triggerFloorSlamVFX(impactPos, impactSpeed = 14, isSpikeSlam = true) {
    this.floorShockGroup.position.set(impactPos.x, 0, impactPos.z);
    this.floorShockGroup.visible = true;
    this.floorSlamScale = THREE.MathUtils.clamp((impactSpeed - 6.0) / 11.0, 0.55, 1.75) * (isSpikeSlam ? 1.25 : 0.78);
    this.floorShockTimer = 0.52;
    this.floorCrackTimer = isSpikeSlam ? 1.45 : 0.75;
    this.floorCrackMesh.rotation.z = Math.random() * Math.PI * 2;
    this.floorCrackMesh.scale.setScalar(0.85 * this.floorSlamScale);
    this.floorShockOuter.material.color.setHex(isSpikeSlam ? 0xff5a00 : 0x38bdf8);
    this.floorShockOuter.scale.setScalar(0.8);
    this.floorShockInner.scale.setScalar(0.8);
    this.floorShockOuter.material.opacity = 0.98;
    this.floorShockInner.material.opacity = 1.0;
    this.floorCrackMesh.material.opacity = isSpikeSlam ? 0.96 : 0.55;
  }

  triggerImpactWave(colorHex = 0xfacc15, dir = null) {
    this.shockRing.position.copy(this.pos);
    this.shockRing.material.color.setHex(colorHex);
    this.shockRing.scale.setScalar(1);
    this.shockRing.material.opacity = 0.95;
    this.shockRing.visible = true;
    this.shockTimer = 0.32;
    if (dir && dir.lengthSq() > 0.01) {
      const target = this.pos.clone().add(dir);
      this.shockRing.lookAt(target);
    }
  }

  resetTo(x, y, z, heldBy = null) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.omega.set(0, 0, 0);
    this.active = heldBy === null;
    this.heldBy = heldBy;
    this.floorBounced = false;
    this.netTouchedThisFlight = false;
    this.isFloat = false;
    this.floatElapsed = 0;
    this.flightElapsed = 0;
    this.floatVertBias = 0;
    this.floatTrait = 'sway';
    this.shotType = 'normal';
    this.trailStyle = 'pass';
    this.trailColor.setHex(0xffffff);
    this.trailHistory = [];
    this.floorShockGroup.visible = false;
    this.floorShockTimer = 0;
    this.floorCrackTimer = 0;
    this.arcBeads.forEach((b) => (b.visible = false));
    this.serveArcBeads.forEach((b) => (b.visible = false));
    this.strikePointHalo.visible = false;
    this.syncVisuals();
  }

  // Render live 3D Pre-Aim TOSS Parabolic Arc showing exact flight path of the tossed ball itself!
  updateTossPreviewArc(visible, startPos = null, tossVel = null, colorHex = 0x38bdf8) {
    if (!visible || !startPos || !tossVel) {
      this.serveArcBeads.forEach((b) => (b.visible = false));
      return null;
    }
    // Solve flight time until tossed ball drops back to y = 0.25m:
    // y0 + vy*t + 0.5*g*t^2 = 0.25 -> 0.5*|g|*t^2 - vy*t - (y0 - 0.25) = 0
    const gAbs = Math.abs(PHYSICS.GRAVITY);
    const a = 0.5 * gAbs;
    const b = -tossVel.y;
    const c = -(startPos.y - 0.25);
    const disc = Math.max(0.01, b * b - 4 * a * c);
    const totalT = Math.max(0.35, (-b + Math.sqrt(disc)) / (2 * a));

    const apexT = Math.max(0.1, tossVel.y / gAbs);
    const apexPos = new THREE.Vector3(
      startPos.x + tossVel.x * apexT,
      startPos.y + tossVel.y * apexT + 0.5 * PHYSICS.GRAVITY * apexT * apexT,
      startPos.z + tossVel.z * apexT
    );
    const landPos = new THREE.Vector3(
      startPos.x + tossVel.x * totalT,
      0.03,
      startPos.z + tossVel.z * totalT
    );

    const pulseShift = (performance.now() * 0.0022) % 1;
    for (let i = 0; i < this.serveArcCount; i++) {
      const bead = this.serveArcBeads[i];
      const frac = (i + pulseShift) / this.serveArcCount;
      const t = frac * totalT;
      const x = startPos.x + tossVel.x * t;
      const y = startPos.y + tossVel.y * t + 0.5 * PHYSICS.GRAVITY * t * t;
      const z = startPos.z + tossVel.z * t;
      if (y < 0.1) {
        bead.visible = false;
        continue;
      }
      bead.visible = true;
      bead.position.set(x, y, z);
      bead.material.color.setHex(colorHex);
      bead.material.opacity = 0.9 * (1 - frac * 0.25);
      bead.scale.setScalar(0.85 + Math.sin(frac * Math.PI) * 0.5);
    }
    return { apexPos, landPos, totalT };
  }

  launch(vel, omega = null, colorHex = 0x38bdf8, shotType = 'normal', isPerfectPower = false) {
    this.heldBy = null;
    this.active = true;
    this.vel.copy(vel);
    this.shotType = shotType;
    this.isFloat = shotType === 'float';
    this.floatPhase = Math.random() * Math.PI * 2;
    this.floatElapsed = 0;
    this.flightElapsed = 0;
    this.floatLaunchZ = this.pos.z;
    if (this.isFloat) {
      // Randomize float vertical trajectory: 36% sudden Drop, 34% upward Rise/Lift, 30% pure Knuckle Sway!
      const roll = Math.random();
      if (roll < 0.36) {
        this.floatTrait = 'drop';
        this.floatVertBias = -(1.55 + Math.random() * 1.15);
      } else if (roll < 0.70) {
        this.floatTrait = 'rise';
        this.floatVertBias = 1.3 + Math.random() * 1.05;
      } else {
        this.floatTrait = 'sway';
        this.floatVertBias = (Math.random() - 0.5) * 0.55;
      }
    } else {
      this.floatTrait = 'sway';
      this.floatVertBias = 0;
    }
    if (omega) {
      this.omega.copy(omega);
    } else {
      this.omega.set(0, 0, 0);
    }
    this.netTouchedThisFlight = false;

    // Classify Dynamic Anime Trail Style from spin speed & strike power!
    const spinMag = this.omega.length();
    const launchSpd = this.vel.length();
    this.trailPower = THREE.MathUtils.clamp((launchSpd - 6.0) / 14.0, 0.35, 1.65);

    if (isPerfectPower || (shotType === 'spike' && launchSpd >= 19.8)) {
      // PERFECT POWER SPIKE: Blazing orange-red flame + interwoven black manga speed lines!
      this.trailStyle = 'perfect_fire';
      this.trailColor.setHex(0xff5200);
      this.trailSpinHex = 0xfacc15;
    } else if (shotType === 'float') {
      this.trailStyle = 'float';
      this.trailColor.setHex(0xc084fc);
      this.trailSpinHex = 0xe9d5ff;
    } else if (spinMag >= 7.5 || shotType === 'spike') {
      // SPIN / CUT SHOT: Electric Blue (side-spin) or Golden-Yellow (topspin/wrist cut) spiral airflow!
      this.trailStyle = 'spin';
      const isSideCut = Math.abs(this.omega.y) > Math.abs(this.omega.x) * 0.95;
      const spinCol = isSideCut ? 0x00d4ff : 0xfacc15;
      this.trailColor.setHex(spinCol);
      this.trailSpinHex = isSideCut ? 0x38bdf8 : 0xfef08a;
    } else {
      // ORDINARY PASS / SET / RECEIVE: Crisp white translucent airflow lines!
      this.trailStyle = 'pass';
      this.trailColor.setHex(0xf8fafc);
      this.trailSpinHex = 0xffffff;
    }

    this.auraMesh.material.color.copy(this.trailColor);
    this.triggerImpactWave(this.trailColor.getHex(), vel);
    this.updateLandingPrediction();
  }

  updateStrikePointIndicator(visible, pos = null) {
    if (!visible || !pos) {
      this.strikePointHalo.visible = false;
      return;
    }
    this.strikePointHalo.visible = true;
    this.strikePointHalo.position.copy(pos);
    this.strikePointHalo.rotation.set(0, Math.sin(performance.now() * 0.0025) * 0.12, 0);
    const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.08;
    this.strikePointHalo.scale.setScalar(pulse);
  }

  static computeArcVelocity(from, target, flightTime) {
    const t = Math.max(0.32, flightTime);
    const vx = (target.x - from.x) / t;
    const vz = (target.z - from.z) / t;
    const vy = (target.y - from.y - 0.5 * PHYSICS.GRAVITY * t * t) / t;
    return new THREE.Vector3(vx, vy, vz);
  }

  /**
   * Decoupled 2-Axis Spin Aerodynamics (X = Side-Spin / Y = Topspin):
   * - Side-Spin (omega.y): amplifies horizontal banana curve arc (`SIDESPIN_CURVE_MULT`)
   * - Topspin (omega.x, omega.z): ramps up steeply in the FINAL phase of flight (`lateDropMult`) for dramatic late drop!
   */
  static applySpinAerodynamics(vel, omega, flightElapsed, dt, tmpVec) {
    if (omega.lengthSq() <= 0.001) return;
    // 1. Side-Spin (lateral curve arc)
    if (Math.abs(omega.y) > 0.01) {
      tmpVec.set(0, omega.y, 0).cross(vel).multiplyScalar(PHYSICS.MAGNUS_COEFF * PHYSICS.SIDESPIN_CURVE_MULT);
      vel.addScaledVector(tmpVec, dt);
    }
    // 2. Topspin (progressive late-breaking downward drop!)
    if (omega.x * omega.x + omega.z * omega.z > 0.0001) {
      const lateDropMult = 0.66 + THREE.MathUtils.clamp(flightElapsed / 0.46, 0, 1.55) * 0.92;
      tmpVec
        .set(omega.x, 0, omega.z)
        .cross(vel)
        .multiplyScalar(PHYSICS.MAGNUS_COEFF * PHYSICS.TOPSPIN_DROP_MULT * lateDropMult);
      vel.addScaledVector(tmpVec, dt);
    }
  }

  /**
   * Realistic multi-zone Volleyball Block Deflection Physics:
   * - 'head'         : Ball smacks blocker's head -> pops HIGH upward, 50/50 into own court or attacker's court
   * - 'fingertip'    : Ball grazes upper fingertips -> deflects UP & BACKWARD behind blocker, distance scaled by speed
   * - 'outside_hand' : Ball hits outer hand edge -> high chance to wipe strongly OUTWARD sideways (Block-Out!)
   * - 'wild_scatter' : Random probability to ricochet 360° around the court scaled by incoming ball speed
   * - 'stuff'        : Solid center-palm hit -> heavy downward stuff block straight back onto attacker's court
   */
  static computeBlockDeflection(ballPos, blockCenter, incomingVel, blockerSide = 'opp') {
    const signedDx = ballPos.x - blockCenter.x;
    const signedDy = ballPos.y - blockCenter.y;
    const absDx = Math.abs(signedDx);
    const behindDirZ = blockerSide === 'opp' ? -1 : 1; // Behind blocker (into blocker's own backcourt)
    const frontDirZ = -behindDirZ;                     // Rebound back onto attacker's court

    const speed = incomingVel.length();
    const speedRatio = THREE.MathUtils.clamp((speed - 8.5) / 11.0, 0.35, 1.6);

    // 1. HEAD HIT (打到頭: pops high upward, randomly into own court or opponent court!)
    if ((signedDy < -0.24 && absDx < 0.38) || (signedDy < -0.14 && Math.random() < 0.08)) {
      const goBehind = Math.random() < 0.5;
      const vx = signedDx * 2.8 + (Math.random() - 0.5) * 3.4;
      const vy = 5.6 + speedRatio * 2.3 + Math.random() * 1.2;
      const vz = (goBehind ? behindDirZ : frontDirZ) * (1.8 + speedRatio * 2.2 + Math.random() * 1.5);
      return {
        kind: 'head',
        vel: new THREE.Vector3(vx, vy, vz),
        omega: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0),
        colorHex: 0xfb923c,
        audioQuality: 'weak',
        role: 'block_touch',
        callout: goBehind ? '打中頭彈向後場！💥' : '打中頭彈高！💥',
        status: '扣球打中攔網者頭部彈高！！',
        isCleanStuff: false,
      };
    }

    // 2. FINGERTIP TOUCH (打到手指頭: deflects UP & BACKWARD behind blocker, distance scaled by speed!)
    if (signedDy > 0.22 || (signedDy > 0.08 && Math.random() < 0.18)) {
      const vx = signedDx * 2.6 + (Math.random() - 0.5) * (2.2 + speedRatio * 2.0);
      const vy = 4.6 + speedRatio * 2.8 + Math.random() * 1.2;
      const vz = behindDirZ * (3.5 + speedRatio * 5.2 + Math.random() * 1.6);
      return {
        kind: 'fingertip',
        vel: new THREE.Vector3(vx, vy, vz),
        omega: new THREE.Vector3(behindDirZ * -10, (Math.random() - 0.5) * 8, 0),
        colorHex: 0x38bdf8,
        audioQuality: 'good',
        role: 'block_touch',
        callout: '打到手指後彈！✋',
        status: '擦到手指往後上方彈飛！',
        isCleanStuff: false,
      };
    }

    // 3. OUTSIDE HAND WIPE (打到外側手: high probability to deflect strongly OUTWARD sideways!)
    if (absDx > 0.36) {
      const wipeOutward = Math.random() < 0.68;
      const outSign = signedDx >= 0 ? 1 : -1;
      const vx = wipeOutward
        ? outSign * (4.6 + speedRatio * 5.2 + Math.random() * 1.8)
        : outSign * (1.8 + Math.random() * 2.4);
      const vy = 2.8 + speedRatio * 2.0 + Math.random() * 1.6;
      const vz = (Math.random() < 0.55 ? behindDirZ : frontDirZ) * (1.8 + speedRatio * 2.8);
      return {
        kind: 'outside_hand',
        vel: new THREE.Vector3(vx, vy, vz),
        omega: new THREE.Vector3(0, outSign * 14, 0),
        colorHex: 0xc084fc,
        audioQuality: 'good',
        role: 'block_out',
        callout: wipeOutward ? '打到外側手外彈！↗' : '外側擦手變線！',
        status: wipeOutward ? '打中外側手往界外彈飛！' : '打中外側手斜向彈開！',
        isCleanStuff: false,
      };
    }

    // 4. RANDOM 360° WILD SCATTER (隨機機率飛向四周!)
    if (Math.random() < 0.24) {
      const ang = Math.random() * Math.PI * 2;
      const horizMag = 3.2 + speedRatio * 4.4 + Math.random() * 1.8;
      const vx = Math.cos(ang) * horizMag;
      const vz = Math.sin(ang) * horizMag;
      const vy = 3.4 + speedRatio * 2.4 + Math.random() * 2.0;
      return {
        kind: 'wild_scatter',
        vel: new THREE.Vector3(vx, vy, vz),
        omega: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 0),
        colorHex: 0x34d399,
        audioQuality: 'good',
        role: 'block_touch',
        callout: '攔網彈飛四周！✨',
        status: '攔網不規則彈飛！快追球！',
        isCleanStuff: false,
      };
    }

    // 5. CLEAN CENTER-PALM STUFF BLOCK (正中雙手硬封殺!)
    const vx = signedDx * 3.8 + (Math.random() - 0.5) * 2.0;
    const vy = blockerSide === 'opp' ? 1.6 + Math.random() * 1.8 : -1.2 + Math.random() * 1.2;
    const vz = frontDirZ * Math.max(5.5, Math.abs(incomingVel.z) * 0.52 + speedRatio * 1.2);
    return {
      kind: 'stuff',
      vel: new THREE.Vector3(vx, vy, vz),
      omega: new THREE.Vector3(0, 0, 0),
      colorHex: blockerSide === 'player' ? 0xfacc15 : 0xf43f5e,
      audioQuality: 'perfect',
      role: 'block',
      callout: blockerSide === 'player' ? '精準雙手封殺！！🔥' : '攔下！！',
      status: blockerSide === 'player' ? '精彩雙手攔網封殺！！' : '對手舉球員封網！快救球！',
      isCleanStuff: true,
    };
  }

  step(dt) {
    this.trailAnimTime += dt;

    // Animate impact shockwave ring & horizontal floor-slam shockwave/crack even when ball is paused!
    if (this.shockTimer > 0) {
      this.shockTimer = Math.max(0, this.shockTimer - dt);
      const p = 1 - this.shockTimer / 0.32;
      this.shockRing.scale.setScalar(1 + p * 4.2);
      this.shockRing.material.opacity = (1 - p) * 0.9;
      if (this.shockTimer <= 0) this.shockRing.visible = false;
    }
    if (this.floorShockTimer > 0) {
      this.floorShockTimer = Math.max(0, this.floorShockTimer - dt);
      const p = 1 - this.floorShockTimer / 0.52;
      const easeOut = 1 - Math.pow(1 - p, 3);
      this.floorShockOuter.scale.setScalar((0.8 + easeOut * 5.8) * this.floorSlamScale);
      this.floorShockInner.scale.setScalar((0.7 + easeOut * 4.2) * this.floorSlamScale);
      this.floorShockOuter.material.opacity = (1 - p) * 0.96;
      this.floorShockInner.material.opacity = Math.max(0, (1 - p * 1.35)) * 1.0;
    }
    if (this.floorCrackTimer > 0) {
      this.floorCrackTimer = Math.max(0, this.floorCrackTimer - dt);
      const fadeStart = 0.55;
      const frac = this.floorCrackTimer < fadeStart ? this.floorCrackTimer / fadeStart : 1.0;
      this.floorCrackMesh.material.opacity = frac * 0.94;
      if (this.floorCrackTimer <= 0 && this.floorShockTimer <= 0) {
        this.floorShockGroup.visible = false;
      }
    }

    if (!this.active || this.heldBy) {
      this.syncVisuals();
      return;
    }

    const subDt = dt / PHYSICS.SUBSTEPS;
    const magnus = new THREE.Vector3();

    for (let i = 0; i < PHYSICS.SUBSTEPS; i++) {
      const prevZ = this.pos.z;
      this.flightElapsed += subDt;

      this.vel.y += PHYSICS.GRAVITY * subDt;

      const speed = this.vel.length();
      if (speed > 0.01) {
        const drag = Math.min(0.4, PHYSICS.AIR_DRAG * speed * subDt);
        this.vel.multiplyScalar(1 - drag);
      }

      if (this.omega.lengthSq() > 0.001) {
        BallPhysics.applySpinAerodynamics(this.vel, this.omega, this.flightElapsed, subDt, magnus);
        this.omega.multiplyScalar(Math.pow(PHYSICS.SPIN_DECAY, subDt * 60));
      }

      // Speed-Scaled Knuckleball Flutter + Random Rise/Drop Trajectory for Float balls (60–80 km/h 越快飄越大力 + 隨機上升/下墜!)
      if (this.isFloat && !this.floorBounced && speed > 4.5) {
        this.floatElapsed += subDt;
        const speedScale = THREE.MathUtils.clamp((speed - 7.5) / 5.2, 0.65, 1.55);
        this.floatPhase += subDt * (12.2 + speedScale * 4.0);
        const baseAmp = PHYSICS.FLOAT_FLUTTER_ACCEL * speedScale;
        const swayBoost = this.floatTrait === 'sway' ? 1.2 : 1.0;

        const flutterX =
          (Math.sin(this.floatPhase) + 0.45 * Math.sin(this.floatPhase * 2.13 + 1.15)) *
          baseAmp *
          swayBoost;
        const flutterYOsc = Math.cos(this.floatPhase * 1.48) * (baseAmp * 0.68);

        // Smoothly ramp in random vertical rise or drop after launch;
        // For 'drop' floats, hold back before net so it clears the tape cleanly then drops sharply on the other side!
        let biasEnv = THREE.MathUtils.clamp((this.floatElapsed - 0.2) / 0.24, 0, 1);
        if (this.floatVertBias < 0 && Math.sign(this.pos.z) === Math.sign(this.floatLaunchZ)) {
          biasEnv *= 0.18;
        }
        const verticalBias = this.floatVertBias * biasEnv * (0.72 + speedScale * 0.45);

        this.vel.x += flutterX * subDt;
        this.vel.y += (flutterYOsc + verticalBias) * subDt;
      }

      this.pos.addScaledVector(this.vel, subDt);

      // Net collision check
      const r = PHYSICS.BALL_RADIUS;
      const crossedNet =
        (prevZ > r && this.pos.z <= r) ||
        (prevZ < -r && this.pos.z >= -r) ||
        Math.abs(this.pos.z) < r;
      if (crossedNet && Math.abs(this.pos.x) <= COURT.HALF_WIDTH + 0.35) {
        if (this.pos.y <= COURT.NET_HEIGHT + r && this.pos.y >= COURT.NET_BOTTOM - r) {
          const distFromTop = COURT.NET_HEIGHT + r - this.pos.y;
          if (distFromTop < 0.16 && Math.abs(this.vel.z) > 1.8) {
            this.vel.z *= 0.65;
            this.vel.y = Math.max(this.vel.y + 2.0, 2.0);
            this.omega.multiplyScalar(0.5);
            this.pos.y = COURT.NET_HEIGHT + r + 0.02;
          } else {
            this.pos.z = prevZ >= 0 ? r + 0.02 : -(r + 0.02);
            this.vel.z = -this.vel.z * PHYSICS.NET_RESTITUTION;
            this.vel.x *= 0.6;
            this.vel.y *= 0.45;
            this.omega.multiplyScalar(0.3);
          }
          if (!this.netTouchedThisFlight) {
            this.netTouchedThisFlight = true;
            this.audio.playNetHit();
            if (this.onNetHit) this.onNetHit(this.pos.clone());
          }
        }
      }

      if (this.pos.y > COURT.CEILING_Y - r) {
        this.pos.y = COURT.CEILING_Y - r;
        this.vel.y = -Math.abs(this.vel.y) * 0.55;
      }
      if (Math.abs(this.pos.x) > 15.5) {
        this.pos.x = Math.sign(this.pos.x) * 15.5;
        this.vel.x *= -0.55;
      }
      if (Math.abs(this.pos.z) > 21.5) {
        this.pos.z = Math.sign(this.pos.z) * 21.5;
        this.vel.z *= -0.55;
      }

      const floorMinY = 0.018 + r;
      if (this.pos.y <= floorMinY) {
        this.pos.y = floorMinY;
        const impactPos = this.pos.clone();
        const preSpeed = this.vel.length();
        const preVy = Math.abs(this.vel.y);
        const wasFirstBounce = !this.floorBounced;
        const isSpikeSlam =
          wasFirstBounce &&
          (this.shotType === 'spike' ||
            this.lastTouchRole === 'spike' ||
            this.lastTouchRole === 'block' ||
            preSpeed >= 12.5);

        if (isSpikeSlam) {
          // Exaggerated Haikyuu-style explosive hardwood spike bounce!
          // Close-range / steep bounces (near net or inside 3m line) launch EVEN HIGHER into the gym rafters!
          const slamScale = THREE.MathUtils.clamp((preSpeed - 9.0) / 10.5, 0.25, 1.5);
          const netProximity = THREE.MathUtils.clamp(1 - Math.abs(impactPos.z) / 6.5, 0, 1);
          const steepness = THREE.MathUtils.clamp(preVy / Math.max(1.0, preSpeed), 0, 1);
          const closeHighBoost = 1.0 + netProximity * 0.48 + steepness * 0.28;

          const baseBounceVy = Math.max(preVy * (1.06 + slamScale * 0.24), 5.8 + slamScale * 4.8);
          this.vel.y = Math.min(14.2, baseBounceVy * closeHighBoost);
          const carryBoost = 1.08 + slamScale * 0.16;
          this.vel.x *= carryBoost;
          this.vel.z *= carryBoost;
          this.omega.multiplyScalar(0.8);
          this.triggerImpactWave(this.trailColor.getHex(), new THREE.Vector3(0, 1, 0));
          this.triggerFloorSlamVFX(impactPos, preSpeed, true);
        } else {
          // Lively rebound on normal balls & subsequent bounces
          const speedRest = THREE.MathUtils.clamp(PHYSICS.FLOOR_RESTITUTION + preSpeed * 0.012, 0.72, 0.94);
          this.vel.y = preVy * speedRest;
          this.vel.x *= 0.90;
          this.vel.z *= 0.90;
          this.omega.multiplyScalar(0.7);
          if (wasFirstBounce && preSpeed > 5.5) {
            this.triggerFloorSlamVFX(impactPos, preSpeed, false);
          }
        }

        if (preVy > 0.65 || preSpeed > 2.4) {
          this.audio.playBounce(preSpeed, isSpikeSlam);
          if (this.onFloorBounce) {
            this.onFloorBounce(impactPos, preSpeed, isSpikeSlam, wasFirstBounce);
          }
        }
        if (wasFirstBounce) {
          this.floorBounced = true;
          if (this.onFloorHit) this.onFloorHit(impactPos, preSpeed, isSpikeSlam);
        }
      }
    }

    // Rotate 3D ball visually
    const spinAxis = this.omega.clone();
    const spinSpeed = spinAxis.length();
    if (spinSpeed > 0.05) {
      spinAxis.normalize();
      this.mesh.rotateOnWorldAxis(spinAxis, spinSpeed * dt);
    } else if (this.vel.lengthSq() > 0.2) {
      this.mesh.rotation.x += this.vel.z * dt * 0.6;
      this.mesh.rotation.z -= this.vel.x * dt * 0.6;
    }

    // Record trail point
    this.trailHistory.unshift(this.pos.clone());
    if (this.trailHistory.length > this.trailCount) {
      this.trailHistory.pop();
    }

    this.updateLandingPrediction();
    this.syncVisuals();
  }

  updateLandingPrediction() {
    if (!this.active || this.heldBy || this.floorBounced) {
      this.predictedLanding.valid = false;
      this.landingRing.visible = false;
      this.landingDot.visible = false;
      this.arcBeads.forEach((b) => (b.visible = false));
      return;
    }

    const p = this.pos.clone();
    const v = this.vel.clone();
    const w = this.omega.clone();
    const mag = new THREE.Vector3();
    const stepDt = 0.035;
    let t = 0;
    const maxT = 4.2;
    const samplePoints = [];

    while (t < maxT && p.y > PHYSICS.BALL_RADIUS) {
      v.y += PHYSICS.GRAVITY * stepDt;
      const spd = v.length();
      if (spd > 0.01) {
        v.multiplyScalar(1 - Math.min(0.4, PHYSICS.AIR_DRAG * spd * stepDt));
      }
      if (w.lengthSq() > 0.001) {
        BallPhysics.applySpinAerodynamics(v, w, this.flightElapsed + t, stepDt, mag);
        w.multiplyScalar(Math.pow(PHYSICS.SPIN_DECAY, stepDt * 60));
      }
      p.addScaledVector(v, stepDt);
      t += stepDt;
      samplePoints.push(p.clone());
    }

    this.predictedLanding.valid = true;
    this.predictedLanding.pos.set(p.x, 0, p.z);
    this.predictedLanding.time = t;
    this.predictedLanding.inBounds =
      Math.abs(p.x) <= COURT.HALF_WIDTH + PHYSICS.BALL_RADIUS &&
      Math.abs(p.z) <= COURT.HALF_LENGTH + PHYSICS.BALL_RADIUS;

    let ringHex = 0x38bdf8;
    if (!this.predictedLanding.inBounds) {
      ringHex = 0xf59e0b;
    } else if (p.z < 0) {
      ringHex = 0xf43f5e;
    } else {
      ringHex = 0x38bdf8;
    }

    this.landingRing.visible = true;
    this.landingDot.visible = true;
    this.landingRing.position.set(p.x, 0.018, p.z);
    this.landingDot.position.set(p.x, 0.02, p.z);
    this.landingRing.material.color.setHex(ringHex);
    const pulse = 1 + Math.sin(performance.now() * 0.011) * 0.1;
    this.landingRing.scale.setScalar(pulse);

    // Distribute 3D trajectory preview beads along the predicted curved arc!
    const total = samplePoints.length;
    for (let i = 0; i < this.arcBeadCount; i++) {
      const bead = this.arcBeads[i];
      if (total < 3) {
        bead.visible = false;
        continue;
      }
      const frac = (i + 1) / (this.arcBeadCount + 1);
      const idx = Math.min(total - 1, Math.floor(frac * total));
      const pt = samplePoints[idx];
      bead.position.copy(pt);
      bead.visible = true;
      bead.material.color.copy(this.trailColor);
      const fade = 1 - frac * 0.42;
      bead.material.opacity = 0.88 * fade;
      bead.scale.setScalar(0.82 + (1 - frac) * 0.65);
    }
  }

  predictArrivalAtHeight(targetY, requireDescending = true) {
    if (!this.active || this.heldBy || this.floorBounced) return null;
    const p = this.pos.clone();
    const v = this.vel.clone();
    const w = this.omega.clone();
    const mag = new THREE.Vector3();
    const stepDt = 0.022;

    for (let t = 0; t < 3.0; t += stepDt) {
      const prevY = p.y;
      v.y += PHYSICS.GRAVITY * stepDt;
      const spd = v.length();
      if (spd > 0.01) {
        v.multiplyScalar(1 - Math.min(0.4, PHYSICS.AIR_DRAG * spd * stepDt));
      }
      if (w.lengthSq() > 0.001) {
        BallPhysics.applySpinAerodynamics(v, w, this.flightElapsed + t, stepDt, mag);
      }
      p.addScaledVector(v, stepDt);

      const descendingOk = !requireDescending || v.y <= 0.45;
      if (descendingOk && ((prevY >= targetY && p.y <= targetY) || Math.abs(p.y - targetY) < 0.15)) {
        return { pos: p.clone(), time: t + stepDt, vel: v.clone() };
      }
      if (p.y <= PHYSICS.BALL_RADIUS) {
        return { pos: p.clone(), time: t + stepDt, vel: v.clone() };
      }
    }
    return null;
  }

  _updateRibbon(ribbon, widthAxis) {
    const hist = this.trailHistory;
    const spd = this.vel.length();
    const show = this.active && hist.length > 2 && spd > 2.0;
    ribbon.mesh.visible = show;
    if (!show) return;

    const posAttr = ribbon.mesh.geometry.attributes.position;
    const colAttr = ribbon.mesh.geometry.attributes.color;
    const pArr = ribbon.positions;
    const cArr = ribbon.colors;

    const spinMag = this.omega.length();
    const style = this.trailStyle;
    const powerScale = THREE.MathUtils.clamp(spd / 12.0 + spinMag * 0.014, 0.75, 1.95);

    // Width & Opacity strictly reflect shot style, strike power, and spin speed!
    let maxHalfW = 0.072 * Math.min(1.2, powerScale);
    if (style === 'perfect_fire') {
      maxHalfW = 0.23 * Math.min(1.45, powerScale);
      ribbon.mesh.material.opacity = 0.96;
    } else if (style === 'spin') {
      maxHalfW = 0.145 * Math.min(1.45, powerScale);
      ribbon.mesh.material.opacity = 0.90;
    } else if (style === 'float') {
      maxHalfW = 0.115 * Math.min(1.25, powerScale);
      ribbon.mesh.material.opacity = 0.80;
    } else {
      // Ordinary pass: sleek white translucent airflow!
      ribbon.mesh.material.opacity = 0.56;
    }

    const r = this.trailColor.r;
    const g = this.trailColor.g;
    const b = this.trailColor.b;

    for (let i = 0; i < this.trailCount; i++) {
      const pt = hist[i] || hist[hist.length - 1];
      const frac = 1 - i / (this.trailCount - 1);
      // Fiery jagged flame flicker on Perfect Power Spikes!
      const flameFlutter =
        style === 'perfect_fire'
          ? 1.0 + Math.sin(i * 0.9 - this.trailAnimTime * 38.0) * 0.24
          : 1.0;
      const halfW = maxHalfW * Math.pow(frac, 1.05) * flameFlutter;

      const vIdx = i * 6;
      pArr[vIdx] = pt.x - widthAxis.x * halfW;
      pArr[vIdx + 1] = pt.y - widthAxis.y * halfW;
      pArr[vIdx + 2] = pt.z - widthAxis.z * halfW;

      pArr[vIdx + 3] = pt.x + widthAxis.x * halfW;
      pArr[vIdx + 4] = pt.y + widthAxis.y * halfW;
      pArr[vIdx + 5] = pt.z + widthAxis.z * halfW;

      let cr, cg, cb;
      if (style === 'perfect_fire') {
        // Hot yellow-white core near ball -> blazing orange-red flame tail!
        const inten = Math.pow(frac, 0.9);
        cr = Math.min(1, inten * 1.25);
        cg = Math.min(1, Math.pow(frac, 1.75) * 0.92 + Math.pow(frac, 4.0) * 0.35);
        cb = Math.min(1, Math.pow(frac, 4.2) * 0.72);
      } else if (style === 'pass') {
        // Pure crisp translucent white airflow
        const inten = Math.pow(frac, 1.25) * 0.92;
        cr = inten;
        cg = inten;
        cb = inten;
      } else {
        const inten = Math.pow(frac, 1.05);
        const whiteMix = Math.pow(frac, 3.0) * 0.45;
        cr = Math.min(1, r * inten + whiteMix);
        cg = Math.min(1, g * inten + whiteMix);
        cb = Math.min(1, b * inten + whiteMix);
      }
      cArr[vIdx] = cr;
      cArr[vIdx + 1] = cg;
      cArr[vIdx + 2] = cb;
      cArr[vIdx + 3] = cr;
      cArr[vIdx + 4] = cg;
      cArr[vIdx + 5] = cb;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  // 3D Spiral Airflow Vortex Ribbon for Spin/Cut shots (electric blue / gold) & fiery spikes!
  _updateHelixRibbon(right, up) {
    const hist = this.trailHistory;
    const style = this.trailStyle;
    const show =
      this.active &&
      hist.length > 3 &&
      this.vel.length() > 3.5 &&
      (style === 'spin' || style === 'perfect_fire' || style === 'float');
    this.helixRibbon.mesh.visible = show;
    if (!show) return;

    const posAttr = this.helixRibbon.mesh.geometry.attributes.position;
    const colAttr = this.helixRibbon.mesh.geometry.attributes.color;
    const pArr = this.helixRibbon.positions;
    const cArr = this.helixRibbon.colors;

    const col = new THREE.Color(this.trailSpinHex);
    const spinMag = Math.max(8, this.omega.length());
    const spiralFreq = style === 'float' ? 0.42 : THREE.MathUtils.clamp(0.45 + spinMag * 0.022, 0.55, 1.25);
    const maxRadius = style === 'perfect_fire' ? 0.24 : style === 'spin' ? 0.19 : 0.13;
    const maxW = style === 'perfect_fire' ? 0.068 : 0.048;

    for (let i = 0; i < this.trailCount; i++) {
      const pt = hist[i] || hist[hist.length - 1];
      const frac = 1 - i / (this.trailCount - 1);
      const ang = i * spiralFreq - this.trailAnimTime * 22.0;
      const rad = maxRadius * Math.pow(frac, 0.72);
      const cx = pt.x + (right.x * Math.cos(ang) + up.x * Math.sin(ang)) * rad;
      const cy = pt.y + (right.y * Math.cos(ang) + up.y * Math.sin(ang)) * rad;
      const cz = pt.z + (right.z * Math.cos(ang) + up.z * Math.sin(ang)) * rad;

      // Tangent radial width axis
      const tx = -right.x * Math.sin(ang) + up.x * Math.cos(ang);
      const ty = -right.y * Math.sin(ang) + up.y * Math.cos(ang);
      const tz = -right.z * Math.sin(ang) + up.z * Math.cos(ang);
      const halfW = maxW * Math.pow(frac, 0.9);

      const vIdx = i * 6;
      pArr[vIdx] = cx - tx * halfW;
      pArr[vIdx + 1] = cy - ty * halfW;
      pArr[vIdx + 2] = cz - tz * halfW;
      pArr[vIdx + 3] = cx + tx * halfW;
      pArr[vIdx + 4] = cy + ty * halfW;
      pArr[vIdx + 5] = cz + tz * halfW;

      const inten = Math.pow(frac, 1.0);
      cArr[vIdx] = col.r * inten;
      cArr[vIdx + 1] = col.g * inten;
      cArr[vIdx + 2] = col.b * inten;
      cArr[vIdx + 3] = col.r * inten;
      cArr[vIdx + 4] = col.g * inten;
      cArr[vIdx + 5] = col.b * inten;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  // Jet-Black Manga Ink Speed-Line Ribbons interwoven with the Fiery Perfect Spike trail!
  _updateMangaInkRibbon(ribbon, right, up, phaseOffset) {
    const hist = this.trailHistory;
    const show =
      this.active &&
      hist.length > 3 &&
      this.vel.length() > 5.0 &&
      this.trailStyle === 'perfect_fire';
    ribbon.mesh.visible = show;
    if (!show) return;

    const posAttr = ribbon.mesh.geometry.attributes.position;
    const colAttr = ribbon.mesh.geometry.attributes.color;
    const pArr = ribbon.positions;
    const cArr = ribbon.colors;

    for (let i = 0; i < this.trailCount; i++) {
      const pt = hist[i] || hist[hist.length - 1];
      const frac = 1 - i / (this.trailCount - 1);
      const ang = i * 0.52 + phaseOffset - this.trailAnimTime * 26.0;
      const rad = (0.14 + Math.sin(i * 1.4 + phaseOffset) * 0.05) * Math.pow(frac, 0.65);

      const cx = pt.x + (right.x * Math.cos(ang) + up.x * Math.sin(ang)) * rad;
      const cy = pt.y + (right.y * Math.cos(ang) + up.y * Math.sin(ang)) * rad;
      const cz = pt.z + (right.z * Math.cos(ang) + up.z * Math.sin(ang)) * rad;

      // Sharp jagged comic ink width
      const halfW = 0.052 * Math.pow(frac, 0.85) * (0.7 + 0.45 * Math.abs(Math.sin(i * 1.9 + phaseOffset)));
      const vIdx = i * 6;
      pArr[vIdx] = cx - up.x * halfW;
      pArr[vIdx + 1] = cy - up.y * halfW;
      pArr[vIdx + 2] = cz - up.z * halfW;
      pArr[vIdx + 3] = cx + up.x * halfW;
      pArr[vIdx + 4] = cy + up.y * halfW;
      pArr[vIdx + 5] = cz + up.z * halfW;

      // Deep jet-black comic ink color!
      cArr[vIdx] = 0.04;
      cArr[vIdx + 1] = 0.05;
      cArr[vIdx + 2] = 0.09;
      cArr[vIdx + 3] = 0.04;
      cArr[vIdx + 4] = 0.05;
      cArr[vIdx + 5] = 0.09;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  syncVisuals() {
    const floorMinY = 0.018 + PHYSICS.BALL_RADIUS;
    if (this.pos.y < floorMinY) {
      this.pos.y = floorMinY;
    }
    this.mesh.position.copy(this.pos);
    this.shadowMesh.position.set(this.pos.x, 0.012, this.pos.z);
    const heightScale = THREE.MathUtils.clamp(1.2 - this.pos.y * 0.09, 0.4, 1.2);
    this.shadowMesh.scale.setScalar(heightScale);
    this.shadowMesh.material.opacity = THREE.MathUtils.clamp(0.46 - this.pos.y * 0.05, 0.1, 0.46);

    // Aura intensity pulses with spin/speed (blazes hotter on Perfect Power Spikes!)
    const spinMag = this.omega.length();
    this.auraMesh.visible = this.active && !this.heldBy;
    const baseAura = this.trailStyle === 'perfect_fire' ? 0.42 : this.trailStyle === 'pass' ? 0.12 : 0.22;
    this.auraMesh.material.opacity = THREE.MathUtils.clamp(baseAura + spinMag * 0.012, 0.12, 0.56);

    // Crossed volumetric ribbons + 3D Spin Helix + Interwoven Black Manga Ink Speed Lines!
    const dir = this.vel.lengthSq() > 0.05 ? this.vel.clone().normalize() : new THREE.Vector3(0, 0, -1);
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 0.001) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();

    this._updateRibbon(this.ribbonH, right);
    this._updateRibbon(this.ribbonV, up);
    this._updateHelixRibbon(right, up);
    this._updateMangaInkRibbon(this.mangaInkA, right, up, 0.0);
    this._updateMangaInkRibbon(this.mangaInkB, right, up, Math.PI);
  }
}
