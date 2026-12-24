import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { TEAM_PALETTES, characterModels } from './CharacterModelLibrary.js';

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
 * Pure `@pixiv/three-vrm` Court Character (ZERO Procedural Geometric Puppet Fallbacks!)
 * - Renders ONLY genuine imported VRoid `.vrm` models loaded via `VRMLoaderPlugin`.
 * - Preserves 100% of original VRoid face, eyes, hair, skin & body silhouette untouched!
 * - Drives official VRM Normalized Humanoid Bones (`vrm.humanoid.getNormalizedBoneNode`) for
 *   Volleyball Ready Stance, Run, Bump, Set, Spike, Block, Dive, Victory Cheer & Defeat Kneel.
 * - Drives official VRM Blendshape Expressions (`vrm.expressionManager`) & SpringBone hair physics (`vrm.update(dt)`)!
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

    this.pose = 'idle';
    this.poseTimer = 0;
    this.tagTimer = 0;

    this.tag = createTagSprite(options.name || '球員', 'rgba(15, 23, 42, 0.85)');
    this.tag.sprite.position.set(0, 2.08, 0);
    this.root.add(this.tag.sprite);

    this.options = { ...options };
    this.rebuildAppearance(options);

    characterModels.onChange(() => {
      this.rebuildAppearance(this.options);
    });
  }

  /**
   * Drive real VRoid VRM Blendshape facial expressions via `vrm.expressionManager`!
   */
  setExpression(faceStyle = 'confident') {
    this.currentExpression = faceStyle;
    this.options.faceStyle = faceStyle;
    const em = this.vrm?.expressionManager;
    if (!em) return;

    // Reset all standard VRM expressions cleanly
    ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'neutral'].forEach((name) => {
      try {
        em.setValue(name, 0);
      } catch {
        // ignore if specific VRM omits preset
      }
    });

    try {
      if (faceStyle === 'fierce') {
        em.setValue('angry', 0.92);
        em.setValue('surprised', 0.25);
      } else if (faceStyle === 'confident') {
        em.setValue('happy', 0.82);
      } else if (faceStyle === 'cool') {
        em.setValue('relaxed', 0.45);
      } else if (faceStyle === 'sweat') {
        em.setValue('surprised', 0.72);
        em.setValue('sad', 0.45);
      }
    } catch {
      // ignore missing preset
    }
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

    // ZERO procedural puppet fallback! Wait for / instantiate ONLY genuine .vrm models!
    if (!characterModels.hasExternalModel(gender)) {
      return;
    }

    const vrm = await characterModels.createCourtVrm(gender, {
      team,
      isLibero,
      number,
      customPalette,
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
      lUpperArm: h?.getNormalizedBoneNode('leftUpperArm'),
      lLowerArm: h?.getNormalizedBoneNode('leftLowerArm'),
      rUpperArm: h?.getNormalizedBoneNode('rightUpperArm'),
      rLowerArm: h?.getNormalizedBoneNode('rightLowerArm'),
      lUpperLeg: h?.getNormalizedBoneNode('leftUpperLeg'),
      lLowerLeg: h?.getNormalizedBoneNode('leftLowerLeg'),
      rUpperLeg: h?.getNormalizedBoneNode('rightUpperLeg'),
      rLowerLeg: h?.getNormalizedBoneNode('rightLowerLeg'),
    };

    this.setExpression(this.currentExpression);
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

    const b = this.bones;
    const moveFactor = THREE.MathUtils.clamp(speed / 4.2, 0, 1);
    const stride = isAirborne ? 0.35 : Math.sin(time * 11) * Math.min(0.65, speed * 0.14);
    const breath = Math.sin(time * 2.6) * 0.02;

    // VRM Normalized Humanoid Bone Space (T-Pose is 0; positive Z drops Left Arm down, negative Z drops Right Arm down!)
    let spineX = THREE.MathUtils.lerp(0.22, 0.15, moveFactor);
    let headX = -spineX * 0.7;
    let lArmZ = THREE.MathUtils.lerp(-1.05, -1.15, moveFactor);
    let rArmZ = THREE.MathUtils.lerp(1.05, 1.15, moveFactor);
    let lArmX = THREE.MathUtils.lerp(-0.26, -stride * 0.62, moveFactor);
    let rArmX = THREE.MathUtils.lerp(-0.26, stride * 0.62, moveFactor);
    let lElbowY = THREE.MathUtils.lerp(-0.85, -0.70, moveFactor);
    let rElbowY = THREE.MathUtils.lerp(0.85, 0.70, moveFactor);
    let lLegX = THREE.MathUtils.lerp(-0.28, stride, moveFactor);
    let rLegX = THREE.MathUtils.lerp(-0.28, -stride, moveFactor);
    let lKneeX = THREE.MathUtils.lerp(0.52, Math.max(0.1, -stride * 0.8 + 0.2), moveFactor);
    let rKneeX = THREE.MathUtils.lerp(0.52, Math.max(0.1, stride * 0.8 + 0.2), moveFactor);
    let bodyY = breath > 0 ? breath * 0.35 : 0;

    if (this.pose === 'dive') {
      spineX = 0.95;
      headX = -0.55;
      lArmZ = -0.25;
      rArmZ = 0.25;
      lArmX = -1.75;
      rArmX = -1.75;
      lElbowY = -0.1;
      rElbowY = 0.1;
      bodyY = -0.35;
    } else if (this.pose === 'block') {
      spineX = 0.04;
      lArmZ = 1.25;
      rArmZ = -1.25;
      lArmX = -0.2;
      rArmX = -0.2;
      lElbowY = -0.08;
      rElbowY = 0.08;
      lLegX = -0.05;
      rLegX = -0.05;
      lKneeX = 0.08;
      rKneeX = 0.08;
    } else if (this.pose === 'spike') {
      spineX = 0.12;
      lArmZ = -0.35;
      lArmX = -0.95;
      rArmZ = -1.15;
      rArmX = -0.45;
      rElbowY = 0.45;
    } else if (this.pose === 'set') {
      spineX = 0.08;
      headX = -0.22;
      lArmZ = 0.75;
      rArmZ = -0.75;
      lArmX = -0.85;
      rArmX = -0.85;
      lElbowY = -0.75;
      rElbowY = 0.75;
    } else if (this.pose === 'bump') {
      spineX = 0.30;
      headX = -0.25;
      lArmZ = -0.82;
      rArmZ = 0.82;
      lArmX = -0.85;
      rArmX = -0.85;
      lElbowY = -0.15;
      rElbowY = 0.15;
      lLegX = -0.42;
      rLegX = -0.42;
      lKneeX = 0.78;
      rKneeX = 0.78;
    } else if (this.pose === 'warmup_dribble' || this.pose === 'warmup_stretch') {
      const beat = Math.sin(time * 4.8);
      spineX = 0.12;
      headX = -0.10;
      lArmZ = -1.12;
      rArmZ = 1.12;
      lArmX = -0.22 + beat * 0.08;
      rArmX = -0.42 + beat * 0.25;
      lElbowY = -0.85;
      rElbowY = 0.85;
      lLegX = -0.20;
      rLegX = -0.20;
      lKneeX = 0.36;
      rKneeX = 0.36;
    } else if (this.pose === 'victory') {
      const hop = Math.abs(Math.sin(time * 5.2));
      spineX = -0.05;
      lArmZ = 1.05 + hop * 0.18;
      rArmZ = -1.05 - hop * 0.18;
      lArmX = -0.22;
      rArmX = -0.22;
      lElbowY = -0.25;
      rElbowY = 0.25;
      bodyY = hop * 0.24;
    } else if (this.pose === 'defeat') {
      spineX = 0.42;
      headX = 0.32;
      lArmZ = -1.15;
      rArmZ = 1.15;
      lArmX = -0.65;
      rArmX = -0.65;
      lLegX = -0.95;
      rLegX = -0.95;
      lKneeX = 1.85;
      rKneeX = 1.85;
      bodyY = -0.36;
    }

    const lerp = Math.min(1, dt * 14);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyY, lerp);
    if (b.spine) b.spine.rotation.x = THREE.MathUtils.lerp(b.spine.rotation.x, spineX, lerp);
    if (b.head) b.head.rotation.x = THREE.MathUtils.lerp(b.head.rotation.x, headX, lerp);
    if (b.lUpperArm) {
      b.lUpperArm.rotation.x = THREE.MathUtils.lerp(b.lUpperArm.rotation.x, lArmX, lerp);
      b.lUpperArm.rotation.z = THREE.MathUtils.lerp(b.lUpperArm.rotation.z, lArmZ, lerp);
    }
    if (b.rUpperArm) {
      b.rUpperArm.rotation.x = THREE.MathUtils.lerp(b.rUpperArm.rotation.x, rArmX, lerp);
      b.rUpperArm.rotation.z = THREE.MathUtils.lerp(b.rUpperArm.rotation.z, rArmZ, lerp);
    }
    if (b.lLowerArm) b.lLowerArm.rotation.y = THREE.MathUtils.lerp(b.lLowerArm.rotation.y, lElbowY, lerp);
    if (b.rLowerArm) b.rLowerArm.rotation.y = THREE.MathUtils.lerp(b.rLowerArm.rotation.y, rElbowY, lerp);
    if (b.lUpperLeg) b.lUpperLeg.rotation.x = THREE.MathUtils.lerp(b.lUpperLeg.rotation.x, lLegX, lerp);
    if (b.rUpperLeg) b.rUpperLeg.rotation.x = THREE.MathUtils.lerp(b.rUpperLeg.rotation.x, rLegX, lerp);
    if (b.lLowerLeg) b.lLowerLeg.rotation.x = THREE.MathUtils.lerp(b.lLowerLeg.rotation.x, lKneeX, lerp);
    if (b.rLowerLeg) b.rLowerLeg.rotation.x = THREE.MathUtils.lerp(b.rLowerLeg.rotation.x, rKneeX, lerp);

    // Update official VRM SpringBones (flowing hair/cloth) & ExpressionManager every frame!
    this.vrm.update(dt);
  }
}
