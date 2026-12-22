import * as THREE from 'three';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';

function createJerseyTexture(jerseyHex, numberText) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = jerseyHex;
  ctx.fillRect(0, 0, 256, 256);

  // Side accent stripe
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 0, 22, 256);
  ctx.fillRect(234, 0, 22, 256);

  // Collar trim
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 18);

  // Number
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 124px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(numberText), 128, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 0.3, 1);
  return { sprite, canvas, ctx, tex };
}

export class CharacterMesh {
  constructor(scene, options) {
    const {
      name,
      number,
      team, // 'player' | 'opp'
      isLibero = false,
      heightScale = 1.0,
    } = options;

    this.root = new THREE.Group();
    this.root.scale.setScalar(heightScale);
    scene.add(this.root);

    const jerseyHex =
      team === 'player'
        ? isLibero
          ? '#06b6d4'
          : '#0ea5e9'
        : isLibero
        ? '#fb923c'
        : '#f43f5e';

    const shortsColor = team === 'player' ? 0x0f172a : 0x1e1b4b;
    const outlineOpt = { color: 0x090d16, thickness: 0.016, distanceScale: 0.0022 };

    const skinMat = createCelMaterial({
      color: 0xf7c9a2,
      bands: 3,
      shadowTint: 0x6b4d68,
      rimStrength: 0.48,
      specStrength: 0.06,
    });
    const hairMat = createCelMaterial({
      color: 0x182235,
      bands: 2,
      shadowTint: 0x0f172a,
      rimStrength: 0.52,
      specStrength: 0.25,
      specThreshold: 0.86,
    });
    const jerseyMat = createCelMaterial({
      map: createJerseyTexture(jerseyHex, number),
      bands: 3,
      shadowTint: 0x353d70,
      highlightBoost: 1.15,
      rimStrength: 0.45,
      specStrength: 0.08,
    });
    const shortsMat = createCelMaterial({
      color: shortsColor,
      bands: 2,
      shadowTint: 0x131a30,
      rimStrength: 0.35,
    });
    const shoeMat = createCelMaterial({
      color: 0xffffff,
      bands: 2,
      shadowTint: 0x47557a,
      rimStrength: 0.3,
    });

    // Torso
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), jerseyMat);
    this.torso.position.y = 1.18;
    this.torso.castShadow = true;
    addInvertedHullOutline(this.torso, { ...outlineOpt, thickness: 0.02 });
    this.root.add(this.torso);

    // Shorts / Pelvis
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.25), shortsMat);
    pelvis.position.y = 0.78;
    pelvis.castShadow = true;
    addInvertedHullOutline(pelvis, { ...outlineOpt, thickness: 0.018 });
    this.root.add(pelvis);

    // Head + Hair
    this.head = new THREE.Group();
    this.head.position.y = 1.64;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), skinMat);
    headMesh.castShadow = true;
    addInvertedHullOutline(headMesh, { ...outlineOpt, thickness: 0.015 });
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.164, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hair.position.y = 0.02;
    addInvertedHullOutline(hair, { ...outlineOpt, thickness: 0.015 });
    this.head.add(headMesh, hair);
    this.root.add(this.head);

    // Articulated Arms (pivoted at shoulder)
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.3, 1.42, 0);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.58, 10), skinMat);
      mesh.position.y = -0.26;
      mesh.castShadow = true;
      addInvertedHullOutline(mesh, { ...outlineOpt, thickness: 0.014 });
      pivot.add(mesh);
      return pivot;
    };
    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.root.add(this.leftArm, this.rightArm);

    // Articulated Legs (pivoted at hip)
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.13, 0.68, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.055, 0.64, 10), skinMat);
      leg.position.y = -0.32;
      leg.castShadow = true;
      addInvertedHullOutline(leg, { ...outlineOpt, thickness: 0.015 });
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.22), shoeMat);
      shoe.position.set(0, -0.63, 0.04);
      addInvertedHullOutline(shoe, { ...outlineOpt, thickness: 0.014 });
      pivot.add(leg, shoe);
      return pivot;
    };
    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.root.add(this.leftLeg, this.rightLeg);

    // Floating Name / Action Tag
    this.baseName = name;
    this.teamBg = team === 'player' ? 'rgba(2, 132, 199, 0.85)' : 'rgba(225, 29, 72, 0.82)';
    this.tag = createTagSprite(name, this.teamBg);
    this.tag.sprite.position.set(0, 2.08, 0);
    this.root.add(this.tag.sprite);

    this.pose = 'idle'; // 'idle' | 'run' | 'bump' | 'set' | 'spike' | 'block'
    this.poseTimer = 0;
    this.tagTimer = 0;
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

    // Leg stride
    const stride = isAirborne ? 0.35 : Math.sin(time * 11) * Math.min(0.65, speed * 0.14);
    this.leftLeg.rotation.x = stride;
    this.rightLeg.rotation.x = -stride;

    // Arm & body animation by pose (includes horizontal AI Diving Save pose!)
    let lX = -stride * 0.6;
    let rX = stride * 0.6;
    let lZ = 0.12;
    let rZ = -0.12;
    let bodyTiltX = 0;
    let bodyDropY = 0;

    if (this.pose === 'dive') {
      bodyTiltX = 1.25;
      bodyDropY = -0.58;
      lX = -2.85;
      rX = -2.85;
      lZ = -0.2;
      rZ = 0.2;
    } else if (this.pose === 'block') {
      lX = -2.95;
      rX = -2.95;
      lZ = 0.18;
      rZ = -0.18;
    } else if (this.pose === 'set') {
      lX = -2.45;
      rX = -2.45;
      lZ = -0.25;
      rZ = 0.25;
    } else if (this.pose === 'bump') {
      lX = -1.1;
      rX = -1.1;
      lZ = -0.32;
      rZ = 0.32;
    } else if (this.pose === 'spike') {
      lX = -1.6;
      rX = -2.85 + (1 - Math.min(1, this.poseTimer * 2.5)) * 2.1;
      lZ = 0.25;
      rZ = -0.18;
    }

    const k = Math.min(1, dt * 16);
    this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, bodyTiltX, k);
    this.root.position.y = pos.y + THREE.MathUtils.lerp(0, bodyDropY, bodyTiltX > 0.1 ? 0.85 : 0);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lX, k);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rX, k);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lZ, k);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rZ, k);
  }
}
