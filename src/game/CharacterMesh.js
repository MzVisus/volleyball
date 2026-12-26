import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { TEAM_PALETTES, characterModels, applyVrmMaterialStyling } from './CharacterModelLibrary.js';

const FLOOR_SURFACE_Y = 0.018;

/**
 * Forward-kinematics-verified VRM 1.0 normalized arm poses.
 * Layout: [upper.x, upper.y, upper.z,  lower.x, lower.y, lower.z,  hand.x, hand.y, hand.z]
 * (left arm; right arm is mirrored: y/z negated for upper+hand, y/z negated for lower).
 *  - bump*  : straight forearms (bend 0°), upper arm ~47° forward & squeezed inward, wrists crossed at body midline,
 *             forearm twist (lower.x + hand.x ≈ 3.05 rad) turns the flat inner forearm UP as the passing platform.
 *  - set*   : upper arm ~120° forward-up, elbow flared out & bent ~64°, palms ~15cm above/in front of the forehead
 *             forming a triangle; *Pop* = elbows extended ~29° + wrist snap.
 *  - bow*   : airborne bow-and-arrow. Left arm straight 80° forward-up (bone space), right elbow high above the
 *             shoulder & pulled behind the head with forearm cocked back.
 *  - swing* : right arm whips forward-down; left arm pulls to the ribs.
 */
const ARM_POSES = {
  bumpL: [0, -1.8, -0.23, 1.68, 0, 0, 1.37, 0, 0],
  bumpR: [0, 1.8, 0.23, 1.68, 0, 0, 1.37, 0, 0],
  bumpLiftL: [0, -1.8, -0.05, 1.68, 0, 0, 1.37, 0, 0],
  bumpLiftR: [0, 1.8, 0.05, 1.68, 0, 0, 1.37, 0, 0],
  setL: [1.23, 0.73, 0.92, 0, 1.12, 0.09, -1.36, -0.07, 0.6],
  setR: [1.23, -0.73, -0.92, 0, -1.12, -0.09, -1.36, 0.07, -0.6],
  setPopL: [1.23, 0.73, 0.92, 0, 0.5, 0.09, -0.62, -0.07, 0.6],
  setPopR: [1.23, -0.73, -0.92, 0, -0.5, -0.09, -0.62, 0.07, -0.6],
  // Airborne Extreme Clavicle-Coupled Bow-and-Arrow:
  // - Left arm: leftLowerArm=(0,0,0), leftHand=(0,0,0) STRICTLY straight, elevated 115° diagonally forward-up!
  // - Right arm: clavicle retracted deep back + rightHand extended back 40° (-0.70 rad) with 5 fingers spread!
  bowL: [0.1, -0.59, -0.1, 0, 0, 0, 0, 0, 0],
  bowR: [-1.59, -0.07, -0.09, -0.05, 1.75, -0.02, 0, 0, -0.7],
  // === 1. TOPSPIN / CURVE SPIKE (3-Stage Whip-Wrap, FK-Verified!) ===
  // - impactR: rightUpperArm ~157° overhead near ear, rightLowerArm=[0,0,0] STRICTLY straight,
  //            rightHand snaps +68° (+1.18 rad) toward palm (wrapping ball top; +15° extra on hitOffset.y > 0)!
  // - followCenterR / followCutLeftR / followCutRightR: 3 follow-through paths keeping downward wrist flexion inertia!
  impactR: [0.32, 1.42, -1.46, 0, 0, 0, 0, 0, 1.18],
  followCenterR: [0.12, 1.55, 0.96, 0, 0.25, 0, 0, 0.12, 0.88],
  followCutLeftR: [-0.12, 0.1, 1.12, 0, 0.18, 0, -0.35, -0.08, 0.85],
  followCutRightR: [0.22, 2.05, 0.88, 0, 0.38, 0, 0.35, 0.18, 0.92],
  pullExitL: [0.32, -0.22, -1.26, 0, -0.92, 0, 0, 0, 0],
  // === 2. FLOATER SERVE / FLOATER HIT (Locked -18° Extension Flat Paddle + 31cm Horizontal Punch-Stop!) ===
  floatStartR: [-0.6, 0.5, -0.15, -0.4, 1.75, 0, 0, 0, -0.31],
  floatPunchR: [0.15, 1.75, -0.65, 0.4, 0, 0, 0, 0, -0.31],
  // 165° Straight Overhead Net Block (elbow bend 0°, palms facing opponent +Z & wrists pressed forward!)
  blockL: [-0.2, -1.56, 1.15, 0, 0, 0, 0.01, -0.6, 0.04],
  blockR: [-0.11, 1.58, -1.25, 0, 0, 0, 0.02, 0.6, -0.01],
  // Horizontal Diving Save outstretched straight arms (elbow bend 0°)
  diveL: [0.13, 0.63, 1.6, 0, 0, 0, 0.71, 0.39, 0.55],
  diveR: [0.14, -0.19, -1.57, 0, 0, 0, 1.07, -0.52, -0.6],
};

function blendArm(a, b, t) {
  const out = new Array(9);
  for (let i = 0; i < 9; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

function createTagSprite(text, bgHex = '#0f172a') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(14, 10, 228, 44, 14);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 25px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.22, 0.31, 1);
  return { sprite, canvas, ctx, tex };
}

/**
 * 2D Anime Big Sweat Drop Sprite (💦) attached beside the character's forehead during `sweat` expression!
 */
function createSweatDropSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Classic anime teardrop silhouette with thick ink outline
  ctx.beginPath();
  ctx.moveTo(64, 10);
  ctx.bezierCurveTo(92, 48, 106, 74, 102, 92);
  ctx.bezierCurveTo(98, 114, 78, 122, 64, 122);
  ctx.bezierCurveTo(50, 122, 30, 114, 26, 92);
  ctx.bezierCurveTo(22, 74, 36, 48, 64, 10);
  ctx.closePath();

  const grad = ctx.createLinearGradient(44, 18, 86, 118);
  grad.addColorStop(0, '#e0f2fe');
  grad.addColorStop(0.45, '#38bdf8');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 7;
  ctx.strokeStyle = '#0f172a';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Bright glossy anime specular crescent
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(49, 76, 8, 18, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(54, 48, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.16, 0.16, 1);
  sprite.visible = false;
  return sprite;
}

/**
 * Pure `@pixiv/three-vrm` Court Character (VRM 1.0 & 0.x)
 * - Athletic VRM Bone Proportions (~1.85m Male V-taper / ~1.72m Female 8-head hourglass)
 * - Authentic Volleyball Ready Stance via `vrm.humanoid.getNormalizedBoneNode()` (ZERO T-Pose!)
 * - Real-time VRM SpringBone Hair & Clothing Physics (`vrm.update(dt)` / `vrm.springBoneManager`)
 * - Live VRM Blendshape Expressions (`happy`, `angry`, `surprised`, `sad`, `relaxed`, `aa`) + Natural Eye Blinking!
 */
export class CharacterMesh {
  constructor(scene, options) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    this.vrm = null;
    this.bones = {};
    this.faceMeshes = [];
    this.sweatSprite = null;
    this.lookTargetObj = new THREE.Object3D();
    scene.add(this.lookTargetObj);
    this._loadSerial = 0;
    this.currentExpression = options.faceStyle || 'confident';
    this._blinkTimer = 4.5 + Math.random() * 4.0;
    this._blinkDur = 0;
    this._idleSeed = Math.random() * Math.PI * 2;
    this.isShowcase = Boolean(options.hideTag);

    this.pose = 'idle';
    this.poseTimer = 0;
    this.tagTimer = 0;

    this.tag = createTagSprite(options.name || '球員', 'rgba(15, 23, 42, 0.85)');
    this.tag.sprite.position.set(0, 2.12, 0);
    this.root.add(this.tag.sprite);

    this.options = { ...options };
    this.rebuildAppearance(options);

