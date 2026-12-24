import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { characterModels, applyVrmMaterialStyling } from './CharacterModelLibrary.js';

/**
 * Pure `@pixiv/three-vrm` First-Person Arms Viewmodel
 * - Instantiates the Hero's actual VRM model under Main Camera, hides Head/Face/Hair/Legs,
 *   and positions the shoulders cleanly behind/below the camera so ONLY the real VRoid Left & Right
 *   Forearms & Hands appear at the bottom-left & bottom-right edges in Low Ready Stance!
 * - Drives exact VRM 1.0 Normalized Humanoid Arm/Hand Bones for:
 *   * Standing Idle (Both Palms UP waiting for ball!)
 *   * Running / Sprinting (Alternating 90° vertical sprinter blade arm swing!)
 *   * Serve Hold (Single left palm UP with ball physically locked onto hand; right arm hidden!)
 *   * Explosive Spike / Bump / Set / Block / Dive animations + White Wind-Pressure Slash Arcs!
 */
export class FirstPersonRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    camera.add(this.root);

    this.swayGroup = new THREE.Group();
    this.root.add(this.swayGroup);

    this.animState = 'IDLE';
    this.heroGender = 'male';
    this.jerseyMainHex = '#f97316';
    this.jerseyAccentHex = '#0f172a';
    this.customSkinTint = null;
    this.vrm = null;
    this.bones = {};
    this._loadSerial = 0;

    // Anime White Wind-Pressure Slash Arc on Spike & Dive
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
    this.slashMainMesh = new THREE.Mesh(this._createCrescentGeo(0.58, 0.14, Math.PI * 0.82), this.slashMainMat);
    this.slashSubMesh = new THREE.Mesh(this._createCrescentGeo(0.46, 0.07, Math.PI * 0.76), this.slashSubMat);
    this.slashMainMesh.frustumCulled = false;
    this.slashSubMesh.frustumCulled = false;
    this.slashMainMesh.renderOrder = 10;
    this.slashSubMesh.renderOrder = 10;
    this.slashSubMesh.position.z = -0.02;
    this.slashGroup.add(this.slashMainMesh, this.slashSubMesh);
    this.slashGroup.visible = false;
    this.swayGroup.add(this.slashGroup);

    this.bumpAnim = 0;
    this.spikeAnim = 0;
    this.tossAnim = 0;
    this.setAnim = 0;
    this.slashAnim = 0;
    this.slashMode = 'spike';
    this.wasDiving = false;
    this.recoilJolt = 0;
    this.wristSnapDir = 0;

    this.stridePhase = 0;
    this.strideBlend = 0;
    this.swayPos = new THREE.Vector3();
    this.swayRot = new THREE.Vector3();

    this._reloadHeroVrmArms();
    characterModels.onChange(() => this._reloadHeroVrmArms());
  }

  _clearVrm() {
    if (this.vrm) {
      this.swayGroup.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
      this.bones = {};
    }
  }

  async _reloadHeroVrmArms() {
    const serial = ++this._loadSerial;
    this._clearVrm();

    if (!characterModels.hasExternalModel(this.heroGender)) {
      return;
    }

    const vrm = await characterModels.createFpvArmsVrm(
      this.heroGender,
      this.jerseyMainHex,
      this.jerseyAccentHex,
      this.customSkinTint
    );
    if (serial !== this._loadSerial) {
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      return;
    }
    if (!vrm) return;

    this.vrm = vrm;
    // Force frustumCulled = false on EVERY Mesh & SkinnedMesh so arms NEVER disappear during fast swings or head pitch!
    vrm.scene.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.frustumCulled = false;
      }
    });
    this.swayGroup.add(vrm.scene);
    const h = vrm.humanoid;
    this.bones = {
      lUpper: h?.getNormalizedBoneNode('leftUpperArm'),
      lLower: h?.getNormalizedBoneNode('leftLowerArm'),
      lHand: h?.getNormalizedBoneNode('leftHand'),
      rUpper: h?.getNormalizedBoneNode('rightUpperArm'),
      rLower: h?.getNormalizedBoneNode('rightLowerArm'),
      rHand: h?.getNormalizedBoneNode('rightHand'),
      rUpperRaw: h?.getRawBoneNode('rightUpperArm'),
    };
    // Immediately snap arms into visible lower-corner Waist-Parallel Palms-Up Ready Stance!
    if (this.bones.lUpper) this.bones.lUpper.rotation.set(0.04, -1.24, -0.28);
    if (this.bones.rUpper) this.bones.rUpper.rotation.set(0.04, 1.24, 0.28);
    if (this.bones.lLower) this.bones.lLower.rotation.set(-1.60, -0.18, 0.14);
    if (this.bones.rLower) this.bones.rLower.rotation.set(-1.60, 0.18, -0.14);
    if (this.bones.lHand) this.bones.lHand.rotation.set(-1.30, 0, 0);
    if (this.bones.rHand) this.bones.rHand.rotation.set(-1.30, 0, 0);
    this.vrm.update(0.016);
  }

  setHeroGender(gender = 'male') {
    const next = gender === 'female' ? 'female' : 'male';
    if (next === this.heroGender && this.vrm) return;
    this.heroGender = next;
    this._reloadHeroVrmArms();
  }

  setHeroAppearance(profile = {}) {
    let genderChanged = false;
    let colorChanged = false;
    if (profile.jerseyMain && profile.jerseyMain !== this.jerseyMainHex) {
      this.jerseyMainHex = profile.jerseyMain;
      colorChanged = true;
    }
    if (profile.jerseyAccent && profile.jerseyAccent !== this.jerseyAccentHex) {
      this.jerseyAccentHex = profile.jerseyAccent;
      colorChanged = true;
    }
    if (profile.customSkinTint !== undefined && profile.customSkinTint !== this.customSkinTint) {
      this.customSkinTint = profile.customSkinTint;
      colorChanged = true;
    }
    if (profile.gender && profile.gender !== this.heroGender) {
      this.heroGender = profile.gender === 'female' ? 'female' : 'male';
      genderChanged = true;
    }
    if (genderChanged || !this.vrm) {
      this._reloadHeroVrmArms();
    } else if (colorChanged && this.vrm) {
      applyVrmMaterialStyling(this.vrm, {
        team: 'player',
        customPalette: {
          main: this.jerseyMainHex,
          accent: this.jerseyAccentHex,
          shorts: '#0f172a',
        },
        customSkinTint: this.customSkinTint,
      });
    }
  }

  triggerExertion() {
    // Exertion feedback handled smoothly via recoil & slash VFX
  }

  /**
   * Returns exact world position sitting directly ON TOP of the VRM Hero's left palm during Serve Hold!
   */
  getServeHandBallPosition(out = new THREE.Vector3(), ballRadius = 0.125) {
    this.camera.updateMatrixWorld(true);
    if (this.bones.lHand) {
      this.bones.lHand.updateMatrixWorld(true);
      this.bones.lHand.getWorldPosition(out);
      out.y += ballRadius + 0.02;
      return out;
    }
    out.set(-0.16, -0.26, -0.56);
    this.camera.localToWorld(out);
    return out;
  }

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

  triggerRecoilJolt(intensity = 1.0) {
    this.recoilJolt = Math.min(1.5, Math.max(this.recoilJolt, intensity));
  }

  triggerBump() {
    this.bumpAnim = 1.0;
    this.slashAnim = 0.85;
    this.slashMode = 'bump';
    this.animState = 'BUMP';
  }

  triggerSpike(wristDir = 0) {
    this.spikeAnim = 1.0;
    this.wristSnapDir = wristDir;
    this.slashAnim = 1.0;
    this.slashMode = 'spike';
    this.animState = 'SPIKE';
  }

  triggerToss() {
    this.tossAnim = 1.0;
    this.animState = 'SERVE_HOLD';
  }

  triggerSet() {
    this.setAnim = 1.0;
    this.slashAnim = 0.72;
    this.slashMode = 'bump';
    this.animState = 'SET';
  }

  update(dt, state) {
    this.bumpAnim = Math.max(0, this.bumpAnim - dt * 4.5);
    this.spikeAnim = Math.max(0, this.spikeAnim - dt * 5.2);
    this.tossAnim = Math.max(0, this.tossAnim - dt * 5.4);
    this.setAnim = Math.max(0, this.setAnim - dt * 4.2);
    this.recoilJolt = Math.max(0, this.recoilJolt - dt * 6.5);

    const {
      isCrouching,
      isAirborne,
      isBlocking,
      isDiving,
      isHoldingServe,
      isServeTossPhase = false,
      isHoldingReceive = false,
      isRightMouseDown = false,
      isSprinting = false,
      tossCharge = 0,
      lateralReach = 0,
      moveSpeedRatio = 0,
      localVelX = 0,
      localVelZ = 0,
      lookDeltaX = 0,
      lookDeltaY = 0,
      time = 0,
    } = state;

    // 1. Living Look Sway + Breathing Float
    const swayGain = isBlocking ? 0.35 : 1.0;
    const targetSwayX = THREE.MathUtils.clamp(-lookDeltaX * 0.00055 - localVelX * 0.004, -0.055, 0.055) * swayGain;
    const targetSwayY = THREE.MathUtils.clamp(lookDeltaY * 0.00045 - Math.abs(localVelZ) * 0.0015, -0.045, 0.045) * swayGain;
    const targetRotY = THREE.MathUtils.clamp(-lookDeltaX * 0.0014, -0.14, 0.14) * swayGain;
    const targetRotZ = THREE.MathUtils.clamp(-localVelX * 0.012 - lookDeltaX * 0.0008, -0.11, 0.11) * swayGain;

    const swayLerp = Math.min(1, dt * 10.5);
    this.swayPos.x = THREE.MathUtils.lerp(this.swayPos.x, targetSwayX, swayLerp);
    this.swayPos.y = THREE.MathUtils.lerp(this.swayPos.y, targetSwayY, swayLerp);
    this.swayRot.y = THREE.MathUtils.lerp(this.swayRot.y, targetRotY, swayLerp);
    this.swayRot.z = THREE.MathUtils.lerp(this.swayRot.z, targetRotZ, swayLerp);

    const breathWave = Math.sin(time * 2.1);
    const recoilZ = this.recoilJolt * 0.09;
    this.swayGroup.position.set(this.swayPos.x, this.swayPos.y + breathWave * 0.006, recoilZ);
    this.swayGroup.rotation.set(breathWave * 0.01, this.swayRot.y, this.swayRot.z);

    // 2. Athletic Alternating Sprint Arm Swing Phase
    const effectiveMove = isServeTossPhase && !isAirborne ? Math.max(moveSpeedRatio, 0.58) : moveSpeedRatio;
    const isMoving = effectiveMove > 0.06 && !isAirborne && !isDiving && !isBlocking && !isHoldingServe;
    this.strideBlend = THREE.MathUtils.lerp(this.strideBlend, isMoving ? effectiveMove : 0, Math.min(1, dt * 10));
    const strideFreq = (7.4 + effectiveMove * 4.6) * (isSprinting || isServeTossPhase ? 1.18 : 1.0);
    if (this.strideBlend > 0.02) this.stridePhase += dt * strideFreq;
    const swingSin = Math.sin(this.stridePhase) * this.strideBlend;

    // 3. Drive VRM 1.0 Normalized Humanoid Arm Bones in Low Ready Stance (ZERO center reticle occlusion!)
    if (this.vrm) {
      const b = this.bones;
      const isReceiveReady = isCrouching || isHoldingReceive || (isRightMouseDown && !isAirborne && !isHoldingServe);
      const idlePalmUp = 1.0 - THREE.MathUtils.clamp(this.strideBlend * 2.2, 0, 1);

      // Hide Right Arm completely while holding the serve ball!
      if (b.rUpperRaw) {
        b.rUpperRaw.scale.setScalar(isHoldingServe ? 0.0001 : 1.0);
      }

      // === Calibrated Camera-Space Viewmodel Framing (FOV 90°, shoulders at y = -0.12, z = +0.02) ===
      // 1. STANDING IDLE (無跑動): Both forearms PARALLEL at waist height, PALMS FLAT UP waiting for ball!
      //    (In VRM 1.0 normalized bones: rest palm = -Y; rotating Rx by -2.90 rad split across lowerArm -1.60 + hand -1.30
      //     anatomically supinates BOTH left & right palms cleanly FLAT UP with zero wrist twist!)
      // 2. RUNNING / SPRINTING (跑動時): 90° VERTICAL BLADE HANDS (手刀, palms facing inward toward self, thumbs UP!)
      //    (Rx = -1.56 rad split across lowerArm -0.98 + hand -0.58) with crisp alternating sprinter arm pump!
      let lUpZ = THREE.MathUtils.lerp(-0.34 + swingSin * 0.24, -0.28, idlePalmUp);
      let rUpZ = THREE.MathUtils.lerp(0.34 + swingSin * 0.24, 0.28, idlePalmUp);
      let lUpY = THREE.MathUtils.lerp(-1.14 - swingSin * 0.36, -1.24, idlePalmUp);
      let rUpY = THREE.MathUtils.lerp(1.14 - swingSin * 0.36, 1.24, idlePalmUp);
      let lUpX = 0.04;
      let rUpX = 0.04;
      let lLowY = THREE.MathUtils.lerp(-0.36 - Math.max(0, swingSin) * 0.28, -0.18, idlePalmUp);
      let rLowY = THREE.MathUtils.lerp(0.36 + Math.max(0, -swingSin) * 0.28, 0.18, idlePalmUp);
      let lLowZ = THREE.MathUtils.lerp(0.18, 0.14, idlePalmUp);
      let rLowZ = THREE.MathUtils.lerp(-0.18, -0.14, idlePalmUp);
      // Forearm + Hand supination: Standing Idle = Palms Flat UP (-1.60 / -1.30), Running = 90° Blade Hand (-0.98 / -0.58)!
      let lLowX = THREE.MathUtils.lerp(-0.98, -1.60, idlePalmUp);
      let rLowX = THREE.MathUtils.lerp(-0.98, -1.60, idlePalmUp);
      let lHandX = THREE.MathUtils.lerp(-0.58, -1.30, idlePalmUp);
      let rHandX = THREE.MathUtils.lerp(-0.58, -1.30, idlePalmUp);
      let lHandZ = 0;
      let rHandZ = 0;

      if (isHoldingServe) {
        // Single Left Hand clearly extended forward-left, palm flat UP cradling the volleyball!
        lUpZ = -0.22 - tossCharge * 0.14;
        lUpY = -1.34;
        lUpX = 0.04;
        lLowY = -0.16;
        lLowZ = 0.14;
        lLowX = -1.65;
        lHandX = -1.35; // Palm flat UP cradling the ball!
        lHandZ = 0.06;
      } else if (isBlocking) {
        // Twin straight arms & open hands thrust clearly UP in front of view!
        lUpZ = 0.56;
        rUpZ = -0.56;
        lUpY = -1.26;
        rUpY = 1.26;
        lLowY = -0.06;
        rLowY = 0.06;
        lLowZ = 0.08;
        rLowZ = -0.08;
        lLowX = -0.18;
        rLowX = -0.18;
        lHandX = -0.10;
        rHandX = -0.10;
      } else if (isDiving) {
        // Explosive forward horizontal stretch toward center!
        lUpZ = -0.08;
        rUpZ = 0.08;
        lUpY = -1.46;
        rUpY = 1.46;
        lLowY = -0.04;
        rLowY = 0.04;
        lLowZ = 0.06;
        rLowZ = -0.06;
        lLowX = -1.45;
        rLowX = -1.45;
        lHandX = -1.10;
        rHandX = -1.10;
      } else if (isReceiveReady || this.bumpAnim > 0) {
        // Both forearms sweep INWARD & UPWARD right toward the center reticle as a clear bumping platform!
        const lift = Math.sin(this.bumpAnim * Math.PI) * 0.42;
        lUpZ = -0.24 + lift;
        rUpZ = 0.24 - lift;
        lUpY = -1.46 - lateralReach * 0.24;
        rUpY = 1.46 - lateralReach * 0.24;
        lLowY = -0.10;
        rLowY = 0.10;
        lLowZ = 0.10 + lift * 0.25;
        rLowZ = -0.10 - lift * 0.25;
        lLowX = -1.55; // Forearms flat UP as passing platform!
        rLowX = -1.55;
        lHandX = -1.15;
        rHandX = -1.15;
      } else if (this.spikeAnim > 0) {
        // === HIGHEST PRIORITY: EXPLOSIVE SPIKE SNAP-DOWN FROM BEHIND HEAD THROUGH CENTER RETICLE! ===
        const p = 1 - this.spikeAnim;
        const across = Math.sin(Math.min(1, p * 1.25) * Math.PI);
        // Right arm whips from high-back bow cock straight down-forward across center reticle!
        rUpZ = THREE.MathUtils.lerp(-0.72, 0.44, p);
        rUpY = THREE.MathUtils.lerp(0.86, 1.76, across) + this.wristSnapDir * 0.18;
        rLowY = THREE.MathUtils.lerp(0.92, 0.08, Math.min(1, p * 1.6));
        rLowZ = THREE.MathUtils.lerp(-0.18, 0.14, p);
        rLowX = -0.15; // Open spiking palm snapping forward-down!
        rHandX = 0.22; // Crisp wrist snap!
        // Left balancing arm pulls sharply down toward ribs for realistic mid-air pike torque!
        lUpZ = THREE.MathUtils.lerp(0.28, -0.52, Math.min(1, p * 1.4));
        lUpY = THREE.MathUtils.lerp(-1.32, -0.92, Math.min(1, p * 1.4));
        lLowY = -0.62;
        lLowX = -0.95;
        lHandX = -0.45;
      } else if (isAirborne) {
        // === HIGHEST PRIORITY: AIRBORNE BOW-AND-ARROW COCK POSE (空中拉弓蓄力!) ===
        // Left non-dominant guide hand lifts UP-LEFT pointing toward the incoming ball!
        // Right dominant hitting arm cocks HIGH-RIGHT & BACK ready to whip down on click!
        lUpZ = 0.34;
        lUpY = -1.34;
        lUpX = 0.02;
        lLowY = -0.10;
        lLowZ = 0.12;
        lLowX = -0.42;
        lHandX = -0.15;

        rUpZ = -0.68; // Right arm raised high-right!
        rUpY = 0.78;  // Elbow pulled back in Bow-and-Arrow draw!
        rUpX = -0.12;
        rLowY = 0.96; // Forearm cocked back ready to whip!
        rLowZ = -0.16;
        rLowX = -0.22;
        rHandX = 0;
      } else if (this.tossAnim > 0) {
        const s = Math.sin(this.tossAnim * Math.PI);
        lUpZ = THREE.MathUtils.lerp(lUpZ, 0.34, s);
        lUpY = THREE.MathUtils.lerp(lUpY, -1.36, s);
        lLowY = THREE.MathUtils.lerp(lLowY, -0.12, s);
        lLowZ = THREE.MathUtils.lerp(lLowZ, 0.24, s);
        lLowX = -1.62;
        lHandX = -1.32;
      } else if (this.setAnim > 0) {
        // Both hands surge up to upper-center forehead setting window!
        const s = Math.sin(this.setAnim * Math.PI);
        lUpZ = THREE.MathUtils.lerp(lUpZ, 0.38, s);
        rUpZ = THREE.MathUtils.lerp(rUpZ, -0.38, s);
        lUpY = THREE.MathUtils.lerp(lUpY, -1.38, s);
        rUpY = THREE.MathUtils.lerp(rUpY, 1.38, s);
        lLowY = THREE.MathUtils.lerp(lLowY, -0.32, s);
        rLowY = THREE.MathUtils.lerp(rLowY, 0.32, s);
        lLowZ = THREE.MathUtils.lerp(lLowZ, 0.28, s);
        rLowZ = THREE.MathUtils.lerp(rLowZ, -0.28, s);
        lLowX = -1.20;
        rLowX = -1.20;
        lHandX = -0.75;
        rHandX = -0.75;
      }

      const lerp = Math.min(1, dt * 20);
      if (b.lUpper) {
        b.lUpper.rotation.x = THREE.MathUtils.lerp(b.lUpper.rotation.x, lUpX, lerp);
        b.lUpper.rotation.y = THREE.MathUtils.lerp(b.lUpper.rotation.y, lUpY, lerp);
        b.lUpper.rotation.z = THREE.MathUtils.lerp(b.lUpper.rotation.z, lUpZ, lerp);
      }
      if (b.rUpper) {
        b.rUpper.rotation.x = THREE.MathUtils.lerp(b.rUpper.rotation.x, rUpX, lerp);
        b.rUpper.rotation.y = THREE.MathUtils.lerp(b.rUpper.rotation.y, rUpY, lerp);
        b.rUpper.rotation.z = THREE.MathUtils.lerp(b.rUpper.rotation.z, rUpZ, lerp);
      }
      if (b.lLower) {
        b.lLower.rotation.x = THREE.MathUtils.lerp(b.lLower.rotation.x, lLowX, lerp);
        b.lLower.rotation.y = THREE.MathUtils.lerp(b.lLower.rotation.y, lLowY, lerp);
        b.lLower.rotation.z = THREE.MathUtils.lerp(b.lLower.rotation.z, lLowZ, lerp);
      }
      if (b.rLower) {
        b.rLower.rotation.x = THREE.MathUtils.lerp(b.rLower.rotation.x, rLowX, lerp);
        b.rLower.rotation.y = THREE.MathUtils.lerp(b.rLower.rotation.y, rLowY, lerp);
        b.rLower.rotation.z = THREE.MathUtils.lerp(b.rLower.rotation.z, rLowZ, lerp);
      }
      if (b.lHand) {
        b.lHand.rotation.x = THREE.MathUtils.lerp(b.lHand.rotation.x, lHandX, lerp);
        b.lHand.rotation.z = THREE.MathUtils.lerp(b.lHand.rotation.z, lHandZ, lerp);
      }
      if (b.rHand) {
        b.rHand.rotation.x = THREE.MathUtils.lerp(b.rHand.rotation.x, rHandX, lerp);
        b.rHand.rotation.z = THREE.MathUtils.lerp(b.rHand.rotation.z, rHandZ, lerp);
      }

      this.vrm.update(dt);
    }

    // 4. White Wind-Pressure Slash Arc (Spike / Serve / Bump / Set / Dive!)
    if (isDiving && !this.wasDiving) {
      this.slashAnim = 1.0;
      this.slashMode = 'dive';
    }
    this.wasDiving = isDiving;

    if (this.slashAnim > 0) {
      this.slashAnim = Math.max(0, this.slashAnim - dt * (this.slashMode === 'dive' ? 4.4 : 5.2));
      if (this.slashAnim <= 0) {
        this.slashGroup.visible = false;
      } else {
        this.slashGroup.visible = true;
        const p = 1 - this.slashAnim;
        const fade = Math.sin(this.slashAnim * Math.PI * 0.85);
        this.slashMainMat.opacity = Math.min(0.96, fade * 0.94);
        this.slashSubMat.opacity = Math.min(0.78, fade * 0.74);
        if (this.slashMode === 'dive') {
          this.slashGroup.position.set(0, -0.18, -0.62 - p * 0.16);
          this.slashGroup.rotation.set(0.55, 0, Math.PI * 0.5 + (p - 0.5) * 0.4);
          this.slashGroup.scale.setScalar(0.85 + p * 0.45);
        } else if (this.slashMode === 'bump') {
          // Crisp upward wind-pressure shockwave arc right above the bumping platform!
          this.slashGroup.position.set(0, -0.14 + p * 0.24, -0.60);
          this.slashGroup.rotation.set(-0.35, 0, Math.PI * 0.5);
          this.slashGroup.scale.setScalar(0.62 + p * 0.42);
        } else {
          // Bold diagonal anime spike crescent slicing straight through center reticle!
          this.slashGroup.position.set(0.04 + this.wristSnapDir * 0.14, 0.08 - p * 0.26, -0.60);
          this.slashGroup.rotation.set(0.18, -0.28 + this.wristSnapDir * 0.45, -0.58 - p * 1.18);
          this.slashGroup.scale.setScalar(0.76 + p * 0.54);
        }
      }
    }
  }
}
