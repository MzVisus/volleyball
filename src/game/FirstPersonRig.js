import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { characterModels } from './CharacterModelLibrary.js';

/**
 * Pure `@pixiv/three-vrm` First-Person Arms Viewmodel (ZERO Procedural Geometric Cylinder/Sphere Arms!)
 * - Instantiates the Hero's actual imported `.vrm` model under the Main Camera, hides Head/Face/Hair/Legs,
 *   and drives Left/Right UpperArm, LowerArm, and Hand VRM Humanoid bones!
 * - Preserves living camera look sway, breathing micro-motion, sprint arm swing, serve hold palm ball locking,
 *   and white anime wind-pressure slash arcs!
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
    this.slashMainMesh = new THREE.Mesh(this._createCrescentGeo(0.58, 0.13, Math.PI * 0.78), this.slashMainMat);
    this.slashSubMesh = new THREE.Mesh(this._createCrescentGeo(0.46, 0.06, Math.PI * 0.72), this.slashSubMat);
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

    const vrm = await characterModels.createFpvArmsVrm(this.heroGender, this.jerseyMainHex);
    if (serial !== this._loadSerial) {
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      return;
    }
    if (!vrm) return;

    this.vrm = vrm;
    this.swayGroup.add(vrm.scene);
    const h = vrm.humanoid;
    this.bones = {
      lUpper: h?.getNormalizedBoneNode('leftUpperArm'),
      lLower: h?.getNormalizedBoneNode('leftLowerArm'),
      lHand: h?.getNormalizedBoneNode('leftHand'),
      rUpper: h?.getNormalizedBoneNode('rightUpperArm'),
      rLower: h?.getNormalizedBoneNode('rightLowerArm'),
      rHand: h?.getNormalizedBoneNode('rightHand'),
    };
  }

  setHeroGender(gender = 'male') {
    const next = gender === 'female' ? 'female' : 'male';
    if (next === this.heroGender && this.vrm) return;
    this.heroGender = next;
    this._reloadHeroVrmArms();
  }

  setHeroAppearance(profile = {}) {
    let needsReload = false;
    if (profile.jerseyMain && profile.jerseyMain !== this.jerseyMainHex) {
      this.jerseyMainHex = profile.jerseyMain;
      needsReload = true;
    }
    if (profile.gender && profile.gender !== this.heroGender) {
      this.heroGender = profile.gender === 'female' ? 'female' : 'male';
      needsReload = true;
    }
    if (needsReload) this._reloadHeroVrmArms();
  }

  triggerExertion() {
    // Reserved hook for future VRM shader exertion parameters
  }

  /**
   * Returns exact world position directly on top of the VRM Hero's left hand for Serve Hold!
   */
  getServeHandBallPosition(out = new THREE.Vector3(), ballRadius = 0.105) {
    this.camera.updateMatrixWorld(true);
    if (this.bones.lHand) {
      this.bones.lHand.updateMatrixWorld(true);
      this.bones.lHand.getWorldPosition(out);
      out.y += ballRadius + 0.025;
      return out;
    }
    // Fallback camera-relative anchor if VRM is not yet loaded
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
    this.swayGroup.position.set(this.swayPos.x, this.swayPos.y + breathWave * 0.006, 0);
    this.swayGroup.rotation.set(breathWave * 0.01, this.swayRot.y, this.swayRot.z);

    // 2. Athletic Stride Arm Swing
    const effectiveMove = isServeTossPhase && !isAirborne ? Math.max(moveSpeedRatio, 0.58) : moveSpeedRatio;
    const isMoving = effectiveMove > 0.06 && !isAirborne && !isDiving && !isBlocking && !isHoldingServe;
    this.strideBlend = THREE.MathUtils.lerp(this.strideBlend, isMoving ? effectiveMove : 0, Math.min(1, dt * 10));
    const strideFreq = (7.4 + effectiveMove * 4.6) * (isSprinting || isServeTossPhase ? 1.18 : 1.0);
    if (this.strideBlend > 0.02) this.stridePhase += dt * strideFreq;
    const swingSin = Math.sin(this.stridePhase) * this.strideBlend;

    // 3. Drive VRM Humanoid Arm Bones!
    if (this.vrm) {
      const b = this.bones;
      const isReceiveReady = isCrouching || isHoldingReceive || (isRightMouseDown && !isAirborne && !isHoldingServe);
      const idlePalmUp = 1.0 - THREE.MathUtils.clamp(this.strideBlend * 2.2, 0, 1);

      let lUpX = -0.35 + swingSin * 0.48;
      let rUpX = -0.35 - swingSin * 0.48;
      let lUpZ = -0.92;
      let rUpZ = 0.92;
      let lLowY = -0.95 - Math.max(0, swingSin) * 0.28;
      let rLowY = 0.95 + Math.max(0, -swingSin) * 0.28;
      let lHandZ = THREE.MathUtils.lerp(0.0, 0.75, idlePalmUp);
      let rHandZ = THREE.MathUtils.lerp(0.0, -0.75, idlePalmUp);

      // Hide Right Arm while holding serve ball!
      if (b.rUpper) b.rUpper.scale.setScalar(isHoldingServe ? 0.0001 : 1.0);

      if (isHoldingServe) {
        lUpX = -0.82 + tossCharge * 0.22;
        lUpZ = -0.45;
        lLowY = -0.35;
        lHandZ = 1.15;
      } else if (isBlocking) {
        lUpZ = 1.28;
        rUpZ = -1.28;
        lUpX = -0.35;
        rUpX = -0.35;
        lLowY = -0.08;
        rLowY = 0.08;
      } else if (isDiving) {
        lUpX = -1.55;
        rUpX = -1.55;
        lUpZ = -0.35;
        rUpZ = 0.35;
        lLowY = -0.05;
        rLowY = 0.05;
      } else if (isReceiveReady || this.bumpAnim > 0) {
        const lift = Math.sin(this.bumpAnim * Math.PI) * 0.52;
        lUpX = -0.95 - lift;
        rUpX = -0.95 - lift;
        lUpZ = -0.58 + lateralReach * 0.25;
        rUpZ = 0.58 + lateralReach * 0.25;
        lLowY = -0.18;
        rLowY = 0.18;
      } else if (this.spikeAnim > 0) {
        const p = 1 - this.spikeAnim;
        rUpZ = THREE.MathUtils.lerp(-1.25, 0.55, p);
        rUpX = THREE.MathUtils.lerp(-0.45, -1.65, Math.sin(p * Math.PI));
        rLowY = THREE.MathUtils.lerp(1.15, 0.08, Math.min(1, p * 1.6));
      } else if (this.setAnim > 0) {
        const s = Math.sin(this.setAnim * Math.PI);
        lUpZ = THREE.MathUtils.lerp(lUpZ, 0.78, s);
        rUpZ = THREE.MathUtils.lerp(rUpZ, -0.78, s);
        lUpX = THREE.MathUtils.lerp(lUpX, -1.15, s);
        rUpX = THREE.MathUtils.lerp(rUpX, -1.15, s);
      }

      const lerp = Math.min(1, dt * 18);
      if (b.lUpper) {
        b.lUpper.rotation.x = THREE.MathUtils.lerp(b.lUpper.rotation.x, lUpX, lerp);
        b.lUpper.rotation.z = THREE.MathUtils.lerp(b.lUpper.rotation.z, lUpZ, lerp);
      }
      if (b.rUpper) {
        b.rUpper.rotation.x = THREE.MathUtils.lerp(b.rUpper.rotation.x, rUpX, lerp);
        b.rUpper.rotation.z = THREE.MathUtils.lerp(b.rUpper.rotation.z, rUpZ, lerp);
      }
      if (b.lLower) b.lLower.rotation.y = THREE.MathUtils.lerp(b.lLower.rotation.y, lLowY, lerp);
      if (b.rLower) b.rLower.rotation.y = THREE.MathUtils.lerp(b.rLower.rotation.y, rLowY, lerp);
      if (b.lHand) b.lHand.rotation.z = THREE.MathUtils.lerp(b.lHand.rotation.z, lHandZ, lerp);
      if (b.rHand) b.rHand.rotation.z = THREE.MathUtils.lerp(b.rHand.rotation.z, rHandZ, lerp);

      this.vrm.update(dt);
    }

    // 4. White Wind-Pressure Slash Arc
    if (isDiving && !this.wasDiving) {
      this.slashAnim = 1.0;
      this.slashMode = 'dive';
    }
    this.wasDiving = isDiving;

    if (this.slashAnim > 0) {
      this.slashAnim = Math.max(0, this.slashAnim - dt * (this.slashMode === 'dive' ? 4.4 : 5.6));
      if (this.slashAnim <= 0) {
        this.slashGroup.visible = false;
      } else {
        this.slashGroup.visible = true;
        const p = 1 - this.slashAnim;
        const fade = Math.sin(this.slashAnim * Math.PI * 0.85);
        this.slashMainMat.opacity = Math.min(0.95, fade * 0.92);
        this.slashSubMat.opacity = Math.min(0.75, fade * 0.72);
        if (this.slashMode === 'dive') {
          this.slashGroup.position.set(0, -0.22, -0.68 - p * 0.18);
          this.slashGroup.rotation.set(0.55, 0, Math.PI * 0.5 + (p - 0.5) * 0.4);
          this.slashGroup.scale.setScalar(0.85 + p * 0.45);
        } else {
          this.slashGroup.position.set(0.08 + this.wristSnapDir * 0.14, 0.06 - p * 0.28, -0.64);
          this.slashGroup.rotation.set(0.22, -0.35 + this.wristSnapDir * 0.45, -0.65 - p * 1.15);
          this.slashGroup.scale.setScalar(0.72 + p * 0.52);
        }
      }
    }
  }
}
