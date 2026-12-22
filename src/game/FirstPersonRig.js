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
    const fpOutline = { color: 0x090d16, thickness: 0.0055, distanceScale: 0 };

    const createArm = (side) => {
      const group = new THREE.Group();
      // Forearm
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.42, 12), skinMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0, 0, -0.18);
      addInvertedHullOutline(arm, fpOutline);
      group.add(arm);

      // Jersey sleeve edge
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.14, 12), sleeveMat);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, 0, 0.05);
      addInvertedHullOutline(sleeve, fpOutline);
      group.add(sleeve);

      // Wrist tape
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.045, 12), wristBandMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0, -0.35);
      addInvertedHullOutline(band, fpOutline);
      group.add(band);

      // Palm / Hand
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.032, 0.13), skinMat);
      palm.position.set(0, 0, -0.45);
      addInvertedHullOutline(palm, fpOutline);
      group.add(palm);

      group.position.set(side * 0.28, -0.34, -0.18);
      return group;
    };

    this.leftArm = createArm(-1);
    this.rightArm = createArm(1);
    this.root.add(this.leftArm, this.rightArm);

    // Animation timers
    this.bumpAnim = 0;
    this.spikeAnim = 0;
    this.tossAnim = 0;
    this.setAnim = 0;
    this.recoilJolt = 0; // Tactile backward arm shock vibration on fast receives & blocks!
    this.wristSnapDir = 0; // -1 left, +1 right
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
  }
}
