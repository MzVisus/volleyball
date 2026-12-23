import * as THREE from 'three';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';
import {
  TEAM_PALETTES,
  characterModels,
  createAnimeFaceTexture,
  createJerseyFaceTexture,
} from './CharacterModelLibrary.js';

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
 * Cel-Shaded Anime Court Character (Male & Female Base Variants + Dynamic AI Generator Styling)
 * - Supports VRM/GLB external model hot-swap via `characterModels` (if exported to public/models/)
 * - Otherwise renders rich Male (short layered hair + ahoge cowlick, athletic build) & Female
 *   (long flowing anime hair + bangs, slender build) Cel-Shaded models with bold black outlines
 * - Dynamic Front + Back 0–99 Jersey Numbers, Unified Team Palettes (Orange/Black vs Blue/White),
 *   Randomized Hair & Eye Colors, and Role-Scaled Height!
 */
export class CharacterMesh {
  constructor(scene, options) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    this.vrmRoot = null;
    this.vrmBones = null;

    this.pose = 'idle'; // 'idle' | 'run' | 'bump' | 'set' | 'spike' | 'block' | 'dive'
    this.poseTimer = 0;
    this.tagTimer = 0;

    this.tag = createTagSprite(options.name || '球員', 'rgba(15, 23, 42, 0.85)');
    this.tag.sprite.position.set(0, 2.12, 0);
    this.root.add(this.tag.sprite);

    this.options = { ...options };
    this.rebuildAppearance(options);

