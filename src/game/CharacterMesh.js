import * as THREE from 'three';
import { createCelMaterial, createAnimeSkinMaterial, addInvertedHullOutline } from './ToonShader.js';
import {
  TEAM_PALETTES,
  characterModels,
  createAnimeFaceTexture,
  createWrapJerseyTexture,
} from './CharacterModelLibrary.js';

/**
 * Smooth Spline-Sculpted Lathe Helper (ZERO blocky cube look, welded 360° smooth normals!)
 */
function createSmoothLathe(profile, radialSegs = 26, axialSteps = 18, scaleX = 1.0, scaleZ = 1.0) {
  const ctrl = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const curve = new THREE.SplineCurve(ctrl);
  const pts = curve.getPoints(axialSteps);
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  if (scaleX !== 1.0 || scaleZ !== 1.0) {
    geo.scale(scaleX, 1.0, scaleZ);
  }
  geo.computeVertexNormals();

  // Weld 360° normal seam cleanly
  const norm = geo.attributes.normal;
  const ringVerts = pts.length;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let row = 0; row < ringVerts; row++) {
    const i0 = row;
    const i1 = radialSegs * ringVerts + row;
    if (i1 < norm.count) {
      a.fromBufferAttribute(norm, i0);
      b.fromBufferAttribute(norm, i1);
      a.add(b).normalize();
      norm.setXYZ(i0, a.x, a.y, a.z);
      norm.setXYZ(i1, a.x, a.y, a.z);
    }
  }
  norm.needsUpdate = true;
  return geo;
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
 * Smooth Athletic Cel-Shaded Anime Court Character (v2 — ZERO Blocky Cubes + Visible 2D Anime Face Layer!)
 * - Athletic V-taper sculpted torso (Spline LatheGeometry with wraparound front+back jersey numbers!)
 * - Rounded deltoid shoulders, tapered athletic forearms, sculpted thighs/calves & sleek court shoes
 * - 50% finer razor-clean outlines (ZERO thick jagged black blobs from afar!)
 * - High-contrast 512×512 curved 2D Anime Facial Expression Decal (clearly visible below parted bangs!)
 * - Live `setExpression(faceStyle)` support ('fierce' | 'confident' | 'cool' | 'sweat')!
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
    this.faceDecalMat = null;
    this.currentExpression = options.faceStyle || 'confident';

    this.pose = 'idle';
    this.poseTimer = 0;
    this.tagTimer = 0;

    this.tag = createTagSprite(options.name || '球員', 'rgba(15, 23, 42, 0.85)');
    this.tag.sprite.position.set(0, 2.12, 0);
    this.root.add(this.tag.sprite);

    this.options = { ...options };
    this.rebuildAppearance(options);

    characterModels.onReady(() => {
      if (characterModels.hasExternalModel(this.options.gender || 'male')) {
        this.rebuildAppearance(this.options);
      }
    });
  }

  /**
   * Instantly swap the 2D anime facial expression texture on this 3D character without rebuilding geometry!
   */
  setExpression(faceStyle = 'confident') {
    this.currentExpression = faceStyle;
    this.options.faceStyle = faceStyle;
    if (!this.faceDecalMat) return;
    const isFemale = (this.options.gender || 'male') === 'female';
    const skinHex = this.options.skinHex || (isFemale ? '#fff0ea' : '#eed0bc');
    const eyeColor = this.options.eyeColor || '#b45309';
    if (this.faceDecalMat.map) this.faceDecalMat.map.dispose();
    this.faceDecalMat.map = createAnimeFaceTexture(skinHex, eyeColor, isFemale, faceStyle, true);
    this.faceDecalMat.needsUpdate = true;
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
      hairStyle = null,
      skinHex: customSkinHex = null,
      faceStyle = 'confident',
      eyeColor = '#b45309',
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

    while (this.bodyGroup.children.length > 0) {
      this.bodyGroup.remove(this.bodyGroup.children[0]);
    }
    this.vrmRoot = null;
    this.vrmBones = null;
    this.faceDecalMat = null;

    if (!customPalette && characterModels.hasExternalModel(gender)) {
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

    const isFemale = gender === 'female';
    const skinHex = customSkinHex || (isFemale ? '#fff0ea' : '#eed0bc');
    const skinColor = new THREE.Color(skinHex).getHex();
    const activeHairStyle = hairStyle || (isFemale ? 'long' : 'spiky');

    // 50% Finer, Clean Crisp Anime Outlines (eliminates thick jagged black blocks at distance!)
    const outlineOpt = { color: 0x161420, thickness: 0.0078, distanceScale: 0.0010 };
    const fineOutline = { color: 0x161420, thickness: 0.0062, distanceScale: 0.0008 };

    // Smooth Soft-Gradient Anime Skin Material!
    const skinMat = createAnimeSkinMaterial({
      color: skinColor,
      shadowTint: isFemale ? 0xcfa0aa : 0xab7a74,
      sssColor: isFemale ? 0xfa96ae : 0xee7b5c,
      sssStrength: 0.32,
      satinMode: isFemale ? 1.0 : 0.0,
      rimStrength: 0.34,
    });
    const hairMat = createCelMaterial({
      color: new THREE.Color(hairColor).getHex(),
      bands: 3,
      shadowTint: 0x1e223d,
      highlightBoost: 1.15,
      rimStrength: 0.48,
      specStrength: 0.25,
      specThreshold: 0.86,
    });
    const jerseyWrapMat = createCelMaterial({
      map: createWrapJerseyTexture(team, number, isLibero, customPalette),
      bands: 3,
      shadowTint: 0x2c3259,
      highlightBoost: 1.10,
      rimStrength: 0.38,
    });
    const jerseySolidMat = createCelMaterial({
      color: new THREE.Color(isLibero && pal.liberoMain ? pal.liberoMain : pal.main).getHex(),
      bands: 3,
      shadowTint: 0x2c3259,
      rimStrength: 0.38,
    });
    const shortsMat = createCelMaterial({
      color: pal.shorts,
      bands: 2,
      shadowTint: 0x141b30,
      rimStrength: 0.28,
    });
    const kneePadMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.22 });
    const sockMat = createCelMaterial({ color: 0xf8fafc, bands: 2, shadowTint: 0x64748b, rimStrength: 0.2 });
    const shoeMat = createCelMaterial({ color: 0xffffff, bands: 2, shadowTint: 0x47557a, rimStrength: 0.26 });
    const shoeAccentMat = createCelMaterial({
      color: new THREE.Color(pal.main).getHex(),
      bands: 2,
      rimStrength: 0.24,
    });

    // === 1. ATHLETIC V-TAPER SCULPTED TORSO (ZERO Cube Look!) ===
    const torsoProfile = isFemale
      ? [
          [0.145, 0.00], // Hips/hem
          [0.132, 0.14], // Tapered athletic waist
          [0.148, 0.30], // Ribcage
          [0.172, 0.44], // Bust/chest curve
          [0.178, 0.54], // Athletic shoulders
          [0.088, 0.59], // Collar neckline
        ]
      : [
          [0.158, 0.00], // Athletic waist/hem
          [0.156, 0.15], // Trim core
          [0.184, 0.34], // Expanding lats (倒三角!)
          [0.214, 0.50], // Broad athletic chest & shoulders!
          [0.205, 0.58], // Trapezius curve
          [0.098, 0.63], // Collar neckline
        ];
    const torsoGeo = createSmoothLathe(
      torsoProfile,
      28,
      20,
      isFemale ? 1.12 : 1.18,
      isFemale ? 0.68 : 0.66
    );
    // Rotate Lathe by Math.PI so u=0.50 (front chest number & V-neck) faces +Z cleanly, and u=0/1 faces -Z back!
    torsoGeo.rotateY(Math.PI);
    this.torso = new THREE.Mesh(torsoGeo, jerseyWrapMat);
    this.torso.position.y = 0.87;
    this.torso.castShadow = true;
    addInvertedHullOutline(this.torso, outlineOpt);
    this.bodyGroup.add(this.torso);

    // Smooth sculpted athletic shorts / pelvis
    const pelvisProfile = isFemale
      ? [[0.140, 0.00], [0.162, 0.11], [0.155, 0.22], [0.142, 0.26]]
      : [[0.155, 0.00], [0.174, 0.12], [0.168, 0.23], [0.156, 0.27]];
    const pelvisGeo = createSmoothLathe(pelvisProfile, 26, 12, isFemale ? 1.14 : 1.16, 0.72);
    const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
    pelvis.position.y = 0.64;
    pelvis.castShadow = true;
    addInvertedHullOutline(pelvis, fineOutline);
    this.bodyGroup.add(pelvis);

    // Sculpted Athletic Neck
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(isFemale ? 0.048 : 0.058, isFemale ? 0.056 : 0.068, 0.14, 18),
      skinMat
    );
    neck.position.y = isFemale ? 1.49 : 1.53;
    this.bodyGroup.add(neck);

    // === 2. SCULPTED ANIME HEAD + HIGH-CONTRAST 2D FACIAL EXPRESSION LAYER (NEVER Blocked by Bangs!) ===
    this.head = new THREE.Group();
    this.head.position.y = isFemale ? 1.66 : 1.70;

    // Gently egg-tapered anime head silhouette (slightly narrower jaw/chin than forehead!)
    const headR = isFemale ? 0.152 : 0.156;
    const headGeo = new THREE.SphereGeometry(headR, 28, 22);
    headGeo.scale(0.95, 1.04, 0.96);
    headGeo.computeVertexNormals();
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    addInvertedHullOutline(headMesh, fineOutline);
    this.head.add(headMesh);

    // Dedicated Curved Front 2D Anime Face Overlay (100% readable eyes, brows, mouth & sweat drop!)
    // Covers front ~100° horizontally & ~96° vertically, hovering 0.003m cleanly over front face!
    const faceTex = createAnimeFaceTexture(skinHex, eyeColor, isFemale, faceStyle, true);
    this.faceDecalMat = new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const facePatchGeo = new THREE.SphereGeometry(
      headR + 0.0035,
      24,
      18,
      Math.PI * 0.22, // Centered around +Z after -PI/2 rotation!
      Math.PI * 0.56,
      Math.PI * 0.24,
      Math.PI * 0.54
    );
    facePatchGeo.scale(0.95, 1.04, 0.96);
    const facePatch = new THREE.Mesh(facePatchGeo, this.faceDecalMat);
    facePatch.rotation.y = 0; // SphereGeometry phi=PI/2 points along +Z!
    this.head.add(facePatch);

    // Sculpted Smooth Hair Crown (high enough so eyebrows & eyes stay 100% clear!)
    const crownGeo = new THREE.SphereGeometry(headR * 1.06, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    crownGeo.scale(0.98, 1.04, 1.02);
    const crown = new THREE.Mesh(crownGeo, hairMat);
    crown.position.y = 0.022;
    addInvertedHullOutline(crown, fineOutline);
    this.head.add(crown);

    // Parted Swept Anime Bangs (High brow framing — NEVER covers eyes or expressions!)
    [-1, 1].forEach((side) => {
      const strand = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.125, 10), hairMat);
      strand.position.set(side * 0.068, 0.112, 0.118);
      strand.rotation.z = side * 0.52;
      strand.rotation.x = 0.35;
      addInvertedHullOutline(strand, { ...fineOutline, thickness: 0.0045 });
      this.head.add(strand);
    });
    const centerForelock = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.078, 8), hairMat);
    centerForelock.position.set(0.008, 0.128, 0.128);
    centerForelock.rotation.x = 0.42;
    centerForelock.rotation.z = -0.14;
    this.head.add(centerForelock);

    // Back / Side Hair Styles (Smooth tapered anime hair silhouettes!)
    if (activeHairStyle === 'long') {
      const backHairGeo = createSmoothLathe(
        [[0.075, 0], [0.125, 0.16], [0.145, 0.36], [0.115, 0.44]],
        18,
        12,
        1.15,
        0.52
      );
      const backHair = new THREE.Mesh(backHairGeo, hairMat);
      backHair.position.set(0, -0.34, -0.105);
      addInvertedHullOutline(backHair, fineOutline);
      this.head.add(backHair);

      [-1, 1].forEach((side) => {
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.28, 10), hairMat);
        lock.position.set(side * 0.142, -0.06, 0.035);
        lock.rotation.z = side * 0.10;
        lock.rotation.x = Math.PI;
        addInvertedHullOutline(lock, { ...fineOutline, thickness: 0.0045 });
        this.head.add(lock);
      });
    } else if (activeHairStyle === 'ponytail') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), hairMat);
      nape.scale.set(1.0, 0.85, 0.72);
      nape.position.set(0, -0.01, -0.085);
      this.head.add(nape);

      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.040, 0.012, 10, 16),
        createCelMaterial({ color: 0xfacc15, bands: 2 })
      );
      tie.position.set(0, 0.09, -0.148);
      tie.rotation.x = 0.55;
      this.head.add(tie);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.38, 14), hairMat);
      tail.position.set(0, -0.04, -0.225);
      tail.rotation.x = -0.34;
      addInvertedHullOutline(tail, fineOutline);
      this.head.add(tail);
    } else if (activeHairStyle === 'twintail') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), hairMat);
      nape.scale.set(1.0, 0.82, 0.7);
      nape.position.set(0, -0.01, -0.08);
      this.head.add(nape);

      [-1, 1].forEach((side) => {
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.35, 14), hairMat);
        tail.position.set(side * 0.19, -0.05, -0.06);
        tail.rotation.z = side * 0.32;
        tail.rotation.x = -0.16;
        addInvertedHullOutline(tail, fineOutline);
        this.head.add(tail);
      });
    } else if (activeHairStyle === 'bob') {
      const bobGeo = createSmoothLathe(
        [[0.125, 0], [0.155, 0.12], [0.148, 0.24]],
        20,
        10,
        1.04,
        0.78
      );
      const bobBack = new THREE.Mesh(bobGeo, hairMat);
      bobBack.position.set(0, -0.14, -0.05);
      addInvertedHullOutline(bobBack, fineOutline);
      this.head.add(bobBack);
    } else {
      // 'spiky': Sculpted shonen layered hair + dynamic side spikes + ahoge cowlick!
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), hairMat);
      nape.scale.set(1.02, 0.92, 0.78);
      nape.position.set(0, -0.01, -0.075);
      addInvertedHullOutline(nape, fineOutline);
      this.head.add(nape);

      const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.115, 10), hairMat);
      ahoge.position.set(0.02, 0.21, 0.01);
      ahoge.rotation.z = -0.45;
      addInvertedHullOutline(ahoge, { ...fineOutline, thickness: 0.004 });
      this.head.add(ahoge);

      [-1, 1].forEach((side) => {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.115, 10), hairMat);
        spike.position.set(side * 0.158, 0.088, -0.01);
        spike.rotation.z = -side * 0.96;
        addInvertedHullOutline(spike, { ...fineOutline, thickness: 0.0045 });
        this.head.add(spike);
      });
    }
    this.bodyGroup.add(this.head);

    // === 3. SMOOTH ATHLETIC ARMS (Deltoid Shoulders + Tapered Forearms + Rounded Hands!) ===
    const shoulderX = isFemale ? 0.215 : 0.262;
    const shoulderY = isFemale ? 1.38 : 1.43;
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * shoulderX, shoulderY, 0);

      // Rounded deltoid / jersey sleeve cap
      const deltoid = new THREE.Mesh(
        new THREE.SphereGeometry(isFemale ? 0.056 : 0.068, 18, 14),
        jerseySolidMat
      );
      addInvertedHullOutline(deltoid, fineOutline);
      pivot.add(deltoid);

      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(isFemale ? 0.050 : 0.062, isFemale ? 0.044 : 0.054, 0.15, 18),
        jerseySolidMat
      );
      sleeve.position.y = -0.08;
      addInvertedHullOutline(sleeve, fineOutline);
      pivot.add(sleeve);

      // Smooth tapered athletic arm (bicep -> forearm taper -> wrist)
      const armProfile = isFemale
        ? [[0.024, 0.0], [0.030, 0.16], [0.036, 0.34], [0.038, 0.46]]
        : [[0.032, 0.0], [0.042, 0.16], [0.048, 0.34], [0.050, 0.46]];
      const armGeo = createSmoothLathe(armProfile, 20, 14);
      const limb = new THREE.Mesh(armGeo, skinMat);
      limb.position.y = -0.58;
      limb.castShadow = true;
      addInvertedHullOutline(limb, fineOutline);
      pivot.add(limb);

      // Smooth rounded hand!
      const hand = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.032 : 0.040, 14, 12), skinMat);
      hand.scale.set(0.85, 1.32, 0.68);
      hand.position.y = -0.61;
      addInvertedHullOutline(hand, { ...fineOutline, thickness: 0.0045 });
      pivot.add(hand);

      return pivot;
    };
    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.bodyGroup.add(this.leftArm, this.rightArm);

    // === 4. SMOOTH ATHLETIC LEGS (Sculpted Thighs -> Knee Pads -> Calves -> Court Shoes!) ===
    const hipX = isFemale ? 0.105 : 0.122;
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * hipX, 0.69, 0);

      // Smooth tapered thigh -> knee -> athletic calf -> ankle
      const legProfile = isFemale
        ? [
            [0.033, 0.00], // Ankle
            [0.048, 0.16], // Sculpted calf
            [0.043, 0.30], // Knee
            [0.062, 0.48], // Thigh
            [0.068, 0.62], // Upper thigh
          ]
        : [
            [0.039, 0.00], // Ankle
            [0.058, 0.17], // Athletic calf muscle
            [0.050, 0.31], // Knee
            [0.072, 0.49], // Athletic quad
            [0.078, 0.62], // Upper thigh
          ];
      const legGeo = createSmoothLathe(legProfile, 22, 16);
      const leg = new THREE.Mesh(legGeo, skinMat);
      leg.position.y = -0.62;
      leg.castShadow = true;
      addInvertedHullOutline(leg, fineOutline);
      pivot.add(leg);

      // Sleek rounded volleyball knee pad
      const kneeR = isFemale ? 0.048 : 0.056;
      const kneePad = new THREE.Mesh(
        new THREE.CylinderGeometry(kneeR, kneeR * 0.94, 0.125, 18),
        kneePadMat
      );
      kneePad.position.y = -0.31;
      addInvertedHullOutline(kneePad, { ...fineOutline, thickness: 0.0048 });
      pivot.add(kneePad);

      // High athletic white crew socks
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(isFemale ? 0.043 : 0.050, isFemale ? 0.036 : 0.042, 0.14, 18),
        sockMat
      );
      sock.position.y = -0.55;
      pivot.add(sock);

      // Sleek sculpted rounded court sneaker!
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), shoeMat);
      shoe.scale.set(0.92, 0.72, 1.75);
      shoe.position.set(0, -0.635, 0.042);
      addInvertedHullOutline(shoe, fineOutline);
      pivot.add(shoe);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.022, 0.09), shoeAccentMat);
      stripe.position.set(0, -0.63, 0.03);
      pivot.add(stripe);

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
    let lLegX = stride;
    let rLegX = -stride;
    let bodyTiltX = 0;
    let bodyDropY = 0;
    let headTiltX = 0;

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
    } else if (this.pose === 'warmup_dribble') {
      const beat = Math.sin(time * 5.8);
      bodyDropY = -0.06 + Math.abs(beat) * 0.05;
      bodyTiltX = 0.09;
      rX = -0.82 + beat * 0.42;
      rZ = -0.14;
      lX = -0.35 + Math.sin(time * 2.9) * 0.12;
      lZ = 0.24;
      lLegX = 0.14;
      rLegX = -0.14;
    } else if (this.pose === 'warmup_stretch') {
      const sw = Math.sin(time * 3.1);
      bodyDropY = Math.sin(time * 6.2) * 0.03;
      lX = -2.15 + sw * 0.32;
      rX = -2.15 - sw * 0.32;
      lZ = 0.45;
      rZ = -0.45;
      headTiltX = -0.06;
    } else if (this.pose === 'victory') {
      const hop = Math.abs(Math.sin(time * 5.2));
      bodyDropY = hop * 0.28;
      bodyTiltX = -0.08;
      lX = -2.65 - hop * 0.32;
      rX = -2.65 - hop * 0.32;
      lZ = 0.42 + Math.sin(time * 10.4) * 0.14;
      rZ = -0.42 - Math.sin(time * 10.4) * 0.14;
      lLegX = hop * 0.28;
      rLegX = -hop * 0.22;
      headTiltX = -0.12;
    } else if (this.pose === 'defeat') {
      const thump = Math.max(0, Math.sin(time * 4.2)) * 0.18;
      bodyDropY = -0.46;
      bodyTiltX = 0.44 + thump * 0.25;
      lX = -0.95;
      rX = -1.05 - thump;
      lZ = 0.16;
      rZ = -0.16;
      lLegX = 1.15;
      rLegX = 1.25;
      headTiltX = 0.46;
    }

    const lerp = Math.min(1, dt * 14);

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
      if (this.vrmBones.lLeg) this.vrmBones.lLeg.rotation.x = THREE.MathUtils.lerp(this.vrmBones.lLeg.rotation.x, lLegX, lerp);
      if (this.vrmBones.rLeg) this.vrmBones.rLeg.rotation.x = THREE.MathUtils.lerp(this.vrmBones.rLeg.rotation.x, rLegX, lerp);
      return;
    }

    if (!this.leftArm || !this.rightArm || !this.leftLeg || !this.rightLeg) return;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, lLegX, lerp);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, rLegX, lerp);
    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, bodyTiltX, lerp);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyDropY, lerp);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lX, lerp);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rX, lerp);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lZ, lerp);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rZ, lerp);
    if (this.head) {
      this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, headTiltX, lerp);
    }
  }
}
