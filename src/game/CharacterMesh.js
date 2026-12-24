import * as THREE from 'three';
import { createCelMaterial, createAnimeSkinMaterial, addInvertedHullOutline } from './ToonShader.js';
import {
  TEAM_PALETTES,
  characterModels,
  createAnimeFaceTexture,
  createWrapJerseyTexture,
} from './CharacterModelLibrary.js';

const FLOOR_SURFACE_Y = 0.018;

/**
 * Smooth Spline-Sculpted Lathe Helper (welded 360° smooth normals, optional 3D sculptural deformer!)
 */
function createSmoothLathe(
  profile,
  radialSegs = 28,
  axialSteps = 20,
  scaleX = 1.0,
  scaleZ = 1.0,
  deformFn = null
) {
  const ctrl = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const curve = new THREE.SplineCurve(ctrl);
  const pts = curve.getPoints(axialSteps);
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  if (scaleX !== 1.0 || scaleZ !== 1.0) {
    geo.scale(scaleX, 1.0, scaleZ);
  }
  if (deformFn) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      deformFn(pos, i);
    }
    pos.needsUpdate = true;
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
 * Smooth Athletic Cel-Shaded Anime Court Character (v4)
 * 1. EXACT KINEMATIC GROUND PINNING: Shoe soles ALWAYS sit cleanly ON TOP of the hardwood floor
 *    (y = 0.018), exposing full court sneakers & white crew socks in EVERY pose & heightScale!
 * 2. SEPARATE INDEPENDENT FEMALE HOURGLASS MODEL (`_buildFemaleBody`) vs MALE V-TAPER MODEL (`_buildMaleBody`):
 *    - Female: 20% narrower sloped shoulders (NO boxy shoulder balls!), 3D sculpted bust contour & lumbar S-curve,
 *      cinched waist, rounded sculpted hips & fitted volleyball spandex shorts, slender longer neck/arms/legs,
 *      and delicate cheek-framing anime side locks (鬢角髮絲)!
 * 3. REFINED JAPANESE ANIME FACE PROPORTIONS: Tight 82° front face arc (`phiLength = 0.46*PI`) with closer
 *    almond sharp eyes, thick tapered upper lashes, twin sparkles, and high-raised bangs!
 * 4. LIVE `UseImportedModels` HOT-SWAP: Automatically swaps to imported `.vrm`/`.glb`/`.fbx` when enabled!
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

    // Exact leg kinematic metrics populated during build for 100% floor-pinned shoes!
    this.hipBaseY = 0.78;
    this.thighLen = 0.36;
    this.calfLen = 0.35;
    this.shoeSoleOffset = 0.052;

    this.pose = 'idle';
    this.poseTimer = 0;
    this.tagTimer = 0;

    this.tag = createTagSprite(options.name || '球員', 'rgba(15, 23, 42, 0.85)');
    this.tag.sprite.position.set(0, 2.22, 0);
    this.root.add(this.tag.sprite);

    this.options = { ...options };
    this.rebuildAppearance(options);

    characterModels.onReady(() => {
      if (characterModels.hasExternalModel(this.options.gender || 'male')) {
        this.rebuildAppearance(this.options);
      }
    });
    characterModels.onChange(() => {
      this.rebuildAppearance(this.options);
    });
  }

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

    // One-click UseImportedModels support: swaps directly to loaded .vrm / .glb / .fbx with team colors!
    if (characterModels.hasExternalModel(gender)) {
      const built = characterModels.cloneForCourt(gender, {
        team,
        isLibero,
        number,
        customPalette,
      });
      if (built) {
        this.vrmRoot = built.root;
        this.vrmBones = built.bones;
        this.vrmRoot.position.y = FLOOR_SURFACE_Y;
        this.bodyGroup.add(this.vrmRoot);
        return;
      }
    }

    const isFemale = gender === 'female';
    const skinHex = customSkinHex || (isFemale ? '#fff0ea' : '#eed0bc');
    const skinColor = new THREE.Color(skinHex).getHex();
    const activeHairStyle = hairStyle || (isFemale ? 'long' : 'spiky');

    const outlineOpt = { color: 0x161420, thickness: 0.0068, distanceScale: 0.0008 };
    const fineOutline = { color: 0x161420, thickness: 0.0052, distanceScale: 0.0006 };

    const mats = {
      skinMat: createAnimeSkinMaterial({
        color: skinColor,
        shadowTint: isFemale ? 0xcfa0aa : 0xab7a74,
        sssColor: isFemale ? 0xfa96ae : 0xee7b5c,
        sssStrength: 0.32,
        satinMode: isFemale ? 1.0 : 0.0,
        rimStrength: 0.34,
      }),
      hairMat: createCelMaterial({
        color: new THREE.Color(hairColor).getHex(),
        bands: 3,
        shadowTint: 0x1e223d,
        highlightBoost: 1.15,
        rimStrength: 0.48,
        specStrength: 0.25,
        specThreshold: 0.86,
      }),
      jerseyWrapMat: createCelMaterial({
        map: createWrapJerseyTexture(team, number, isLibero, customPalette),
        bands: 3,
        shadowTint: 0x2c3259,
        highlightBoost: 1.10,
        rimStrength: 0.38,
      }),
      jerseySolidMat: createCelMaterial({
        color: new THREE.Color(isLibero && pal.liberoMain ? pal.liberoMain : pal.main).getHex(),
        bands: 3,
        shadowTint: 0x2c3259,
        rimStrength: 0.38,
      }),
      shortsMat: createCelMaterial({
        color: pal.shorts,
        bands: 2,
        shadowTint: 0x141b30,
        rimStrength: 0.28,
      }),
      kneePadMat: createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.22 }),
      sockMat: createCelMaterial({ color: 0xf8fafc, bands: 2, shadowTint: 0x64748b, rimStrength: 0.22 }),
      shoeMat: createCelMaterial({ color: 0xffffff, bands: 2, shadowTint: 0x47557a, rimStrength: 0.26 }),
      shoeSoleMat: createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.15 }),
      shoeAccentMat: createCelMaterial({
        color: new THREE.Color(pal.main).getHex(),
        bands: 2,
        rimStrength: 0.24,
      }),
      outlineOpt,
      fineOutline,
    };

    if (isFemale) {
      this._buildFemaleBody(mats, { skinHex, eyeColor, faceStyle, activeHairStyle });
    } else {
      this._buildMaleBody(mats, { skinHex, eyeColor, faceStyle, activeHairStyle });
    }
  }

  /**
   * INDEPENDENT FEMALE ATHLETIC HOURGLASS MODEL (20% narrower sloped shoulders, 3D bust + S-curve waist,
   * sculpted rounded hips & fitted volleyball spandex shorts, elongated slender legs, long slim neck & side locks!)
   */
  _buildFemaleBody(mats, faceCfg) {
    const {
      skinMat, jerseyWrapMat, jerseySolidMat, shortsMat,
      kneePadMat, sockMat, shoeMat, shoeSoleMat, shoeAccentMat,
      outlineOpt, fineOutline,
    } = mats;

    // Exact leg metrics so sneakers sit 100% cleanly ON TOP of the hardwood floor!
    this.thighLen = 0.385;
    this.calfLen = 0.385;
    this.shoeSoleOffset = 0.052;
    this.hipBaseY = this.thighLen + this.calfLen + this.shoeSoleOffset; // 0.822m -> shoe sole = 0.00 + FLOOR_SURFACE_Y!

    // 1. Fitted Hourglass S-Curve Female Torso (20% narrower sloped shoulders + 3D bust + cinched waist!)
    const torsoProfile = [
      [0.148, 0.00], // Hip hem
      [0.104, 0.15], // Clearly cinched feminine athletic waist!
      [0.126, 0.29], // Slender under-bust ribcage
      [0.162, 0.41], // Soft athletic bust line
      [0.158, 0.50], // Sloped natural feminine shoulders (20% narrower than male!)
      [0.112, 0.55], // Graceful collarbone slope
      [0.068, 0.58], // Slender collar neckline
    ];
    // 3D Sculptural S-Curve Deformer: soft front bust volume + lumbar lower-back inward curve!
    // Note: BEFORE rotateY(Math.PI), front (+Z after rotation) is at local -Z!
    const femaleTorsoGeo = createSmoothLathe(torsoProfile, 32, 24, 1.06, 0.72, (pos, i) => {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Local -Z becomes Front (+Z) after rotateY(Math.PI)!
      const isFront = z < 0;
      // Soft 3D athletic bust projection at y ∈ [0.32, 0.49]
      const bustEnv = Math.exp(-Math.pow((y - 0.40) / 0.072, 2));
      const chestCenter = Math.exp(-Math.pow((Math.abs(x) - 0.052) / 0.075, 2));
      let dz = 0;
      if (isFront) {
        dz -= bustEnv * (0.024 + 0.014 * chestCenter);
      } else {
        // Graceful S-curve inward lumbar curve at small of back (y ≈ 0.16)!
        const lumbarEnv = Math.exp(-Math.pow((y - 0.16) / 0.085, 2));
        dz -= lumbarEnv * 0.022;
      }
      pos.setZ(i, z + dz);
    });
    femaleTorsoGeo.rotateY(Math.PI);
    this.torso = new THREE.Mesh(femaleTorsoGeo, jerseyWrapMat);
    this.torso.position.y = this.hipBaseY + 0.17; // 0.992m
    this.torso.castShadow = true;
    addInvertedHullOutline(this.torso, outlineOpt);
    this.bodyGroup.add(this.torso);

    // 2. Sculpted Rounded Athletic Hips & Fitted Volleyball Spandex Shorts
    const pelvisProfile = [
      [0.128, 0.00], // Snug upper thigh hem
      [0.168, 0.09], // Rounded sculpted athletic hips!
      [0.162, 0.18], // Smooth hip curve
      [0.132, 0.25], // Joins cinched waist hem cleanly!
    ];
    const pelvisGeo = createSmoothLathe(pelvisProfile, 30, 14, 1.18, 0.86, (pos, i) => {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Soft rounded athletic glute curve on back (-Z)!
      if (z < 0) {
        const gluteEnv = Math.exp(-Math.pow((y - 0.10) / 0.068, 2));
        pos.setZ(i, z - gluteEnv * 0.026);
      }
    });
    const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
    pelvis.position.y = this.hipBaseY - 0.04;
    pelvis.castShadow = true;
    addInvertedHullOutline(pelvis, fineOutline);
    this.bodyGroup.add(pelvis);

    // 3. Longer Slender Feminine Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.047, 0.16, 20), skinMat);
    neck.position.y = this.hipBaseY + 0.78;
    this.bodyGroup.add(neck);

    // 4. Refined Anime Head + Delicate Face-Framing Side Locks!
    this._buildAnimeHead(mats, faceCfg, true, this.hipBaseY + 0.97);

    // 5. Slender Graceful Female Arms (NO bulky shoulder armor spheres — smooth sloped cap!)
    const shoulderX = 0.194; // 20%+ narrower than male 0.278!
    const shoulderY = this.hipBaseY + 0.67;
    const makeFemaleArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderX, shoulderY, 0);

      // Sleek fitted sloped short sleeve (no big boxy sphere!)
      const sleeveProfile = [
        [0.036, 0.00],
        [0.041, 0.07],
        [0.044, 0.13],
        [0.028, 0.165],
      ];
      const sleeve = new THREE.Mesh(createSmoothLathe(sleeveProfile, 22, 10), jerseySolidMat);
      sleeve.position.y = -0.125;
      addInvertedHullOutline(sleeve, fineOutline);
      shoulder.add(sleeve);

      // Slender graceful upper arm
      const upperProfile = [[0.027, 0.0], [0.032, 0.12], [0.035, 0.22], [0.033, 0.27]];
      const upperMesh = new THREE.Mesh(createSmoothLathe(upperProfile, 22, 12), skinMat);
      upperMesh.position.y = -0.28;
      upperMesh.castShadow = true;
      addInvertedHullOutline(upperMesh, fineOutline);
      shoulder.add(upperMesh);

      const elbow = new THREE.Group();
      elbow.position.y = -0.285;
      shoulder.add(elbow);

      const elbowSphere = new THREE.Mesh(new THREE.SphereGeometry(0.027, 14, 10), skinMat);
      elbow.add(elbowSphere);

      // Slender tapered forearm & fine wrist
      const forearmProfile = [[0.019, 0.0], [0.024, 0.11], [0.030, 0.22], [0.028, 0.28]];
      const forearmMesh = new THREE.Mesh(createSmoothLathe(forearmProfile, 22, 14), skinMat);
      forearmMesh.position.y = -0.28;
      forearmMesh.castShadow = true;
      addInvertedHullOutline(forearmMesh, fineOutline);
      elbow.add(forearmMesh);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), skinMat);
      hand.scale.set(0.82, 1.38, 0.62);
      hand.position.y = -0.31;
      addInvertedHullOutline(hand, { ...fineOutline, thickness: 0.0036 });
      elbow.add(hand);

      shoulder.userData.elbow = elbow;
      return shoulder;
    };
    this.leftArm = makeFemaleArm(-1);
    this.rightArm = makeFemaleArm(1);
    this.leftElbow = this.leftArm.userData.elbow;
    this.rightElbow = this.rightArm.userData.elbow;
    this.bodyGroup.add(this.leftArm, this.rightArm);

    // 6. Slender Elongated Female Legs (Softly full thighs -> sleek calves -> fine ankles -> white socks & sneakers!)
    const hipX = 0.114;
    const makeFemaleLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * hipX, this.hipBaseY, 0);

      // Fitted spandex short leg cuff on upper thigh!
      const shortCuff = new THREE.Mesh(
        createSmoothLathe([[0.068, 0], [0.075, 0.07], [0.077, 0.12]], 22, 8),
        shortsMat
      );
      shortCuff.position.y = -0.105;
      hip.add(shortCuff);

      const thighProfile = [[0.042, 0.0], [0.059, 0.15], [0.071, 0.30], [0.074, this.thighLen]];
      const thighMesh = new THREE.Mesh(createSmoothLathe(thighProfile, 24, 14), skinMat);
      thighMesh.position.y = -this.thighLen;
      thighMesh.castShadow = true;
      addInvertedHullOutline(thighMesh, fineOutline);
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.position.y = -this.thighLen;
      hip.add(knee);

      const kneePad = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.041, 0.12, 20), kneePadMat);
      kneePad.position.y = -0.015;
      addInvertedHullOutline(kneePad, { ...fineOutline, thickness: 0.004 });
      knee.add(kneePad);

      // Sleek elongated calf tapering cleanly to fine ankle
      const calfProfile = [[0.026, 0.00], [0.032, 0.10], [0.047, 0.24], [0.043, 0.34], [0.041, this.calfLen]];
      const calfMesh = new THREE.Mesh(createSmoothLathe(calfProfile, 24, 14), skinMat);
      calfMesh.position.y = -this.calfLen;
      calfMesh.castShadow = true;
      addInvertedHullOutline(calfMesh, fineOutline);
      knee.add(calfMesh);

      // Crisp white athletic crew socks (clearly visible above sneakers!)
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.028, 0.15, 20), sockMat);
      sock.position.y = -this.calfLen + 0.095;
      addInvertedHullOutline(sock, { ...fineOutline, thickness: 0.0036 });
      knee.add(sock);

      // Sleek athletic volleyball court sneaker with dark rubber outsole!
      const shoeY = -this.calfLen - 0.006;
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 12), shoeMat);
      shoe.scale.set(0.90, 0.72, 1.82);
      shoe.position.set(0, shoeY, 0.044);
      addInvertedHullOutline(shoe, fineOutline);
      knee.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.018, 0.195), shoeSoleMat);
      sole.position.set(0, -this.calfLen - this.shoeSoleOffset + 0.009, 0.044);
      knee.add(sole);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.020, 0.088), shoeAccentMat);
      stripe.position.set(0, shoeY + 0.004, 0.032);
      knee.add(stripe);

      hip.userData.knee = knee;
      return hip;
    };
    this.leftLeg = makeFemaleLeg(-1);
    this.rightLeg = makeFemaleLeg(1);
    this.leftKnee = this.leftLeg.userData.knee;
    this.rightKnee = this.rightLeg.userData.knee;
    this.bodyGroup.add(this.leftLeg, this.rightLeg);
  }

  /**
   * INDEPENDENT MALE ATHLETIC V-TAPER MODEL (Broad shoulders, muscular chest, trim waist,
   * athletic deltoid shoulders, muscular forearms & calves, ground-pinned court shoes!)
   */
  _buildMaleBody(mats, faceCfg) {
    const {
      skinMat, jerseyWrapMat, jerseySolidMat, shortsMat,
      kneePadMat, sockMat, shoeMat, shoeSoleMat, shoeAccentMat,
      outlineOpt, fineOutline,
    } = mats;

    this.thighLen = 0.375;
    this.calfLen = 0.375;
    this.shoeSoleOffset = 0.054;
    this.hipBaseY = this.thighLen + this.calfLen + this.shoeSoleOffset; // 0.804m

    // 1. Pronounced Male V-Taper Athletic Torso
    const torsoProfile = [
      [0.146, 0.00],
      [0.132, 0.14], // Tight core waist
      [0.180, 0.33], // Expanding lats
      [0.240, 0.51], // Broad athletic shoulders & chest!
      [0.226, 0.59], // Trapezius curve
      [0.098, 0.65], // Collar neckline
    ];
    const torsoGeo = createSmoothLathe(torsoProfile, 30, 22, 1.24, 0.66);
    torsoGeo.rotateY(Math.PI);
    this.torso = new THREE.Mesh(torsoGeo, jerseyWrapMat);
    this.torso.position.y = this.hipBaseY + 0.16;
    this.torso.castShadow = true;
    addInvertedHullOutline(this.torso, outlineOpt);
    this.bodyGroup.add(this.torso);

    // 2. Athletic Volleyball Shorts
    const pelvisProfile = [[0.146, 0.00], [0.168, 0.11], [0.160, 0.22], [0.146, 0.26]];
    const pelvis = new THREE.Mesh(createSmoothLathe(pelvisProfile, 26, 12, 1.14, 0.72), shortsMat);
    pelvis.position.y = this.hipBaseY - 0.05;
    pelvis.castShadow = true;
    addInvertedHullOutline(pelvis, fineOutline);
    this.bodyGroup.add(pelvis);

    // 3. Athletic Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.066, 0.14, 18), skinMat);
    neck.position.y = this.hipBaseY + 0.83;
    this.bodyGroup.add(neck);

    // 4. Refined Anime Head
    this._buildAnimeHead(mats, faceCfg, false, this.hipBaseY + 1.00);

    // 5. Athletic Male 2-Segment Arms
    const shoulderX = 0.280;
    const shoulderY = this.hipBaseY + 0.71;
    const makeMaleArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderX, shoulderY, 0);

      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 14), jerseySolidMat);
      deltoid.scale.set(1.06, 0.96, 1.0);
      addInvertedHullOutline(deltoid, fineOutline);
      shoulder.add(deltoid);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.054, 0.155, 20), jerseySolidMat);
      sleeve.position.y = -0.075;
      addInvertedHullOutline(sleeve, fineOutline);
      shoulder.add(sleeve);

      const upperProfile = [[0.042, 0.0], [0.054, 0.12], [0.057, 0.21], [0.052, 0.28]];
      const upperMesh = new THREE.Mesh(createSmoothLathe(upperProfile, 22, 12), skinMat);
      upperMesh.position.y = -0.29;
      upperMesh.castShadow = true;
      addInvertedHullOutline(upperMesh, fineOutline);
      shoulder.add(upperMesh);

      const elbow = new THREE.Group();
      elbow.position.y = -0.295;
      shoulder.add(elbow);

      const elbowSphere = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), skinMat);
      elbow.add(elbowSphere);

      const forearmProfile = [[0.030, 0.0], [0.040, 0.11], [0.051, 0.22], [0.046, 0.29]];
      const forearmMesh = new THREE.Mesh(createSmoothLathe(forearmProfile, 22, 14), skinMat);
      forearmMesh.position.y = -0.29;
      forearmMesh.castShadow = true;
      addInvertedHullOutline(forearmMesh, fineOutline);
      elbow.add(forearmMesh);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 12), skinMat);
      hand.scale.set(0.84, 1.34, 0.65);
      hand.position.y = -0.32;
      addInvertedHullOutline(hand, { ...fineOutline, thickness: 0.004 });
      elbow.add(hand);

      shoulder.userData.elbow = elbow;
      return shoulder;
    };
    this.leftArm = makeMaleArm(-1);
    this.rightArm = makeMaleArm(1);
    this.leftElbow = this.leftArm.userData.elbow;
    this.rightElbow = this.rightArm.userData.elbow;
    this.bodyGroup.add(this.leftArm, this.rightArm);

    // 6. Athletic Male 2-Segment Legs (Muscular Quad -> Knee Pad -> Calf -> White Sock -> Ground-Pinned Sneaker!)
    const hipX = 0.132;
    const makeMaleLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * hipX, this.hipBaseY, 0);

      const thighProfile = [[0.052, 0.0], [0.074, 0.16], [0.086, 0.30], [0.088, this.thighLen]];
      const thighMesh = new THREE.Mesh(createSmoothLathe(thighProfile, 24, 14), skinMat);
      thighMesh.position.y = -this.thighLen;
      thighMesh.castShadow = true;
      addInvertedHullOutline(thighMesh, fineOutline);
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.position.y = -this.thighLen;
      hip.add(knee);

      const kneePad = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.13, 20), kneePadMat);
      kneePad.position.y = -0.015;
      addInvertedHullOutline(kneePad, { ...fineOutline, thickness: 0.0042 });
      knee.add(kneePad);

      const calfProfile = [[0.033, 0.00], [0.042, 0.09], [0.064, 0.23], [0.056, 0.33], [0.051, this.calfLen]];
      const calfMesh = new THREE.Mesh(createSmoothLathe(calfProfile, 24, 14), skinMat);
      calfMesh.position.y = -this.calfLen;
      calfMesh.castShadow = true;
      addInvertedHullOutline(calfMesh, fineOutline);
      knee.add(calfMesh);

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.036, 0.155, 20), sockMat);
      sock.position.y = -this.calfLen + 0.095;
      addInvertedHullOutline(sock, { ...fineOutline, thickness: 0.0038 });
      knee.add(sock);

      const shoeY = -this.calfLen - 0.006;
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 12), shoeMat);
      shoe.scale.set(0.92, 0.72, 1.82);
      shoe.position.set(0, shoeY, 0.046);
      addInvertedHullOutline(shoe, fineOutline);
      knee.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.110, 0.018, 0.215), shoeSoleMat);
      sole.position.set(0, -this.calfLen - this.shoeSoleOffset + 0.009, 0.046);
      knee.add(sole);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.022, 0.092), shoeAccentMat);
      stripe.position.set(0, shoeY + 0.004, 0.034);
      knee.add(stripe);

      hip.userData.knee = knee;
      return hip;
    };
    this.leftLeg = makeMaleLeg(-1);
    this.rightLeg = makeMaleLeg(1);
    this.leftKnee = this.leftLeg.userData.knee;
    this.rightKnee = this.rightLeg.userData.knee;
    this.bodyGroup.add(this.leftLeg, this.rightLeg);
  }

  /**
   * Shared Refined Japanese Anime Head (Tight 82° Front Face Patch + High Parted Bangs + Female Side Locks!)
   */
  _buildAnimeHead(mats, { skinHex, eyeColor, faceStyle, activeHairStyle }, isFemale, headY) {
    const { skinMat, hairMat, fineOutline } = mats;
    this.head = new THREE.Group();
    this.head.position.y = headY;

    const headR = isFemale ? 0.148 : 0.155;
    const headGeo = new THREE.SphereGeometry(headR, 28, 22);
    headGeo.scale(0.94, 1.05, 0.96);
    headGeo.computeVertexNormals();
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    addInvertedHullOutline(headMesh, fineOutline);
    this.head.add(headMesh);

    // Refined Narrow Front Face Decal (82° arc -> closer, natural Japanese anime eye spacing!)
    const faceTex = createAnimeFaceTexture(skinHex, eyeColor, isFemale, faceStyle, true);
    this.faceDecalMat = new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const facePatchGeo = new THREE.SphereGeometry(
      headR + 0.008,
      26,
      20,
      Math.PI * 0.27, // Tight 82° front arc centered squarely on +Z!
      Math.PI * 0.46,
      Math.PI * 0.26,
      Math.PI * 0.54
    );
    facePatchGeo.scale(0.94, 1.05, 0.96);
    const facePatch = new THREE.Mesh(facePatchGeo, this.faceDecalMat);
    facePatch.renderOrder = 4;
    this.head.add(facePatch);

    // Hair Crown tilted backward so forehead, eyebrows & sharp eyes stay 100% unobstructed!
    const crownGeo = new THREE.SphereGeometry(headR * 1.06, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    crownGeo.scale(0.99, 1.03, 1.03);
    const crown = new THREE.Mesh(crownGeo, hairMat);
    crown.position.set(0, 0.032, -0.012);
    crown.rotation.x = -0.35;
    addInvertedHullOutline(crown, fineOutline);
    this.head.add(crown);

    // High-raised parted bangs framing hairline cleanly ABOVE eyebrows
    [-1, 1].forEach((side) => {
      const strand = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.084, 10), hairMat);
      strand.position.set(side * 0.078, 0.132, 0.102);
      strand.rotation.z = side * 0.62;
      strand.rotation.x = 0.24;
      addInvertedHullOutline(strand, { ...fineOutline, thickness: 0.0036 });
      this.head.add(strand);
    });
    const centerForelock = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.052, 8), hairMat);
    centerForelock.position.set(0.006, 0.144, 0.110);
    centerForelock.rotation.x = 0.28;
    centerForelock.rotation.z = -0.14;
    this.head.add(centerForelock);

    // Delicate Cheek-Framing Anime Side Locks (鬢角髮絲) for Female characters to sculpt a cute face!
    if (isFemale) {
      [-1, 1].forEach((side) => {
        const cheekLock = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.21, 10), hairMat);
        cheekLock.position.set(side * 0.128, -0.025, 0.058);
        cheekLock.rotation.x = Math.PI - 0.14;
        cheekLock.rotation.z = -side * 0.14;
        addInvertedHullOutline(cheekLock, { ...fineOutline, thickness: 0.0034 });
        this.head.add(cheekLock);
      });
    }

    // Back / Side Hair Styles
    if (activeHairStyle === 'long') {
      const backHairGeo = createSmoothLathe(
        [[0.078, 0], [0.128, 0.16], [0.148, 0.36], [0.118, 0.44]],
        18,
        12,
        1.14,
        0.52
      );
      const backHair = new THREE.Mesh(backHairGeo, hairMat);
      backHair.position.set(0, -0.34, -0.105);
      addInvertedHullOutline(backHair, fineOutline);
      this.head.add(backHair);
    } else if (activeHairStyle === 'ponytail') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), hairMat);
      nape.scale.set(1.0, 0.85, 0.72);
      nape.position.set(0, 0.0, -0.086);
      this.head.add(nape);

      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.038, 0.011, 10, 16),
        createCelMaterial({ color: 0xfacc15, bands: 2 })
      );
      tie.position.set(0, 0.092, -0.144);
      tie.rotation.x = 0.55;
      this.head.add(tie);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.38, 14), hairMat);
      tail.position.set(0, -0.035, -0.222);
      tail.rotation.x = -0.34;
      addInvertedHullOutline(tail, fineOutline);
      this.head.add(tail);
    } else if (activeHairStyle === 'twintail') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), hairMat);
      nape.scale.set(1.0, 0.82, 0.7);
      nape.position.set(0, 0.0, -0.080);
      this.head.add(nape);

      [-1, 1].forEach((side) => {
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.35, 14), hairMat);
        tail.position.set(side * 0.185, -0.045, -0.060);
        tail.rotation.z = side * 0.32;
        tail.rotation.x = -0.16;
        addInvertedHullOutline(tail, fineOutline);
        this.head.add(tail);
      });
    } else if (activeHairStyle === 'bob') {
      const bobGeo = createSmoothLathe([[0.122, 0], [0.152, 0.12], [0.144, 0.24]], 20, 10, 1.04, 0.78);
      const bobBack = new THREE.Mesh(bobGeo, hairMat);
      bobBack.position.set(0, -0.14, -0.054);
      addInvertedHullOutline(bobBack, fineOutline);
      this.head.add(bobBack);
    } else {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), hairMat);
      nape.scale.set(1.02, 0.92, 0.78);
      nape.position.set(0, 0.0, -0.078);
      addInvertedHullOutline(nape, fineOutline);
      this.head.add(nape);

      const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.11, 10), hairMat);
      ahoge.position.set(0.02, 0.21, -0.005);
      ahoge.rotation.z = -0.45;
      addInvertedHullOutline(ahoge, { ...fineOutline, thickness: 0.0036 });
      this.head.add(ahoge);

      [-1, 1].forEach((side) => {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.11, 10), hairMat);
        spike.position.set(side * 0.152, 0.095, -0.020);
        spike.rotation.z = -side * 0.96;
        addInvertedHullOutline(spike, { ...fineOutline, thickness: 0.0038 });
        this.head.add(spike);
      });
    }

    this.bodyGroup.add(this.head);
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
    const stride = isAirborne ? 0.35 : Math.sin(time * 11) * Math.min(0.65, speed * 0.14);
    const breath = Math.sin(time * 2.8) * 0.015;

    // === ATHLETIC VOLLEYBALL READY STANCE (Bent Knees + 15° Forward Lean + Waist Ready Hands) ===
    let lX = THREE.MathUtils.lerp(-0.22, -stride * 0.65, moveFactor);
    let rX = THREE.MathUtils.lerp(-0.22, stride * 0.65, moveFactor);
    let lZ = THREE.MathUtils.lerp(-0.26, -0.18, moveFactor);
    let rZ = THREE.MathUtils.lerp(0.26, 0.18, moveFactor);
    let lElbowX = THREE.MathUtils.lerp(-1.05, -0.85 - Math.max(0, stride) * 0.4, moveFactor);
    let rElbowX = THREE.MathUtils.lerp(-1.05, -0.85 - Math.max(0, -stride) * 0.4, moveFactor);

    let lLegX = THREE.MathUtils.lerp(-0.32, stride, moveFactor);
    let rLegX = THREE.MathUtils.lerp(-0.32, -stride, moveFactor);
    let lLegZ = THREE.MathUtils.lerp(-0.10, -0.04, moveFactor);
    let rLegZ = THREE.MathUtils.lerp(0.10, 0.04, moveFactor);
    let lKneeX = THREE.MathUtils.lerp(0.58, Math.max(0.12, -stride * 0.85 + 0.22), moveFactor);
    let rKneeX = THREE.MathUtils.lerp(0.58, Math.max(0.12, stride * 0.85 + 0.22), moveFactor);
    let bodyTiltX = THREE.MathUtils.lerp(0.24, 0.16, moveFactor);
    let headTiltX = -bodyTiltX * 0.84;
    let extraJumpY = breath > 0 ? breath * 0.5 : 0;
    let pinShoesToFloor = !isAirborne;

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
      bodyTiltX = 1.12;
      headTiltX = -0.65;
      pinShoesToFloor = false;
      extraJumpY = -0.34;
    } else if (this.pose === 'block') {
      lX = -2.92;
      rX = -2.92;
      lZ = -0.06;
      rZ = 0.06;
      lElbowX = -0.06;
      rElbowX = -0.06;
      lLegX = -0.05;
      rLegX = -0.05;
      lKneeX = 0.10;
      rKneeX = 0.10;
      bodyTiltX = 0.04;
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
      headTiltX = -0.10;
    } else if (this.pose === 'set') {
      lX = -2.05;
      rX = -2.05;
      lZ = -0.32;
      rZ = 0.32;
      lElbowX = -0.78;
      rElbowX = -0.78;
      bodyTiltX = 0.12;
      headTiltX = -0.22;
    } else if (this.pose === 'bump') {
      lX = -0.95;
      rX = -0.95;
      lZ = 0.24;
      rZ = -0.24;
      lElbowX = -0.06;
      rElbowX = -0.06;
      lLegX = -0.44;
      rLegX = -0.44;
      lKneeX = 0.80;
      rKneeX = 0.80;
      bodyTiltX = 0.30;
      headTiltX = -0.28;
    } else if (this.pose === 'warmup_dribble') {
      const beat = Math.sin(time * 5.6);
      bodyTiltX = 0.14;
      rX = -0.58 + beat * 0.32;
      rZ = 0.24;
      rElbowX = -0.78 - beat * 0.20;
      lX = -0.20 + Math.sin(time * 2.8) * 0.08;
      lZ = -0.28;
      lElbowX = -0.98;
      lLegX = -0.24;
      rLegX = -0.20;
      lKneeX = 0.44;
      rKneeX = 0.38;
      headTiltX = -0.12;
    } else if (this.pose === 'warmup_stretch') {
      const sw = Math.sin(time * 3.4);
      bodyTiltX = 0.16;
      lX = -0.26 + sw * 0.10;
      rX = -0.26 - sw * 0.10;
      lZ = -0.30;
      rZ = 0.30;
      lElbowX = -1.08;
      rElbowX = -1.08;
      lLegX = -0.26;
      rLegX = -0.26;
      lKneeX = 0.48;
      rKneeX = 0.48;
      headTiltX = -0.14;
    } else if (this.pose === 'victory') {
      const hop = Math.abs(Math.sin(time * 5.2));
      bodyTiltX = -0.05;
      lX = -2.65 - hop * 0.25;
      rX = -2.65 - hop * 0.25;
      lZ = -0.45 - Math.sin(time * 10.4) * 0.12;
      rZ = 0.45 + Math.sin(time * 10.4) * 0.12;
      lElbowX = -0.22;
      rElbowX = -0.22;
      lLegX = hop * 0.18;
      rLegX = -hop * 0.16;
      lKneeX = hop * 0.32;
      rKneeX = hop * 0.22;
      headTiltX = -0.10;
      extraJumpY = hop * 0.26;
    } else if (this.pose === 'defeat') {
      const thump = Math.max(0, Math.sin(time * 4.2)) * 0.16;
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
      pinShoesToFloor = false;
      extraJumpY = -0.38;
    }

    // === EXACT KINEMATIC SHOE-TO-FLOOR SOLVER (Shoes NEVER sink into hardwood floor!) ===
    const scale = this.root.scale.y || 1.0;
    const minFloorLocal = FLOOR_SURFACE_Y / scale;
    let targetBodyY = minFloorLocal + extraJumpY;
    if (pinShoesToFloor) {
      // Compute the exact vertical drop from hipBaseY to the lowest shoe sole (accounting for bodyTiltX + bent knees!)
      const effLLeg = bodyTiltX + lLegX;
      const effRLeg = bodyTiltX + rLegX;
      const reachL =
        this.thighLen * Math.cos(effLLeg) +
        this.calfLen * Math.cos(effLLeg + lKneeX) +
        this.shoeSoleOffset;
      const reachR =
        this.thighLen * Math.cos(effRLeg) +
        this.calfLen * Math.cos(effRLeg + rKneeX) +
        this.shoeSoleOffset;
      const maxReach = Math.max(reachL, reachR);
      // Account for hip pivot's vertical shift under bodyGroup X-rotation around origin (0,0,0)!
      const hipRotatedY = this.hipBaseY * Math.cos(bodyTiltX);
      targetBodyY = minFloorLocal + (maxReach - hipRotatedY) + extraJumpY;
    }

    const lerp = Math.min(1, dt * 14);

    if (this.vrmRoot && this.vrmBones) {
      // Relax VRoid T-pose arms down (~1.15 rad Z) cleanly into Volleyball Ready Stance & Actions!
      const b = this.vrmBones;
      this.vrmRoot.position.y = THREE.MathUtils.lerp(
        this.vrmRoot.position.y,
        Math.max(minFloorLocal, FLOOR_SURFACE_Y + extraJumpY),
        lerp
      );
      if (b.spine) b.spine.rotation.x = THREE.MathUtils.lerp(b.spine.rotation.x, bodyTiltX * 0.75, lerp);
      if (b.head) b.head.rotation.x = THREE.MathUtils.lerp(b.head.rotation.x, headTiltX * 0.75, lerp);
      if (b.lArm) {
        b.lArm.rotation.x = THREE.MathUtils.lerp(b.lArm.rotation.x, lX * 0.65, lerp);
        b.lArm.rotation.z = THREE.MathUtils.lerp(b.lArm.rotation.z, 1.12 - lZ * 0.65, lerp);
      }
      if (b.lForearm) {
        b.lForearm.rotation.x = THREE.MathUtils.lerp(b.lForearm.rotation.x, lElbowX * 0.65, lerp);
      }
      if (b.rArm) {
        b.rArm.rotation.x = THREE.MathUtils.lerp(b.rArm.rotation.x, rX * 0.65, lerp);
        b.rArm.rotation.z = THREE.MathUtils.lerp(b.rArm.rotation.z, -1.12 - rZ * 0.65, lerp);
      }
      if (b.rForearm) {
        b.rForearm.rotation.x = THREE.MathUtils.lerp(b.rForearm.rotation.x, rElbowX * 0.65, lerp);
      }
      if (b.lLeg) b.lLeg.rotation.x = THREE.MathUtils.lerp(b.lLeg.rotation.x, lLegX * 0.75, lerp);
      if (b.lShin) b.lShin.rotation.x = THREE.MathUtils.lerp(b.lShin.rotation.x, lKneeX * 0.75, lerp);
      if (b.rLeg) b.rLeg.rotation.x = THREE.MathUtils.lerp(b.rLeg.rotation.x, rLegX * 0.75, lerp);
      if (b.rShin) b.rShin.rotation.x = THREE.MathUtils.lerp(b.rShin.rotation.x, rKneeX * 0.75, lerp);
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
    this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, targetBodyY, lerp);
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
