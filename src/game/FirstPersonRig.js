import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { characterModels, applyVrmMaterialStyling } from './CharacterModelLibrary.js';

/**
 * Forward-kinematics-verified FPS viewmodel arm poses (VRM 1.0 normalized bones, camera-space framing).
 * Layout: [upper.x, upper.y, upper.z,  lower.x, lower.y, lower.z,  hand.x, hand.y, hand.z]
 */
const FPV = {
  // Straight arms pressed together low-centre (bend 0°); forearm twist turns the flat inner forearm UP
  bumpL: [-0.84, 0.87, -1.93, 0, 0, 0, -0.65, 0.3, -0.03],
  bumpR: [-0.84, -0.87, 1.93, 0, 0, 0, -0.65, -0.3, 0.03],
  // Photo-Accurate Overhead Set (matches real FPV Mikasa setting reference photo!):
  // Wrists frame lower-left/right (±0.31, -0.08), fingers point UP & inward (±0.23, +0.32), backs of hands face camera!
  setL: [-0.92, -0.14, -1.13, -0.1, -1.22, 0.08, 0.79, -0.6, 0.6],
  setR: [-1.07, -0.14, 1.12, 0.04, 1.22, 0.09, 0.89, 0.6, -0.6],
  // Airborne Clavicle-Coupled Extreme Bow:
  // - Left arm 100% straight (0,0,0) pointing cleanly in upper-left (-0.38, +0.38) toward reticle!
  // - Right arm deeply retracted back-right (+0.88, -0.30, elbow folded 100°)!
  bowL: [-0.28, -0.89, 0.12, 0, 0, 0, 0, 0, 0],
  bowR: [-0.64, 0.15, 0.68, 0.1, 1.74, 0.03, -0.42, -0.56, -0.6],
  // 2-stage Whip Spike Arc: deep back bowR -> 130° straight overhead whipApexR (+0.13, +0.56) -> center reticle swingR (0.00, -0.11)!
  whipApexR: [0.32, 1.63, -0.93, 0, 0, 0, 0.02, 0.15, -0.42],
  swingR: [-0.12, 1.82, 0.13, 0.75, -0.07, -0.1, -0.46, 0.02, -0.5],
  pullL: [0.02, 0.25, -1.08, 0.55, -1.32, -0.15, -0.85, -0.5, -0.5],
  // 165° Straight Overhead Net Block: palms facing opponent (+0.68 Y reaching past top screen edge!)
  blockL: [-0.21, -1.66, 0.48, 0, 0, 0, -0.08, 0.28, 0.6],
  blockR: [-0.01, 1.62, -0.67, 0, 0, 0, 0.05, -0.04, -0.6],
  // Horizontal Diving Save: straight outstretched lunge arms
  diveL: [0, -1.52, -0.06, 0, 0, 0, -2.75, 0, 0],
  diveR: [0, 1.52, 0.06, 0, 0, 0, -2.75, 0, 0],
};