    characterModels.onChange(() => {
      this.rebuildAppearance(this.options);
    });
  }

  /**
   * Drive real VRoid VRM Blendshape Expressions via `vrm.expressionManager.setValue()`!
   * Guarantees `blink = 0` (eyes wide open with bright highlights!) and toggles the 2D Anime Sweat Drop Sprite!
   */
  setExpression(faceStyle = 'confident') {
    this.currentExpression = faceStyle;
    this.options.faceStyle = faceStyle;
    if (this.sweatSprite) {
      this.sweatSprite.visible = faceStyle === 'sweat';
    }
    const em = this.vrm?.expressionManager;
    if (!em) return;

    [
      'happy',
      'angry',
      'sad',
      'relaxed',
      'surprised',
      'aa',
      'ih',
      'ou',
      'ee',
      'oh',
      'blink',
      'blinkLeft',
      'blinkRight',
      'neutral',
    ].forEach((name) => {
      try {
        em.setValue(name, 0);
      } catch {
        // ignore unsupported preset
      }
    });

    try {
      if (faceStyle === 'fierce') {
        // 🔥 熱血燃燒: angry (0.8) + aa (0.6) -> Sharp intense wide-open eyes + shouting mouth!
        em.setValue('angry', 0.8);
        em.setValue('aa', 0.6);
      } else if (faceStyle === 'confident') {
        // 😏 自信微笑: happy (0.7) + oh (0.2) -> Radiant sunny smile (eyes kept wide open via _applyOpenEyeFaceMorphs!)
        em.setValue('happy', 0.7);
        em.setValue('oh', 0.2);
      } else if (faceStyle === 'cool') {
        // ⚡ 專注冷靜: neutral + subtle furrowed brows (angry 0.3) -> Laser focus on ball!
        em.setValue('neutral', 1.0);
        em.setValue('angry', 0.3);
      } else if (faceStyle === 'sweat') {
        // 💦 驚訝流汗: surprised (0.9) + Big 2D Anime Sweat Drop Sprite on forehead!
        em.setValue('surprised', 0.9);
      } else {
        em.setValue('neutral', 1.0);
      }
      // Guarantee eyes open (blink = 0) whenever an expression is set!
      em.setValue('blink', 0);
      em.setValue('blinkLeft', 0);
      em.setValue('blinkRight', 0);
    } catch {
      // ignore missing preset
    }
  }

  /**
   * Fine-tune raw VRoid Face morph targets RIGHT AFTER `vrm.update(dt)`:
   * Because VRoid's `Fcl_ALL_Joy` (`happy`) squints/closes eyes at high weights, this preserves
   * wide-open sparkling anime eyes + highlights on ALL 4 expressions while keeping crisp anime brows & mouths!
   */
  _applyOpenEyeFaceMorphs(isBlinking = false) {
    if (!this.faceMeshes || this.faceMeshes.length === 0) return;
    const style = this.currentExpression;

    for (const mesh of this.faceMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (!dict || !inf) continue;

      const setM = (name, val) => {
        const idx = dict[name];
        if (idx !== undefined) inf[idx] = val;
      };

      // Always keep anime eye highlights visible and prevent accidental closed-eye states!
      setM('Fcl_EYE_Highlight_Hide', 0);
      setM('Fcl_EYE_Iris_Hide', 0);
      if (!isBlinking) {
        setM('Fcl_EYE_Close', 0);
        setM('Fcl_EYE_Close_L', 0);
        setM('Fcl_EYE_Close_R', 0);
      }

      if (style === 'confident') {
        // Prevent Fcl_ALL_Joy from shutting the eyes: shift joy onto mouth + cheerful brows + bright open eyes!
        setM('Fcl_ALL_Joy', 0.14);
        setM('Fcl_EYE_Joy', 0);
        setM('Fcl_MTH_Joy', 0.88);
        setM('Fcl_MTH_Up', 0.45);
        setM('Fcl_MTH_O', 0.22);
        setM('Fcl_BRW_Joy', 0.65);
        setM('Fcl_EYE_Spread', 0.24);
      } else if (style === 'fierce') {
        setM('Fcl_BRW_Angry', 0.88);
        setM('Fcl_EYE_Angry', 0.68);
        setM('Fcl_MTH_A', 0.65);
        setM('Fcl_MTH_Large', 0.35);
      } else if (style === 'sweat') {
        setM('Fcl_EYE_Surprised', 0.90);
        setM('Fcl_BRW_Surprised', 0.85);
        setM('Fcl_MTH_Surprised', 0.72);
      } else if (style === 'cool') {
        setM('Fcl_BRW_Angry', 0.42);
        setM('Fcl_EYE_Natural', 0.35);
      }
    }
  }

  /**
   * Live-update Jersey / Hair / Eye / Skin colors on an ALREADY loaded VRM without reloading the mesh!
   */
  updateLiveColors(partial = {}) {
    this.options = { ...this.options, ...partial };
    if (!this.vrm) return;
    applyVrmMaterialStyling(this.vrm, {
      team: this.options.team || 'player',
      isLibero: Boolean(this.options.isLibero),
      customPalette: this.options.customPalette || null,
      customHairTint: this.options.customHairTint || null,
      customEyeTint: this.options.customEyeTint || null,
      customSkinTint: this.options.customSkinTint || null,
    });
  }

  _clearVrm() {
    if (this.sweatSprite) {
      if (this.sweatSprite.parent) this.sweatSprite.parent.remove(this.sweatSprite);
      if (this.sweatSprite.material?.map) this.sweatSprite.material.map.dispose();
      if (this.sweatSprite.material) this.sweatSprite.material.dispose();
      this.sweatSprite = null;
    }
    if (this.vrm) {
      this.bodyGroup.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
      this.bones = {};
      this.faceMeshes = [];
    }
  }

  async rebuildAppearance(nextOptions) {
    this.options = { ...this.options, ...nextOptions };
    const {
      name = '球員',
      number = 10,
      team = 'player',
      isLibero = false,
      role = 'hero',
      gender = 'male',
      faceStyle = 'confident',
      customPalette = null,
      customHairTint = null,
      customEyeTint = null,
      customSkinTint = null,
      heightScale = 1.0,
      hideTag = false,
    } = this.options;

    this.currentExpression = faceStyle;
    this.isShowcase = Boolean(hideTag);
    const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
    this.baseName = name;
    this.teamBg = pal.tagBg || 'rgba(220, 38, 38, 0.92)';
    this._redrawTag(this.baseName, this.teamBg, '#f8fafc');
    this.tag.sprite.visible = !hideTag;
    this.tag.sprite.position.set(0, (gender === 'female' ? 1.98 : 2.10) * heightScale, 0);
    this.root.scale.setScalar(1.0);

    const serial = ++this._loadSerial;
    this._clearVrm();

    if (!characterModels.hasExternalModel(gender)) {
      return;
    }

    const vrm = await characterModels.createCourtVrm(gender, {
      team,
      isLibero,
      role,
      number,
      heightScale,
      customPalette,
      customHairTint,
      customEyeTint,
      customSkinTint,
    });

    if (serial !== this._loadSerial) {
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      return;
    }
    if (!vrm) return;

    this.vrm = vrm;
    this.vrm.scene.position.y += FLOOR_SURFACE_Y;
    this.bodyGroup.add(vrm.scene);

    // Measure real (scaled) thigh & shin lengths so crouch hip-drop keeps the soles exactly on the floor
    this.root.updateMatrixWorld(true);
    {
      const hr = vrm.humanoid;
      const pUp = hr?.getRawBoneNode('leftUpperLeg')?.getWorldPosition(new THREE.Vector3());
      const pLo = hr?.getRawBoneNode('leftLowerLeg')?.getWorldPosition(new THREE.Vector3());
      const pFt = hr?.getRawBoneNode('leftFoot')?.getWorldPosition(new THREE.Vector3());
      if (pUp && pLo && pFt) {
        this.legThigh = pUp.distanceTo(pLo);
        this.legShin = pLo.distanceTo(pFt);
      }
    }

    // Collect Face meshes with morph targets for open-eye safeguard
    this.faceMeshes = [];
    vrm.scene.traverse((obj) => {
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        this.faceMeshes.push(obj);
      }
    });

    // Attach 2D Anime Sweat Drop Sprite beside the forehead on the raw head bone!
    const rawHead = vrm.humanoid?.getRawBoneNode('head');
    if (rawHead) {
      this.sweatSprite = createSweatDropSprite();
      this.sweatSprite.position.set(0.125, 0.13, 0.10);
      this.sweatSprite.visible = this.currentExpression === 'sweat';
      rawHead.add(this.sweatSprite);
    }

    const h = vrm.humanoid;
    this.bones = {
      hips: h?.getNormalizedBoneNode('hips'),
      spine: h?.getNormalizedBoneNode('spine'),
      chest: h?.getNormalizedBoneNode('chest'),
      neck: h?.getNormalizedBoneNode('neck'),
      head: h?.getNormalizedBoneNode('head'),
      lShoulder: h?.getNormalizedBoneNode('leftShoulder'),
      rShoulder: h?.getNormalizedBoneNode('rightShoulder'),
      lUpperArm: h?.getNormalizedBoneNode('leftUpperArm'),
      lLowerArm: h?.getNormalizedBoneNode('leftLowerArm'),
      lHand: h?.getNormalizedBoneNode('leftHand'),
      rUpperArm: h?.getNormalizedBoneNode('rightUpperArm'),
      rLowerArm: h?.getNormalizedBoneNode('rightLowerArm'),
      rHand: h?.getNormalizedBoneNode('rightHand'),
      rLowerRaw: h?.getRawBoneNode('rightLowerArm'),
      rHandRaw: h?.getRawBoneNode('rightHand'),
      lUpperLeg: h?.getNormalizedBoneNode('leftUpperLeg'),
      lLowerLeg: h?.getNormalizedBoneNode('leftLowerLeg'),
      lFoot: h?.getNormalizedBoneNode('leftFoot'),
      rUpperLeg: h?.getNormalizedBoneNode('rightUpperLeg'),
      rLowerLeg: h?.getNormalizedBoneNode('rightLowerLeg'),
      rFoot: h?.getNormalizedBoneNode('rightFoot'),
      // Right-hand 5 finger normalized bones for Backswing Spread / Topspin Cupped Wrap / Floater Stiff Paddle!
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

    // Bind VRM LookAt eye tracker to our dynamic target object (tracks volleyball in match!)
    if (this.vrm.lookAt) {
      this.vrm.lookAt.target = this.lookTargetObj;
    }

    // Immediately snap out of T-pose into appropriate initial pose (Title Star vs Match Ready!)
    if (this.isShowcase && this.pose === 'idle') {
      this.pose = 'title_hero';
    }
    this._applyPoseImmediate();
    this.setExpression(this.currentExpression);
    this.vrm.update(0.016);
    this._applyOpenEyeFaceMorphs(false);
  }

  /**
   * Returns world position tucked snugly against the character's right forearm, palm & waist
   * so the Title Showcase volleyball is physically hugged at the waist (NEVER floating outside the palm!).
   */
  getBallCradleWorldPos(out = new THREE.Vector3(), facingYaw = 0) {
    if (this.bones.rHandRaw && this.bones.rLowerRaw) {
      this.bones.rLowerRaw.updateMatrixWorld(true);
      this.bones.rHandRaw.updateMatrixWorld(true);
      const elbow = new THREE.Vector3();
      const wrist = new THREE.Vector3();
      this.bones.rLowerRaw.getWorldPosition(elbow);
      this.bones.rHandRaw.getWorldPosition(wrist);
      // Midpoint along right forearm/palm, tucked gently inward toward waist & slightly up onto forearm!
      out.lerpVectors(elbow, wrist, 0.56);
      const inwardX = Math.cos(facingYaw);
      const inwardZ = -Math.sin(facingYaw);
      out.x += inwardX * 0.055;
      out.z += inwardZ * 0.055;
      out.y += 0.065;
      return out;
    }
    out.copy(this.root.position).add(new THREE.Vector3(-0.21, 1.12, 0.10));
    return out;
  }

  _applyPoseImmediate() {
    const b = this.bones;
    const isFemale = this.options.gender === 'female';
    if (this.pose === 'title_hero') {
      // Proud upright Star Hero Pose — Arms lowered 70-75 deg cleanly at sides, ZERO shrug, right arm cradling ball!
      if (b.spine) b.spine.rotation.set(-0.01, isFemale ? -0.10 : 0.10, isFemale ? 0.025 : 0);
      if (b.chest) b.chest.rotation.set(0, 0, 0);
      if (b.head) b.head.rotation.set(0.01, isFemale ? 0.10 : -0.10, 0);
      if (b.lUpperArm) b.lUpperArm.rotation.set(0.15, -0.20, -1.32);
      if (b.rUpperArm) b.rUpperArm.rotation.set(0.22, 0.20, 1.24);
      if (b.lLowerArm) b.lLowerArm.rotation.set(0, -0.45, 0);
      if (b.rLowerArm) b.rLowerArm.rotation.set(0, 1.38, 0);
      if (b.lHand) b.lHand.rotation.set(0, 0, 0);
      if (b.rHand) b.rHand.rotation.set(0, 0, 0);
      if (isFemale) {
        if (b.lUpperLeg) b.lUpperLeg.rotation.set(-0.10, 0.04, 0.055);
        if (b.rUpperLeg) b.rUpperLeg.rotation.set(0.03, -0.02, -0.045);
        if (b.lLowerLeg) b.lLowerLeg.rotation.set(0.12, 0, 0);
        if (b.rLowerLeg) b.rLowerLeg.rotation.set(0.03, 0, 0);
      } else {
        if (b.lUpperLeg) b.lUpperLeg.rotation.set(-0.03, 0.03, 0.075);
        if (b.rUpperLeg) b.rUpperLeg.rotation.set(-0.03, -0.03, -0.075);
        if (b.lLowerLeg) b.lLowerLeg.rotation.set(0.05, 0, 0);
        if (b.rLowerLeg) b.rLowerLeg.rotation.set(0.05, 0, 0);
      }
      this.bodyGroup.position.set(0, 0, 0);
      return;
    }

    // Match Ground Ready Stance: Arms lowered 68-72 deg, forearms bent forward in front of abdomen, palms INWARD!
    if (b.spine) b.spine.rotation.set(0.11, 0, 0);
    if (b.chest) b.chest.rotation.set(0.10, 0, 0);
    if (b.head) b.head.rotation.set(-0.18, 0, 0);

    if (isFemale) {
      if (b.lUpperArm) b.lUpperArm.rotation.set(0.22, -0.26, -1.26);
      if (b.rUpperArm) b.rUpperArm.rotation.set(0.22, 0.26, 1.26);
      if (b.lLowerArm) b.lLowerArm.rotation.set(0, -0.92, 0);
      if (b.rLowerArm) b.rLowerArm.rotation.set(0, 0.92, 0);
      if (b.lHand) b.lHand.rotation.set(0, 0, 0);
      if (b.rHand) b.rHand.rotation.set(0, 0, 0);
      if (b.lUpperLeg) b.lUpperLeg.rotation.set(-0.28, 0.025, 0.075);
      if (b.rUpperLeg) b.rUpperLeg.rotation.set(-0.28, -0.025, -0.075);
      if (b.lLowerLeg) b.lLowerLeg.rotation.set(0.54, 0, 0);
      if (b.rLowerLeg) b.rLowerLeg.rotation.set(0.54, 0, 0);
      if (b.lFoot) b.lFoot.rotation.set(-0.24, 0.04, -0.065);
      if (b.rFoot) b.rFoot.rotation.set(-0.24, -0.04, 0.065);
      this.bodyGroup.position.set(0, -0.06, 0);
    } else {
      if (b.lUpperArm) b.lUpperArm.rotation.set(0.26, -0.35, -1.18);
      if (b.rUpperArm) b.rUpperArm.rotation.set(0.26, 0.35, 1.18);
      if (b.lLowerArm) b.lLowerArm.rotation.set(0, -1.05, 0);
      if (b.rLowerArm) b.rLowerArm.rotation.set(0, 1.05, 0);
      if (b.lHand) b.lHand.rotation.set(0, 0, 0);
      if (b.rHand) b.rHand.rotation.set(0, 0, 0);
      if (b.lUpperLeg) b.lUpperLeg.rotation.set(-0.34, 0.03, 0.115);
      if (b.rUpperLeg) b.rUpperLeg.rotation.set(-0.34, -0.03, -0.115);
      if (b.lLowerLeg) b.lLowerLeg.rotation.set(0.61, 0, 0);
      if (b.rLowerLeg) b.rLowerLeg.rotation.set(0.61, 0, 0);
      if (b.lFoot) b.lFoot.rotation.set(-0.26, 0.05, -0.10);
      if (b.rFoot) b.rFoot.rotation.set(-0.26, -0.05, 0.10);
      this.bodyGroup.position.set(0, -0.078, 0);
    }
  }

  showCallout(text, duration = 1.4, bg = 'rgba(250, 204, 21, 0.95)') {
    this._redrawTag(text, bg, '#0f172a');
    this.tagTimer = duration;
  }

  _redrawTag(text, bgHex, fgHex = '#f8fafc') {
    const { ctx, tex } = this.tag;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 44, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = fgHex;
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 32);
    tex.needsUpdate = true;
  }

  /**
   * Exact vertical drop of the hips for a given thigh/knee flexion so both shoe soles stay planted on the floor
   * (thigh.x < 0 = thigh forward, knee.x > 0 = knee flexion).
   */
  _legDrop(thighX, kneeX) {
    const T = this.legThigh || 0.4;
    const S = this.legShin || 0.46;
    const t = -thighX;
    const net = kneeX + thighX;
    return Math.max(0, T + S - (T * Math.cos(t) + S * Math.cos(net)));
  }

  /** Knee flexion that gives the same hip drop for a given thigh angle (keeps the back foot on the floor in a lunge). */
  _kneeForDrop(thighX, drop) {
    const T = this.legThigh || 0.4;
    const S = this.legShin || 0.46;
    const c = THREE.MathUtils.clamp((T + S - drop - T * Math.cos(-thighX)) / S, -1, 1);
    return Math.acos(c) - thighX;
  }

  _driveRightFingers(mode = 'idle', lerp = 0.35) {
    const f = this.bones?.rFingers;
    if (!f) return;
    const setF = (bn, x, y, z) => {
      if (!bn) return;
      bn.rotation.x = THREE.MathUtils.lerp(bn.rotation.x, x, lerp);
      bn.rotation.y = THREE.MathUtils.lerp(bn.rotation.y, y, lerp);
      bn.rotation.z = THREE.MathUtils.lerp(bn.rotation.z, z, lerp);
    };

    if (mode === 'floater') {
      setF(f.thumbMeta, 0, 0, 0);
      setF(f.thumbProx, 0, 0, 0);
      setF(f.thumbDist, 0, 0, 0);
      setF(f.indexProx, 0, 0, 0);
      setF(f.indexInter, 0, 0, 0);
      setF(f.indexDist, 0, 0, 0);
      setF(f.middleProx, 0, 0, 0);
      setF(f.middleInter, 0, 0, 0);
      setF(f.middleDist, 0, 0, 0);
      setF(f.ringProx, 0, 0, 0);
      setF(f.ringInter, 0, 0, 0);
      setF(f.ringDist, 0, 0, 0);
      setF(f.littleProx, 0, 0, 0);
      setF(f.littleInter, 0, 0, 0);
      setF(f.littleDist, 0, 0, 0);
    } else if (mode === 'spread') {
      setF(f.thumbMeta, 0, -0.18, -0.08);
      setF(f.thumbProx, 0, -0.12, 0);
      setF(f.thumbDist, 0, 0, 0);
      setF(f.indexProx, 0, 0.14, 0);
      setF(f.indexInter, 0, 0, 0);
      setF(f.indexDist, 0, 0, 0);
      setF(f.middleProx, 0, 0.04, 0);
      setF(f.middleInter, 0, 0, 0);
      setF(f.middleDist, 0, 0, 0);
      setF(f.ringProx, 0, -0.06, 0);
      setF(f.ringInter, 0, 0, 0);
      setF(f.ringDist, 0, 0, 0);
      setF(f.littleProx, 0, -0.15, 0);
      setF(f.littleInter, 0, 0, 0);
      setF(f.littleDist, 0, 0, 0);
    } else if (mode === 'wrap') {
      setF(f.thumbMeta, 0, 0.18, 0.14);
      setF(f.thumbProx, 0, 0.34, 0.22);
      setF(f.thumbDist, 0, 0.24, 0.18);
      setF(f.indexProx, 0, 0.05, 0.54);
      setF(f.indexInter, 0, 0, 0.54);
      setF(f.indexDist, 0, 0, 0.24);
      setF(f.middleProx, 0, 0, 0.54);
      setF(f.middleInter, 0, 0, 0.54);
      setF(f.middleDist, 0, 0, 0.24);
      setF(f.ringProx, 0, -0.03, 0.54);
      setF(f.ringInter, 0, 0, 0.54);
      setF(f.ringDist, 0, 0, 0.24);
      setF(f.littleProx, 0, -0.06, 0.52);
      setF(f.littleInter, 0, 0, 0.52);
      setF(f.littleDist, 0, 0, 0.22);
    } else {
      setF(f.thumbMeta, 0, 0.05, 0.05);
      setF(f.thumbProx, 0, 0.08, 0.06);
      setF(f.thumbDist, 0, 0.05, 0.04);
      setF(f.indexProx, 0, 0.03, 0.14);
      setF(f.indexInter, 0, 0, 0.1);
      setF(f.indexDist, 0, 0, 0.05);
      setF(f.middleProx, 0, 0, 0.14);
      setF(f.middleInter, 0, 0, 0.1);
      setF(f.middleDist, 0, 0, 0.05);
      setF(f.ringProx, 0, -0.02, 0.15);
      setF(f.ringInter, 0, 0, 0.1);
      setF(f.ringDist, 0, 0, 0.05);
      setF(f.littleProx, 0, -0.04, 0.16);
      setF(f.littleInter, 0, 0, 0.1);
      setF(f.littleDist, 0, 0, 0.05);
    }
  }

  triggerPose(pose, duration = 0.45, hitOffsetX = 0, hitOffsetY = 0) {
    this.pose = pose;
    this.poseTimer = duration;
    this.poseDuration = duration;
    this.poseHitOffsetX = hitOffsetX;
    this.poseHitOffsetY = hitOffsetY;
  }

  update(dt, pos, facingYaw, speed, isAirborne, time, lookTargetPos = null) {
    this.root.position.copy(pos);
    this.root.rotation.y = facingYaw;

    if (this.tagTimer > 0) {
      this.tagTimer -= dt;
      if (this.tagTimer <= 0) {
        this._redrawTag(this.baseName, this.teamBg, '#f8fafc');
      }
    }

    if (this.poseTimer > 0) {
      this.poseTimer -= dt;
      if (this.poseTimer <= 0) this.pose = 'idle';
    }
    // Normalized progress (0 → 1) of the current timed action (drives bump thrust / set pop)
    const pp =
      this.poseDuration > 0 && this.poseTimer > 0
        ? THREE.MathUtils.clamp(1 - this.poseTimer / this.poseDuration, 0, 1)
        : 0;

    if (!this.vrm) return;

    // Keep eyes bright & wide open (`blink = 0` by default!); only ultra-brief natural blink during calm idle
    const em = this.vrm.expressionManager;
    let isBlinking = false;
    if (em) {
      const allowBlink = !this.isShowcase && this.currentExpression !== 'sweat' && this.currentExpression !== 'fierce';
      if (allowBlink) {
        this._blinkTimer -= dt;
        if (this._blinkTimer <= 0) {
          this._blinkDur = 0.08;
          this._blinkTimer = 5.5 + Math.random() * 4.0;
        }
      } else {
        this._blinkDur = 0;
      }

      if (this._blinkDur > 0) {
        this._blinkDur = Math.max(0, this._blinkDur - dt);
        const blinkWeight = Math.sin((this._blinkDur / 0.08) * Math.PI);
        isBlinking = blinkWeight > 0.05;
        try {
          em.setValue('blink', blinkWeight);
        } catch {
          // ignore
        }
      } else {
        try {
          em.setValue('blink', 0);
          em.setValue('blinkLeft', 0);
          em.setValue('blinkRight', 0);
        } catch {
          // ignore
        }
      }
    }

    // Animate 2D Anime Sweat Drop bobbing beside forehead when `sweat` expression is active!
    if (this.sweatSprite) {
      const showSweat = this.currentExpression === 'sweat';
      this.sweatSprite.visible = showSweat;
      if (showSweat) {
        const dropSlide = Math.sin(time * 6.8) * 0.014;
        this.sweatSprite.position.set(0.125, 0.13 + dropSlide, 0.10);
      }
    }

    const b = this.bones;
    const isFemale = this.options.gender === 'female';
    const moveFactor = THREE.MathUtils.clamp(speed / 4.0, 0, 1);
    const idleFactor = 1.0 - moveFactor;
    const stride = isAirborne ? 0.30 : Math.sin(time * 11) * Math.min(0.68, speed * 0.15);

    // Living Athlete Idle Breathing & Gentle Lateral Weight Shift (unique phase per player!)
    const breath = Math.sin(time * 2.4 + this._idleSeed);
    const weightShift = Math.sin(time * 1.45 + this._idleSeed) * idleFactor;
    const shiftAmp = isFemale ? 0.024 : 0.018;

    // === CHARACTER POSE STATE MACHINE (Mathematically Verified Zero-Shrug VRM 1.0 Bones!) ===
    // CRITICAL VRM 1.0 RULE: Keep lowerArm.rotation.x = 0 so elbows NEVER twist outward into a shrug!
    // Lower arms 68-75 deg from T-pose (upperArm.z = ∓1.18..-1.32) -> palms naturally face 90%+ INWARD!

    let spineX = THREE.MathUtils.lerp(0.11, 0.10, moveFactor);
    let spineY = 0;
    let spineZ = -weightShift * (isFemale ? 0.028 : 0.020);
    let chestX = THREE.MathUtils.lerp(0.10 + breath * 0.022, 0.08, moveFactor); // Total ~12 deg athletic lean!
    let chestY = 0;
    let lShY = 0;
    let lShZ = 0;
    let rShY = 0;
    let rShZ = 0;
    let headX = -(spineX + chestX) * 0.80;
    let headY = 0;
    let neckY = 0;

    // Match Ground Ready Arms -> Dynamic Athletic Vertical Arm Pump during Running!
    // Contralateral swing: stride > 0 (Left leg back, Right leg fwd) => Left arm pumps FORWARD-UP, Right arm lifts BACK-UP!
    // - Forward Peak (Upward Pump): upper arm swings fwd-up & forearm tightens from ~95° to ~63° -> hand rises to chest/chin height!
    // - Backswing Peak (Elbow Lift): upper arm lifts ~48° back-up & forearm opens to ~100° -> elbow visibly drives high behind torso!
    const armPhase = isAirborne ? 0 : THREE.MathUtils.clamp(stride / 0.68, -1, 1);
    const lFwd = Math.max(0, armPhase);
    const lBack = Math.max(0, -armPhase);
    const rFwd = Math.max(0, -armPhase);
    const rBack = Math.max(0, armPhase);

    // Subtle athletic upper-body counter-twist & clavicle vertical drive during sprinting
    spineY = -armPhase * 0.06 * moveFactor;
    chestY = -armPhase * 0.07 * moveFactor;
    lShZ = (lFwd * 0.07 + lBack * 0.05) * moveFactor;
    rShZ = -(rFwd * 0.07 + rBack * 0.05) * moveFactor;

    const runLArmX = 0.04 - lFwd * 0.80 + lBack * 0.62;
    const runRArmX = 0.04 - rFwd * 0.80 + rBack * 0.62;
    const runLArmY = -0.18 - lFwd * 0.08 + lBack * 0.22;
    const runRArmY = 0.18 + rFwd * 0.08 - rBack * 0.22;
    const runLArmZ = -1.28 + lFwd * 0.05 + lBack * 0.06;
    const runRArmZ = 1.28 - rFwd * 0.05 - rBack * 0.06;
    const runLElbowY = -1.48 - lFwd * 0.56 + lBack * 0.10;
    const runRElbowY = 1.48 + rFwd * 0.56 - rBack * 0.10;

    let lArmZ = THREE.MathUtils.lerp(isFemale ? -1.26 : -1.18, runLArmZ, moveFactor);
    let rArmZ = THREE.MathUtils.lerp(isFemale ? 1.26 : 1.18, runRArmZ, moveFactor);
    let lArmY = THREE.MathUtils.lerp(isFemale ? -0.26 : -0.35, runLArmY, moveFactor);
    let rArmY = THREE.MathUtils.lerp(isFemale ? 0.26 : 0.35, runRArmY, moveFactor);
    let lArmX = THREE.MathUtils.lerp(isFemale ? 0.22 : 0.26, runLArmX, moveFactor);
    let rArmX = THREE.MathUtils.lerp(isFemale ? 0.22 : 0.26, runRArmX, moveFactor);
    let lElbowY = THREE.MathUtils.lerp(isFemale ? -0.92 : -1.05, runLElbowY, moveFactor);
    let rElbowY = THREE.MathUtils.lerp(isFemale ? 0.92 : 1.05, runRElbowY, moveFactor);
    let lElbowX = 0;
    let rElbowX = 0;
    let lElbowZ = 0;
    let rElbowZ = 0;
    let lHandX = 0;
    let rHandX = 0;

    const baseThighX = isFemale ? -0.28 : -0.34;
    const baseKneeX = isFemale ? 0.54 : 0.61;
    const baseStanceZ = isFemale ? 0.075 : 0.115;
    let lLegX = THREE.MathUtils.lerp(baseThighX - weightShift * 0.03, stride, moveFactor);
    let rLegX = THREE.MathUtils.lerp(baseThighX + weightShift * 0.03, -stride, moveFactor);
    let lLegY = THREE.MathUtils.lerp(0.025, 0.015, moveFactor);
    let rLegY = THREE.MathUtils.lerp(-0.025, -0.015, moveFactor);
    let lLegZ = THREE.MathUtils.lerp(baseStanceZ, 0.035, moveFactor);
    let rLegZ = THREE.MathUtils.lerp(-baseStanceZ, -0.035, moveFactor);
    let lKneeX = THREE.MathUtils.lerp(baseKneeX + weightShift * 0.04, Math.max(0.08, -stride * 0.85 + 0.22), moveFactor);
    let rKneeX = THREE.MathUtils.lerp(baseKneeX - weightShift * 0.04, Math.max(0.08, stride * 0.85 + 0.22), moveFactor);
    let lFootX = THREE.MathUtils.lerp(isFemale ? -0.24 : -0.26, -0.05, moveFactor);
    let rFootX = THREE.MathUtils.lerp(isFemale ? -0.24 : -0.26, -0.05, moveFactor);
    let lFootY = THREE.MathUtils.lerp(0.04, 0.02, moveFactor);
    let rFootY = THREE.MathUtils.lerp(-0.04, -0.02, moveFactor);
    let lFootZ = THREE.MathUtils.lerp(-baseStanceZ * 0.86, -0.025, moveFactor);
    let rFootZ = THREE.MathUtils.lerp(baseStanceZ * 0.86, 0.025, moveFactor);
    let bodyX = weightShift * shiftAmp;
    let bodyY = THREE.MathUtils.lerp(
      -this._legDrop(baseThighX, baseKneeX) + breath * 0.008,
      -0.025 + Math.abs(stride) * 0.04,
      moveFactor
    );
    let lHandY = 0;
    let lHandZ = 0;
    let rHandY = 0;
    let rHandZ = 0;
    let rightFingerMode = 'idle';

    // Pose helpers: write a verified 9-value arm array into the working target variables
    const setArmL = (a) => {
      lArmX = a[0];
      lArmY = a[1];
      lArmZ = a[2];
      lElbowX = a[3];
      lElbowY = a[4];
      lElbowZ = a[5];
      lHandX = a[6];
      lHandY = a[7];
      lHandZ = a[8];
    };
    const setArmR = (a) => {
      rArmX = a[0];
      rArmY = a[1];
      rArmZ = a[2];
      rElbowX = a[3];
      rElbowY = a[4];
      rElbowZ = a[5];
      rHandX = a[6];
      rHandY = a[7];
      rHandZ = a[8];
    };
    // Airborne Extreme Clavicle-Coupled Bow-and-Arrow (shared by 'spike_charge' and generic airborne fallback):
    // - Torso arched back ~20° & twisted right ~31° (spine + chest)
    // - Left clavicle elevated/protracted (+16° up, +17° fwd) + Left arm 100% straight (0,0,0) pointing 115° diagonally up!
    // - Right clavicle retracted deep backward (-26° back, slightly down) + Right elbow 10-15° below shoulder & pulled 65-75° back,
    //   forearm folded ~100° behind right ear/shoulder!
    const applyBowPose = () => {
      rightFingerMode = 'spread';
      spineX = -0.18;
      chestX = -0.17;
      spineY = -0.34;
      chestY = -0.2;
      spineZ = 0.04;
      lShY = -0.3;
      lShZ = 0.28;
      rShY = -0.45;
      rShZ = 0.18;
      headX = -0.08;
      headY = 0.44;
      setArmL(ARM_POSES.bowL);
      setArmR(ARM_POSES.bowR);
      lLegX = 0.24;
      rLegX = 0.18;
      lLegY = 0;
      rLegY = 0;
      lLegZ = 0.07;
      rLegZ = -0.07;
      lKneeX = 1.06;
      rKneeX = 0.98;
      lFootX = 0.32;
      rFootX = 0.32;
      lFootY = 0;
      rFootY = 0;
      lFootZ = 0;
      rFootZ = 0;
      bodyX = 0;
      bodyY = 0;
    };

    if (this.pose === 'title_hero' || this.pose === 'warmup_dribble' || this.pose === 'warmup_stretch') {
      // === STATE 1: TITLE / CHARACTER SELECT HEROIC STAR POSE (Upright, proud, arms lowered 72-75 deg!) ===
      // Left arm hangs naturally relaxed beside left thigh (palm facing thigh, ZERO shrug!)
      // Right arm bends naturally at waist hugging the volleyball snugly against hip & forearm!
      const glance = Math.sin(time * 0.9) * 0.08;
      bodyX = 0;
      bodyY = breath * 0.005;
      spineX = -0.01;
      chestX = breath * 0.018;
      spineY = isFemale ? -0.10 : 0.10;
      spineZ = isFemale ? 0.025 + Math.sin(time * 1.2) * 0.01 : -0.01;
      headX = 0.01 + breath * 0.012;
      headY = (isFemale ? 0.10 : -0.10) + glance;
      neckY = isFemale ? 0.03 : -0.03;

      // Left arm naturally lowered 75 deg at thigh side (palms INWARD toward thigh!)
      lArmZ = -1.32;
      lArmY = -0.20;
      lArmX = 0.15;
      lElbowY = -0.45 + breath * 0.04;
      lElbowX = 0;
      lElbowZ = 0;
      lHandX = 0;

      // Right arm cradling volleyball snugly against right hip/forearm!
      rArmZ = 1.24;
      rArmY = 0.20;
      rArmX = 0.22;
      rElbowY = 1.38 + breath * 0.03;
      rElbowX = 0;
      rElbowZ = 0;
      rHandX = 0;

      if (isFemale) {
        lLegX = -0.10;
        rLegX = 0.03;
        lLegY = 0.04;
        rLegY = -0.02;
        lLegZ = 0.055;
        rLegZ = -0.045;
        lKneeX = 0.12;
        rKneeX = 0.03;
        lFootX = 0.04;
        rFootX = -0.03;
        lFootY = 0.03;
        rFootY = -0.02;
        lFootZ = -0.045;
        rFootZ = 0.035;
      } else {
        lLegX = -0.03;
        rLegX = -0.03;
        lLegY = 0.03;
        rLegY = -0.03;
        lLegZ = 0.075;
        rLegZ = -0.075;
        lKneeX = 0.05;
        rKneeX = 0.05;
        lFootX = -0.02;
        rFootX = -0.02;
        lFootY = 0.03;
        rFootY = -0.03;
        lFootZ = -0.065;
        rFootZ = 0.065;
      }
    } else if (this.pose === 'stamina_pump') {
      // === STUDIO DEMO: STAMINA DOUBLE-FIST POWER PUMP (雙手握拳熱血振臂!) ===
      const pump = Math.sin(pp * Math.PI * 3.0);
      const lift = Math.max(0, Math.sin(pp * Math.PI));
      rightFingerMode = 'wrap';
      spineX = -0.10 - lift * 0.08;
      chestX = -0.08 - lift * 0.06;
      spineY = pump * 0.06;
      spineZ = 0;
      lShZ = 0.16 + lift * 0.14;
      rShZ = -0.16 - lift * 0.14;
      headX = -0.12 - lift * 0.06;
      headY = pump * 0.08;
      // Both arms raised diagonally outward & elbows bent tight in clenched fist power-pumps!
      lArmZ = -0.28 + lift * 0.42 + pump * 0.14;
      rArmZ = 0.28 - lift * 0.42 - pump * 0.14;
      lArmY = -0.28;
      rArmY = 0.28;
      lArmX = -0.32 - lift * 0.22;
      rArmX = -0.32 - lift * 0.22;
      lElbowY = -1.72 - lift * 0.18;
      rElbowY = 1.72 + lift * 0.18;
      lHandZ = 0.25;
      rHandZ = -0.25;
      // Solid athletic power stance
      const sqT = -0.26;
      const sqK = 0.48;
      lLegX = sqT;
      rLegX = sqT;
      lKneeX = sqK;
      rKneeX = sqK;
      lFootX = -(sqT + sqK);
      rFootX = -(sqT + sqK);
      lLegZ = 0.12;
      rLegZ = -0.12;
      lFootZ = -0.10;
      rFootZ = 0.10;
      bodyX = 0;
      bodyY = -this._legDrop(sqT, sqK) + lift * 0.04;
    } else if (this.pose === 'victory') {
      // === STATE 2A: MVP VICTORY CHEER ===
      const hop = Math.abs(Math.sin(time * 5.2));
      spineX = -0.04;
      chestX = -0.02;
      spineY = 0;
      spineZ = 0;
      headX = -0.08;
      lArmZ = 1.08 + hop * 0.16;
      rArmZ = -1.08 - hop * 0.16;
      lArmY = -0.18;
      rArmY = 0.18;
      lArmX = 0;
      rArmX = 0;
      lElbowY = -0.22;
      rElbowY = 0.22;
      lLegX = hop * 0.16;
      rLegX = -hop * 0.14;
      lLegZ = 0.08;
      rLegZ = -0.08;
      lKneeX = hop * 0.28;
      rKneeX = hop * 0.22;
      bodyX = 0;
      bodyY = hop * 0.24;
    } else if (this.pose === 'kneel_injury') {
      // === STORY 1.4 CLIMAX: ONE-KNEE-DOWN KNEE INJURY POSE (單膝跪地・手護右膝!) ===
      const tremor = Math.sin(time * 9.0) * 0.025;
      spineX = 0.42 + tremor;
      chestX = 0.26;
      spineY = -0.14;
      spineZ = 0.06;
      headX = 0.44;
      // Left arm braced downward toward court floor, right arm clutching right knee!
      lArmZ = -1.08;
      lArmY = -0.25;
      lArmX = 0.48;
      lElbowY = -0.22;
      rArmZ = 0.92;
      rArmY = 0.55;
      rArmX = 0.72;
      rElbowY = 0.95;
      // Left leg forward bent at 90°, Right knee planted on hardwood floor!
      lLegX = -1.18;
      lKneeX = 1.32;
      lLegZ = 0.14;
      rLegX = -0.15;
      rKneeX = 1.72;
      rLegZ = -0.12;
      bodyX = 0;
      bodyY = -0.38;
    } else if (this.pose === 'defeat') {
      // === STATE 2B: MVP DEFEAT KNEEL ===
      const thump = Math.max(0, Math.sin(time * 4.2)) * 0.14;
      spineX = 0.24 + thump * 0.10;
      chestX = 0.18 + thump * 0.08;
      spineZ = 0;
      headX = 0.34;
      lArmZ = -1.24;
      rArmZ = 1.24;
      lArmY = -0.35;
      rArmY = 0.35;
      lElbowY = -0.55;
      rElbowY = 0.55 + thump * 0.45;
      lLegX = -0.95;
      rLegX = -0.88;
      lLegZ = 0.09;
      rLegZ = -0.09;
      lKneeX = 1.85;
      rKneeX = 1.78;
      bodyX = 0;
      bodyY = -0.36;
    } else if (this.pose === 'spike_charge') {
      // === STATE 3A (HIGHEST IN-MATCH PRIORITY): AIRBORNE BOW-AND-ARROW (空中反弓拉弓蓄力!) ===
      // Verified FK: torso arched back ~23deg + coiled right; LEFT guide arm straight, 80deg forward-up (bone space)
      // pointing at the ball with open palm; RIGHT arm elbow high above shoulder & drawn behind the head,
      // forearm cocked back; knees hooked backward.
      applyBowPose();
    } else if (this.pose === 'floater_swing') {
      // === STATE 3C: FLOATER HORIZONTAL PUNCH-STOP (Locked -18° Wrist Extension + 0° Rigid Paddle Fingers!) ===
      // 0.00 -> 0.28: Horizontal forward +31cm punch at constant Y height | 0.28 -> 1.00: Dead-stop brake hold!
      rightFingerMode = 'floater';
      const p = THREE.MathUtils.clamp(pp / 0.28, 0, 1);
      const easeP = p * p * (3 - 2 * p);
      const leftDrop = THREE.MathUtils.clamp(pp / 0.26, 0, 1);
      spineX = THREE.MathUtils.lerp(-0.04, 0.08, easeP);
      chestX = THREE.MathUtils.lerp(-0.02, 0.06, easeP);
      spineY = THREE.MathUtils.lerp(-0.14, 0.14, easeP);
      chestY = THREE.MathUtils.lerp(-0.06, 0.08, easeP);
      lShY = THREE.MathUtils.lerp(-0.18, 0.14, leftDrop);
      lShZ = THREE.MathUtils.lerp(0.16, -0.2, leftDrop);
      rShY = THREE.MathUtils.lerp(-0.12, 0.26, easeP);
      rShZ = 0.04;
      headX = -0.08;
      setArmL(blendArm(ARM_POSES.bowL, ARM_POSES.pullExitL, leftDrop));
      setArmR(blendArm(ARM_POSES.floatStartR, ARM_POSES.floatPunchR, easeP));
      lLegX = 0.06;
      rLegX = -0.06;
      lKneeX = 0.45;
      rKneeX = 0.42;
      lFootX = 0.2;
      rFootX = 0.2;
      bodyX = 0;
      bodyY = 0;
    } else if (this.pose === 'spike_swing' || this.pose === 'spike') {
      // === STATE 3B (HIGHEST IN-MATCH PRIORITY): 3-STAGE TOPSPIN/CURVE WHIP-WRAP SPIKE + HIT-OFFSET FOLLOW-THROUGH ===
      const hx = this.poseHitOffsetX || 0;
      const hy = this.poseHitOffsetY || 0;
      const extraTopFlex = hy > 0 ? 0.26 * Math.min(1, hy * 1.4 + 0.4) : 0;
      const sideRollX = Math.abs(hx) > 0.15 ? Math.sign(hx) * 0.35 : 0;
      const impactR = ARM_POSES.impactR.slice();
      impactR[6] += sideRollX;
      impactR[8] += extraTopFlex;
      const followR = (
        hx < -0.2 ? ARM_POSES.followCutLeftR : hx > 0.2 ? ARM_POSES.followCutRightR : ARM_POSES.followCenterR
      ).slice();
      followR[8] += extraTopFlex * 0.6;

      const sApex = THREE.MathUtils.clamp(pp / 0.26, 0, 1);
      const sSlash = THREE.MathUtils.clamp((pp - 0.26) / 0.46, 0, 1);
      const easeSlash = sSlash * sSlash * (3 - 2 * sSlash);
      const torsoCrunch = THREE.MathUtils.clamp(pp / 0.56, 0, 1);
      const leftDrop = THREE.MathUtils.clamp(pp / 0.30, 0, 1);
      const easeLeft = leftDrop * leftDrop * (3 - 2 * leftDrop);
      rightFingerMode = pp < 0.09 ? 'spread' : 'wrap';

      spineX = THREE.MathUtils.lerp(-0.14, 0.34, torsoCrunch);
      chestX = THREE.MathUtils.lerp(-0.10, 0.24, torsoCrunch);
      spineY = THREE.MathUtils.lerp(-0.22, hx < -0.2 ? 0.08 : hx > 0.2 ? 0.38 : 0.28, torsoCrunch);
      chestY = THREE.MathUtils.lerp(-0.12, hx < -0.2 ? 0.04 : 0.18, torsoCrunch);
      spineZ = THREE.MathUtils.lerp(0.02, -0.06, torsoCrunch);
      lShY = THREE.MathUtils.lerp(-0.22, 0.18, easeLeft);
      lShZ = THREE.MathUtils.lerp(0.18, -0.22, easeLeft);
      rShY = THREE.MathUtils.lerp(-0.3, 0.28, sApex);
      rShZ = THREE.MathUtils.lerp(0.12, 0.26, sApex) - easeSlash * 0.48;
      headX = -0.15;
      headY = THREE.MathUtils.lerp(0.18, -0.2, torsoCrunch);
      setArmL(blendArm(ARM_POSES.bowL, ARM_POSES.pullExitL, easeLeft));
      setArmR(
        pp < 0.26
          ? blendArm(ARM_POSES.bowR, impactR, sApex)
          : blendArm(impactR, followR, easeSlash)
      );
      lLegX = THREE.MathUtils.lerp(0.1, -0.3, torsoCrunch);
      rLegX = THREE.MathUtils.lerp(0.08, -0.24, torsoCrunch);
      lLegY = 0;
      rLegY = 0;
      lLegZ = 0.07;
      rLegZ = -0.07;
      lKneeX = THREE.MathUtils.lerp(0.85, 0.4, torsoCrunch);
      rKneeX = THREE.MathUtils.lerp(0.8, 0.34, torsoCrunch);
      lFootX = 0.25;
      rFootX = 0.25;
      lFootZ = 0;
      rFootZ = 0;
      bodyX = 0;
      bodyY = 0;
    } else if (this.pose === 'block') {
      // === STATE 4A: 165° STRAIGHT OVERHEAD NET BLOCK (雙臂筆直過頭＋掌心朝對場壓腕封網!) ===
      spineX = 0.06;
      chestX = 0.04;
      spineY = 0;
      spineZ = 0;
      headX = -0.12;
      setArmL(ARM_POSES.blockL);
      setArmR(ARM_POSES.blockR);
      lLegX = -0.03;
      rLegX = -0.03;
      lLegY = 0;
      rLegY = 0;
      lLegZ = 0.06;
      rLegZ = -0.06;
      lKneeX = 0.06;
      rKneeX = 0.06;
      lFootX = 0.24;
      rFootX = 0.24;
      lFootZ = 0;
      rFootZ = 0;
      bodyX = 0;
      bodyY = 0;
    } else if (this.pose === 'dive') {
      // === STATE 4B: HORIZONTAL DIVING SAVE + QUICK ROLL-UP RECOVERY (魚躍水平撲救＋快速翻滾起身!) ===
      const recover = THREE.MathUtils.clamp((pp - 0.64) / 0.36, 0, 1);
      const recS = recover * recover * (3 - 2 * recover);
      spineX = THREE.MathUtils.lerp(1.02, 0.22, recS);
      chestX = THREE.MathUtils.lerp(0.28, 0.12, recS);
      spineY = THREE.MathUtils.lerp(0, 0.24 * Math.sin(recS * Math.PI), recS);
      spineZ = THREE.MathUtils.lerp(0, 0.35 * Math.sin(recS * Math.PI), recS);
      headX = THREE.MathUtils.lerp(-0.92, -0.2, recS); // Eyes lifted locking onto the ball during lunge!
      setArmL(ARM_POSES.diveL);
      setArmR(ARM_POSES.diveR);
      lLegX = THREE.MathUtils.lerp(0.22, -0.45, recS);
      rLegX = THREE.MathUtils.lerp(0.16, -0.35, recS);
      lKneeX = THREE.MathUtils.lerp(0.32, 0.85, recS);
      rKneeX = THREE.MathUtils.lerp(0.28, 0.72, recS);
      lLegZ = 0.07;
      rLegZ = -0.07;
      lFootX = THREE.MathUtils.lerp(0.45, -0.25, recS);
      rFootX = THREE.MathUtils.lerp(0.45, -0.25, recS);
      bodyX = 0;
      bodyY = THREE.MathUtils.lerp(-0.62, -0.1, recS);
    } else if (this.pose === 'set') {
      // === STATE 4C: OVERHEAD SET (高手舉球) — staggered lunge, forehead triangle hands, spring-up wrist snap ===
      const pop = THREE.MathUtils.clamp((pp - 0.38) / 0.34, 0, 1);
      const popS = isAirborne ? 1 : pop * pop * (3 - 2 * pop);
      spineX = THREE.MathUtils.lerp(0.08, 0.03, popS);
      chestX = THREE.MathUtils.lerp(0.06, 0.02, popS);
      spineY = 0;
      spineZ = 0;
      headX = -0.20;
      // Hands ~15cm above & in front of forehead; thumbs/index form the triangle; wrist cocked back then snaps up
      setArmL(blendArm(ARM_POSES.setL, ARM_POSES.setPopL, popS));
      setArmR(blendArm(ARM_POSES.setR, ARM_POSES.setPopR, popS));
      // Lunge: left foot forward, right foot back; legs spring straight as the ball is released
      const frontThigh = THREE.MathUtils.lerp(-0.50, -0.22, popS);
      const frontKnee = THREE.MathUtils.lerp(0.80, 0.30, popS);
      const backThigh = THREE.MathUtils.lerp(0.10, 0.04, popS);
      const drop = isAirborne ? 0 : this._legDrop(frontThigh, frontKnee);
      const backKnee = isAirborne ? 0.30 : this._kneeForDrop(backThigh, drop);
      lLegX = frontThigh;
      lKneeX = frontKnee;
      lFootX = -(frontThigh + frontKnee);
      rLegX = backThigh;
      rKneeX = backKnee;
      rFootX = -(backThigh + backKnee);
      lLegY = 0;
      rLegY = 0;
      lLegZ = 0.05;
      rLegZ = -0.05;
      lFootZ = 0;
      rFootZ = 0;
      bodyX = 0;
      bodyY = -drop;
    } else if (this.pose === 'bump') {
      // === STATE 4D: UNDERHAND BUMP (低手墊球) — deep squat, straight forearm platform, upward leg thrust ===
      const th = THREE.MathUtils.clamp((pp - 0.30) / 0.45, 0, 1);
      const thrust = th * th * (3 - 2 * th);
      const thigh = THREE.MathUtils.lerp(-0.59, -0.18, thrust);
      const knee = THREE.MathUtils.lerp(0.79, 0.26, thrust);
      spineX = THREE.MathUtils.lerp(0.30, 0.18, thrust);
      chestX = THREE.MathUtils.lerp(0.20, 0.12, thrust);
      spineY = 0;
      spineZ = 0;
      headX = -0.28;
      // Both arms straight (lowerArm bend = 0), upper arms ~47deg forward & squeezed inward, wrists crossed in front
      setArmL(blendArm(ARM_POSES.bumpL, ARM_POSES.bumpLiftL, thrust));
      setArmR(blendArm(ARM_POSES.bumpR, ARM_POSES.bumpLiftR, thrust));
      lLegX = thigh;
      rLegX = thigh;
      lKneeX = knee;
      rKneeX = knee;
      lFootX = -(thigh + knee);
      rFootX = -(thigh + knee);
      lLegY = 0;
      rLegY = 0;
      lLegZ = 0.07;
      rLegZ = -0.07;
      lFootZ = 0;
      rFootZ = 0;
      bodyX = 0;
      bodyY = isAirborne ? 0 : -this._legDrop(thigh, knee);
    } else if (isAirborne) {
      // === AUTO AIRBORNE FALLBACK: any jump (before the swing click) = Bow-and-Arrow ===
      applyBowPose();
    }

    // === 3D Head (`neck` + `head`) & VRM Eye (`vrm.lookAt`) Ball Tracking during Match ===
    if (
      lookTargetPos &&
      this.pose !== 'title_hero' &&
      this.pose !== 'stamina_pump' &&
      this.pose !== 'victory' &&
      this.pose !== 'defeat'
    ) {
      this.lookTargetObj.position.copy(lookTargetPos);
      const headHeight = pos.y + (isFemale ? 1.50 : 1.62);
      const dx = lookTargetPos.x - pos.x;
      const dy = lookTargetPos.y - headHeight;
      const dz = lookTargetPos.z - pos.z;
      const horizD = Math.max(0.25, Math.hypot(dx, dz));
      const worldYaw = Math.atan2(dx, dz);
      let relYaw = worldYaw - facingYaw;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const clampedYaw = THREE.MathUtils.clamp(relYaw, -0.68, 0.68);
      const targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horizD), -0.52, 0.38);

      neckY = clampedYaw * 0.38;
      headY = clampedYaw * 0.62;
      headX = THREE.MathUtils.clamp(targetPitch - (spineX + chestX) * 0.65, -0.58, 0.42);
    }

    // Explosive high-speed lerp (34x) on overhead spike & floater punch for crisp snap/brake!
    const lerpRate = this.pose === 'spike_swing' || this.pose === 'spike' || this.pose === 'floater_swing' ? 34 : 16;
    const lerp = Math.min(1, dt * lerpRate);
    this.bodyGroup.position.x = THREE.MathUtils.lerp(this.bodyGroup.position.x, bodyX, lerp);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyY, lerp);
    if (b.spine) {
      b.spine.rotation.x = THREE.MathUtils.lerp(b.spine.rotation.x, spineX, lerp);
      b.spine.rotation.y = THREE.MathUtils.lerp(b.spine.rotation.y, spineY, lerp);
      b.spine.rotation.z = THREE.MathUtils.lerp(b.spine.rotation.z, spineZ, lerp);
    }
    if (b.chest) {
      b.chest.rotation.x = THREE.MathUtils.lerp(b.chest.rotation.x, chestX, lerp);
      b.chest.rotation.y = THREE.MathUtils.lerp(b.chest.rotation.y, chestY, lerp);
    }
    if (b.lShoulder) {
      b.lShoulder.rotation.y = THREE.MathUtils.lerp(b.lShoulder.rotation.y, lShY, lerp);
      b.lShoulder.rotation.z = THREE.MathUtils.lerp(b.lShoulder.rotation.z, lShZ, lerp);
    }
    if (b.rShoulder) {
      b.rShoulder.rotation.y = THREE.MathUtils.lerp(b.rShoulder.rotation.y, rShY, lerp);
      b.rShoulder.rotation.z = THREE.MathUtils.lerp(b.rShoulder.rotation.z, rShZ, lerp);
    }
    if (b.neck) b.neck.rotation.y = THREE.MathUtils.lerp(b.neck.rotation.y, neckY, lerp);
    if (b.head) {
      b.head.rotation.x = THREE.MathUtils.lerp(b.head.rotation.x, headX, lerp);
      b.head.rotation.y = THREE.MathUtils.lerp(b.head.rotation.y, headY, lerp);
    }

    if (b.lUpperArm) {
      b.lUpperArm.rotation.x = THREE.MathUtils.lerp(b.lUpperArm.rotation.x, lArmX, lerp);
      b.lUpperArm.rotation.y = THREE.MathUtils.lerp(b.lUpperArm.rotation.y, lArmY, lerp);
      b.lUpperArm.rotation.z = THREE.MathUtils.lerp(b.lUpperArm.rotation.z, lArmZ, lerp);
    }
    if (b.rUpperArm) {
      b.rUpperArm.rotation.x = THREE.MathUtils.lerp(b.rUpperArm.rotation.x, rArmX, lerp);
      b.rUpperArm.rotation.y = THREE.MathUtils.lerp(b.rUpperArm.rotation.y, rArmY, lerp);
      b.rUpperArm.rotation.z = THREE.MathUtils.lerp(b.rUpperArm.rotation.z, rArmZ, lerp);
    }
    if (b.lLowerArm) {
      b.lLowerArm.rotation.x = THREE.MathUtils.lerp(b.lLowerArm.rotation.x, lElbowX, lerp);
      b.lLowerArm.rotation.y = THREE.MathUtils.lerp(b.lLowerArm.rotation.y, lElbowY, lerp);
      b.lLowerArm.rotation.z = THREE.MathUtils.lerp(b.lLowerArm.rotation.z, lElbowZ, lerp);
    }
    if (b.rLowerArm) {
      b.rLowerArm.rotation.x = THREE.MathUtils.lerp(b.rLowerArm.rotation.x, rElbowX, lerp);
      b.rLowerArm.rotation.y = THREE.MathUtils.lerp(b.rLowerArm.rotation.y, rElbowY, lerp);
      b.rLowerArm.rotation.z = THREE.MathUtils.lerp(b.rLowerArm.rotation.z, rElbowZ, lerp);
    }
    if (b.lHand) {
      b.lHand.rotation.x = THREE.MathUtils.lerp(b.lHand.rotation.x, lHandX, lerp);
      b.lHand.rotation.y = THREE.MathUtils.lerp(b.lHand.rotation.y, lHandY, lerp);
      b.lHand.rotation.z = THREE.MathUtils.lerp(b.lHand.rotation.z, lHandZ, lerp);
    }
    if (b.rHand) {
      b.rHand.rotation.x = THREE.MathUtils.lerp(b.rHand.rotation.x, rHandX, lerp);
      b.rHand.rotation.y = THREE.MathUtils.lerp(b.rHand.rotation.y, rHandY, lerp);
      b.rHand.rotation.z = THREE.MathUtils.lerp(b.rHand.rotation.z, rHandZ, lerp);
    }
    this._driveRightFingers(rightFingerMode, Math.min(1, dt * 28));

    if (b.lUpperLeg) {
      b.lUpperLeg.rotation.x = THREE.MathUtils.lerp(b.lUpperLeg.rotation.x, lLegX, lerp);
      b.lUpperLeg.rotation.y = THREE.MathUtils.lerp(b.lUpperLeg.rotation.y, lLegY, lerp);
      b.lUpperLeg.rotation.z = THREE.MathUtils.lerp(b.lUpperLeg.rotation.z, lLegZ, lerp);
    }
    if (b.rUpperLeg) {
      b.rUpperLeg.rotation.x = THREE.MathUtils.lerp(b.rUpperLeg.rotation.x, rLegX, lerp);
      b.rUpperLeg.rotation.y = THREE.MathUtils.lerp(b.rUpperLeg.rotation.y, rLegY, lerp);
      b.rUpperLeg.rotation.z = THREE.MathUtils.lerp(b.rUpperLeg.rotation.z, rLegZ, lerp);
    }
    if (b.lLowerLeg) b.lLowerLeg.rotation.x = THREE.MathUtils.lerp(b.lLowerLeg.rotation.x, lKneeX, lerp);
    if (b.rLowerLeg) b.rLowerLeg.rotation.x = THREE.MathUtils.lerp(b.rLowerLeg.rotation.x, rKneeX, lerp);
    if (b.lFoot) {
      b.lFoot.rotation.x = THREE.MathUtils.lerp(b.lFoot.rotation.x, lFootX, lerp);
      b.lFoot.rotation.y = THREE.MathUtils.lerp(b.lFoot.rotation.y, lFootY, lerp);
      b.lFoot.rotation.z = THREE.MathUtils.lerp(b.lFoot.rotation.z, lFootZ, lerp);
    }
    if (b.rFoot) {
      b.rFoot.rotation.x = THREE.MathUtils.lerp(b.rFoot.rotation.x, rFootX, lerp);
      b.rFoot.rotation.y = THREE.MathUtils.lerp(b.rFoot.rotation.y, rFootY, lerp);
      b.rFoot.rotation.z = THREE.MathUtils.lerp(b.rFoot.rotation.z, rFootZ, lerp);
    }

    // Drives VRM Humanoid sync + SpringBone Hair/Clothing Physics (`vrm.springBoneManager.update(dt)`) + Expressions!
    this.vrm.update(dt);
    // Guarantee wide-open sparkling anime eyes + expressive mouths after vrm.update!
    this._applyOpenEyeFaceMorphs(isBlinking);
  }
}
