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
  // - Right arm deeply retracted back-right, rightHand extended backward ~40° (-0.70 rad, Wrist Extension) with 5 fingers spread!
  bowL: [-0.28, -0.89, 0.12, 0, 0, 0, 0, 0, 0],
  bowR: [-0.64, 0.15, 0.68, 0.1, 1.74, 0.03, -0.22, -0.18, -0.7],
  // === Rebuilt Topspin/Curve Spike (3-Stage Whip-Wrap, VRM 1.0 FK-Verified!) ===
  // 1) Impact Peak: rightUpperArm ~158° overhead, rightLowerArm STRICTLY [0,0,0] straight,
  //    rightHand snaps fiercely toward palm (+1.18 rad = +68° Wrist Flexion; +15° extra on topspin, ±20° roll on side cut)!
  impactR: [0.36, 1.48, -1.46, 0, 0, 0, 0, 0, 1.18],
  // 2) Mid-Swing Follow-Through (keeps downward wrist flexion inertia + 3 hitOffset.x cut trajectories):
  //    - Center (|hitOffset.x| <= 0.2): standard diagonal sweep to down-left
  //    - Cut Left Half (hitOffset.x < -0.2, curve right): outward inside-out sweep to right/down-right
  //    - Cut Right Half (hitOffset.x > 0.2, curve left): wide cross-body pull to far down-left
  midCenterR: [-0.22, 1.88, 0.14, 0, 0.06, 0, 0, 0.14, 0.96],
  midCutLeftR: [-0.2, 1.02, 0.18, 0, 0.05, 0, -0.35, -0.12, 0.88],
  midCutRightR: [-0.24, 2.24, 0.12, 0, 0.14, 0, 0.35, 0.2, 0.96],
  // 3) Exit Off-Screen Below Bottom Edge (ndcY < -2.8, maintains wrist flexion inertia, held 0.15s!)
  exitCenterR: [-0.08, 1.72, 1.24, 0, 0.34, 0, 0, 0.12, 0.68],
  exitCutLeftR: [-0.1, 0.32, 1.3, 0, 0.18, 0, -0.28, -0.08, 0.64],
  exitCutRightR: [-0.05, 2.15, 1.16, 0, 0.46, 0, 0.28, 0.16, 0.7],
  // === Floater Mode (Zero-Spin Flat Paddle Horizontal Punch-Stop, FK-Verified!) ===
  // Wrist STRICTLY LOCKED at -18° extension (-0.31 rad, NEVER flexes down), fingers 0° flat board!
  // Constant vertical Y height (ΔY ~ -0.03m), +31 cm crisp horizontal forward Z punch & dead-stop brake!
  floatStartR: [-0.6, 0.5, -0.15, -0.4, 1.75, 0, 0, 0, -0.31],
  floatPunchR: [0.15, 1.75, -0.65, 0.4, 0, 0, 0, 0, -0.31],
  // 4) Left Aiming Arm Simultaneous Rapid Drop & Exit Off Bottom-Left Screen!
  pullExitL: [0.32, -0.35, -1.32, 0, -0.55, 0, -1.57, 0, 0],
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
    this.spikeTimer = 0;
    this.spikeDuration = 0.58;
    this.spikeHitOffsetX = 0;
    this.spikeHitOffsetY = 0;
    this.spikeShotMode = 'spike';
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
      rFingers: {
        thumbMeta: h?.getNormalizedBoneNode('rightThumbMetacarpal'),
        thumbProx: h?.getNormalizedBoneNode('rightThumbProximal'),
        thumbDist: h?.getNormalizedBoneNode('rightThumbDistal'),
        indexProx: h?.getNormalizedBoneNode('rightIndexProximal'),
        indexInter: h?.getNormalizedBoneNode('rightIndexIntermediate'),
        indexDist: h?.getNormalizedBoneNode('rightIndexDistal'),
        middleProx: h?.getNormalizedBoneNode('rightMiddleProximal'),
        middleInter: h?.getNormalizedBoneNode('rightMiddleIntermediate'),
        middleDist: h?.getNormalizedBoneNode('rightMiddleDistal'),
        ringProx: h?.getNormalizedBoneNode('rightRingProximal'),
        ringInter: h?.getNormalizedBoneNode('rightRingIntermediate'),
        ringDist: h?.getNormalizedBoneNode('rightRingDistal'),
        littleProx: h?.getNormalizedBoneNode('rightLittleProximal'),
        littleInter: h?.getNormalizedBoneNode('rightLittleIntermediate'),
        littleDist: h?.getNormalizedBoneNode('rightLittleDistal'),
      },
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

  /**
   * Drives all 15 VRM 1.0 normalized right-hand finger bones:
   * - 'floater': 0° completely straight & tightly closed ("rigid flat paddle board")
   * - 'spread' : 0° straight & fingers fanned wide open (backswing charge)
   * - 'wrap'   : Proximal & Intermediate curled ~31° (+0.54 rad) toward palm (cupped ball-wrap arch on spike impact)
   * - 'idle'   : gentle natural relaxed curve
   */
  _driveRightFingers(mode = 'idle', lerp = 0.35) {
    const f = this.bones.rFingers;
    if (!f) return;
    const setBone = (node, rx, ry, rz) => {
      if (!node) return;
      node.rotation.x = THREE.MathUtils.lerp(node.rotation.x, rx, lerp);
      node.rotation.y = THREE.MathUtils.lerp(node.rotation.y, ry, lerp);
      node.rotation.z = THREE.MathUtils.lerp(node.rotation.z, rz, lerp);
    };

    if (mode === 'floater') {
      // Strictly 0° straight & tightly adducted together into a flat stiff striking paddle!
      setBone(f.thumbMeta, 0, 0, 0);
      setBone(f.thumbProx, 0, 0, 0);
      setBone(f.thumbDist, 0, 0, 0);
      setBone(f.indexProx, 0, 0, 0);
      setBone(f.indexInter, 0, 0, 0);
      setBone(f.indexDist, 0, 0, 0);
      setBone(f.middleProx, 0, 0, 0);
      setBone(f.middleInter, 0, 0, 0);
      setBone(f.middleDist, 0, 0, 0);
      setBone(f.ringProx, 0, 0, 0);
      setBone(f.ringInter, 0, 0, 0);
      setBone(f.ringDist, 0, 0, 0);
      setBone(f.littleProx, 0, 0, 0);
      setBone(f.littleInter, 0, 0, 0);
      setBone(f.littleDist, 0, 0, 0);
    } else if (mode === 'spread') {
      // Five fingers completely straight & fanned open during backswing charge!
      setBone(f.thumbMeta, 0, -0.22, -0.14);
      setBone(f.thumbProx, 0, -0.1, 0);
      setBone(f.thumbDist, 0, 0, 0);
      setBone(f.indexProx, 0, -0.16, 0);
      setBone(f.indexInter, 0, 0, 0);
      setBone(f.indexDist, 0, 0, 0);
      setBone(f.middleProx, 0, -0.02, 0);
      setBone(f.middleInter, 0, 0, 0);
      setBone(f.middleDist, 0, 0, 0);
      setBone(f.ringProx, 0, 0.1, 0);
      setBone(f.ringInter, 0, 0, 0);
      setBone(f.ringDist, 0, 0, 0);
      setBone(f.littleProx, 0, 0.22, 0);
      setBone(f.littleInter, 0, 0, 0);
      setBone(f.littleDist, 0, 0, 0);
    } else if (mode === 'wrap') {
      // Cupped ball-wrap arch: Proximal & Intermediate curled +31° (+0.54 rad) toward palm!
      setBone(f.thumbMeta, 0.14, 0.18, 0.28);
      setBone(f.thumbProx, 0, 0.26, 0.26);
      setBone(f.thumbDist, 0, 0.18, 0.18);
      setBone(f.indexProx, 0, -0.06, 0.54);
      setBone(f.indexInter, 0, 0, 0.54);
      setBone(f.indexDist, 0, 0, 0.24);
      setBone(f.middleProx, 0, 0, 0.56);
      setBone(f.middleInter, 0, 0, 0.56);
      setBone(f.middleDist, 0, 0, 0.26);
      setBone(f.ringProx, 0, 0.04, 0.54);
      setBone(f.ringInter, 0, 0, 0.54);
      setBone(f.ringDist, 0, 0, 0.24);
      setBone(f.littleProx, 0, 0.1, 0.52);
      setBone(f.littleInter, 0, 0, 0.52);
      setBone(f.littleDist, 0, 0, 0.22);
    } else {
      // Natural relaxed idle posture
      setBone(f.thumbMeta, 0.04, 0.06, 0.08);
      setBone(f.thumbProx, 0, 0.08, 0.08);
      setBone(f.thumbDist, 0, 0.05, 0.05);
      setBone(f.indexProx, 0, 0, 0.14);
      setBone(f.indexInter, 0, 0, 0.16);
      setBone(f.indexDist, 0, 0, 0.08);
      setBone(f.middleProx, 0, 0, 0.16);
      setBone(f.middleInter, 0, 0, 0.18);
      setBone(f.middleDist, 0, 0, 0.08);
      setBone(f.ringProx, 0, 0, 0.18);
      setBone(f.ringInter, 0, 0, 0.2);
      setBone(f.ringDist, 0, 0, 0.08);
      setBone(f.littleProx, 0, 0, 0.2);
      setBone(f.littleInter, 0, 0, 0.22);
      setBone(f.littleDist, 0, 0, 0.1);
    }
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
      this._enforceMatteArmMaterials();
    }
  }

  _enforceMatteArmMaterials() {
    if (!this.vrm?.scene) return;
    const applyMatte = (m) => {
      if (!m) return;
      if ('roughness' in m) m.roughness = 0.92;
      if ('metalness' in m) m.metalness = 0.0;
      if ('envMapIntensity' in m) m.envMapIntensity = 0.1;
      if ('clearcoat' in m) m.clearcoat = 0.0;
      if ('specularIntensity' in m) m.specularIntensity = 0.0;
      if ('shininess' in m) m.shininess = 0;
      if (m.matcapFactor && m.matcapFactor.setHex) m.matcapFactor.setHex(0x000000);
      if ('matcapTexture' in m) m.matcapTexture = null;
      if (m.parametricRimColorFactor && m.parametricRimColorFactor.setHex) m.parametricRimColorFactor.setHex(0x000000);
      if ('rimLightingMixFactor' in m) m.rimLightingMixFactor = 0.0;
      if ('parametricRimLiftFactor' in m) m.parametricRimLiftFactor = 0.0;
      if ('giEqualizationFactor' in m) m.giEqualizationFactor = 0.88;
      m.needsUpdate = true;
    };
    this.vrm.scene.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        if (Array.isArray(obj.material)) obj.material.forEach(applyMatte);
        else applyMatte(obj.material);
      }
    });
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

  triggerSpike(wristDir = 0, hitOffsetX = 0, hitOffsetY = 0, shotMode = 'spike') {
    if (shotMode === 'floater') {
      this.triggerFloater();
      return;
    }
    this.spikeDuration = 0.58;
    this.spikeTimer = this.spikeDuration;
    this.spikeAnim = 1.0;
    this.spikeShotMode = 'spike';
    this.wristSnapDir = wristDir;
    // Combine reticle hitOffset.x with intentional wrist-flick cut direction
    const combinedOffset = THREE.MathUtils.clamp(hitOffsetX + wristDir * 0.45, -1.0, 1.0);
    this.spikeHitOffsetX = combinedOffset;
    this.spikeHitOffsetY = THREE.MathUtils.clamp(hitOffsetY, -1.0, 1.0);
    this.slashAnim = 1.0;
    this.slashMode = 'spike';
    this.animState = 'SPIKE';
  }

  /**
   * Triggers Floater Serve / Floater Hit animation:
   * Rigid flat paddle hand (wrist locked at -18° extension, 5 fingers 0° straight),
   * constant-height horizontal Z forward punch (~30 cm) + dead-stop brake freeze (Punch Stop)!
   */
  triggerFloater() {
    this.spikeDuration = 0.56;
    this.spikeTimer = this.spikeDuration;
    this.spikeAnim = 1.0;
    this.spikeShotMode = 'floater';
    this.wristSnapDir = 0;
    this.spikeHitOffsetX = 0;
    this.spikeHitOffsetY = 0;
    this.slashAnim = 0.85;
    this.slashMode = 'floater';
    this.animState = 'FLOATER';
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
    if (this.spikeTimer > 0) {
      this.spikeTimer = Math.max(0, this.spikeTimer - dt);
      this.spikeAnim = this.spikeTimer / this.spikeDuration;
    } else {
      this.spikeAnim = 0;
    }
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
      fatigueFactor = 0,
      isExhausted = false,
      time = 0,
    } = state;

    // 1. Living Look Sway + Fatigue-Accelerated Breathing Float (heavy panting when exhausted < 15%!)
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

    const breathFreq = isExhausted ? 6.0 : 2.1 + fatigueFactor * 2.6;
    const breathAmp = isExhausted ? 2.5 : 1.0 + fatigueFactor * 0.9;
    this._breathPhase = (this._breathPhase || 0) + dt * breathFreq;
    const breathWave = Math.sin(this._breathPhase);
    const recoilZ = this.recoilJolt * 0.09;
    this.swayGroup.position.set(this.swayPos.x, this.swayPos.y + breathWave * 0.006 * breathAmp, recoilZ);
    this.swayGroup.rotation.set(breathWave * 0.01 * breathAmp, this.swayRot.y, this.swayRot.z);

    // 2. Athletic Alternating Vertical Arm Pump Phase (amplified on Sprint / Approach Run!)
    const effectiveMove = isServeTossPhase && !isAirborne ? Math.max(moveSpeedRatio, 0.58) : moveSpeedRatio;
    const isMoving = effectiveMove > 0.06 && !isAirborne && !isDiving && !isBlocking && !isHoldingServe;
    this.strideBlend = THREE.MathUtils.lerp(this.strideBlend, isMoving ? effectiveMove : 0, Math.min(1, dt * 10));
    const sprintFactor = isSprinting || isServeTossPhase ? 1.0 : THREE.MathUtils.clamp((effectiveMove - 0.55) / 0.45, 0, 1);
    const strideFreq = (7.4 + effectiveMove * 4.6) * (1.0 + sprintFactor * 0.18);
    if (this.strideBlend > 0.02) this.stridePhase += dt * strideFreq;
    const swingSin = Math.sin(this.stridePhase) * this.strideBlend;

    // Subtle vertical running cadence bob so sprint vertical arm drive feels crisp & physical
    const runVertBob = Math.abs(Math.sin(this.stridePhase)) * (0.016 + sprintFactor * 0.014) * this.strideBlend;
    this.swayGroup.position.y += runVertBob;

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
      // RUN    : Strong Vertical Arm Pump — forward hand pumps UP into lower-mid FOV (ndcY ~ -0.24 / -0.10 sprint),
      //          backswing arm sinks cleanly below bottom screen edge (ndcY < -1.5), zero center-reticle occlusion!
      // BUMP   : both arms STRAIGHT & pressed together low-centre, forearms form the tilted platform (follows mouse).
      // SET    : both hands raised to the upper-left / upper-right of the screen in an overhead-set triangle.
      // BOW    : airborne - LEFT hand points forward-up at the ball, RIGHT hand cocked high behind the head.
      // SWING  : RIGHT hand whips from behind the head straight across the centre reticle.
      const pumpAmp = 1.0 + sprintFactor * 0.30;
      const lFwd = Math.max(0, swingSin);
      const lBack = Math.max(0, -swingSin);
      const rFwd = Math.max(0, -swingSin);
      const rBack = Math.max(0, swingSin);

      let L = [
        THREE.MathUtils.lerp((-0.12 * lFwd + 0.18 * lBack) * pumpAmp, 0, idlePalmUp),
        THREE.MathUtils.lerp(-1.06 - lFwd * 0.14 * pumpAmp + lBack * 0.24 * pumpAmp, -1.25, idlePalmUp),
        THREE.MathUtils.lerp(-0.54 + lFwd * 0.22 * pumpAmp - lBack * 0.26 * pumpAmp, -0.35, idlePalmUp),
        0,
        THREE.MathUtils.lerp(-0.34 - lFwd * 0.24 * pumpAmp + lBack * 0.12 * pumpAmp, -0.22, idlePalmUp),
        THREE.MathUtils.lerp(0.14 + lFwd * 0.20 * pumpAmp - lBack * 0.22 * pumpAmp, 0.14, idlePalmUp),
        THREE.MathUtils.lerp(-1.57, -3.05, idlePalmUp),
        0,
        0,
      ];
      let R = [
        THREE.MathUtils.lerp((-0.12 * rFwd + 0.18 * rBack) * pumpAmp, 0, idlePalmUp),
        THREE.MathUtils.lerp(1.06 + rFwd * 0.14 * pumpAmp - rBack * 0.24 * pumpAmp, 1.25, idlePalmUp),
        THREE.MathUtils.lerp(0.54 - rFwd * 0.22 * pumpAmp + rBack * 0.26 * pumpAmp, 0.35, idlePalmUp),
        0,
        THREE.MathUtils.lerp(0.34 + rFwd * 0.24 * pumpAmp - rBack * 0.12 * pumpAmp, 0.22, idlePalmUp),
        THREE.MathUtils.lerp(-0.14 - rFwd * 0.20 * pumpAmp + rBack * 0.22 * pumpAmp, -0.14, idlePalmUp),
        THREE.MathUtils.lerp(-1.57, -3.05, idlePalmUp),
        0,
        0,
      ];
      let bumpMode = false;
      let fingerMode = 'idle';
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
      } else if (this.spikeTimer > 0 && this.spikeShotMode === 'floater') {
        // === FLOATER MODE: LOCKED FLAT-PADDLE WRIST (-18° EXT) + HORIZONTAL Z FORWARD PUNCH-STOP! ===
        // Timeline (0.56s):
        //   0.00s -> 0.08s : Crisp cock at strike height (floatStartR)
        //   0.08s -> 0.18s : Short explosive horizontal Z punch (+31cm, constant Y height -> floatPunchR)
        //   0.18s -> 0.40s : INSTANT PUNCH-STOP FREEZE (flat rigid palm stops dead on ball center, NO downward follow-through!)
        //   0.40s -> 0.56s : Smooth recovery back to Ready Stance
        const elapsedFloat = this.spikeDuration - this.spikeTimer;
        const readyL = L.slice();
        const readyR = R.slice();
        fingerMode = 'floater';

        if (elapsedFloat < 0.08) {
          const u = THREE.MathUtils.smoothstep(elapsedFloat / 0.08, 0, 1);
          R = blendArm(readyR, FPV.floatStartR, u);
          L = blendArm(readyL, FPV.pullExitL, u * 0.7);
          rShY = THREE.MathUtils.lerp(0, -0.14, u);
          rShZ = THREE.MathUtils.lerp(0, 0.08, u);
        } else if (elapsedFloat < 0.18) {
          // Explosive horizontal forward flat-palm punch (+31 cm forward at constant Y height!)
          const u = THREE.MathUtils.smoothstep((elapsedFloat - 0.08) / 0.10, 0, 1);
          R = blendArm(FPV.floatStartR, FPV.floatPunchR, u);
          L = blendArm(readyL, FPV.pullExitL, 0.7 + u * 0.3);
          rShY = THREE.MathUtils.lerp(-0.14, 0.24, u);
          rShZ = 0.08;
          this.swayGroup.position.z -= u * 0.045;
        } else if (elapsedFloat < 0.40) {
          // Crisp Punch-Stop Freeze: hand locks flat dead-center with ZERO downward wrist snap or arm drop!
          R = FPV.floatPunchR.slice();
          L = FPV.pullExitL.slice();
          rShY = 0.24;
          rShZ = 0.08;
          this.swayGroup.position.z -= 0.045;
        } else {
          // Smooth ease-back recovery
          const rec = THREE.MathUtils.smoothstep((elapsedFloat - 0.40) / 0.16, 0, 1);
          R = blendArm(FPV.floatPunchR, readyR, rec);
          L = blendArm(FPV.pullExitL, readyL, rec);
          rShY = THREE.MathUtils.lerp(0.24, 0, rec);
          rShZ = THREE.MathUtils.lerp(0.08, 0, rec);
          if (rec > 0.5) fingerMode = 'idle';
        }
      } else if (this.spikeTimer > 0) {
        // === TOPSPIN / CURVE SPIKE: 3-STAGE WHIP-WRAP + HIT-OFFSET FOLLOW-THROUGH + 0.15s EXIT HOLD ===
        // Timeline (total 0.58s):
        //   0.00s -> 0.11s : Whip UP bowR (-40° ext, spread) -> impactR (158° straight, +68°~+83° flexion, ±20° roll, wrapped fingers!)
        //   0.11s -> 0.29s : Downward follow-through keeping wrist flexion inertia (3 cut routes via hitOffset.x!)
        //   0.29s -> 0.44s : 0.15s full-inertia HOLD completely off bottom screen edge (both hands out of sight!)
        //   0.44s -> 0.58s : Smooth ease-back recovery from below screen edge into Ready Stance!
        const elapsedSpike = this.spikeDuration - this.spikeTimer;
        const hx = this.spikeHitOffsetX;
        const hy = this.spikeHitOffsetY;
        const isCutLeft = hx < -0.2;  // Cut left half of ball (curve right) -> outward down-right follow-through!
        const isCutRight = hx > 0.2;  // Cut right half of ball (curve left) -> wide cross-body far down-left!
        // Dynamic Impact Wrist Snap modifiers:
        // - Upper-half / strong topspin (hitOffset.y > 0): +15° (+0.26 rad) extra downward wrist flexion!
        // - Left/right half cut (hitOffset.x): ±20° (±0.35 rad) wrist pronation/supination roll!
        const extraTopFlex = hy > 0 ? 0.26 * Math.min(1, hy * 1.4 + 0.4) : 0;
        const sideRollX = Math.abs(hx) > 0.15 ? Math.sign(hx) * 0.35 : 0;
        const impactR = FPV.impactR.slice();
        impactR[6] += sideRollX;
        impactR[8] += extraTopFlex;

        const midPoseR = (isCutLeft ? FPV.midCutLeftR : isCutRight ? FPV.midCutRightR : FPV.midCenterR).slice();
        midPoseR[8] += extraTopFlex * 0.55;
        const exitPoseR = (isCutLeft ? FPV.exitCutLeftR : isCutRight ? FPV.exitCutRightR : FPV.exitCenterR).slice();
        exitPoseR[8] += extraTopFlex * 0.35;

        const readyL = L.slice();
        const readyR = R.slice();

        if (elapsedSpike < 0.11) {
          // Stage 1: Whip straight UP to 158° overhead impact point (elbow 0° straight, 68°~83° downward wrist snap!)
          const u = THREE.MathUtils.smoothstep(elapsedSpike / 0.11, 0, 1);
          R = blendArm(FPV.bowR, impactR, u);
          fingerMode = u < 0.45 ? 'spread' : 'wrap';
          // Left aiming arm IMMEDIATELY starts whipping downward out of bottom-left FOV!
          const lDrop = THREE.MathUtils.smoothstep(elapsedSpike / 0.14, 0, 1);
          L = blendArm(FPV.bowL, FPV.pullExitL, lDrop);
          lShY = THREE.MathUtils.lerp(-0.28, 0.16, lDrop);
          lShZ = THREE.MathUtils.lerp(0.26, -0.24, lDrop);
          rShY = THREE.MathUtils.lerp(-0.32, 0.28, u);
          rShZ = THREE.MathUtils.lerp(0.14, 0.26, u);
        } else if (elapsedSpike < 0.29) {
          // Stage 2: High-speed downward follow-through keeping downward wrist flexion inertia!
          fingerMode = 'wrap';
          const ft = (elapsedSpike - 0.11) / 0.18;
          if (ft < 0.46) {
            const s1 = THREE.MathUtils.smoothstep(ft / 0.46, 0, 1);
            R = blendArm(impactR, midPoseR, s1);
          } else {
            const s2 = THREE.MathUtils.smoothstep((ft - 0.46) / 0.54, 0, 1);
            R = blendArm(midPoseR, exitPoseR, s2);
          }
          // Left arm finishes dropping completely off bottom-left FOV!
          const lDrop = THREE.MathUtils.smoothstep(elapsedSpike / 0.15, 0, 1);
          L = blendArm(FPV.bowL, FPV.pullExitL, lDrop);
          lShY = 0.16;
          lShZ = -0.24;
          rShY = THREE.MathUtils.lerp(0.28, isCutLeft ? -0.1 : 0.34, ft);
          rShZ = THREE.MathUtils.lerp(0.26, -0.28, ft);
        } else if (elapsedSpike < 0.44) {
          // Stage 3: 0.15s Full-Power Follow-Through Exit Hold (BOTH arms completely below bottom screen edge!)
          fingerMode = 'wrap';
          R = exitPoseR.slice();
          L = FPV.pullExitL.slice();
          lShY = 0.14;
          lShZ = -0.24;
          rShY = isCutLeft ? -0.08 : 0.28;
          rShZ = -0.28;
        } else {
          // Stage 4: Smooth recovery back up into Ready Stance
          fingerMode = 'idle';
          const rec = THREE.MathUtils.smoothstep((elapsedSpike - 0.44) / 0.14, 0, 1);
          R = blendArm(exitPoseR, readyR, rec);
          L = blendArm(FPV.pullExitL, readyL, rec);
          lShY = THREE.MathUtils.lerp(0.14, 0, rec);
          lShZ = THREE.MathUtils.lerp(-0.24, 0, rec);
          rShY = THREE.MathUtils.lerp(isCutLeft ? -0.08 : 0.28, 0, rec);
          rShZ = THREE.MathUtils.lerp(-0.28, 0, rec);
        }
      } else if (isAirborne && this.setAnim <= 0) {
        // === AIRBORNE CLAVICLE-COUPLED BOW: Left 100% straight aiming arm + Right backswing (-40° wrist ext + 5 fingers spread!) ===
        fingerMode = 'spread';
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

      const lerpRate = this.spikeTimer > 0 ? 36 : 20;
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
      this._driveRightFingers(fingerMode, Math.min(1, dt * 28));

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
        } else if (this.slashMode === 'floater') {
          // Crisp flat horizontal forward punch shockwave at constant strike height (NO downward whip arc!)
          this.slashGroup.position.set(0.10, 0.16, -0.58 - p * 0.22);
          this.slashGroup.rotation.set(0.05, 0, Math.PI * 0.5);
          this.slashGroup.scale.setScalar(0.45 + p * 0.38);
        } else {
          // Bold anime spike crescent aligned to the exact hitOffset.x follow-through path!
          const hx = this.spikeHitOffsetX;
          const cutXShift = hx < -0.2 ? 0.22 : hx > 0.2 ? -0.18 : 0.02;
          const cutRotZ = hx < -0.2 ? -0.15 : hx > 0.2 ? -0.92 : -0.58;
          this.slashGroup.position.set(cutXShift + this.wristSnapDir * 0.1, 0.14 - p * 0.34, -0.60);
          this.slashGroup.rotation.set(0.18, -0.22 + hx * 0.45, cutRotZ - p * 1.18);
          this.slashGroup.scale.setScalar(0.76 + p * 0.54);
        }
      }
    }
  }
}
