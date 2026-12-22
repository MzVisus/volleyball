import * as THREE from 'three';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';

export class FirstPersonRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    camera.add(this.root);

    const skinMat = createCelMaterial({
      color: 0xf7c9a2,
      bands: 3,
      shadowTint: 0x6b4d68,
      rimStrength: 0.42,
      specStrength: 0.05,
    });
    const sleeveMat = createCelMaterial({
      color: 0x0ea5e9,
      bands: 3,
      shadowTint: 0x26386b,
      rimStrength: 0.4,
    });
    const wristBandMat = createCelMaterial({
      color: 0xffffff,
      bands: 2,
      shadowTint: 0x47557a,
      rimStrength: 0.25,
    });
    const fpOutline = { color: 0x090d16, thickness: 0.0085, distanceScale: 0 };

    const createArm = (side, withOutline = true, customMat = null) => {
      const group = new THREE.Group();
      const mSkin = customMat || skinMat;
      const mSleeve = customMat || sleeveMat;
      const mBand = customMat || wristBandMat;
      // Forearm
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.42, 12), mSkin);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0, 0, -0.18);
      if (withOutline) addInvertedHullOutline(arm, fpOutline);
      group.add(arm);

      // Jersey sleeve edge
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.14, 12), mSleeve);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, 0, 0.05);
      if (withOutline) addInvertedHullOutline(sleeve, fpOutline);
      group.add(sleeve);

      // Wrist tape
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.045, 12), mBand);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0, -0.35);
      if (withOutline) addInvertedHullOutline(band, fpOutline);
      group.add(band);

      // Palm / Hand
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.032, 0.13), mSkin);
      palm.position.set(0, 0, -0.45);
      if (withOutline) addInvertedHullOutline(palm, fpOutline);
      group.add(palm);

      group.position.set(side * 0.28, -0.34, -0.18);
      return group;
    };

    this.leftArm = createArm(-1);
    this.rightArm = createArm(1);
    this.root.add(this.leftArm, this.rightArm);

    // === 1. Semi-Transparent Arm Afterimage Pool (Spike & Dive Motion Ghosts!) ===
    this.afterimages = [];
    this._afterimageSpawnTimer = 0;
    for (let i = 0; i < 6; i++) {
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ghostArm = createArm(1, false, ghostMat);
      ghostArm.visible = false;
      this.root.add(ghostArm);
      this.afterimages.push({ group: ghostArm, mat: ghostMat, life: 0, maxLife: 0.19 });
    }

    // === 2. Anime White Wind-Pressure Slash Arc (白色風壓弧線 — Spike & Dive!) ===
    this.slashGroup = new THREE.Group();
    this.slashMainMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.slashSubMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.slashMainMesh = new THREE.Mesh(this._createCrescentGeo(0.58, 0.13, Math.PI * 0.78), this.slashMainMat);
    this.slashSubMesh = new THREE.Mesh(this._createCrescentGeo(0.46, 0.06, Math.PI * 0.72), this.slashSubMat);
    this.slashSubMesh.position.z = -0.02;
    this.slashGroup.add(this.slashMainMesh, this.slashSubMesh);
    this.slashGroup.visible = false;
    this.root.add(this.slashGroup);

    // Animation timers
    this.bumpAnim = 0;
    this.spikeAnim = 0;
    this.tossAnim = 0;
    this.setAnim = 0;
    this.slashAnim = 0;
    this.slashMode = 'spike'; // 'spike' | 'dive'
    this.wasDiving = false;
    this.recoilJolt = 0; // Tactile backward arm shock vibration on fast receives & blocks!
    this.wristSnapDir = 0; // -1 left, +1 right
  }

  // Tapered anime wind-slash crescent mesh (thick bright center tapering to razor needles at both ends!)
  _createCrescentGeo(radius = 0.56, maxWidth = 0.12, arcSpan = Math.PI * 0.76) {
    const segs = 24;
    const positions = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const ang = (f - 0.5) * arcSpan;
      const w = maxWidth * Math.sin(f * Math.PI);
      const rIn = radius - w * 0.45;
      const rOut = radius + w * 0.55;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      positions.push(ca * rIn, sa * rIn, 0);
      positions.push(ca * rOut, sa * rOut, 0);
      if (i < segs) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    return geo;
  }

  _spawnAfterimage(sourceArm, colorHex = 0xfef08a, maxLife = 0.18) {
    const slot = this.afterimages.find((g) => g.life <= 0) || this.afterimages[0];
    slot.group.position.copy(sourceArm.position);
    slot.group.rotation.copy(sourceArm.rotation);
    slot.group.scale.setScalar(1.03);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.48;
    slot.group.visible = true;
    slot.maxLife = maxLife;
    slot.life = maxLife;
  }

  triggerRecoilJolt(intensity = 1.0) {
    this.recoilJolt = Math.min(1.5, Math.max(this.recoilJolt, intensity));
  }

  triggerBump() {
    this.bumpAnim = 1.0;
  }

  triggerSpike(wristDir = 0) {
    this.spikeAnim = 1.0;
    this.wristSnapDir = wristDir;
    this.slashAnim = 1.0;
    this.slashMode = 'spike';
  }

  triggerToss() {
    this.tossAnim = 1.0;
  }

  triggerSet() {
    this.setAnim = 1.0;
  }

  update(dt, state) {
    // Decay action animations
    this.bumpAnim = Math.max(0, this.bumpAnim - dt * 4.5);
    this.spikeAnim = Math.max(0, this.spikeAnim - dt * 5.2);
    this.tossAnim = Math.max(0, this.tossAnim - dt * 3.8);
    this.setAnim = Math.max(0, this.setAnim - dt * 4.2);
    this.recoilJolt = Math.max(0, this.recoilJolt - dt * 6.5);

    const {
      isCrouching,
      isAirborne,
      isBlocking,
      isDiving,
      isHoldingServe,
      isHoldingReceive = false,
      tossCharge = 0, // 0..1 while holding Left Click to charge serve toss!
      lateralReach = 0, // -1..1
      blockShift = 0,   // -1..1
      moveSpeedRatio = 0,
      time = 0,
    } = state;

    const bobX = Math.sin(time * 8.5) * 0.012 * moveSpeedRatio;
    const bobY = Math.abs(Math.cos(time * 8.5)) * 0.014 * moveSpeedRatio;

    // Tuned for crisp 90° wide-angle first-person FOV
    let lx = -0.32, ly = -0.38, lz = -0.14;
    let rx = 0.32, ry = -0.38, rz = -0.14;
    let lRotX = 0.12, lRotY = -0.22, lRotZ = 0;
    let rRotX = 0.12, rRotY = 0.22, rRotZ = 0;

    if (isBlocking) {
      // Two-hand block straight up above net!
      const shift = blockShift * 0.28;
      lx = -0.15 + shift;
      rx = 0.15 + shift;
      ly = -0.02;
      ry = -0.02;
      lz = -0.36;
      rz = -0.36;
      lRotX = 1.15;
      rRotX = 1.15;
      lRotY = -0.05;
      rRotY = 0.05;
    } else if (isDiving) {
      // Full outstretched dive reach
      lx = -0.11;
      rx = 0.11;
      ly = -0.22;
      ry = -0.22;
      lz = -0.52;
      rz = -0.52;
      lRotX = 0.35;
      rRotX = 0.35;
      lRotY = -0.18;
      rRotY = 0.18;
    } else if (isHoldingServe) {
      // Left hand dips smoothly while charging toss power!
      lx = -0.14;
      ly = -0.24 - tossCharge * 0.16;
      lz = -0.36;
      lRotX = 0.15 - tossCharge * 0.35;
      lRotY = -0.18;
      rx = 0.34;
      ry = -0.26 + tossCharge * 0.12;
      rz = -0.06;
      rRotX = -0.15 + tossCharge * 0.25;
      rRotY = 0.1;
    } else if (isAirborne) {
      // Spike wind-up pose in air: right hand cocked high, left guides!
      lx = -0.24;
      ly = -0.18;
      lz = -0.32;
      lRotX = 0.45;
      lRotY = -0.25;

      rx = 0.28;
      ry = 0.14;
      rz = -0.14;
      rRotX = 0.65;
      rRotY = 0.12;
      rRotZ = -0.25;
    } else if (isCrouching || isHoldingReceive) {
      // Braced forearm receive platform swinging smoothly along the semi-circle arc!
      const reachX = lateralReach * (isHoldingReceive ? 0.34 : 0.26);
      lx = -0.09 + reachX;
      rx = 0.09 + reachX;
      ly = isHoldingReceive ? -0.22 : -0.26;
      ry = isHoldingReceive ? -0.22 : -0.26;
      lz = isHoldingReceive ? -0.38 : -0.34;
      rz = isHoldingReceive ? -0.38 : -0.34;
      lRotX = isHoldingReceive ? 0.36 : 0.28;
      rRotX = isHoldingReceive ? 0.36 : 0.28;
      lRotY = -0.36 - lateralReach * 0.32;
      rRotY = 0.36 - lateralReach * 0.32;
      lRotZ = -lateralReach * 0.45;
      rRotZ = -lateralReach * 0.45;
    } else {
      // Standing ready, subtly tilts arms when reaching laterally
      const reachX = lateralReach * 0.22;
      lx += reachX + bobX;
      rx += reachX + bobX;
      ly -= bobY;
      ry -= bobY;
      lRotZ = -lateralReach * 0.28;
      rRotZ = -lateralReach * 0.28;
    }

    // Apply bump / receive swing
    if (this.bumpAnim > 0) {
      const s = Math.sin(this.bumpAnim * Math.PI);
      lx = THREE.MathUtils.lerp(lx, -0.08 + lateralReach * 0.28, s);
      rx = THREE.MathUtils.lerp(rx, 0.08 + lateralReach * 0.28, s);
      ly += s * 0.24;
      ry += s * 0.24;
      lz -= s * 0.18;
      rz -= s * 0.18;
      lRotX += s * 0.72;
      rRotX += s * 0.72;
    }

    // Apply spike / serve whip swing (+ wrist twist!)
    if (this.spikeAnim > 0) {
      const p = 1 - this.spikeAnim;
      const swing = Math.sin(p * Math.PI);
      rx = THREE.MathUtils.lerp(0.28, 0.02 + this.wristSnapDir * 0.14, swing);
      ry = THREE.MathUtils.lerp(0.24, -0.28, p);
      rz = -0.22 - swing * 0.36;
      rRotX = THREE.MathUtils.lerp(1.1, -0.85, p);
      rRotY = 0.18 * swing + this.wristSnapDir * 0.85 * swing;
      rRotZ = -this.wristSnapDir * 0.65 * swing;
    }

    // Apply toss motion
    if (this.tossAnim > 0) {
      const s = Math.sin(this.tossAnim * Math.PI);
      ly += s * 0.28;
      lz -= s * 0.14;
      lRotX += s * 0.6;
    }

    // Apply overhead set push
    if (this.setAnim > 0) {
      const s = Math.sin(this.setAnim * Math.PI);
      ly += s * 0.32;
      ry += s * 0.32;
      lz -= s * 0.22;
      rz -= s * 0.22;
      lRotX += s * 0.85;
      rRotX += s * 0.85;
    }

    // Apply tactile arm recoil jolt + vibration when absorbing fast spikes / blocks!
    if (this.recoilJolt > 0.01) {
      const vib = Math.sin(performance.now() * 0.12) * 0.024 * this.recoilJolt;
      const pushBack = this.recoilJolt * 0.13;
      lz += pushBack;
      rz += pushBack;
      lx += vib;
      rx -= vib;
      ly -= this.recoilJolt * 0.04;
      ry -= this.recoilJolt * 0.04;
      lRotX -= this.recoilJolt * 0.22;
      rRotX -= this.recoilJolt * 0.22;
    }

    const lerpAmt = Math.min(1, dt * 18);
    this.leftArm.position.lerp(new THREE.Vector3(lx, ly, lz), lerpAmt);
    this.rightArm.position.lerp(new THREE.Vector3(rx, ry, rz), lerpAmt);

    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lRotX, lerpAmt);
    this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, lRotY, lerpAmt);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lRotZ, lerpAmt);

    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rRotX, lerpAmt);
    this.rightArm.rotation.y = THREE.MathUtils.lerp(this.rightArm.rotation.y, rRotY, lerpAmt);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rRotZ, lerpAmt);

    // Trigger white dive wind-slash on dive initiation!
    if (isDiving && !this.wasDiving) {
      this.slashAnim = 1.0;
      this.slashMode = 'dive';
    }
    this.wasDiving = isDiving;

    // Spawn Semi-Transparent Arm Afterimages during Spike Swing & Dive Save!
    this._afterimageSpawnTimer -= dt;
    if (this.spikeAnim > 0.14 && this._afterimageSpawnTimer <= 0) {
      this._afterimageSpawnTimer = 0.022;
      this._spawnAfterimage(this.rightArm, this.wristSnapDir !== 0 ? 0xfacc15 : 0xfffbeb, 0.18);
    } else if (isDiving && this._afterimageSpawnTimer <= 0) {
      this._afterimageSpawnTimer = 0.036;
      this._spawnAfterimage(this.leftArm, 0xbae6fd, 0.20);
      this._spawnAfterimage(this.rightArm, 0xbae6fd, 0.20);
    }

    // Fade & slightly trail existing afterimages
    for (const g of this.afterimages) {
      if (g.life > 0) {
        g.life = Math.max(0, g.life - dt);
        if (g.life <= 0) {
          g.group.visible = false;
        } else {
          const frac = g.life / g.maxLife;
          g.mat.opacity = frac * 0.46;
          g.group.position.z += dt * 0.25;
        }
      }
    }

    // Animate White Wind-Pressure Slash Arc (白色風壓弧線!)
    if (this.slashAnim > 0) {
      this.slashAnim = Math.max(0, this.slashAnim - dt * (this.slashMode === 'dive' ? 4.4 : 5.6));
      if (this.slashAnim <= 0) {
        this.slashGroup.visible = false;
      } else {
        this.slashGroup.visible = true;
        const p = 1 - this.slashAnim;
        const fade = Math.sin(this.slashAnim * Math.PI * 0.85);
        this.slashMainMat.opacity = Math.min(0.95, fade * 1.15);
        this.slashSubMat.opacity = Math.min(0.75, fade * 0.85);

        if (this.slashMode === 'spike') {
          // Sweeps sharply downward/diagonally across the right-hand spike plane!
          this.slashGroup.position.set(
            0.10 + this.wristSnapDir * 0.12 - p * 0.14,
            0.08 - p * 0.28,
            -0.68 - p * 0.12
          );
          this.slashGroup.rotation.set(
            0.35 + p * 0.65,
            -0.38 + this.wristSnapDir * 0.45,
            -0.55 - p * 1.15 + this.wristSnapDir * 0.4
          );
          this.slashGroup.scale.setScalar(0.82 + p * 0.48);
        } else {
          // Wide horizontal twin wind-pressure rush arc across outstretched diving arms!
          this.slashGroup.position.set(0, -0.22 + p * 0.06, -0.62 - p * 0.26);
          this.slashGroup.rotation.set(1.22, 0, Math.PI * 0.5);
          this.slashGroup.scale.set(1.15 + p * 0.45, 0.9 + p * 0.3, 1.0);
        }
      }
    }
  }
}