    // Hot-swap to real VRM/GLB model if/when loaded from public/models/manifest.json
    characterModels.onReady(() => {
      if (characterModels.hasExternalModel(this.options.gender || 'male')) {
        this.rebuildAppearance(this.options);
      }
    });
  }

  rebuildAppearance(nextOptions) {
    this.options = { ...this.options, ...nextOptions };
    const {
      name = '球員',
      number = 10,
      team = 'player',
      isLibero = false,
      gender = 'male',
      hairColor = 0x6b3e26,
      eyeColor = '#b45309',
      heightScale = 1.0,
    } = this.options;

    const pal = TEAM_PALETTES[team] || TEAM_PALETTES.player;
    this.baseName = name;
    this.teamBg = pal.tagBg;
    this._redrawTag(this.baseName, this.teamBg, '#f8fafc');
    this.root.scale.setScalar(heightScale);

    // Clear previous body meshes cleanly
    while (this.bodyGroup.children.length > 0) {
      this.bodyGroup.remove(this.bodyGroup.children[0]);
    }
    this.vrmRoot = null;
    this.vrmBones = null;

    // 1. Prefer real exported VRM / GLB model if available!
    if (characterModels.hasExternalModel(gender)) {
      const built = characterModels.cloneForCourt(gender, {
        team,
        isLibero,
        number,
        hairColor,
        eyeColor,
      });
      if (built) {
        this.vrmRoot = built.root;
        this.vrmBones = built.bones;
        this.bodyGroup.add(this.vrmRoot);
        return;
      }
    }

    // 2. Stylized Anime Male & Female Cel-Shaded Procedural Models
    const isFemale = gender === 'female';
    const skinHex = isFemale ? '#fde0c8' : '#f7c9a2';
    const skinColor = isFemale ? 0xfde0c8 : 0xf7c9a2;
    const outlineOpt = { color: 0x090d16, thickness: 0.015, distanceScale: 0.0022 };

    const skinMat = createCelMaterial({
      color: skinColor,
      bands: 3,
      shadowTint: 0x6b4d68,
      rimStrength: 0.46,
      specStrength: 0.06,
    });
    const faceMat = createCelMaterial({
      map: createAnimeFaceTexture(skinHex, eyeColor, isFemale),
      bands: 2,
      shadowTint: 0x806078,
      rimStrength: 0.35,
      specStrength: 0.04,
    });
    const hairMat = createCelMaterial({
      color: hairColor,
      bands: 3,
      shadowTint: 0x1a1e36,
      highlightBoost: 1.18,
      rimStrength: 0.56,
      specStrength: 0.28,
      specThreshold: 0.86,
    });

    const jerseySideMat = createCelMaterial({
      color: new THREE.Color(isLibero ? pal.liberoMain : pal.main).getHex(),
      bands: 3,
      shadowTint: 0x2c3259,
      rimStrength: 0.44,
    });
    const jerseyFrontMat = createCelMaterial({
      map: createJerseyFaceTexture(team, number, isLibero, true),
      bands: 3,
      shadowTint: 0x2c3259,
      highlightBoost: 1.14,
      rimStrength: 0.44,
    });
    const jerseyBackMat = createCelMaterial({
      map: createJerseyFaceTexture(team, number, isLibero, false),
      bands: 3,
      shadowTint: 0x2c3259,
      highlightBoost: 1.14,
      rimStrength: 0.44,
    });

    const shortsMat = createCelMaterial({
      color: pal.shorts,
      bands: 2,
      shadowTint: 0x11182c,
      rimStrength: 0.32,
    });
    const kneePadMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.2 });
    const shoeMat = createCelMaterial({ color: 0xffffff, bands: 2, shadowTint: 0x47557a, rimStrength: 0.28 });

    // Torso (BoxGeometry face order: +x, -x, +y, -y, +z FRONT, -z BACK!)
    const torsoW = isFemale ? 0.39 : 0.47;
    const torsoH = isFemale ? 0.54 : 0.58;
    const torsoD = isFemale ? 0.22 : 0.26;
    const torsoMats = [jerseySideMat, jerseySideMat, jerseySideMat, jerseySideMat, jerseyFrontMat, jerseyBackMat];
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, torsoD), torsoMats);
    this.torso.position.y = 1.18;
    this.torso.castShadow = true;
    addInvertedHullOutline(this.torso, { ...outlineOpt, thickness: 0.019 });
    this.bodyGroup.add(this.torso);

    // Shorts / Athletic Skirt-Shorts Pelvis
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.96, 0.25, torsoD * 0.98), shortsMat);
    pelvis.position.y = 0.79;
    pelvis.castShadow = true;
    addInvertedHullOutline(pelvis, { ...outlineOpt, thickness: 0.017 });
    this.bodyGroup.add(pelvis);

    // Head + Anime Face + Male/Female Hair Styles!
    this.head = new THREE.Group();
    this.head.position.y = 1.63;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.15 : 0.156, 18, 14), faceMat);
    // Rotate sphere so UV u=0.5 (painted anime eyes & smile) faces +Z front!
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.castShadow = true;
    addInvertedHullOutline(headMesh, { ...outlineOpt, thickness: 0.014 });
    this.head.add(headMesh);

    // Hair Crown
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(isFemale ? 0.162 : 0.166, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    crown.position.y = 0.015;
    addInvertedHullOutline(crown, { ...outlineOpt, thickness: 0.014 });
    this.head.add(crown);

    // Front Anime Bangs
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.095, 0.08), hairMat);
    bangs.position.set(0, 0.065, 0.125);
    bangs.rotation.x = -0.18;
    addInvertedHullOutline(bangs, { ...outlineOpt, thickness: 0.011 });
    this.head.add(bangs);

    if (isFemale) {
      // Long flowing female anime back hair + side locks (matching female_thumb.jpg!)
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.12), hairMat);
      backHair.position.set(0, -0.13, -0.11);
      backHair.rotation.x = 0.08;
      addInvertedHullOutline(backHair, { ...outlineOpt, thickness: 0.014 });
      this.head.add(backHair);

      [-1, 1].forEach((side) => {
        const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.018, 0.28, 8), hairMat);
        lock.position.set(side * 0.145, -0.07, 0.04);
        lock.rotation.z = side * 0.12;
        addInvertedHullOutline(lock, { ...outlineOpt, thickness: 0.01 });
        this.head.add(lock);
      });
    } else {
      // Male short back nape hair + iconic anime ahoge cowlick on top (matching male_thumb.jpg!)
      const nape = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.10), hairMat);
      nape.position.set(0, -0.03, -0.11);
      addInvertedHullOutline(nape, { ...outlineOpt, thickness: 0.012 });
      this.head.add(nape);

      const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.11, 6), hairMat);
      ahoge.position.set(0.02, 0.21, 0.01);
      ahoge.rotation.z = -0.45;
      addInvertedHullOutline(ahoge, { ...outlineOpt, thickness: 0.008 });
      this.head.add(ahoge);
    }
    this.bodyGroup.add(this.head);

    // Articulated Arms (with short jersey sleeves + slim/broad gender proportions)
    const armRTop = isFemale ? 0.044 : 0.054;
    const armRBot = isFemale ? 0.036 : 0.044;
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * (torsoW * 0.5 + 0.065), 1.41, 0);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(armRTop * 1.18, armRTop * 1.12, 0.16, 10), jerseySideMat);
      sleeve.position.y = -0.06;
      addInvertedHullOutline(sleeve, { ...outlineOpt, thickness: 0.013 });

      const limb = new THREE.Mesh(new THREE.CylinderGeometry(armRTop, armRBot, 0.48, 10), skinMat);
      limb.position.y = -0.32;
      limb.castShadow = true;
      addInvertedHullOutline(limb, { ...outlineOpt, thickness: 0.013 });

      pivot.add(sleeve, limb);
      return pivot;
    };
    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.bodyGroup.add(this.leftArm, this.rightArm);

    // Articulated Legs (with volleyball knee pads + crisp court shoes!)
    const legRTop = isFemale ? 0.062 : 0.072;
    const legRBot = isFemale ? 0.046 : 0.055;
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * (isFemale ? 0.11 : 0.13), 0.68, 0);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(legRTop, legRBot, 0.64, 10), skinMat);
      leg.position.y = -0.32;
      leg.castShadow = true;
      addInvertedHullOutline(leg, { ...outlineOpt, thickness: 0.014 });

      const kneePad = new THREE.Mesh(new THREE.CylinderGeometry(legRTop * 0.96, legRTop * 0.92, 0.12, 10), kneePadMat);
      kneePad.position.y = -0.28;
      addInvertedHullOutline(kneePad, { ...outlineOpt, thickness: 0.01 });

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.09, 0.22), shoeMat);
      shoe.position.set(0, -0.63, 0.04);
      addInvertedHullOutline(shoe, { ...outlineOpt, thickness: 0.013 });

      pivot.add(leg, kneePad, shoe);
      return pivot;
    };
    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.bodyGroup.add(this.leftLeg, this.rightLeg);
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

    const stride = isAirborne ? 0.35 : Math.sin(time * 11) * Math.min(0.65, speed * 0.14);

    let lX = -stride * 0.6;
    let rX = stride * 0.6;
    let lZ = 0.12;
    let rZ = -0.12;
    let bodyTiltX = 0;
    let bodyDropY = 0;

    if (this.pose === 'dive') {
      lX = -2.25;
      rX = -2.25;
      lZ = -0.15;
      rZ = 0.15;
      bodyTiltX = 1.18;
      bodyDropY = -0.52;
    } else if (this.pose === 'block') {
      lX = -2.95;
      rX = -2.95;
      lZ = -0.05;
      rZ = 0.05;
    } else if (this.pose === 'spike') {
      lX = -1.2;
      rX = -2.6;
      rZ = -0.25;
    } else if (this.pose === 'set') {
      lX = -2.2;
      rX = -2.2;
      lZ = 0.35;
      rZ = -0.35;
    } else if (this.pose === 'bump') {
      lX = -1.05;
      rX = -1.05;
      lZ = -0.32;
      rZ = 0.32;
    }

    const lerp = Math.min(1, dt * 16);

    // Animate either loaded VRM skeleton OR stylized procedural Anime character!
    if (this.vrmRoot && this.vrmBones) {
      this.vrmRoot.rotation.x = THREE.MathUtils.lerp(this.vrmRoot.rotation.x, bodyTiltX, lerp);
      this.vrmRoot.position.y = THREE.MathUtils.lerp(this.vrmRoot.position.y, bodyDropY, lerp);
      if (this.vrmBones.lArm) {
        this.vrmBones.lArm.rotation.x = THREE.MathUtils.lerp(this.vrmBones.lArm.rotation.x, lX, lerp);
        this.vrmBones.lArm.rotation.z = THREE.MathUtils.lerp(this.vrmBones.lArm.rotation.z, lZ, lerp);
      }
      if (this.vrmBones.rArm) {
        this.vrmBones.rArm.rotation.x = THREE.MathUtils.lerp(this.vrmBones.rArm.rotation.x, rX, lerp);
        this.vrmBones.rArm.rotation.z = THREE.MathUtils.lerp(this.vrmBones.rArm.rotation.z, rZ, lerp);
      }
      if (this.vrmBones.lLeg) this.vrmBones.lLeg.rotation.x = stride;
      if (this.vrmBones.rLeg) this.vrmBones.rLeg.rotation.x = -stride;
      return;
    }

    if (!this.leftArm || !this.rightArm || !this.leftLeg || !this.rightLeg) return;
    this.leftLeg.rotation.x = stride;
    this.rightLeg.rotation.x = -stride;
    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, bodyTiltX, lerp);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyDropY, lerp);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lX, lerp);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rX, lerp);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lZ, lerp);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rZ, lerp);
  }
}
