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
    this._loadSerial = 0;
    this.currentExpression = options.faceStyle || 'confident';
    this._blinkTimer = 1.5 + Math.random() * 2.5;
    this._blinkDur = 0;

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
   */
  setExpression(faceStyle = 'confident') {
    this.currentExpression = faceStyle;
    this.options.faceStyle = faceStyle;
    const em = this.vrm?.expressionManager;
    if (!em) return;

    ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'aa', 'ih', 'ou', 'ee', 'oh'].forEach((name) => {
      try {
        em.setValue(name, 0);
      } catch {
        // ignore unsupported preset
      }
    });

    try {
      if (faceStyle === 'fierce') {
        // 🔥 熱血燃燒: Sharp intense eyes + furrowed brows + wide shouting mouth!
        em.setValue('angry', 0.95);
        em.setValue('aa', 0.72);
      } else if (faceStyle === 'confident') {
        // 😏 自信微笑: Lively confident anime smile!
        em.setValue('happy', 0.85);
        em.setValue('relaxed', 0.20);
      } else if (faceStyle === 'cool') {
        // ⚡ 專注冷靜: Calm intense focused eyes & composed expression!
        em.setValue('relaxed', 0.45);
        em.setValue('angry', 0.25);
      } else if (faceStyle === 'sweat') {
        // 💦 流汗緊張: Wide startled anxious eyes + tense mouth!
        em.setValue('surprised', 0.82);
        em.setValue('sad', 0.55);
        em.setValue('ih', 0.36);
      }
    } catch {
      // ignore missing preset
    }
  }

  /**
   * Live-update Jersey / Hair / Skin colors on an ALREADY loaded VRM without reloading the mesh!
   */
  updateLiveColors(partial = {}) {
    this.options = { ...this.options, ...partial };
    if (!this.vrm) return;
    applyVrmMaterialStyling(this.vrm, {
      team: this.options.team || 'player',
      isLibero: Boolean(this.options.isLibero),
      customPalette: this.options.customPalette || null,
      customHairTint: this.options.customHairTint || null,
      customSkinTint: this.options.customSkinTint || null,
    });
  }

  _clearVrm() {
    if (this.vrm) {
      this.bodyGroup.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
      this.bones = {};
    }
  }

  async rebuildAppearance(nextOptions) {
    this.options = { ...this.options, ...nextOptions };
    const {
      name = '球員',
      number = 10,
      team = 'player',
      isLibero = false,
      gender = 'male',
      faceStyle = 'confident',
      customPalette = null,
      customHairTint = null,
      customSkinTint = null,
      heightScale = 1.0,
      hideTag = false,
    } = this.options;

    this.currentExpression = faceStyle;
    const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
    this.baseName = name;
    this.teamBg = pal.tagBg || 'rgba(234, 88, 12, 0.90)';
    this._redrawTag(this.baseName, this.teamBg, '#f8fafc');
    this.tag.sprite.visible = !hideTag;
    this.root.scale.setScalar(heightScale);

    const serial = ++this._loadSerial;
    this._clearVrm();

    if (!characterModels.hasExternalModel(gender)) {
      return;
    }

    const vrm = await characterModels.createCourtVrm(gender, {
      team,
      isLibero,
      number,
      customPalette,
      customHairTint,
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
      rUpperArm: h?.getNormalizedBoneNode('rightUpperArm'),
      rLowerArm: h?.getNormalizedBoneNode('rightLowerArm'),
      lUpperLeg: h?.getNormalizedBoneNode('leftUpperLeg'),
      lLowerLeg: h?.getNormalizedBoneNode('leftLowerLeg'),
      rUpperLeg: h?.getNormalizedBoneNode('rightUpperLeg'),
      rLowerLeg: h?.getNormalizedBoneNode('rightLowerLeg'),
    };

    // Immediately snap out of T-pose into Volleyball Ready Stance on spawn (no T-pose flash!)
    this._applyPoseImmediate();
    this.setExpression(this.currentExpression);
    this.vrm.update(0.016);
  }

  _applyPoseImmediate() {
    const b = this.bones;
    if (b.spine) b.spine.rotation.set(0.20, 0, 0);
    if (b.head) b.head.rotation.set(-0.14, 0, 0);
    if (b.lUpperArm) b.lUpperArm.rotation.set(-0.22, -0.18, -1.08);
    if (b.rUpperArm) b.rUpperArm.rotation.set(-0.22, 0.18, 1.08);
    if (b.lLowerArm) b.lLowerArm.rotation.set(0, -0.92, 0);
    if (b.rLowerArm) b.rLowerArm.rotation.set(0, 0.92, 0);
    if (b.lUpperLeg) b.lUpperLeg.rotation.set(-0.26, 0, -0.06);
    if (b.rUpperLeg) b.rUpperLeg.rotation.set(-0.26, 0, 0.06);
    if (b.lLowerLeg) b.lLowerLeg.rotation.set(0.48, 0, 0);
    if (b.rLowerLeg) b.rLowerLeg.rotation.set(0.48, 0, 0);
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

    // Subtle natural periodic anime eye blink!
    const em = this.vrm.expressionManager;
    if (em) {
      this._blinkTimer -= dt;
      if (this._blinkTimer <= 0) {
        this._blinkDur = 0.14;
        this._blinkTimer = 2.8 + Math.random() * 3.0;
      }
      if (this._blinkDur > 0) {
        this._blinkDur = Math.max(0, this._blinkDur - dt);
        const blinkWeight = Math.sin((this._blinkDur / 0.14) * Math.PI);
        try {
          em.setValue('blink', blinkWeight);
        } catch {
          // ignore
        }
      } else {
        try {
          em.setValue('blink', 0);
        } catch {
          // ignore
        }
      }
    }

    const b = this.bones;
    const moveFactor = THREE.MathUtils.clamp(speed / 4.0, 0, 1);
    const stride = isAirborne ? 0.30 : Math.sin(time * 11) * Math.min(0.68, speed * 0.15);
    const breath = Math.sin(time * 2.6) * 0.018;

    // === VRM 1.0 Normalized Humanoid Bone Coordinates ===
    // LeftArm extends +X: Z < 0 drops down, Y < 0 swings forward!
    // RightArm extends -X: Z > 0 drops down, Y > 0 swings forward!
    // Legs extend -Y: X < 0 lifts thigh forward, lowerLeg X > 0 bends knee backward!
    // Spine extends +Y: X > 0 leans torso forward!
    let spineX = THREE.MathUtils.lerp(0.22, 0.16, moveFactor);
    let headX = -spineX * 0.72;
    let lArmZ = THREE.MathUtils.lerp(-1.08, -1.18, moveFactor);
    let rArmZ = THREE.MathUtils.lerp(1.08, 1.18, moveFactor);
    let lArmY = THREE.MathUtils.lerp(-0.22, -0.15 - stride * 0.65, moveFactor);
    let rArmY = THREE.MathUtils.lerp(0.22, 0.15 - stride * 0.65, moveFactor);
    let lArmX = THREE.MathUtils.lerp(0.18, 0.12, moveFactor);
    let rArmX = THREE.MathUtils.lerp(0.18, 0.12, moveFactor);
    let lElbowY = THREE.MathUtils.lerp(-0.96, -0.88 - Math.max(0, stride) * 0.35, moveFactor);
    let rElbowY = THREE.MathUtils.lerp(0.96, 0.88 + Math.max(0, -stride) * 0.35, moveFactor);

    let lLegX = THREE.MathUtils.lerp(-0.28, stride, moveFactor);
    let rLegX = THREE.MathUtils.lerp(-0.28, -stride, moveFactor);
    let lLegZ = THREE.MathUtils.lerp(-0.07, -0.02, moveFactor);
    let rLegZ = THREE.MathUtils.lerp(0.07, 0.02, moveFactor);
    let lKneeX = THREE.MathUtils.lerp(0.52, Math.max(0.08, -stride * 0.85 + 0.22), moveFactor);
    let rKneeX = THREE.MathUtils.lerp(0.52, Math.max(0.08, stride * 0.85 + 0.22), moveFactor);
    let bodyY = THREE.MathUtils.lerp(-0.055 + breath * 0.4, -0.02 + Math.abs(stride) * 0.04, moveFactor);

    if (this.pose === 'dive') {
      spineX = 0.92;
      headX = -0.58;
      lArmZ = -0.18;
      rArmZ = 0.18;
      lArmY = -1.35;
      rArmY = 1.35;
      lElbowY = -0.08;
      rElbowY = 0.08;
      bodyY = -0.36;
    } else if (this.pose === 'block') {
      // Twin arms raised skyward for Monster Block!
      spineX = 0.04;
      headX = -0.10;
      lArmZ = 1.32;
      rArmZ = -1.32;
      lArmY = -0.18;
      rArmY = 0.18;
      lElbowY = -0.06;
      rElbowY = 0.06;
      lLegX = -0.04;
      rLegX = -0.04;
      lKneeX = 0.08;
      rKneeX = 0.08;
      bodyY = 0;
    } else if (this.pose === 'spike') {
      // Bow-and-arrow explosive spike swing!
      spineX = 0.12;
      headX = -0.12;
      lArmZ = -0.35;
      lArmY = -0.78;
      rArmZ = -1.25;
      rArmY = 0.42;
      lElbowY = -0.35;
      rElbowY = 0.45;
      lLegX = 0.18;
      rLegX = -0.14;
      lKneeX = 0.62;
      rKneeX = 0.45;
      bodyY = 0;
    } else if (this.pose === 'set') {
      // Both elbows high above forehead setting the ball!
      spineX = 0.08;
      headX = -0.24;
      lArmZ = 0.68;
      rArmZ = -0.68;
      lArmY = -0.72;
      rArmY = 0.72;
      lElbowY = -0.85;
      rElbowY = 0.85;
      bodyY = -0.03;
    } else if (this.pose === 'bump') {
      // Low athletic digging platform!
      spineX = 0.34;
      headX = -0.28;
      lArmZ = -0.82;
      rArmZ = 0.82;
      lArmY = -0.95;
      rArmY = 0.95;
      lElbowY = -0.12;
      rElbowY = 0.12;
      lLegX = -0.44;
      rLegX = -0.44;
      lKneeX = 0.82;
      rKneeX = 0.82;
      bodyY = -0.12;
    } else if (this.pose === 'warmup_dribble') {
      // Title Showcase #1: Rhythmic side-front volleyball patting — face & S-curve 100% OPEN!
      const beat = Math.sin(time * 5.6);
      spineX = 0.12;
      headX = -0.09;
      lArmZ = -1.16;
      lArmY = -0.18 + Math.sin(time * 2.8) * 0.08;
      lElbowY = -0.88;
      rArmZ = 0.98;
      rArmY = 0.46 + beat * 0.24;
      rArmX = 0.22 - beat * 0.14;
      rElbowY = 0.72 + beat * 0.18;
      lLegX = -0.18;
      rLegX = -0.14;
      lKneeX = 0.34;
      rKneeX = 0.28;
      bodyY = -0.03 + Math.abs(beat) * 0.025;
    } else if (this.pose === 'warmup_stretch') {
      // Title Showcase #2: Confident Low Athletic Ready Bounce — arms low at waist sides, face 100% visible!
      const sw = Math.sin(time * 3.2);
      spineX = 0.14;
      headX = -0.11;
      lArmZ = -1.12;
      rArmZ = 1.12;
      lArmY = -0.24 + sw * 0.12;
      rArmY = 0.24 - sw * 0.12;
      lElbowY = -1.02;
      rElbowY = 1.02;
      lLegX = -0.22;
      rLegX = -0.22;
      lKneeX = 0.40;
      rKneeX = 0.40;
      bodyY = -0.04 + Math.abs(sw) * 0.022;
    } else if (this.pose === 'victory') {
      // MVP Victory Cheer: Both fists thrust outward-upward in heroic V!
      const hop = Math.abs(Math.sin(time * 5.2));
      spineX = -0.05;
      headX = -0.08;
      lArmZ = 1.08 + hop * 0.16;
      rArmZ = -1.08 - hop * 0.16;
      lArmY = -0.18;
      rArmY = 0.18;
      lElbowY = -0.22;
      rElbowY = 0.22;
      lLegX = hop * 0.16;
      rLegX = -hop * 0.14;
      lKneeX = hop * 0.28;
      rKneeX = hop * 0.22;
      bodyY = hop * 0.24;
    } else if (this.pose === 'defeat') {
      // MVP Defeat: Dramatic Sports-Anime Kneel!
      const thump = Math.max(0, Math.sin(time * 4.2)) * 0.14;
      spineX = 0.42 + thump * 0.15;
      headX = 0.34;
      lArmZ = -1.16;
      rArmZ = 1.16;
      lArmY = -0.42;
      rArmY = 0.42;
      lElbowY = -0.65;
      rElbowY = 0.65 + thump * 0.5;
      lLegX = -0.95;
      rLegX = -0.88;
      lKneeX = 1.85;
      rKneeX = 1.78;
      bodyY = -0.36;
    }

    const lerp = Math.min(1, dt * 14);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyY, lerp);
    if (b.spine) b.spine.rotation.x = THREE.MathUtils.lerp(b.spine.rotation.x, spineX, lerp);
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
    if (b.lLowerArm) b.lLowerArm.rotation.y = THREE.MathUtils.lerp(b.lLowerArm.rotation.y, lElbowY, lerp);
    if (b.rLowerArm) b.rLowerArm.rotation.y = THREE.MathUtils.lerp(b.rLowerArm.rotation.y, rElbowY, lerp);

    if (b.lUpperLeg) {
      b.lUpperLeg.rotation.x = THREE.MathUtils.lerp(b.lUpperLeg.rotation.x, lLegX, lerp);
      b.lUpperLeg.rotation.z = THREE.MathUtils.lerp(b.lUpperLeg.rotation.z, lLegZ, lerp);
    }
    if (b.rUpperLeg) {
      b.rUpperLeg.rotation.x = THREE.MathUtils.lerp(b.rUpperLeg.rotation.x, rLegX, lerp);
      b.rUpperLeg.rotation.z = THREE.MathUtils.lerp(b.rUpperLeg.rotation.z, rLegZ, lerp);
    }
    if (b.lLowerLeg) b.lLowerLeg.rotation.x = THREE.MathUtils.lerp(b.lLowerLeg.rotation.x, lKneeX, lerp);
    if (b.rLowerLeg) b.rLowerLeg.rotation.x = THREE.MathUtils.lerp(b.rLowerLeg.rotation.x, rKneeX, lerp);

    // Drives VRM Humanoid sync + SpringBone Hair/Clothing Physics (`vrm.springBoneManager.update(dt)`) + Expressions!
    this.vrm.update(dt);
  }
}
