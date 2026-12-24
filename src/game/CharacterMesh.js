import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { TEAM_PALETTES, characterModels, applyVrmMaterialStyling } from './CharacterModelLibrary.js';

const FLOOR_SURFACE_Y = 0.018;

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
      head: h?.getNormalizedBoneNode('head'),
      lShoulder: h?.getNormalizedBoneNode('leftShoulder'),
      rShoulder: h?.getNormalizedBoneNode('rightShoulder'),
      lUpperArm: h?.getNormalizedBoneNode('leftUpperArm'),
      lLowerArm: h?.getNormalizedBoneNode('leftLowerArm'),
      lHand: h?.getNormalizedBoneNode('leftHand'),
      rUpperArm: h?.getNormalizedBoneNode('rightUpperArm'),
      rLowerArm: h?.getNormalizedBoneNode('rightLowerArm'),
      rHand: h?.getNormalizedBoneNode('rightHand'),
      lUpperLeg: h?.getNormalizedBoneNode('leftUpperLeg'),
      lLowerLeg: h?.getNormalizedBoneNode('leftLowerLeg'),
      lFoot: h?.getNormalizedBoneNode('leftFoot'),
      rUpperLeg: h?.getNormalizedBoneNode('rightUpperLeg'),
      rLowerLeg: h?.getNormalizedBoneNode('rightLowerLeg'),
      rFoot: h?.getNormalizedBoneNode('rightFoot'),
    };

    // Immediately snap out of T-pose into Gender-Specific Low Athletic Ready Stance on spawn!
    this._applyPoseImmediate();
    this.setExpression(this.currentExpression);
    this.vrm.update(0.016);
    this._applyOpenEyeFaceMorphs(false);
  }

  _applyPoseImmediate() {
    const b = this.bones;
    const isFemale = this.options.gender === 'female';
    // Natural forward lean (~15° split cleanly across spine + chest!), knees bent 16-19° / 31-35°,
    // feet forward (< 8° turnout, ZERO duck-feet!), relaxed natural wrists!
    if (b.spine) b.spine.rotation.set(isFemale ? 0.14 : 0.16, 0, 0);
    if (b.chest) b.chest.rotation.set(isFemale ? 0.11 : 0.12, 0, 0);
    if (b.head) b.head.rotation.set(isFemale ? -0.20 : -0.23, 0, 0);

    if (isFemale) {
      // Female: light agile shoulder-width stance, elbows tucked softly by waist, relaxed inward palms!
      if (b.lUpperArm) b.lUpperArm.rotation.set(0.10, -0.24, -1.06);
      if (b.rUpperArm) b.rUpperArm.rotation.set(0.10, 0.24, 1.06);
      if (b.lLowerArm) b.lLowerArm.rotation.set(-1.05, -0.96, 0);
      if (b.rLowerArm) b.rLowerArm.rotation.set(-1.05, 0.96, 0);
      if (b.lHand) b.lHand.rotation.set(-0.35, 0, 0);
      if (b.rHand) b.rHand.rotation.set(-0.35, 0, 0);
      if (b.lUpperLeg) b.lUpperLeg.rotation.set(-0.28, 0.025, 0.075);
      if (b.rUpperLeg) b.rUpperLeg.rotation.set(-0.28, -0.025, -0.075);
      if (b.lLowerLeg) b.lLowerLeg.rotation.set(0.54, 0, 0);
      if (b.rLowerLeg) b.rLowerLeg.rotation.set(0.54, 0, 0);
      if (b.lFoot) b.lFoot.rotation.set(-0.24, 0.04, -0.065);
      if (b.rFoot) b.rFoot.rotation.set(-0.24, -0.04, 0.065);
      this.bodyGroup.position.set(0, -0.06, 0);
    } else {
      // Male: deeper wider grounded stance, elbows flared slightly outward, forearms ready in front of abdomen!
      if (b.lUpperArm) b.lUpperArm.rotation.set(0.12, -0.44, -0.82);
      if (b.rUpperArm) b.rUpperArm.rotation.set(0.12, 0.44, 0.82);
      if (b.lLowerArm) b.lLowerArm.rotation.set(-0.95, -0.88, 0);
      if (b.rLowerArm) b.rLowerArm.rotation.set(-0.95, 0.88, 0);
      if (b.lHand) b.lHand.rotation.set(-0.30, 0, 0);
      if (b.rHand) b.rHand.rotation.set(-0.30, 0, 0);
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

  triggerPose(pose, duration = 0.45) {
    this.pose = pose;
    this.poseTimer = duration;
  }

  update(dt, pos, facingYaw, speed, isAirborne, time) {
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

    // === Gender-Differentiated Professional Volleyball Ready Stance ===
    // Torso: ~15° forward athletic lean distributed smoothly across spine + chest (NOT straight rod!)
    // Knees: 15–20° thigh forward + 30–35° knee bend, feet pointing forward (< 8° turnout, ZERO duck-feet!)
    // Arms:
    //   * Male: Wider deeper stance, elbows flared slightly outward, forearms ready in front of abdomen!
    //   * Female: Shoulder-width light agile stance, elbows softly tucked by waist, relaxed palms facing inward!
    let spineX = THREE.MathUtils.lerp(isFemale ? 0.14 : 0.16, 0.12, moveFactor);
    let spineZ = -weightShift * (isFemale ? 0.032 : 0.022);
    let chestX = THREE.MathUtils.lerp((isFemale ? 0.11 : 0.12) + breath * 0.024, 0.08, moveFactor);
    let headX = -(spineX + chestX) * 0.80;

    let lArmZ = THREE.MathUtils.lerp(isFemale ? -1.06 : -0.82, -1.14, moveFactor);
    let rArmZ = THREE.MathUtils.lerp(isFemale ? 1.06 : 0.82, 1.14, moveFactor);
    let lArmY = THREE.MathUtils.lerp(isFemale ? -0.24 : -0.44, -0.18 - stride * 0.65, moveFactor);
    let rArmY = THREE.MathUtils.lerp(isFemale ? 0.24 : 0.44, 0.18 - stride * 0.65, moveFactor);
    let lArmX = THREE.MathUtils.lerp(isFemale ? 0.10 : 0.12, 0.08, moveFactor);
    let rArmX = THREE.MathUtils.lerp(isFemale ? 0.10 : 0.12, 0.08, moveFactor);
    let lElbowY = THREE.MathUtils.lerp(isFemale ? -0.96 : -0.88, -0.88 - Math.max(0, stride) * 0.35, moveFactor);
    let rElbowY = THREE.MathUtils.lerp(isFemale ? 0.96 : 0.88, 0.88 + Math.max(0, -stride) * 0.35, moveFactor);
    // Natural relaxed palms facing inward (NEVER stiff locked wrists!)
    let lElbowX = THREE.MathUtils.lerp(isFemale ? -1.05 : -0.95, -0.98, moveFactor);
    let rElbowX = THREE.MathUtils.lerp(isFemale ? -1.05 : -0.95, -0.98, moveFactor);
    let lHandX = THREE.MathUtils.lerp(isFemale ? -0.35 : -0.30, -0.45, moveFactor);
    let rHandX = THREE.MathUtils.lerp(isFemale ? -0.35 : -0.30, -0.45, moveFactor);

    // Legs: natural knees-forward bend (16–19° thigh, 31–35° knee), feet forward (< 8° turnout!)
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
      (isFemale ? -0.060 : -0.078) + breath * 0.008,
      -0.025 + Math.abs(stride) * 0.04,
      moveFactor
    );

    if (this.pose === 'dive') {
      spineX = 0.56;
      chestX = 0.36;
      spineZ = 0;
      headX = -0.58;
      lArmZ = -0.18;
      rArmZ = 0.18;
      lArmY = -1.35;
      rArmY = 1.35;
      lElbowY = -0.08;
      rElbowY = 0.08;
      lLegZ = 0.08;
      rLegZ = -0.08;
      bodyX = 0;
      bodyY = -0.36;
    } else if (this.pose === 'block') {
      // Twin arms raised skyward for Monster Block!
      spineX = 0.04;
      chestX = 0.02;
      spineZ = 0;
      headX = -0.10;
      lArmZ = 1.32;
      rArmZ = -1.32;
      lArmY = -0.18;
      rArmY = 0.18;
      lElbowY = -0.06;
      rElbowY = 0.06;
      lElbowX = -0.15;
      rElbowX = -0.15;
      lHandX = -0.05;
      rHandX = -0.05;
      lLegX = -0.04;
      rLegX = -0.04;
      lLegZ = 0.06;
      rLegZ = -0.06;
      lKneeX = 0.08;
      rKneeX = 0.08;
      lFootX = 0.22;
      rFootX = 0.22;
      lFootZ = 0;
      rFootZ = 0;
      bodyX = 0;
      bodyY = 0;
    } else if (this.pose === 'spike') {
      // Bow-and-arrow explosive spike swing!
      spineX = 0.08;
      chestX = 0.06;
      spineZ = 0;
      headX = -0.12;
      lArmZ = -0.35;
      lArmY = -0.78;
      rArmZ = -1.25;
      rArmY = 0.42;
      lElbowY = -0.35;
      rElbowY = 0.45;
      rElbowX = -0.15;
      rHandX = -0.05;
      lLegX = 0.18;
      rLegX = -0.14;
      lLegZ = 0.08;
      rLegZ = -0.08;
      lKneeX = 0.62;
      rKneeX = 0.45;
      lFootX = 0.25;
      rFootX = 0.25;
      bodyX = 0;
      bodyY = 0;
    } else if (this.pose === 'set') {
      // Both elbows high above forehead setting the ball!
      spineX = 0.06;
      chestX = 0.04;
      spineZ = 0;
      headX = -0.24;
      lArmZ = 0.68;
      rArmZ = -0.68;
      lArmY = -0.72;
      rArmY = 0.72;
      lElbowY = -0.85;
      rElbowY = 0.85;
      lLegZ = 0.09;
      rLegZ = -0.09;
      bodyX = 0;
      bodyY = -0.04;
    } else if (this.pose === 'bump') {
      // Low athletic digging platform!
      spineX = 0.22;
      chestX = 0.16;
      spineZ = 0;
      headX = -0.28;
      lArmZ = -0.82;
      rArmZ = 0.82;
      lArmY = -0.95;
      rArmY = 0.95;
      lElbowY = -0.12;
      rElbowY = 0.12;
      lElbowX = -1.55;
      rElbowX = -1.55;
      lHandX = -1.10;
      rHandX = -1.10;
      lLegX = -0.44;
      rLegX = -0.44;
      lLegZ = 0.13;
      rLegZ = -0.13;
      lKneeX = 0.82;
      rKneeX = 0.82;
      lFootX = -0.32;
      rFootX = -0.32;
      lFootZ = -0.11;
      rFootZ = 0.11;
      bodyX = 0;
      bodyY = -0.12;
    } else if (this.pose === 'warmup_dribble') {
      // Title Showcase #1: Athletic natural volleyball patting — feet forward, natural soft knees!
      const beat = Math.sin(time * 5.6);
      spineX = 0.10;
      chestX = 0.07 + breath * 0.02;
      headX = -0.14;
      lArmZ = isFemale ? -1.08 : -0.92;
      lArmY = -0.20 + Math.sin(time * 2.8) * 0.08;
      lElbowY = -0.88;
      rArmZ = 0.92;
      rArmY = 0.46 + beat * 0.24;
      rArmX = 0.16 - beat * 0.12;
      rElbowY = 0.72 + beat * 0.18;
      rElbowX = -0.18;
      rHandX = -0.10;
      lLegX = -0.22;
      rLegX = -0.18;
      lLegZ = isFemale ? 0.07 : 0.10;
      rLegZ = isFemale ? -0.07 : -0.10;
      lKneeX = 0.40;
      rKneeX = 0.34;
      lFootX = -0.18;
      rFootX = -0.16;
      lFootZ = isFemale ? -0.06 : -0.085;
      rFootZ = isFemale ? 0.06 : 0.085;
      bodyY = -0.048 + Math.abs(beat) * 0.018;
    } else if (this.pose === 'warmup_stretch') {
      // Title Showcase #2: Gender-Tailored Living Ready Bounce — breathing & natural poise!
      const sw = Math.sin(time * 3.0);
      spineX = isFemale ? 0.13 : 0.15;
      chestX = (isFemale ? 0.10 : 0.11) + breath * 0.025;
      headX = -0.18;
      lArmZ = isFemale ? -1.04 : -0.84;
      rArmZ = isFemale ? 1.04 : 0.84;
      lArmY = (isFemale ? -0.24 : -0.42) + sw * 0.10;
      rArmY = (isFemale ? 0.24 : 0.42) - sw * 0.10;
      lElbowY = isFemale ? -0.96 : -0.88;
      rElbowY = isFemale ? 0.96 : 0.88;
      lLegX = isFemale ? -0.26 : -0.32;
      rLegX = isFemale ? -0.26 : -0.32;
      lLegZ = isFemale ? 0.075 : 0.11;
      rLegZ = isFemale ? -0.075 : -0.11;
      lKneeX = isFemale ? 0.50 : 0.58;
      rKneeX = isFemale ? 0.50 : 0.58;
      lFootX = -0.22;
      rFootX = -0.22;
      lFootZ = isFemale ? -0.065 : -0.095;
      rFootZ = isFemale ? 0.065 : 0.095;
      bodyY = (isFemale ? -0.056 : -0.072) + Math.abs(sw) * 0.018;
    } else if (this.pose === 'victory') {
      // MVP Victory Cheer: Both fists thrust outward-upward in heroic V!
      const hop = Math.abs(Math.sin(time * 5.2));
      spineX = -0.04;
      chestX = -0.02;
      spineZ = 0;
      headX = -0.08;
      lArmZ = 1.08 + hop * 0.16;
      rArmZ = -1.08 - hop * 0.16;
      lArmY = -0.18;
      rArmY = 0.18;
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
    } else if (this.pose === 'defeat') {
      // MVP Defeat: Dramatic Sports-Anime Kneel!
      const thump = Math.max(0, Math.sin(time * 4.2)) * 0.14;
      spineX = 0.24 + thump * 0.10;
      chestX = 0.18 + thump * 0.08;
      spineZ = 0;
      headX = 0.34;
      lArmZ = -1.16;
      rArmZ = 1.16;
      lArmY = -0.42;
      rArmY = 0.42;
      lElbowY = -0.65;
      rElbowY = 0.65 + thump * 0.5;
      lLegX = -0.95;
      rLegX = -0.88;
      lLegZ = 0.09;
      rLegZ = -0.09;
      lKneeX = 1.85;
      rKneeX = 1.78;
      bodyX = 0;
      bodyY = -0.36;
    }

    const lerp = Math.min(1, dt * 14);
    this.bodyGroup.position.x = THREE.MathUtils.lerp(this.bodyGroup.position.x, bodyX, lerp);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyY, lerp);
    if (b.spine) {
      b.spine.rotation.x = THREE.MathUtils.lerp(b.spine.rotation.x, spineX, lerp);
      b.spine.rotation.z = THREE.MathUtils.lerp(b.spine.rotation.z, spineZ, lerp);
    }
    if (b.chest) b.chest.rotation.x = THREE.MathUtils.lerp(b.chest.rotation.x, chestX, lerp);
    if (b.head) b.head.rotation.x = THREE.MathUtils.lerp(b.head.rotation.x, headX, lerp);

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
    }
    if (b.rLowerArm) {
      b.rLowerArm.rotation.x = THREE.MathUtils.lerp(b.rLowerArm.rotation.x, rElbowX, lerp);
      b.rLowerArm.rotation.y = THREE.MathUtils.lerp(b.rLowerArm.rotation.y, rElbowY, lerp);
    }
    if (b.lHand) {
      b.lHand.rotation.x = THREE.MathUtils.lerp(b.lHand.rotation.x, lHandX, lerp);
      b.lHand.rotation.z = THREE.MathUtils.lerp(b.lHand.rotation.z, 0, lerp);
    }
    if (b.rHand) {
      b.rHand.rotation.x = THREE.MathUtils.lerp(b.rHand.rotation.x, rHandX, lerp);
      b.rHand.rotation.z = THREE.MathUtils.lerp(b.rHand.rotation.z, 0, lerp);
    }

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
