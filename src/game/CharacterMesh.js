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
function createSmoothLathe(profile, radialSegs = 28, axialSteps = 20, scaleX = 1.0, scaleZ = 1.0) {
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
 * Smooth Athletic Cel-Shaded Anime Court Character (v3)
 * 1. GUARANTEED VISIBLE 512×512 2D Anime Face Decal on front +Z face (hovering cleanly OUTSIDE head mesh,
 *    with hair crown tilted back & bangs shortened/raised +25% so eyes & eyebrows are NEVER covered!)
 * 2. Pronounced Athletic V-Taper Torso (broad shoulders, cinched waist, feminine curve for Female)
 *    + Sculpted 2-Segment Articulated Arms (Upper Arm + Elbow + Forearm + Hand)
 *    + Sculpted 2-Segment Articulated Legs (Muscular Thigh + Knee + Athletic Calf + Slim Ankle + Sneaker)
 * 3. Authentic Volleyball Ready Stance (Feet shoulder-width, knees bent, torso forward 15°, bent arms at waist!)
 *    + Open-Face Title Showcase poses (ZERO crossed arms blocking face!)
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
   * Instantly redraw and apply the 512×512 2D anime facial expression texture onto the character's face!
   */
  setExpression(faceStyle = 'confident') {
    this.currentExpression = faceStyle;
    this.options.faceStyle = faceStyle;
    if (!this.faceDecalMat) return;
    const isFemale = (this.options.gender || 'male') === 'female';
    const skinHex = this.options.skinHex || (isFemale ? '#fff0ea' : '#eed0bc');
    const eyeColor = this.options.eyeColor || '#b45309';
    if (this.faceDecalMat.map) this.faceDecalMat.map.dispose();
    const nextTex = createAnimeFaceTexture(skinHex, eyeColor, isFemale, faceStyle, true);
    nextTex.needsUpdate = true;
    this.faceDecalMat.map = nextTex;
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

    // Crisp fine anime outlines (50% finer, zero jagged thick blocks!)
    const outlineOpt = { color: 0x161420, thickness: 0.0072, distanceScale: 0.0009 };
    const fineOutline = { color: 0x161420, thickness: 0.0056, distanceScale: 0.0007 };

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

    // === 1. PRONOUNCED ATHLETIC V-TAPER TORSO (倒三角寬肩收腰 / 女生合身柔美腰線!) ===
    const torsoProfile = isFemale
      ? [
          [0.156, 0.00], // Athletic hip hem
          [0.112, 0.16], // Graceful cinched feminine waist!
          [0.146, 0.32], // Fitted ribcage
          [0.184, 0.45], // Sculpted chest contour
          [0.192, 0.54], // Athletic shoulders
          [0.084, 0.60], // Collar neckline
        ]
      : [
          [0.146, 0.00], // Trim athletic hip hem
          [0.132, 0.14], // Tight athletic waist (明顯收腰!)
          [0.178, 0.32], // Expanding lats (倒三角線條!)
          [0.238, 0.50], // Broad athletic chest & shoulders!
          [0.228, 0.58], // Trapezius upper shoulder curve
          [0.098, 0.64], // Collar neckline
        ];
    const torsoGeo = createSmoothLathe(
      torsoProfile,
      30,
      22,
      isFemale ? 1.12 : 1.24,
      isFemale ? 0.68 : 0.66
    );
    torsoGeo.rotateY(Math.PI); // u = 0.50 (Front Chest Number & V-neck) points cleanly +Z!
    this.torso = new THREE.Mesh(torsoGeo, jerseyWrapMat);
    this.torso.position.y = 0.87;
    this.torso.castShadow = true;
    addInvertedHullOutline(this.torso, outlineOpt);
    this.bodyGroup.add(this.torso);

    // Smooth sculpted athletic shorts / pelvis
    const pelvisProfile = isFemale
      ? [[0.142, 0.00], [0.168, 0.11], [0.162, 0.21], [0.148, 0.26]]
      : [[0.146, 0.00], [0.168, 0.11], [0.160, 0.22], [0.146, 0.26]];
    const pelvisGeo = createSmoothLathe(pelvisProfile, 26, 12, isFemale ? 1.16 : 1.14, 0.72);
    const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
    pelvis.position.y = 0.64;
    pelvis.castShadow = true;
    addInvertedHullOutline(pelvis, fineOutline);
    this.bodyGroup.add(pelvis);

    // Sculpted Athletic Neck
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(isFemale ? 0.046 : 0.056, isFemale ? 0.054 : 0.068, 0.14, 18),
      skinMat
    );
    neck.position.y = isFemale ? 1.50 : 1.54;
    this.bodyGroup.add(neck);

    // === 2. HEAD + CRYSTAL-CLEAR 512×512 2D FACE OVERLAY + HIGH-RAISED SHORT BANGS (+25%!) ===
    this.head = new THREE.Group();
    this.head.position.y = isFemale ? 1.67 : 1.71;

    const headR = isFemale ? 0.154 : 0.158;
    const headGeo = new THREE.SphereGeometry(headR, 28, 22);
    headGeo.scale(0.95, 1.04, 0.96);
    headGeo.computeVertexNormals();
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    addInvertedHullOutline(headMesh, fineOutline);
    this.head.add(headMesh);

    // Dedicated Curved Front 2D Anime Face Decal Layer (+Z FRONT!)
    // Hovering cleanly 0.008m OUTSIDE head surface (never z-fights, never swallowed by hair crown!)
    const faceTex = createAnimeFaceTexture(skinHex, eyeColor, isFemale, faceStyle, true);
    this.faceDecalMat = new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const facePatchGeo = new THREE.SphereGeometry(
      headR + 0.0085,
      26,
      20,
      Math.PI * 0.18, // Centered on phi = PI/2 -> exact +Z FRONT!
      Math.PI * 0.64,
      Math.PI * 0.25, // Starts clearly at upper forehead down to chin!
      Math.PI * 0.58
    );
    facePatchGeo.scale(0.95, 1.04, 0.96);
    const facePatch = new THREE.Mesh(facePatchGeo, this.faceDecalMat);
    facePatch.renderOrder = 4; // Always draws crisp above skin & outline!
    this.head.add(facePatch);

    // Sculpted Hair Crown: tilted cleanly BACKWARD & cut to upper 38% cap so forehead/brows/eyes stay 100% OPEN!
    const crownGeo = new THREE.SphereGeometry(headR * 1.06, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    crownGeo.scale(0.99, 1.03, 1.03);
    const crown = new THREE.Mesh(crownGeo, hairMat);
    crown.position.set(0, 0.032, -0.012);
    crown.rotation.x = -0.34; // Tilts hairline UP in front and DOWN in back — 100% open face!
    addInvertedHullOutline(crown, fineOutline);
    this.head.add(crown);

    // Shortened & Raised Parted Bangs (+25% higher — frames hairline cleanly ABOVE eyebrows!)
    [-1, 1].forEach((side) => {
      const strand = new THREE.Mesh(new THREE.ConeGeometry(0.040, 0.088, 10), hairMat);
      strand.position.set(side * 0.082, 0.136, 0.106);
      strand.rotation.z = side * 0.62;
      strand.rotation.x = 0.24;
      addInvertedHullOutline(strand, { ...fineOutline, thickness: 0.0038 });
      this.head.add(strand);
    });
    const centerForelock = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.056, 8), hairMat);
    centerForelock.position.set(0.006, 0.148, 0.114);
    centerForelock.rotation.x = 0.28;
    centerForelock.rotation.z = -0.14;
    this.head.add(centerForelock);

    // Back / Side Hair Styles
    if (activeHairStyle === 'long') {
      const backHairGeo = createSmoothLathe(
        [[0.078, 0], [0.128, 0.16], [0.148, 0.36], [0.118, 0.44]],
        18,
        12,
        1.15,
        0.52
      );
      const backHair = new THREE.Mesh(backHairGeo, hairMat);
      backHair.position.set(0, -0.34, -0.108);
      addInvertedHullOutline(backHair, fineOutline);
      this.head.add(backHair);

      [-1, 1].forEach((side) => {
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.26, 10), hairMat);
        lock.position.set(side * 0.146, -0.06, 0.018);
        lock.rotation.z = side * 0.08;
        lock.rotation.x = Math.PI;
        addInvertedHullOutline(lock, { ...fineOutline, thickness: 0.004 });
        this.head.add(lock);
      });
    } else if (activeHairStyle === 'ponytail') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 12), hairMat);
      nape.scale.set(1.0, 0.85, 0.72);
      nape.position.set(0, 0.0, -0.088);
      this.head.add(nape);

      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.040, 0.012, 10, 16),
        createCelMaterial({ color: 0xfacc15, bands: 2 })
      );
      tie.position.set(0, 0.095, -0.148);
      tie.rotation.x = 0.55;
      this.head.add(tie);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.38, 14), hairMat);
      tail.position.set(0, -0.035, -0.228);
      tail.rotation.x = -0.34;
      addInvertedHullOutline(tail, fineOutline);
      this.head.add(tail);
    } else if (activeHairStyle === 'twintail') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 12), hairMat);
      nape.scale.set(1.0, 0.82, 0.7);
      nape.position.set(0, 0.0, -0.082);
      this.head.add(nape);

      [-1, 1].forEach((side) => {
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.35, 14), hairMat);
        tail.position.set(side * 0.19, -0.045, -0.062);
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
      bobBack.position.set(0, -0.14, -0.056);
      addInvertedHullOutline(bobBack, fineOutline);
      this.head.add(bobBack);
    } else {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), hairMat);
      nape.scale.set(1.02, 0.92, 0.78);
      nape.position.set(0, 0.0, -0.080);
      addInvertedHullOutline(nape, fineOutline);
      this.head.add(nape);

      const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.115, 10), hairMat);
      ahoge.position.set(0.02, 0.215, -0.005);
      ahoge.rotation.z = -0.45;
      addInvertedHullOutline(ahoge, { ...fineOutline, thickness: 0.0038 });
      this.head.add(ahoge);

      [-1, 1].forEach((side) => {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.115, 10), hairMat);
        spike.position.set(side * 0.158, 0.098, -0.022);
        spike.rotation.z = -side * 0.96;
        addInvertedHullOutline(spike, { ...fineOutline, thickness: 0.004 });
        this.head.add(spike);
      });
    }
    this.bodyGroup.add(this.head);

    // === 3. SCULPTED 2-SEGMENT ARTICULATED ARMS (Deltoid + Bicep -> Elbow Pivot -> Muscular Forearm + Hand!) ===
    const shoulderX = isFemale ? 0.228 : 0.285;
    const shoulderY = isFemale ? 1.38 : 1.43;
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderX, shoulderY, 0);

      // Rounded deltoid shoulder cap
      const deltoid = new THREE.Mesh(
        new THREE.SphereGeometry(isFemale ? 0.058 : 0.074, 20, 14),
        jerseySolidMat
      );
      deltoid.scale.set(1.06, 0.96, 1.0);
      addInvertedHullOutline(deltoid, fineOutline);
      shoulder.add(deltoid);

      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(isFemale ? 0.052 : 0.066, isFemale ? 0.044 : 0.056, 0.155, 20),
        jerseySolidMat
      );
      sleeve.position.y = -0.075;
      addInvertedHullOutline(sleeve, fineOutline);
      shoulder.add(sleeve);

      // Sculpted Upper Arm (bicep bulge tapering into elbow!)
      const upperProfile = isFemale
        ? [[0.033, 0.0], [0.039, 0.12], [0.042, 0.22], [0.040, 0.28]]
        : [[0.042, 0.0], [0.054, 0.12], [0.057, 0.21], [0.052, 0.28]];
      const upperMesh = new THREE.Mesh(createSmoothLathe(upperProfile, 22, 12), skinMat);
      upperMesh.position.y = -0.29;
      upperMesh.castShadow = true;
      addInvertedHullOutline(upperMesh, fineOutline);
      shoulder.add(upperMesh);

      // Articulated Elbow Pivot -> Muscular Forearm + Hand!
      const elbow = new THREE.Group();
      elbow.position.y = -0.295;
      shoulder.add(elbow);

      const elbowSphere = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.033 : 0.043, 14, 10), skinMat);
      elbow.add(elbowSphere);

      const forearmProfile = isFemale
        ? [[0.022, 0.0], [0.028, 0.11], [0.036, 0.23], [0.034, 0.29]]
        : [[0.030, 0.0], [0.040, 0.11], [0.051, 0.22], [0.046, 0.29]];
      const forearmMesh = new THREE.Mesh(createSmoothLathe(forearmProfile, 22, 14), skinMat);
      forearmMesh.position.y = -0.29;
      forearmMesh.castShadow = true;
      addInvertedHullOutline(forearmMesh, fineOutline);
      elbow.add(forearmMesh);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.030 : 0.039, 14, 12), skinMat);
      hand.scale.set(0.84, 1.34, 0.65);
      hand.position.y = -0.32;
      addInvertedHullOutline(hand, { ...fineOutline, thickness: 0.004 });
      elbow.add(hand);

      shoulder.userData.elbow = elbow;
      return shoulder;
    };
    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.leftElbow = this.leftArm.userData.elbow;
    this.rightElbow = this.rightArm.userData.elbow;
    this.bodyGroup.add(this.leftArm, this.rightArm);

    // === 4. SCULPTED 2-SEGMENT ARTICULATED LEGS (Muscular Thigh -> Knee Pivot -> Calf -> Slim Ankle -> Sneaker!) ===
    const hipX = isFemale ? 0.115 : 0.132;
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * hipX, 0.69, 0);

      // Sculpted Muscular Thigh (full athletic quad tapering cleanly to knee!)
      const thighProfile = isFemale
        ? [[0.045, 0.0], [0.062, 0.14], [0.072, 0.28], [0.074, 0.34]]
        : [[0.052, 0.0], [0.074, 0.15], [0.086, 0.28], [0.088, 0.34]];
      const thighMesh = new THREE.Mesh(createSmoothLathe(thighProfile, 24, 14), skinMat);
      thighMesh.position.y = -0.34;
      thighMesh.castShadow = true;
      addInvertedHullOutline(thighMesh, fineOutline);
      hip.add(thighMesh);

      // Articulated Knee Pivot -> Knee Pad + Sculpted Calf + Slim Ankle + Sneaker!
      const knee = new THREE.Group();
      knee.position.y = -0.34;
      hip.add(knee);

      const kneeR = isFemale ? 0.049 : 0.057;
      const kneePad = new THREE.Mesh(
        new THREE.CylinderGeometry(kneeR, kneeR * 0.92, 0.125, 20),
        kneePadMat
      );
      kneePad.position.y = -0.015;
      addInvertedHullOutline(kneePad, { ...fineOutline, thickness: 0.0044 });
      knee.add(kneePad);

      // Sculpted Calf (pronounced athletic gastrocnemius bulge tapering to slim ankle!)
      const calfProfile = isFemale
        ? [[0.029, 0.00], [0.036, 0.08], [0.052, 0.21], [0.047, 0.30], [0.044, 0.33]]
        : [[0.034, 0.00], [0.042, 0.08], [0.064, 0.21], [0.056, 0.30], [0.051, 0.33]];
      const calfMesh = new THREE.Mesh(createSmoothLathe(calfProfile, 24, 14), skinMat);
      calfMesh.position.y = -0.33;
      calfMesh.castShadow = true;
      addInvertedHullOutline(calfMesh, fineOutline);
      knee.add(calfMesh);

      // Athletic crew sock
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(isFemale ? 0.041 : 0.048, isFemale ? 0.032 : 0.037, 0.135, 20),
        sockMat
      );
      sock.position.y = -0.24;
      knee.add(sock);

      // Sleek rounded court shoe
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 12), shoeMat);
      shoe.scale.set(0.92, 0.72, 1.78);
      shoe.position.set(0, -0.335, 0.044);
      addInvertedHullOutline(shoe, fineOutline);
      knee.add(shoe);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.022, 0.09), shoeAccentMat);
      stripe.position.set(0, -0.33, 0.032);
      knee.add(stripe);

      hip.userData.knee = knee;
      return hip;
    };
    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.leftKnee = this.leftLeg.userData.knee;
    this.rightKnee = this.rightLeg.userData.knee;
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

    const moveFactor = THREE.MathUtils.clamp(speed / 4.2, 0, 1);
    const stride = isAirborne ? 0.35 : Math.sin(time * 11) * Math.min(0.68, speed * 0.14);
    const breath = Math.sin(time * 2.8) * 0.02;

    // === DEFAULT ATHLETIC VOLLEYBALL READY STANCE (ZERO Stiff Attention / Pants-Seam Hands!) ===
    // Note on Z sign: for hanging arms, Left Arm (-X side) uses NEGATIVE Z to lift OUTWARD;
    // Right Arm (+X side) uses POSITIVE Z to lift OUTWARD!
    let lX = THREE.MathUtils.lerp(-0.22, -stride * 0.65, moveFactor);
    let rX = THREE.MathUtils.lerp(-0.22, stride * 0.65, moveFactor);
    let lZ = THREE.MathUtils.lerp(-0.26, -0.18, moveFactor); // Arms comfortably OUT away from thighs!
    let rZ = THREE.MathUtils.lerp(0.26, 0.18, moveFactor);
    let lElbowX = THREE.MathUtils.lerp(-1.05, -0.85 - Math.max(0, stride) * 0.4, moveFactor); // Bent ready elbows at waist!
    let rElbowX = THREE.MathUtils.lerp(-1.05, -0.85 - Math.max(0, -stride) * 0.4, moveFactor);

    // Shoulder-width stance, knees bent, torso leaned forward ~15° (0.26 rad)!
    let lLegX = THREE.MathUtils.lerp(-0.34, stride, moveFactor);
    let rLegX = THREE.MathUtils.lerp(-0.34, -stride, moveFactor);
    let lLegZ = THREE.MathUtils.lerp(-0.11, -0.04, moveFactor);
    let rLegZ = THREE.MathUtils.lerp(0.11, 0.04, moveFactor);
    let lKneeX = THREE.MathUtils.lerp(0.62, Math.max(0.12, -stride * 0.9 + 0.25), moveFactor);
    let rKneeX = THREE.MathUtils.lerp(0.62, Math.max(0.12, stride * 0.9 + 0.25), moveFactor);
    let bodyTiltX = THREE.MathUtils.lerp(0.26, 0.18, moveFactor); // Athletic ~15° forward lean!
    let bodyDropY = THREE.MathUtils.lerp(-0.08 + breath, -0.03 + Math.abs(stride) * 0.04, moveFactor);
    let headTiltX = -bodyTiltX * 0.82; // Keep head level looking straight at the ball & camera!

    if (this.pose === 'dive') {
      lX = -2.25;
      rX = -2.25;
      lZ = 0.08;
      rZ = -0.08;
      lElbowX = -0.08;
      rElbowX = -0.08;
      lLegX = 0.25;
      rLegX = 0.12;
      lKneeX = 0.35;
      rKneeX = 0.25;
      bodyTiltX = 1.15;
      bodyDropY = -0.48;
      headTiltX = -0.65;
    } else if (this.pose === 'block') {
      lX = -2.92;
      rX = -2.92;
      lZ = -0.06;
      rZ = 0.06;
      lElbowX = -0.06;
      rElbowX = -0.06;
      lLegX = -0.06;
      rLegX = -0.06;
      lKneeX = 0.12;
      rKneeX = 0.12;
      bodyTiltX = 0.04;
      bodyDropY = 0;
      headTiltX = -0.08;
    } else if (this.pose === 'spike') {
      lX = -1.25;
      rX = -2.65;
      lZ = -0.25;
      rZ = 0.28;
      lElbowX = -0.45;
      rElbowX = -0.35;
      lLegX = 0.22;
      rLegX = -0.15;
      lKneeX = 0.65;
      rKneeX = 0.45;
      bodyTiltX = 0.12;
      bodyDropY = 0;
      headTiltX = -0.10;
    } else if (this.pose === 'set') {
      lX = -2.05;
      rX = -2.05;
      lZ = -0.32;
      rZ = 0.32;
      lElbowX = -0.78;
      rElbowX = -0.78;
      bodyTiltX = 0.12;
      bodyDropY = -0.04;
      headTiltX = -0.22;
    } else if (this.pose === 'bump') {
      lX = -0.95;
      rX = -0.95;
      lZ = 0.24;
      rZ = -0.24;
      lElbowX = -0.06;
      rElbowX = -0.06;
      lLegX = -0.42;
      rLegX = -0.42;
      lKneeX = 0.78;
      rKneeX = 0.78;
      bodyTiltX = 0.32;
      bodyDropY = -0.14;
      headTiltX = -0.28;
    } else if (this.pose === 'warmup_dribble') {
      // Title Showcase #1: Rhythmic side-front volleyball patting — face 100% OPEN & visible!
      const beat = Math.sin(time * 5.6);
      bodyDropY = -0.07 + Math.abs(beat) * 0.04;
      bodyTiltX = 0.16;
      rX = -0.58 + beat * 0.34;
      rZ = 0.24; // Outward right — never crosses face!
      rElbowX = -0.78 - beat * 0.22;
      lX = -0.20 + Math.sin(time * 2.8) * 0.08;
      lZ = -0.28; // Outward left at waist!
      lElbowX = -0.98;
      lLegX = -0.26;
      rLegX = -0.22;
      lKneeX = 0.48;
      rKneeX = 0.42;
      headTiltX = -0.14;
    } else if (this.pose === 'warmup_stretch') {
      // Title Showcase #2: Confident Low Athletic Ready Bounce — arms low at waist sides, face 100% UNOBSTRUCTED!
      const sw = Math.sin(time * 3.4);
      bodyDropY = -0.07 + Math.abs(sw) * 0.035;
      bodyTiltX = 0.18;
      lX = -0.28 + sw * 0.12;
      rX = -0.28 - sw * 0.12;
      lZ = -0.32; // Open outward waist guard!
      rZ = 0.32;
      lElbowX = -1.12;
      rElbowX = -1.12;
      lLegX = -0.28;
      rLegX = -0.28;
      lKneeX = 0.54;
      rKneeX = 0.54;
      headTiltX = -0.16;
    } else if (this.pose === 'victory') {
      // MVP Victory Cheer: Both fists thrust outward-upward skyward (V-shape, face 100% visible!)
      const hop = Math.abs(Math.sin(time * 5.2));
      bodyDropY = hop * 0.26;
      bodyTiltX = -0.06;
      lX = -2.65 - hop * 0.25;
      rX = -2.65 - hop * 0.25;
      lZ = -0.45 - Math.sin(time * 10.4) * 0.12; // Outward V-victory!
      rZ = 0.45 + Math.sin(time * 10.4) * 0.12;
      lElbowX = -0.22;
      rElbowX = -0.22;
      lLegX = hop * 0.22;
      rLegX = -hop * 0.18;
      lKneeX = hop * 0.35;
      rKneeX = hop * 0.25;
      headTiltX = -0.10;
    } else if (this.pose === 'defeat') {
      // MVP Defeat: Dramatic Sports-Anime Kneel on court!
      const thump = Math.max(0, Math.sin(time * 4.2)) * 0.16;
      bodyDropY = -0.44;
      bodyTiltX = 0.42 + thump * 0.20;
      lX = -0.82;
      rX = -0.92 - thump;
      lZ = -0.22;
      rZ = 0.22;
      lElbowX = -0.55;
      rElbowX = -0.62;
      lLegX = -0.95;
      rLegX = -0.85;
      lKneeX = 1.95;
      rKneeX = 1.85;
      headTiltX = 0.34;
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
    this.leftLeg.rotation.z = THREE.MathUtils.lerp(this.leftLeg.rotation.z, lLegZ, lerp);
    this.rightLeg.rotation.z = THREE.MathUtils.lerp(this.rightLeg.rotation.z, rLegZ, lerp);
    if (this.leftKnee) this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, lKneeX, lerp);
    if (this.rightKnee) this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, rKneeX, lerp);

    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, bodyTiltX, lerp);
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, bodyDropY, lerp);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lX, lerp);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rX, lerp);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lZ, lerp);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rZ, lerp);
    if (this.leftElbow) this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, lElbowX, lerp);
    if (this.rightElbow) this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, rElbowX, lerp);

    if (this.head) {
      this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, headTiltX, lerp);
    }
  }
}
