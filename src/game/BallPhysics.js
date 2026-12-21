import * as THREE from 'three';
import { COURT, PHYSICS } from './constants.js';

function createVolleyballTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  const bands = [
    { color: '#0284c7', offset: 0 },
    { color: '#facc15', offset: 85 },
    { color: '#f8fafc', offset: 170 },
    { color: '#0284c7', offset: 256 },
    { color: '#facc15', offset: 341 },
    { color: '#f8fafc', offset: 426 },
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

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
  ctx.lineWidth = 3;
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

export class BallPhysics {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    this.pos = new THREE.Vector3(0, 1.5, 6);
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
    this.floatVertBias = 0; // Random upward rise (+) or sudden post-net drop (-)
    this.floatTrait = 'sway'; // 'rise' | 'drop' | 'sway'
    this.floatLaunchZ = 0;
    this.netTouchedThisFlight = false;
    this.floorBounced = false;
    this.trailColor = new THREE.Color(0x38bdf8);

    // 3D Ball Mesh + subtle luminous outer rim glow so ball always pops against background
    const geo = new THREE.SphereGeometry(PHYSICS.BALL_RADIUS, 28, 20);
    const mat = new THREE.MeshStandardMaterial({
      map: createVolleyballTexture(),
      roughness: 0.36,
      metalness: 0.05,
      emissive: new THREE.Color(0x1e293b),
      emissiveIntensity: 0.25,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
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

    // === 1. Volumetric Glowing Tapered 3D Ribbon Trail (extra vivid for receives & spikes!) ===
    this.trailCount = 42;
    this.trailHistory = [];
    this.ribbonH = this._createRibbonMesh();
    this.ribbonV = this._createRibbonMesh();
    scene.add(this.ribbonH.mesh, this.ribbonV.mesh);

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

    // === 4. 3D Floating Strike-Point Halo (shows exact optimal spike hit point in 3D!) ===
    const spGeo = new THREE.TorusGeometry(0.28, 0.024, 12, 32);
    const spMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.strikePointHalo = new THREE.Mesh(spGeo, spMat);
    this.strikePointHalo.visible = false;
    scene.add(this.strikePointHalo);

    this.predictedLanding = {
      valid: false,
      pos: new THREE.Vector3(),
      time: 0,
      inBounds: true,
    };

    this.onFloorHit = null;
    this.onNetHit = null;
  }

  _createRibbonMesh() {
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
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh, positions, colors };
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
    this.floatVertBias = 0;
    this.floatTrait = 'sway';
    this.shotType = 'normal';
    this.trailHistory = [];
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

  launch(vel, omega = null, colorHex = 0x38bdf8, shotType = 'normal') {
    this.heldBy = null;
    this.active = true;
    this.vel.copy(vel);
    this.shotType = shotType;
    this.isFloat = shotType === 'float';
    this.floatPhase = Math.random() * Math.PI * 2;
    this.floatElapsed = 0;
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
    this.trailColor.setHex(colorHex);
    this.auraMesh.material.color.copy(this.trailColor);
    this.triggerImpactWave(colorHex, vel);
    this.updateLandingPrediction();
  }

  updateStrikePointIndicator(visible, pos = null) {
    if (!visible || !pos) {
      this.strikePointHalo.visible = false;
      return;
    }
    this.strikePointHalo.visible = true;
    this.strikePointHalo.position.copy(pos);
    this.strikePointHalo.rotation.y += 0.04;
    this.strikePointHalo.rotation.x = Math.sin(performance.now() * 0.005) * 0.35;
    const pulse = 1 + Math.sin(performance.now() * 0.012) * 0.14;
    this.strikePointHalo.scale.setScalar(pulse);
  }

  static computeArcVelocity(from, target, flightTime) {
    const t = Math.max(0.32, flightTime);
    const vx = (target.x - from.x) / t;
    const vz = (target.z - from.z) / t;
    const vy = (target.y - from.y - 0.5 * PHYSICS.GRAVITY * t * t) / t;
    return new THREE.Vector3(vx, vy, vz);
  }

  step(dt) {
    // Animate shockwave ring even when ball is paused
    if (this.shockTimer > 0) {
      this.shockTimer = Math.max(0, this.shockTimer - dt);
      const p = 1 - this.shockTimer / 0.32;
      this.shockRing.scale.setScalar(1 + p * 4.2);
      this.shockRing.material.opacity = (1 - p) * 0.9;
      if (this.shockTimer <= 0) this.shockRing.visible = false;
    }

    if (!this.active || this.heldBy) {
      this.syncVisuals();
      return;
    }

    const subDt = dt / PHYSICS.SUBSTEPS;
    const magnus = new THREE.Vector3();

    for (let i = 0; i < PHYSICS.SUBSTEPS; i++) {
      const prevZ = this.pos.z;

      this.vel.y += PHYSICS.GRAVITY * subDt;

      const speed = this.vel.length();
      if (speed > 0.01) {
        const drag = Math.min(0.4, PHYSICS.AIR_DRAG * speed * subDt);
        this.vel.multiplyScalar(1 - drag);
      }

      if (this.omega.lengthSq() > 0.001) {
        magnus.crossVectors(this.omega, this.vel).multiplyScalar(PHYSICS.MAGNUS_COEFF);
        this.vel.addScaledVector(magnus, subDt);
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
        this.vel.y = -Math.abs(this.vel.y) * 0.5;
      }
      if (Math.abs(this.pos.x) > 12.0) {
        this.pos.x = Math.sign(this.pos.x) * 12.0;
        this.vel.x *= -0.5;
      }
      if (Math.abs(this.pos.z) > 17.5) {
        this.pos.z = Math.sign(this.pos.z) * 17.5;
        this.vel.z *= -0.5;
      }

      if (this.pos.y <= r) {
        this.pos.y = r;
        const impactPos = this.pos.clone();
        this.vel.y = Math.abs(this.vel.y) * PHYSICS.FLOOR_RESTITUTION;
        this.vel.x *= 0.78;
        this.vel.z *= 0.78;
        this.omega.multiplyScalar(0.6);

        if (Math.abs(this.vel.y) > 0.6) {
          this.audio.playBounce();
        }
        if (!this.floorBounced) {
          this.floorBounced = true;
          if (this.onFloorHit) this.onFloorHit(impactPos);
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
        mag.crossVectors(w, v).multiplyScalar(PHYSICS.MAGNUS_COEFF);
        v.addScaledVector(mag, stepDt);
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
        mag.crossVectors(w, v).multiplyScalar(PHYSICS.MAGNUS_COEFF);
        v.addScaledVector(mag, stepDt);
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
    const show = this.active && hist.length > 2 && this.vel.length() > 2.2;
    ribbon.mesh.visible = show;
    if (!show) return;

    const posAttr = ribbon.mesh.geometry.attributes.position;
    const colAttr = ribbon.mesh.geometry.attributes.color;
    const pArr = ribbon.positions;
    const cArr = ribbon.colors;
    const r = this.trailColor.r;
    const g = this.trailColor.g;
    const b = this.trailColor.b;

    // Extra vivid volumetric ribbon even on slower receive/pass arcs!
    const speedBoost = THREE.MathUtils.clamp(this.vel.length() / 10.5, 1.0, 1.7);
    const maxHalfW = 0.16 * speedBoost;

    for (let i = 0; i < this.trailCount; i++) {
      const pt = hist[i] || hist[hist.length - 1];
      const frac = 1 - i / (this.trailCount - 1);
      const halfW = maxHalfW * Math.pow(frac, 1.0);

      const vIdx = i * 6;
      pArr[vIdx] = pt.x - widthAxis.x * halfW;
      pArr[vIdx + 1] = pt.y - widthAxis.y * halfW;
      pArr[vIdx + 2] = pt.z - widthAxis.z * halfW;

      pArr[vIdx + 3] = pt.x + widthAxis.x * halfW;
      pArr[vIdx + 4] = pt.y + widthAxis.y * halfW;
      pArr[vIdx + 5] = pt.z + widthAxis.z * halfW;

      // Bright luminous core fading smoothly along the entire arc
      const intensity = Math.pow(frac, 1.05);
      const whiteMix = Math.pow(frac, 3.0) * 0.45;
      const cr = Math.min(1, r * intensity + whiteMix);
      const cg = Math.min(1, g * intensity + whiteMix);
      const cb = Math.min(1, b * intensity + whiteMix);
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

  syncVisuals() {
    this.mesh.position.copy(this.pos);
    this.shadowMesh.position.set(this.pos.x, 0.012, this.pos.z);
    const heightScale = THREE.MathUtils.clamp(1.2 - this.pos.y * 0.09, 0.4, 1.2);
    this.shadowMesh.scale.setScalar(heightScale);
    this.shadowMesh.material.opacity = THREE.MathUtils.clamp(0.46 - this.pos.y * 0.05, 0.1, 0.46);

    // Aura intensity pulses with spin/speed
    const spinMag = this.omega.length();
    this.auraMesh.visible = this.active && !this.heldBy;
    this.auraMesh.material.opacity = THREE.MathUtils.clamp(0.18 + spinMag * 0.012, 0.18, 0.48);

    // Crossed horizontal & vertical glowing volumetric ribbons!
    const dir = this.vel.lengthSq() > 0.05 ? this.vel.clone().normalize() : new THREE.Vector3(0, 0, -1);
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 0.001) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();

    this._updateRibbon(this.ribbonH, right);
    this._updateRibbon(this.ribbonV, up);
  }
}