function blendArm(a, b, t) {
  const out = new Array(9);
  for (let i = 0; i < 9; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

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
      lShoulder: h?.getNormalizedBoneNode('leftShoulder'),
      rShoulder: h?.getNormalizedBoneNode('rightShoulder'),
      lUpper: h?.getNormalizedBoneNode('leftUpperArm'),
      lLower: h?.getNormalizedBoneNode('leftLowerArm'),
      lHand: h?.getNormalizedBoneNode('leftHand'),
      rUpper: h?.getNormalizedBoneNode('rightUpperArm'),
      rLower: h?.getNormalizedBoneNode('rightLowerArm'),
      rHand: h?.getNormalizedBoneNode('rightHand'),
      rUpperRaw: h?.getRawBoneNode('rightUpperArm'),
    };
    // Immediately snap arms into verified Waist-Parallel Palms-Up Ready Stance (lowerArm.x = 0, hand.x = 3.05!)
    if (this.bones.lUpper) this.bones.lUpper.rotation.set(0, -1.25, -0.35);
    if (this.bones.rUpper) this.bones.rUpper.rotation.set(0, 1.25, 0.35);
    if (this.bones.lLower) this.bones.lLower.rotation.set(0, -0.22, 0.14);
    if (this.bones.rLower) this.bones.rLower.rotation.set(0, 0.22, -0.14);
    if (this.bones.lHand) this.bones.lHand.rotation.set(3.05, 0, 0);
    if (this.bones.rHand) this.bones.rHand.rotation.set(3.05, 0, 0);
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
      blockShift = 0,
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

      // === Forward-kinematics-verified viewmodel poses (arrays: upper xyz | lower xyz | hand xyz) ===
      // IDLE   : forearms parallel at waist, palms flat UP (hand.x = -3.05).
      // RUN    : 90deg vertical blade hands (hand.x = -1.57) with alternating sprinter pump.
      // BUMP   : both arms STRAIGHT & pressed together low-centre, forearms form the tilted platform (follows mouse).
      // SET    : both hands raised to the upper-left / upper-right of the screen in an overhead-set triangle.
      // BOW    : airborne - LEFT hand points forward-up at the ball, RIGHT hand cocked high behind the head.
      // SWING  : RIGHT hand whips from behind the head straight across the centre reticle.
      let L = [
        0,
        THREE.MathUtils.lerp(-1.15 - swingSin * 0.34, -1.25, idlePalmUp),
        THREE.MathUtils.lerp(-0.4 + swingSin * 0.24, -0.35, idlePalmUp),
        0,
        THREE.MathUtils.lerp(-0.35 - Math.max(0, swingSin) * 0.26, -0.22, idlePalmUp),
        THREE.MathUtils.lerp(0.16, 0.14, idlePalmUp),
        THREE.MathUtils.lerp(-1.57, -3.05, idlePalmUp),
        0,
        0,
      ];
      let R = [
        0,
        THREE.MathUtils.lerp(1.15 - swingSin * 0.34, 1.25, idlePalmUp),
        THREE.MathUtils.lerp(0.4 + swingSin * 0.24, 0.35, idlePalmUp),
        0,
        THREE.MathUtils.lerp(0.35 + Math.max(0, -swingSin) * 0.26, 0.22, idlePalmUp),
        THREE.MathUtils.lerp(-0.16, -0.14, idlePalmUp),
        THREE.MathUtils.lerp(-1.57, -3.05, idlePalmUp),
        0,
        0,
      ];
      let bumpMode = false;
      let lShY = 0;
      let lShZ = 0;
      let rShY = 0;
      let rShZ = 0;

      if (isHoldingServe) {
        // Single Left Hand clearly extended forward-left, palm flat UP cradling the volleyball!
        L[2] = -0.24 - tossCharge * 0.14;
        L[1] = -1.34;
        L[4] = -0.16;
        L[5] = 0.14;
        L[6] = -3.08;
        L[8] = 0.04;
      } else if (isBlocking) {
        // === 165° STRAIGHT OVERHEAD NET BLOCK: both arms straight up past top edge, palms pressing forward! ===
        L = FPV.blockL.slice();
        R = FPV.blockR.slice();
        this.swayGroup.position.x += blockShift * 0.16;
        this.swayGroup.position.y += 0.08;
      } else if (isDiving) {
        // === HORIZONTAL DIVING SAVE: straight outstretched arms lunging forward toward the ball! ===
        L = FPV.diveL.slice();
        R = FPV.diveR.slice();
        this.swayGroup.position.z -= 0.14;
        this.swayGroup.position.y += 0.04;
      } else if (this.spikeAnim > 0) {
        // === HIGHEST PRIORITY: 2-STAGE EXPLOSIVE WHIP SPIKE (Lerp 30x!) ===
        // Right clavicle surges forward; Right arm whips bowR -> 130° straight overhead whipApexR -> center reticle swingR!
        const p = 1 - this.spikeAnim;
        const surge = THREE.MathUtils.smoothstep(p, 0.0, 0.45);
        lShY = THREE.MathUtils.lerp(-0.28, 0.12, surge);
        lShZ = THREE.MathUtils.lerp(0.26, -0.08, surge);
        rShY = THREE.MathUtils.lerp(-0.32, 0.24, surge);
        rShZ = THREE.MathUtils.lerp(0.14, -0.16, surge);
        if (p < 0.34) {
          const sApex = THREE.MathUtils.smoothstep(p, 0.0, 0.34);
          R = blendArm(FPV.bowR, FPV.whipApexR, sApex);
        } else {
          const sSlash = THREE.MathUtils.smoothstep(p, 0.34, 0.72);
          R = blendArm(FPV.whipApexR, FPV.swingR, sSlash);
        }
        R[1] += this.wristSnapDir * 0.18 * THREE.MathUtils.smoothstep(p, 0.25, 0.7);
        const sL = THREE.MathUtils.smoothstep(p, 0.0, 0.62);
        L = blendArm(FPV.bowL, FPV.pullL, sL);
      } else if (isAirborne && this.setAnim <= 0) {
        // === AIRBORNE CLAVICLE-COUPLED BOW: Left 100% straight upper-left aiming arm + Right deep back-right draw! ===
        lShY = -0.28;
        lShZ = 0.26;
        rShY = -0.32;
        rShZ = 0.14;
        L = FPV.bowL.slice();
        R = FPV.bowR.slice();
      } else if (this.setAnim > 0) {
        // === PHOTO-ACCURATE OVERHEAD SET: backs of hands facing player, fingers up framing center ball, spring forward-up! ===
        const s = THREE.MathUtils.clamp(Math.sin(this.setAnim * Math.PI) * 1.32, 0, 1);
        lShY = -0.18 * s;
        lShZ = 0.14 * s;
        rShY = 0.18 * s;
        rShZ = -0.14 * s;
        L = blendArm(L, FPV.setL, s);
        R = blendArm(R, FPV.setR, s);
        // Elastic push-up & forward wrist snap during ball release!
        const snap = THREE.MathUtils.clamp((0.55 - this.setAnim) * 3.2, 0, 1) * s;
        this.swayGroup.position.y += snap * 0.075;
        this.swayGroup.position.z -= snap * 0.085;
        L[4] += 0.42 * snap;
        R[4] -= 0.42 * snap;
        L[6] -= 0.35 * snap;
        R[6] -= 0.35 * snap;
      } else if (isReceiveReady || this.bumpAnim > 0) {
        // === LOW BUMP: straight, pressed-together forearm platform low in the centre ===
        bumpMode = true;
        L = FPV.bumpL.slice();
        R = FPV.bumpR.slice();
      } else if (this.tossAnim > 0) {
        const s = Math.sin(this.tossAnim * Math.PI);
        L[2] = THREE.MathUtils.lerp(L[2], 0.34, s);
        L[1] = THREE.MathUtils.lerp(L[1], -1.36, s);
        L[4] = THREE.MathUtils.lerp(L[4], -0.12, s);
        L[5] = THREE.MathUtils.lerp(L[5], 0.24, s);
        L[6] = -3.05;
      }

      // Platform follows the mouse sideways (yaw + platform roll tilt) + upward thrust when the ball is struck
      const bumpLift = bumpMode ? Math.sin(this.bumpAnim * Math.PI) : 0;
      const yawTarget = bumpMode ? -0.26 * lateralReach : 0;
      const tiltTarget = bumpMode ? -0.18 * lateralReach : 0;
      this.bumpYaw = THREE.MathUtils.lerp(this.bumpYaw || 0, yawTarget, Math.min(1, dt * 16));
      this.bumpTilt = THREE.MathUtils.lerp(this.bumpTilt || 0, tiltTarget, Math.min(1, dt * 16));
      this.vrm.scene.rotation.y = Math.PI + this.bumpYaw;
      this.swayGroup.position.y += bumpLift * 0.06;
      this.swayGroup.position.z -= bumpLift * 0.1;
      this.swayGroup.rotation.x += bumpLift * 0.1;
      this.swayGroup.rotation.z += this.bumpTilt;

      const lerpRate = this.spikeAnim > 0 ? 30 : 20;
      const lerp = Math.min(1, dt * lerpRate);
      if (b.lShoulder) {
        b.lShoulder.rotation.y = THREE.MathUtils.lerp(b.lShoulder.rotation.y, lShY, lerp);
        b.lShoulder.rotation.z = THREE.MathUtils.lerp(b.lShoulder.rotation.z, lShZ, lerp);
      }
      if (b.rShoulder) {
        b.rShoulder.rotation.y = THREE.MathUtils.lerp(b.rShoulder.rotation.y, rShY, lerp);
        b.rShoulder.rotation.z = THREE.MathUtils.lerp(b.rShoulder.rotation.z, rShZ, lerp);
      }
      const drive = (upper, lower, hand, a) => {
        if (upper) {
          upper.rotation.x = THREE.MathUtils.lerp(upper.rotation.x, a[0], lerp);
          upper.rotation.y = THREE.MathUtils.lerp(upper.rotation.y, a[1], lerp);
          upper.rotation.z = THREE.MathUtils.lerp(upper.rotation.z, a[2], lerp);
        }
        if (lower) {
          lower.rotation.x = THREE.MathUtils.lerp(lower.rotation.x, a[3], lerp);
          lower.rotation.y = THREE.MathUtils.lerp(lower.rotation.y, a[4], lerp);
          lower.rotation.z = THREE.MathUtils.lerp(lower.rotation.z, a[5], lerp);
        }
        if (hand) {
          hand.rotation.x = THREE.MathUtils.lerp(hand.rotation.x, a[6], lerp);
          hand.rotation.y = THREE.MathUtils.lerp(hand.rotation.y, a[7], lerp);
          hand.rotation.z = THREE.MathUtils.lerp(hand.rotation.z, a[8], lerp);
        }
      };
      drive(b.lUpper, b.lLower, b.lHand, L);
      drive(b.rUpper, b.rLower, b.rHand, R);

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
