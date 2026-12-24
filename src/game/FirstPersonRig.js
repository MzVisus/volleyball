import * as THREE from 'three';
import { createCelMaterial, createAnimeSkinMaterial, addInvertedHullOutline } from './ToonShader.js';
import { getSkinTextureSet } from './SkinTextures.js';
import { characterModels } from './CharacterModelLibrary.js';

/**
 * First-Person Anime Arms Viewmodel v3 — Wide Low Ready Stance, Sprint Arm Swing & Smooth Organic Skin
 *
 * Highlights:
 * 1. Wide Low-Center Ready Stance (ZERO center-screen occlusion!):
 *    - Arms rest naturally at bottom-left & bottom-right edges with ~110° bent elbows (`elbowX ≈ 1.20 rad`).
 *    - Snap briskly into center ONLY on active Spike / Bump / Set / Block / Dive, then retract smoothly back!
 * 2. True Procedural Athletic Sprint Arm Swing:
 *    - Idle: gentle organic breathing rise & fall at lower edges.
 *    - Walk / Run / Shift-Sprint: genuine opposite-phase alternating runner arm pump (left forward, right back)
 *      with elbow flexion pump, vertical stride bounce, and Shift speed/amplitude boost!
 *    - Smooth Look Sway inertia when panning camera or strafing.
 * 3. Smooth High-Subdivision Organic Skin (ZERO low-poly facets or thick internal outlines!):
 *    - Spline-interpolated 32-segment smooth limbs with welded seam normals (`flatShading: false`).
 *    - 60%+ thinner ultra-fine outer silhouette outline ONLY on main outer contours (zero dark lines between fingers!).
 *    - Male: natural athletic wheat skin + soft forearm muscle contour + procedural vein normal maps + exertion surge.
 *    - Female: luminous fair porcelain-pink satin skin + slender wrists/fingers + delicate knuckle & elbow blush.
 */

function createSculptedLimbGeometry(profilePoints, radialSegs = 32, axialSteps = 24, scaleX = 1.0, scaleY = 1.0) {
  // Smooth spline interpolation eliminates any polygonal ring seams along the limb!
  const ctrl = profilePoints.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const curve = new THREE.SplineCurve(ctrl);
  const smoothPts = curve.getPoints(axialSteps);

  const geo = new THREE.LatheGeometry(smoothPts, radialSegs);
  // Rotate so limb extends cleanly along -Z (proximal at 0 -> distal at -L)
  geo.rotateX(-Math.PI / 2);
  if (scaleX !== 1.0 || scaleY !== 1.0) {
    geo.scale(scaleX, scaleY, 1.0);
  }
  geo.computeVertexNormals();

  // Weld normal seam between radial column 0 and radialSegs so shading wraps 360° with ZERO visible crease!
  const norm = geo.attributes.normal;
  const ringVerts = smoothPts.length;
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

export class FirstPersonRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    camera.add(this.root);

    // Sway container sits between camera and arms so inertia & breathing move both arms cohesively!
    this.swayGroup = new THREE.Group();
    this.root.add(this.swayGroup);

    this.animState = 'IDLE';
    this.heroGender = 'male';
    this.customSkinHex = null;
    this.customJerseyMain = '#f97316';
    this.customJerseyAccent = '#0f172a';

    // Jersey sleeve & wrist tape materials
    this.sleeveMat = createCelMaterial({
      color: 0xf97316,
      bands: 3,
      shadowTint: 0x5c240a,
      rimStrength: 0.42,
    });
    this.trimMat = createCelMaterial({
      color: 0x0f172a,
      bands: 2,
      shadowTint: 0x090d16,
      rimStrength: 0.28,
    });
    this.wristBandMat = createCelMaterial({
      color: 0xffffff,
      bands: 2,
      shadowTint: 0x47557a,
      rimStrength: 0.22,
    });

    // Dual-gender Smooth Anime Skin Materials (Forearm + Hand/Fingers)
    this.forearmMat = null;
    this.handMat = null;
    this.proceduralGroup = new THREE.Group();
    this.swayGroup.add(this.proceduralGroup);

    this.leftRig = null;
    this.rightRig = null;
    this.leftArm = null;
    this.rightArm = null;

    this._buildGenderProceduralArms('male');

    // Optional External Imported 3D VRM/GLB Hero Viewmodel synced to selected heroGender!
    this.externalModelRoot = null;
    this.externalBones = { lUpper: null, lLower: null, lHand: null, rUpper: null, rLower: null, rHand: null };
    characterModels.onReady(() => this.setHeroGender(this.heroGender));
    characterModels.onChange(() => this.setHeroGender(this.heroGender));

    // === 1. Semi-Transparent Arm Afterimage Pool (Spike & Dive Motion Ghosts!) ===
    this.afterimages = [];
    this._afterimageSpawnTimer = 0;
    for (let i = 0; i < 6; i++) {
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ghostRig = this._createLightweightGhostArm(1, ghostMat);
      ghostRig.shoulder.visible = false;
      this.swayGroup.add(ghostRig.shoulder);
      this.afterimages.push({ rig: ghostRig, mat: ghostMat, life: 0, maxLife: 0.19 });
    }

    // === 2. Anime White Wind-Pressure Slash Arc (白色風壓弧線 — Spike & Dive!) ===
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
    this.slashMainMesh = new THREE.Mesh(this._createCrescentGeo(0.58, 0.13, Math.PI * 0.78), this.slashMainMat);
    this.slashSubMesh = new THREE.Mesh(this._createCrescentGeo(0.46, 0.06, Math.PI * 0.72), this.slashSubMat);
    this.slashSubMesh.position.z = -0.02;
    this.slashGroup.add(this.slashMainMesh, this.slashSubMesh);
    this.slashGroup.visible = false;
    this.swayGroup.add(this.slashGroup);

    // Animation timers & living micro-motion state
    this.bumpAnim = 0;
    this.spikeAnim = 0;
    this.tossAnim = 0;
    this.setAnim = 0;
    this.slashAnim = 0;
    this.slashMode = 'spike';
    this.wasDiving = false;
    this.recoilJolt = 0;
    this.wristSnapDir = 0;

    // Continuous athletic stride accumulator (prevents frequency phase-jumping!)
    this.stridePhase = 0;
    this.strideBlend = 0;

    // Male Exertion Vein/Muscle Surge (0..1)
    this.exertionLevel = 0;
    this.exertionBurst = 0;

    // Inertia Sway State (Camera Turn + Movement Lag!)
    this.swayPos = new THREE.Vector3();
    this.swayRot = new THREE.Vector3();
    this._targetLeftPos = new THREE.Vector3();
    this._targetRightPos = new THREE.Vector3();
  }

  /**
   * Build gender-tailored Smooth Anime Skin Shaders + High-Subdivision Sculpted Forearms & 5-Finger Hands!
   */
  _buildGenderProceduralArms(gender = 'male') {
    const isFemale = gender === 'female';
    const maps = getSkinTextureSet(gender);

    while (this.proceduralGroup.children.length > 0) {
      this.proceduralGroup.remove(this.proceduralGroup.children[0]);
    }

    // Balanced warm-fair / natural athletic wheat tones (NO muddy yellowish cast!)
    const baseSkinColor = this.customSkinHex
      ? new THREE.Color(this.customSkinHex).getHex()
      : isFemale
      ? 0xfff0ea // 白皙粉嫩象牙肌!
      : 0xeed0bc; // 自然暖白小麥運動膚色!

    if (isFemale) {
      // FEMALE: Smooth luminous porcelain-pink skin + soft satin sheen + delicate knuckle/elbow blush!
      this.forearmMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.forearmColorMap,
        normalMap: maps.forearmNormalMap,
        normalScale: 0.16,
        shadowTint: 0xd09ea8,
        sssColor: 0xfa96ae,
        sssStrength: 0.34,
        sssWidth: 0.38,
        rimColor: 0xfff5f9,
        rimStrength: 0.38,
        rimThreshold: 0.46,
        rimSoftness: 0.34,
        specStrength: 0.28,
        satinMode: 1.0,
        highlightBoost: 1.05,
      });
      this.handMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.handColorMap,
        normalMap: maps.handNormalMap,
        normalScale: 0.14,
        shadowTint: 0xd09ea8,
        sssColor: 0xfa92ac,
        sssStrength: 0.38,
        sssWidth: 0.38,
        rimColor: 0xfff5f9,
        rimStrength: 0.40,
        rimThreshold: 0.46,
        rimSoftness: 0.34,
        specStrength: 0.30,
        satinMode: 1.0,
        highlightBoost: 1.06,
      });
    } else {
      // MALE: Smooth athletic wheat skin + soft forearm muscle contour + procedural vein/tendon normal map!
      this.forearmMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.forearmColorMap,
        normalMap: maps.forearmNormalMap,
        normalScale: 0.68,
        shadowTint: 0xaa7872,
        sssColor: 0xee7b5c,
        sssStrength: 0.32,
        sssWidth: 0.32,
        rimColor: 0xfff2e0,
        rimStrength: 0.36,
        rimThreshold: 0.50,
        rimSoftness: 0.28,
        specStrength: 0.22,
        specThreshold: 0.84,
        satinMode: 0.0,
        highlightBoost: 1.04,
      });
      this.handMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.handColorMap,
        normalMap: maps.handNormalMap,
        normalScale: 0.74,
        shadowTint: 0xaa7872,
        sssColor: 0xee7b5c,
        sssStrength: 0.34,
        sssWidth: 0.32,
        rimColor: 0xfff2e0,
        rimStrength: 0.38,
        rimThreshold: 0.50,
        rimSoftness: 0.28,
        specStrength: 0.24,
        specThreshold: 0.84,
        satinMode: 0.0,
        highlightBoost: 1.04,
      });
    }

    this.skinMat = this.forearmMat;

    this.leftRig = this._createSculptedArticulatedArm(-1, isFemale);
    this.rightRig = this._createSculptedArticulatedArm(1, isFemale);
    this.leftArm = this.leftRig.shoulder;
    this.rightArm = this.rightRig.shoulder;
    this.proceduralGroup.add(this.leftArm, this.rightArm);
  }

  _createSculptedArticulatedArm(side, isFemale) {
    // 60%+ thinner ultra-fine outer anime silhouette outline ONLY (ZERO harsh black internal lines!)
    const outerOutline = {
      color: isFemale ? 0x452d3a : 0x22191c,
      thickness: isFemale ? 0.0020 : 0.0029,
      distanceScale: 0,
    };
    const sleeveOutline = {
      color: 0x0f172a,
      thickness: isFemale ? 0.0024 : 0.0032,
      distanceScale: 0,
    };

    // 1. Shoulder / Upper-Arm Pivot (Anchored low & wide at screen bottom corners!)
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.45, -0.50, 0.08);

    const sleeveR = isFemale ? 0.050 : 0.062;
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(sleeveR * 0.94, sleeveR * 1.04, 0.19, 24),
      this.sleeveMat
    );
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, -0.06);
    addInvertedHullOutline(sleeve, sleeveOutline);
    shoulder.add(sleeve);

    const trim = new THREE.Mesh(
      new THREE.CylinderGeometry(sleeveR * 0.96, sleeveR * 0.96, 0.022, 24),
      this.trimMat
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.set(0, 0, -0.155);
    shoulder.add(trim);

    // High-subdivision Smooth Upper Arm
    const upperProfile = isFemale
      ? [[0.042, 0.0], [0.040, 0.06], [0.037, 0.13], [0.035, 0.175]]
      : [[0.054, 0.0], [0.058, 0.065], [0.053, 0.13], [0.047, 0.175]];
    const upperGeo = createSculptedLimbGeometry(upperProfile, 32, 18, 1.0, isFemale ? 0.96 : 1.04);
    const upperArm = new THREE.Mesh(upperGeo, this.forearmMat);
    upperArm.position.set(0, 0, -0.13);
    addInvertedHullOutline(upperArm, outerOutline);
    shoulder.add(upperArm);

    // 2. Elbow Pivot -> High-Subdivision Sculpted Anatomical Forearm + Sport Wristband
    const elbow = new THREE.Group();
    elbow.position.set(0, 0, -0.295);
    shoulder.add(elbow);

    // Smooth elbow blend sphere (NO internal outline so elbow bends seamlessly!)
    const elbowJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFemale ? 0.035 : 0.046, 24, 18),
      this.forearmMat
    );
    elbow.add(elbowJoint);

    // 32-segment spline-smoothed Forearm (zero flat facets!)
    const forearmProfile = isFemale
      ? [
          [0.035, 0.0],
          [0.038, 0.055],
          [0.035, 0.135],
          [0.029, 0.22],
          [0.0245, 0.285],
          [0.024, 0.305],
        ]
      : [
          [0.046, 0.0],
          [0.055, 0.065], // Soft athletic flexor/brachioradialis contour
          [0.052, 0.135],
          [0.043, 0.215],
          [0.036, 0.275],
          [0.0345, 0.305],
        ];
    const forearmGeo = createSculptedLimbGeometry(
      forearmProfile,
      32,
      26,
      isFemale ? 0.96 : 1.06,
      isFemale ? 0.92 : 0.94
    );
    const forearm = new THREE.Mesh(forearmGeo, this.forearmMat);
    addInvertedHullOutline(forearm, outerOutline);
    elbow.add(forearm);

    // Smooth athletic wristband / wrist tape
    const bandR = isFemale ? 0.0272 : 0.0388;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(bandR, bandR * 1.03, 0.044, 24),
      this.wristBandMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0, -0.268);
    elbow.add(band);

    // 3. Wrist Pivot -> Smooth Anatomical Palm + True 5 Articulated Fingers (NO harsh internal finger outlines!)
    const wrist = new THREE.Group();
    wrist.position.set(0, 0, -0.305);
    elbow.add(wrist);

    const palmW = isFemale ? 0.068 : 0.088;
    const palmH = isFemale ? 0.021 : 0.028;
    const palmL = isFemale ? 0.086 : 0.094;

    const palmGeo = new THREE.SphereGeometry(0.5, 28, 20);
    palmGeo.scale(palmW * 1.08, palmH * 1.18, palmL * 1.12);
    palmGeo.computeVertexNormals();
    const palm = new THREE.Mesh(palmGeo, this.handMat);
    palm.position.set(0, 0, -palmL * 0.50);
    addInvertedHullOutline(palm, { ...outerOutline, thickness: outerOutline.thickness * 0.78 });
    wrist.add(palm);

    // Soft thumb muscle pad (Thenar Eminence — no internal outline!)
    const thenarGeo = new THREE.SphereGeometry(isFemale ? 0.017 : 0.023, 18, 14);
    thenarGeo.scale(1.0, 0.85, 1.35);
    const thenar = new THREE.Mesh(thenarGeo, this.handMat);
    thenar.position.set(-side * palmW * 0.34, -palmH * 0.25, -palmL * 0.34);
    wrist.add(thenar);

    // === 4 Smooth Articulated Fingers (18 radial segs, ZERO dark seams between fingers!) ===
    const fingerSpecs = [
      { name: 'index',  xNorm: -0.36, len: isFemale ? 0.082 : 0.076, r: isFemale ? 0.0070 : 0.0092, restCurl: 0.32 },
      { name: 'middle', xNorm: -0.12, len: isFemale ? 0.089 : 0.084, r: isFemale ? 0.0072 : 0.0096, restCurl: 0.40 },
      { name: 'ring',   xNorm:  0.13, len: isFemale ? 0.083 : 0.078, r: isFemale ? 0.0068 : 0.0090, restCurl: 0.48 },
      { name: 'pinky',  xNorm:  0.37, len: isFemale ? 0.067 : 0.064, r: isFemale ? 0.0060 : 0.0080, restCurl: 0.56 },
    ];

    const fingers = [];
    fingerSpecs.forEach((spec, idx) => {
      const mcp = new THREE.Group();
      const xPos = side * spec.xNorm * palmW * 0.94;
      const zArch = -palmL * (0.94 - Math.abs(spec.xNorm) * 0.14);
      mcp.position.set(xPos, 0.001, zArch);
      wrist.add(mcp);

      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 1.05, 14, 12), this.handMat);
      mcp.add(knuckle);

      const seg1Len = spec.len * 0.54;
      const seg1Geo = createSculptedLimbGeometry(
        [[spec.r * 1.02, 0], [spec.r * 0.94, seg1Len * 0.55], [spec.r * 0.86, seg1Len]],
        18,
        10
      );
      const seg1 = new THREE.Mesh(seg1Geo, this.handMat);
      mcp.add(seg1);

      const pip = new THREE.Group();
      pip.position.set(0, 0, -seg1Len);
      mcp.add(pip);

      const pipJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.86, 12, 10), this.handMat);
      pip.add(pipJoint);

      const seg2Len = spec.len * 0.46;
      const seg2Geo = createSculptedLimbGeometry(
        [[spec.r * 0.86, 0], [spec.r * 0.78, seg2Len * 0.65], [spec.r * 0.58, seg2Len]],
        18,
        10
      );
      const seg2 = new THREE.Mesh(seg2Geo, this.handMat);
      pip.add(seg2);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.59, 14, 12), this.handMat);
      tip.position.set(0, 0, -seg2Len);
      pip.add(tip);

      fingers.push({
        name: spec.name,
        idx,
        side,
        splaySign: spec.xNorm,
        restCurl: spec.restCurl,
        mcp,
        pip,
      });
    });

    // === Smooth Articulated Thumb ===
    const thumbMcp = new THREE.Group();
    thumbMcp.position.set(-side * palmW * 0.48, -palmH * 0.22, -palmL * 0.42);
    thumbMcp.rotation.set(0.08, side * 0.52, -side * 0.35);
    wrist.add(thumbMcp);

    const thumbR = isFemale ? 0.0082 : 0.0108;
    const tSeg1Len = isFemale ? 0.035 : 0.037;
    const tSeg1 = new THREE.Mesh(
      createSculptedLimbGeometry([[thumbR * 1.05, 0], [thumbR * 0.92, tSeg1Len]], 18, 10),
      this.handMat
    );
    thumbMcp.add(tSeg1);

    const thumbPip = new THREE.Group();
    thumbPip.position.set(0, 0, -tSeg1Len);
    thumbMcp.add(thumbPip);

    const tSeg2Len = isFemale ? 0.029 : 0.030;
    const tSeg2 = new THREE.Mesh(
      createSculptedLimbGeometry([[thumbR * 0.90, 0], [thumbR * 0.64, tSeg2Len]], 18, 10),
      this.handMat
    );
    thumbPip.add(tSeg2);

    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(thumbR * 0.65, 14, 12), this.handMat);
    thumbTip.position.set(0, 0, -tSeg2Len);
    thumbPip.add(thumbTip);

    return {
      shoulder,
      elbow,
      wrist,
      fingers,
      thumb: { mcp: thumbMcp, pip: thumbPip, side },
    };
  }

  _createLightweightGhostArm(side, ghostMat) {
    const shoulder = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.050, 0.26, 12), ghostMat);
    upper.rotation.x = Math.PI / 2;
    upper.position.z = -0.14;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.z = -0.295;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.30, 12), ghostMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.z = -0.15;
    elbow.add(forearm);

    const wrist = new THREE.Group();
    wrist.position.z = -0.305;
    elbow.add(wrist);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.022, 0.15), ghostMat);
    palm.position.z = -0.08;
    wrist.add(palm);

    return { shoulder, elbow, wrist };
  }

  setHeroGender(gender = 'male') {
    const nextGender = gender === 'female' ? 'female' : 'male';
    const genderChanged = nextGender !== this.heroGender;
    this.heroGender = nextGender;

    if (this.externalModelRoot) {
      this.swayGroup.remove(this.externalModelRoot);
      this.externalModelRoot = null;
      this.externalBones = { lUpper: null, lLower: null, lHand: null, rUpper: null, rLower: null, rHand: null };
    }

    if (characterModels.hasExternalModel(this.heroGender)) {
      const built = characterModels.cloneForFpvArms(this.heroGender);
      if (built) {
        this.externalModelRoot = built.root;
        this.externalBones = built.bones;
        this.swayGroup.add(this.externalModelRoot);
        this.proceduralGroup.visible = false;
        return;
      }
    }

    this.proceduralGroup.visible = true;
    if (genderChanged || !this.leftRig) {
      this._buildGenderProceduralArms(this.heroGender);
    }
  }

  setHeroAppearance(profile = {}) {
    if (profile.jerseyMain && this.sleeveMat) {
      this.customJerseyMain = profile.jerseyMain;
      this.sleeveMat.color.set(profile.jerseyMain);
    }
    if (profile.jerseyAccent && this.trimMat) {
      this.customJerseyAccent = profile.jerseyAccent;
      this.trimMat.color.set(profile.jerseyAccent);
    }
    if (profile.skinHex) {
      // Avoid applying old default yellowish tone automatically over smooth natural defaults
      this.customSkinHex = profile.skinHex === '#f7c9a2' ? null : profile.skinHex;
    }
    if (profile.gender && profile.gender !== this.heroGender) {
      this.setHeroGender(profile.gender);
    }
    if (this.forearmMat && this.handMat) {
      const fallbackHex = this.heroGender === 'female' ? 0xfff0ea : 0xeed0bc;
      const targetColor = this.customSkinHex || fallbackHex;
      this.forearmMat.color.set(targetColor);
      this.handMat.color.set(targetColor);
    }
  }

  triggerExertion(intensity = 1.0) {
    this.exertionBurst = Math.max(this.exertionBurst, Math.min(1.0, intensity));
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

  _spawnAfterimage(sourceRig, colorHex = 0xfef08a, maxLife = 0.18) {
    const slot = this.afterimages.find((g) => g.life <= 0) || this.afterimages[0];
    slot.rig.shoulder.position.copy(sourceRig.shoulder.position);
    slot.rig.shoulder.rotation.copy(sourceRig.shoulder.rotation);
    slot.rig.elbow.rotation.copy(sourceRig.elbow.rotation);
    slot.rig.wrist.rotation.copy(sourceRig.wrist.rotation);
    slot.rig.shoulder.scale.setScalar(1.02);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.44;
    slot.rig.shoulder.visible = true;
    slot.maxLife = maxLife;
    slot.life = maxLife;
  }

  triggerRecoilJolt(intensity = 1.0) {
    this.recoilJolt = Math.min(1.5, Math.max(this.recoilJolt, intensity));
    this.triggerExertion(Math.min(1.0, 0.45 + intensity * 0.45));
  }

  triggerBump() {
    this.bumpAnim = 1.0;
    this.animState = 'BUMP';
    this.triggerExertion(0.55);
  }

  triggerSpike(wristDir = 0, isPerfect = false) {
    this.spikeAnim = 1.0;
    this.wristSnapDir = wristDir;
    this.slashAnim = 1.0;
    this.slashMode = 'spike';
    this.animState = 'SPIKE';
    this.triggerExertion(isPerfect ? 1.0 : 0.82);
  }

  triggerToss() {
    this.tossAnim = 1.0;
    this.animState = 'SERVE_HOLD';
  }

  triggerSet() {
    this.setAnim = 1.0;
    this.animState = 'SET';
  }

  _updateFingers(rig, poseMode, dt, time, spikeProgress = 0) {
    if (!rig || !rig.fingers) return;
    const lerp = Math.min(1, dt * 19);
    const breathMicro = Math.sin(time * 2.15 + (rig === this.leftRig ? 0.35 : 0)) * 0.045;

    for (const f of rig.fingers) {
      let mcpX = -f.restCurl + breathMicro;
      let pipX = -f.restCurl * 1.12 + breathMicro * 0.8;
      let splayY = -f.side * f.splaySign * 0.08;

      if (poseMode === 'SERVE_CRADLE') {
        // Open palm gently cradling the underside of the volleyball!
        mcpX = -0.20;
        pipX = -0.26;
        splayY = -f.side * f.splaySign * 0.24;
      } else if (poseMode === 'RUN_BLADE_HAND') {
        // Sprinter 90° vertical knife/blade hand: 4 fingers straight & pressed cleanly together!
        mcpX = -0.05;
        pipX = -0.06;
        splayY = f.side * f.splaySign * 0.04;
      } else if (poseMode === 'RECEIVE_TENSE') {
        mcpX = -0.08;
        pipX = -0.10;
        splayY = f.side * f.splaySign * 0.06;
      } else if (poseMode === 'SPIKE_SPLAY_WRAP') {
        const snap = Math.min(1, spikeProgress * 1.75);
        mcpX = THREE.MathUtils.lerp(0.18, -0.52, snap);
        pipX = THREE.MathUtils.lerp(-0.06, -0.62, snap);
        splayY = -f.side * f.splaySign * (0.36 - snap * 0.10);
      } else if (poseMode === 'SPIKE_WINDUP') {
        mcpX = 0.14;
        pipX = -0.12;
        splayY = -f.side * f.splaySign * 0.34;
      } else if (poseMode === 'BLOCK') {
        mcpX = 0.10;
        pipX = -0.05;
        splayY = -f.side * f.splaySign * 0.38;
      } else if (poseMode === 'SET') {
        mcpX = -0.22;
        pipX = -0.44;
        splayY = -f.side * f.splaySign * 0.26;
      } else if (poseMode === 'DIVE') {
        mcpX = 0.06;
        pipX = -0.08;
        splayY = -f.side * f.splaySign * 0.12;
      }

      f.mcp.rotation.x = THREE.MathUtils.lerp(f.mcp.rotation.x, mcpX, lerp);
      f.mcp.rotation.y = THREE.MathUtils.lerp(f.mcp.rotation.y, splayY, lerp);
      f.pip.rotation.x = THREE.MathUtils.lerp(f.pip.rotation.x, pipX, lerp);
    }

    if (rig.thumb) {
      const s = rig.thumb.side;
      let tY = s * 0.48;
      let tX = -0.14 + breathMicro * 0.5;
      let tPipX = -0.22;
      if (poseMode === 'SERVE_CRADLE') {
        tY = s * 0.62;
        tX = -0.18;
        tPipX = -0.24;
      } else if (poseMode === 'RUN_BLADE_HAND') {
        // Thumb aligned cleanly along the upper edge of the sprinter blade hand!
        tY = s * 0.16;
        tX = -0.04;
        tPipX = -0.06;
      } else if (poseMode === 'RECEIVE_TENSE') {
        tY = s * 0.14;
        tX = -0.04;
        tPipX = -0.05;
      } else if (poseMode === 'SPIKE_SPLAY_WRAP' || poseMode === 'BLOCK') {
        tY = s * 0.74;
        tX = 0.08;
        tPipX = -0.12;
      } else if (poseMode === 'SET') {
        tY = s * 0.62;
        tX = -0.20;
        tPipX = -0.32;
      }
      rig.thumb.mcp.rotation.y = THREE.MathUtils.lerp(rig.thumb.mcp.rotation.y, tY, lerp);
      rig.thumb.mcp.rotation.x = THREE.MathUtils.lerp(rig.thumb.mcp.rotation.x, tX, lerp);
      rig.thumb.pip.rotation.x = THREE.MathUtils.lerp(rig.thumb.pip.rotation.x, tPipX, lerp);
    }
  }

  /**
   * Returns the exact world-space position sitting directly ON TOP of the outstretched left hand
   * so the held volleyball stays physically locked onto the hand with zero floating or sideways lag!
   */
  getServeHandBallPosition(out = new THREE.Vector3(), ballRadius = 0.105) {
    if (!this.leftRig || !this.leftRig.wrist) return out;
    this.camera.updateMatrixWorld(true);
    this.leftRig.wrist.updateMatrixWorld(true);
    const palmHalfH = this.heroGender === 'female' ? 0.011 : 0.015;
    out.set(0, 0, -0.058);
    this.leftRig.wrist.localToWorld(out);
    out.y += palmHalfH + ballRadius;
    return out;
  }

  update(dt, state) {
    this.bumpAnim = Math.max(0, this.bumpAnim - dt * 4.5);
    this.spikeAnim = Math.max(0, this.spikeAnim - dt * 5.2);
    this.tossAnim = Math.max(0, this.tossAnim - dt * 5.4);
    this.setAnim = Math.max(0, this.setAnim - dt * 4.2);
    this.recoilJolt = Math.max(0, this.recoilJolt - dt * 6.5);
    this.exertionBurst = Math.max(0, this.exertionBurst - dt * 1.45);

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
      time = 0,
    } = state;

    // === 1. Male Dynamic Exertion Coupling (Vein Bulge + Muscle Contrast on Charge/Jump/Perfect Spike!) ===
    const targetExertion = Math.max(
      this.exertionBurst,
      tossCharge * 0.72,
      isAirborne ? 0.60 : 0,
      isBlocking ? 0.65 : 0,
      isDiving ? 0.85 : 0
    );
    const exRate = targetExertion > this.exertionLevel ? 14 : 3.2;
    this.exertionLevel = THREE.MathUtils.lerp(this.exertionLevel, targetExertion, Math.min(1, dt * exRate));

    if (this.forearmMat?.userData?.skinUniforms && this.handMat?.userData?.skinUniforms) {
      const ex = this.heroGender === 'male' ? this.exertionLevel : 0.0;
      this.forearmMat.userData.skinUniforms.uExertion.value = ex;
      this.handMat.userData.skinUniforms.uExertion.value = ex;
      if (this.heroGender === 'male') {
        const armNS = 0.68 + ex * 0.95;
        const handNS = 0.74 + ex * 1.05;
        this.forearmMat.normalScale.set(armNS, armNS);
        this.handMat.normalScale.set(handNS, handNS);
      }
    }

    // === 2. Living Camera-Turn & Movement Inertia Sway (Hand Sway!) ===
    const swayGain = isBlocking ? 0.35 : 1.0;
    const targetSwayX = THREE.MathUtils.clamp(-lookDeltaX * 0.00062 - localVelX * 0.0048, -0.062, 0.062) * swayGain;
    const targetSwayY = THREE.MathUtils.clamp(lookDeltaY * 0.00052 - Math.abs(localVelZ) * 0.0018, -0.048, 0.048) * swayGain;
    const targetSwayZ = THREE.MathUtils.clamp(localVelZ * 0.0034, -0.036, 0.036) * swayGain;
    const targetRotY = THREE.MathUtils.clamp(-lookDeltaX * 0.0016, -0.15, 0.15) * swayGain;
    const targetRotX = THREE.MathUtils.clamp(-lookDeltaY * 0.0013, -0.11, 0.11) * swayGain;
    const targetRotZ = THREE.MathUtils.clamp(-localVelX * 0.013 - lookDeltaX * 0.0009, -0.12, 0.12) * swayGain;

    const swayLerp = Math.min(1, dt * 10.5);
    this.swayPos.x = THREE.MathUtils.lerp(this.swayPos.x, targetSwayX, swayLerp);
    this.swayPos.y = THREE.MathUtils.lerp(this.swayPos.y, targetSwayY, swayLerp);
    this.swayPos.z = THREE.MathUtils.lerp(this.swayPos.z, targetSwayZ, swayLerp);
    this.swayRot.x = THREE.MathUtils.lerp(this.swayRot.x, targetRotX, swayLerp);
    this.swayRot.y = THREE.MathUtils.lerp(this.swayRot.y, targetRotY, swayLerp);
    this.swayRot.z = THREE.MathUtils.lerp(this.swayRot.z, targetRotZ, swayLerp);

    // Multi-harmonic calm athletic breathing float
    const breathPrimary = Math.sin(time * 2.1);
    const breathHarmonic = Math.sin(time * 4.2 + 0.5) * 0.22;
    const breathWave = breathPrimary + breathHarmonic;

    this.swayGroup.position.set(
      this.swayPos.x,
      this.swayPos.y + breathWave * 0.006,
      this.swayPos.z
    );
    this.swayGroup.rotation.set(
      this.swayRot.x + breathWave * 0.012,
      this.swayRot.y,
      this.swayRot.z
    );

    // === 3. True Procedural Athletic Sprint Arm Swing Phase ===
    // Immediately kicks into lively arm swing the moment the serve ball is tossed!
    const effectiveMoveRatio =
      isServeTossPhase && !isAirborne ? Math.max(moveSpeedRatio, 0.58) : moveSpeedRatio;
    const isMoving = effectiveMoveRatio > 0.06 && !isAirborne && !isDiving && !isBlocking && !isHoldingServe;
    this.strideBlend = THREE.MathUtils.lerp(
      this.strideBlend,
      isMoving ? effectiveMoveRatio : 0,
      Math.min(1, dt * (isServeTossPhase ? 14 : 9))
    );
    const sprintBoost = isSprinting || effectiveMoveRatio > 0.72 || isServeTossPhase ? 1.35 : 1.0;
    const strideFreq = (7.4 + effectiveMoveRatio * 4.6) * (isSprinting || isServeTossPhase ? 1.18 : 1.0);
    if (this.strideBlend > 0.02) {
      this.stridePhase += dt * strideFreq;
    }

    // Opposite-phase athletic alternating pump: Left swings forward while Right drives backward!
    const swingSin = Math.sin(this.stridePhase);
    const swingAmp = this.strideBlend * sprintBoost;
    const strideBounce = Math.abs(Math.cos(this.stridePhase)) * 0.028 * swingAmp;

    // === 4. Resolve Current Animator State ===
    const isReceiveReady = isCrouching || isHoldingReceive || (isRightMouseDown && !isAirborne && !isHoldingServe);
    if (this.spikeAnim > 0) this.animState = 'SPIKE';
    else if (this.setAnim > 0) this.animState = 'SET';
    else if (this.bumpAnim > 0) this.animState = 'BUMP';
    else if (isDiving) this.animState = 'DIVE';
    else if (isBlocking) this.animState = 'BLOCK';
    else if (isHoldingServe) this.animState = 'SERVE_HOLD';
    else if (isReceiveReady) this.animState = 'BUMP';
    else if (isAirborne) this.animState = 'SPIKE';
    else this.animState = 'IDLE';

    // === 5. WIDE LOW-CENTER ATHLETIC READY STANCE (Standing still: BOTH PALMS UP waiting for the ball!) ===
    // Smoothly transitions from Palms-Up Ready Stance (standing) -> Neutral Running Swing (moving)!
    const idlePalmUp = 1.0 - THREE.MathUtils.clamp(this.strideBlend * 2.2, 0, 1);
    const breathY = breathWave * 0.008;
    const breathRot = breathWave * 0.024;
    let lx = THREE.MathUtils.lerp(-0.46, -0.40, idlePalmUp);
    let rx = THREE.MathUtils.lerp(0.46, 0.40, idlePalmUp);
    let ly = THREE.MathUtils.lerp(-0.52, -0.47, idlePalmUp) + breathY;
    let ry = THREE.MathUtils.lerp(-0.52, -0.47, idlePalmUp) + breathY;
    let lz = THREE.MathUtils.lerp(0.08, 0.04, idlePalmUp);
    let rz = THREE.MathUtils.lerp(0.08, 0.04, idlePalmUp);
    let lRotX = THREE.MathUtils.lerp(-0.56, -0.46, idlePalmUp) + breathRot;
    let rRotX = THREE.MathUtils.lerp(-0.56, -0.46, idlePalmUp) + breathRot;
    let lRotY = THREE.MathUtils.lerp(-0.08, -0.14, idlePalmUp);
    let rRotY = THREE.MathUtils.lerp(0.08, 0.14, idlePalmUp);
    let lRotZ = THREE.MathUtils.lerp(0.14, 0.04, idlePalmUp);
    let rRotZ = THREE.MathUtils.lerp(-0.14, -0.04, idlePalmUp);
    // ~110° interior elbow angle:
    // - Standing still (idlePalmUp = 1): palms facing UP (±Math.PI) waiting for the ball!
    // - Running/Moving (idlePalmUp = 0): 90° vertical sprinter blade hands (±Math.PI/2) with palms facing inward toward body!
    let lElbowX = THREE.MathUtils.lerp(1.18, 1.02, idlePalmUp);
    let rElbowX = THREE.MathUtils.lerp(1.18, 1.02, idlePalmUp);
    let lElbowY = -0.14;
    let rElbowY = 0.14;
    let lElbowZ = THREE.MathUtils.lerp(Math.PI * 0.5, Math.PI, idlePalmUp);   // +90° blade (palm inward) <-> +180° palm UP!
    let rElbowZ = THREE.MathUtils.lerp(-Math.PI * 0.5, -Math.PI, idlePalmUp); // -90° blade (palm inward) <-> -180° palm UP!
    let lWristX = THREE.MathUtils.lerp(-0.04, -0.14, idlePalmUp);
    let rWristX = THREE.MathUtils.lerp(-0.04, -0.14, idlePalmUp);

    // Hide the non-tossing Right arm completely while holding the serve ball; restore immediately once tossed!
    this.rightRig.shoulder.visible = !isHoldingServe;
    if (isHoldingServe && !this.wasHoldingServe) {
      this.leftRig.elbow.rotation.z = Math.PI;
    }
    this.wasHoldingServe = Boolean(isHoldingServe);

    let leftFingerMode = idlePalmUp < 0.65 ? 'RUN_BLADE_HAND' : 'SERVE_CRADLE';
    let rightFingerMode = idlePalmUp < 0.65 ? 'RUN_BLADE_HAND' : 'SERVE_CRADLE';
    let spikeProgress = 0;

    if (isBlocking) {
      // BLOCK: Twin straight arms & open palms reaching skyward at net
      const shift = blockShift * 0.28;
      lx = -0.15 + shift;
      rx = 0.15 + shift;
      ly = -0.04;
      ry = -0.04;
      lz = -0.28;
      rz = -0.28;
      lRotX = 1.15;
      rRotX = 1.15;
      lRotY = -0.06;
      rRotY = 0.06;
      lRotZ = 0;
      rRotZ = 0;
      lElbowX = 0.06;
      rElbowX = 0.06;
      lElbowY = 0;
      rElbowY = 0;
      lElbowZ = 0;
      rElbowZ = 0;
      lWristX = 0.18;
      rWristX = 0.18;
      leftFingerMode = 'BLOCK';
      rightFingerMode = 'BLOCK';
    } else if (isDiving) {
      // DIVE: Outstretched forward floor save
      lx = -0.10;
      rx = 0.10;
      ly = -0.22;
      ry = -0.22;
      lz = -0.44;
      rz = -0.44;
      lRotX = 0.32;
      rRotX = 0.32;
      lRotY = -0.16;
      rRotY = 0.16;
      lRotZ = 0;
      rRotZ = 0;
      lElbowX = 0.04;
      rElbowX = 0.04;
      lElbowY = -0.06;
      rElbowY = 0.06;
      lElbowZ = 0;
      rElbowZ = 0;
      lWristX = -0.18;
      rWristX = -0.18;
      leftFingerMode = 'DIVE';
      rightFingerMode = 'DIVE';
    } else if (isHoldingServe) {
      // SERVE_HOLD: Single tossing Left hand extended cleanly forward, palm flat UP cradling the volleyball!
      // Right arm is completely hidden out of view until the moment the ball is tossed!
      lx = -0.16;
      ly = -0.34 - tossCharge * 0.09;
      lz = -0.02;
      lRotX = -0.10 - tossCharge * 0.16;
      lRotY = -0.09;
      lRotZ = 0.0;
      lElbowX = 0.18;
      lElbowY = -0.06;
      lElbowZ = Math.PI; // Supinated forearm: palm flat UP holding the volleyball solidly on top!
      lWristX = -0.08;   // Flat open cradle parallel to floor

      // Keep right arm tucked away while hidden so when it reappears on toss it swings cleanly up from below!
      rx = 0.56;
      ry = -0.88;
      rz = 0.34;
      rRotX = -0.85;
      rRotY = 0.12;
      rElbowX = 1.15;
      leftFingerMode = 'SERVE_CRADLE';
      rightFingerMode = 'IDLE';
    } else if (isAirborne) {
      // SPIKE WIND-UP (Bow-and-Arrow): Left guide arm aims upward-left, right arm cocks high-right (center clear!)
      lx = -0.34;
      ly = -0.22;
      lz = -0.18;
      lRotX = 0.34;
      lRotY = -0.18;
      lElbowX = 0.45;

      rx = 0.38;
      ry = 0.12;
      rz = 0.04;
      rRotX = 0.82;
      rRotY = 0.24;
      rRotZ = -0.28;
      lElbowZ = 0;
      rElbowZ = 0;
      rElbowX = 1.02;
      rWristX = 0.32;
      leftFingerMode = 'IDLE';
      rightFingerMode = 'SPIKE_WINDUP';
    } else if (isReceiveReady) {
      // BUMP PLATFORM (only when actively holding Receive / Right-Click / Crouch C!):
      // Forearms pull smoothly into passing platform!
      const reachX = lateralReach * (isHoldingReceive ? 0.34 : 0.26);
      lx = -0.095 + reachX;
      rx = 0.095 + reachX;
      ly = isHoldingReceive ? -0.28 : -0.32;
      ry = isHoldingReceive ? -0.28 : -0.32;
      lz = isHoldingReceive ? -0.24 : -0.18;
      rz = isHoldingReceive ? -0.24 : -0.18;
      lRotX = isHoldingReceive ? 0.26 : 0.16;
      rRotX = isHoldingReceive ? 0.26 : 0.16;
      lRotY = -0.34 - lateralReach * 0.30;
      rRotY = 0.34 - lateralReach * 0.30;
      lRotZ = -lateralReach * 0.42;
      rRotZ = -lateralReach * 0.42;
      lElbowX = 0.08;
      rElbowX = 0.08;
      lElbowY = -0.14;
      rElbowY = 0.14;
      lElbowZ = 0;
      rElbowZ = 0;
      lWristX = -0.34;
      rWristX = -0.34;
      leftFingerMode = 'RECEIVE_TENSE';
      rightFingerMode = 'RECEIVE_TENSE';
    } else {
      // === LOW READY STANCE + ATHLETIC ALTERNATING SPRINT ARM SWING! ===
      // Left arm swings forward (+) while Right arm drives backward (-) on alternating runner cadence!
      const lSw = swingSin * swingAmp;
      const rSw = -swingSin * swingAmp;

      const reachX = lateralReach * 0.14;
      lx += reachX + Math.abs(lSw) * 0.025;
      rx += reachX - Math.abs(rSw) * 0.025;

      // Forward-backward alternating pump along Z + subtle rhythmic lift + bounce!
      lz += -lSw * 0.145;
      rz += -rSw * 0.145;
      ly += lSw * 0.058 + strideBounce;
      ry += rSw * 0.058 + strideBounce;

      // Shoulder pitch & elbow pump flexion as each arm drives forward!
      lRotX += lSw * 0.44;
      rRotX += rSw * 0.44;
      lRotY += lSw * 0.14;
      rRotY += -rSw * 0.14;
      lRotZ += -lateralReach * 0.18 - lSw * 0.06;
      rRotZ += -lateralReach * 0.18 + rSw * 0.06;

      lElbowX += Math.max(0, lSw) * 0.26 - Math.max(0, -lSw) * 0.14;
      rElbowX += Math.max(0, rSw) * 0.26 - Math.max(0, -rSw) * 0.14;
    }

    // === 6. Overlay Fast Active Strike Animations (Whip into center ONLY on click -> retract back cleanly!) ===
    if (this.bumpAnim > 0) {
      const s = Math.sin(this.bumpAnim * Math.PI);
      lx = THREE.MathUtils.lerp(lx, -0.085 + lateralReach * 0.28, s);
      rx = THREE.MathUtils.lerp(rx, 0.085 + lateralReach * 0.28, s);
      ly = THREE.MathUtils.lerp(ly, -0.14, s);
      ry = THREE.MathUtils.lerp(ry, -0.14, s);
      lz = THREE.MathUtils.lerp(lz, -0.32, s);
      rz = THREE.MathUtils.lerp(rz, -0.32, s);
      lRotX = THREE.MathUtils.lerp(lRotX, 0.72, s);
      rRotX = THREE.MathUtils.lerp(rRotX, 0.72, s);
      lRotY = THREE.MathUtils.lerp(lRotY, -0.34, s);
      rRotY = THREE.MathUtils.lerp(rRotY, 0.34, s);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.06, s);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.06, s);
      lElbowZ = THREE.MathUtils.lerp(lElbowZ, 0, s);
      rElbowZ = THREE.MathUtils.lerp(rElbowZ, 0, s);
      lWristX = THREE.MathUtils.lerp(lWristX, -0.40, s);
      rWristX = THREE.MathUtils.lerp(rWristX, -0.40, s);
      leftFingerMode = 'RECEIVE_TENSE';
      rightFingerMode = 'RECEIVE_TENSE';
    }

    if (this.spikeAnim > 0) {
      const p = 1 - this.spikeAnim;
      spikeProgress = p;
      const swing = Math.sin(p * Math.PI);
      rx = THREE.MathUtils.lerp(0.36, 0.03 + this.wristSnapDir * 0.15, swing);
      ry = THREE.MathUtils.lerp(0.24, -0.32, p);
      rz = -0.12 - swing * 0.34;
      rRotX = THREE.MathUtils.lerp(1.18, -0.82, p);
      rRotY = 0.20 * swing + this.wristSnapDir * 0.85 * swing;
      rRotZ = -this.wristSnapDir * 0.62 * swing;
      rElbowX = THREE.MathUtils.lerp(0.95, 0.05, Math.min(1, p * 1.6));
      rElbowZ = THREE.MathUtils.lerp(rElbowZ, 0, Math.min(1, p * 2.5));
      rWristX = THREE.MathUtils.lerp(0.35, -0.82, Math.min(1, p * 1.8));
      ly = THREE.MathUtils.lerp(ly, -0.52, p);
      lRotX = THREE.MathUtils.lerp(lRotX, -0.58, p);
      rightFingerMode = 'SPIKE_SPLAY_WRAP';
    }

    if (this.tossAnim > 0) {
      // Quick upward palm-toss flick on Left hand while Right hand immediately begins approach swing!
      const s = Math.sin(this.tossAnim * Math.PI);
      lx = THREE.MathUtils.lerp(lx, -0.16, s);
      ly = THREE.MathUtils.lerp(ly, -0.12, s);
      lz = THREE.MathUtils.lerp(lz, -0.14, s);
      lRotX = THREE.MathUtils.lerp(lRotX, 0.52, s);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.12, s);
      lElbowZ = THREE.MathUtils.lerp(lElbowZ, Math.PI, s);
      lWristX = THREE.MathUtils.lerp(lWristX, -0.38, s);
      leftFingerMode = 'SERVE_CRADLE';
    }

    if (this.setAnim > 0) {
      const s = Math.sin(this.setAnim * Math.PI);
      lx = THREE.MathUtils.lerp(lx, -0.16, s);
      rx = THREE.MathUtils.lerp(rx, 0.16, s);
      ly = THREE.MathUtils.lerp(ly, 0.02, s);
      ry = THREE.MathUtils.lerp(ry, 0.02, s);
      lz = THREE.MathUtils.lerp(lz, -0.26, s);
      rz = THREE.MathUtils.lerp(rz, -0.26, s);
      lRotX = THREE.MathUtils.lerp(lRotX, 0.88, s);
      rRotX = THREE.MathUtils.lerp(rRotX, 0.88, s);
      lRotY = THREE.MathUtils.lerp(lRotY, -0.42, s);
      rRotY = THREE.MathUtils.lerp(rRotY, 0.42, s);
      lElbowX = THREE.MathUtils.lerp(0.75, 0.12, s);
      rElbowX = THREE.MathUtils.lerp(0.75, 0.12, s);
      lElbowZ = THREE.MathUtils.lerp(lElbowZ, 0, s);
      rElbowZ = THREE.MathUtils.lerp(rElbowZ, 0, s);
      lWristX = THREE.MathUtils.lerp(0.45, -0.25, s);
      rWristX = THREE.MathUtils.lerp(0.45, -0.25, s);
      leftFingerMode = 'SET';
      rightFingerMode = 'SET';
    }

    // 7. Tactile Recoil Jolt & Vibration on Fast Impacts
    if (this.recoilJolt > 0.01) {
      const vib = Math.sin(performance.now() * 0.12) * 0.022 * this.recoilJolt;
      const pushBack = this.recoilJolt * 0.12;
      lz += pushBack;
      rz += pushBack;
      lx += vib;
      rx -= vib;
      ly -= this.recoilJolt * 0.035;
      ry -= this.recoilJolt * 0.035;
      lRotX -= this.recoilJolt * 0.20;
      rRotX -= this.recoilJolt * 0.20;
    }

    const lerpAmt = Math.min(1, dt * 16);
    this._targetLeftPos.set(lx, ly, lz);
    this._targetRightPos.set(rx, ry, rz);
    this.leftRig.shoulder.position.lerp(this._targetLeftPos, lerpAmt);
    this.rightRig.shoulder.position.lerp(this._targetRightPos, lerpAmt);

    this.leftRig.shoulder.rotation.x = THREE.MathUtils.lerp(this.leftRig.shoulder.rotation.x, lRotX, lerpAmt);
    this.leftRig.shoulder.rotation.y = THREE.MathUtils.lerp(this.leftRig.shoulder.rotation.y, lRotY, lerpAmt);
    this.leftRig.shoulder.rotation.z = THREE.MathUtils.lerp(this.leftRig.shoulder.rotation.z, lRotZ, lerpAmt);
    this.leftRig.elbow.rotation.x = THREE.MathUtils.lerp(this.leftRig.elbow.rotation.x, lElbowX, lerpAmt);
    this.leftRig.elbow.rotation.y = THREE.MathUtils.lerp(this.leftRig.elbow.rotation.y, lElbowY, lerpAmt);
    this.leftRig.elbow.rotation.z = THREE.MathUtils.lerp(this.leftRig.elbow.rotation.z, lElbowZ, lerpAmt);
    this.leftRig.wrist.rotation.x = THREE.MathUtils.lerp(this.leftRig.wrist.rotation.x, lWristX, lerpAmt);

    this.rightRig.shoulder.rotation.x = THREE.MathUtils.lerp(this.rightRig.shoulder.rotation.x, rRotX, lerpAmt);
    this.rightRig.shoulder.rotation.y = THREE.MathUtils.lerp(this.rightRig.shoulder.rotation.y, rRotY, lerpAmt);
    this.rightRig.shoulder.rotation.z = THREE.MathUtils.lerp(this.rightRig.shoulder.rotation.z, rRotZ, lerpAmt);
    this.rightRig.elbow.rotation.x = THREE.MathUtils.lerp(this.rightRig.elbow.rotation.x, rElbowX, lerpAmt);
    this.rightRig.elbow.rotation.y = THREE.MathUtils.lerp(this.rightRig.elbow.rotation.y, rElbowY, lerpAmt);
    this.rightRig.elbow.rotation.z = THREE.MathUtils.lerp(this.rightRig.elbow.rotation.z, rElbowZ, lerpAmt);
    this.rightRig.wrist.rotation.x = THREE.MathUtils.lerp(this.rightRig.wrist.rotation.x, rWristX, lerpAmt);

    this._updateFingers(this.leftRig, leftFingerMode, dt, time, spikeProgress);
    this._updateFingers(this.rightRig, rightFingerMode, dt, time, spikeProgress);

    if (this.externalModelRoot) {
      const b = this.externalBones;
      if (b.lUpper) b.lUpper.rotation.set(lRotX, lRotY, lRotZ);
      if (b.lLower) b.lLower.rotation.x = lElbowX;
      if (b.lHand) b.lHand.rotation.x = lWristX;
      if (b.rUpper) b.rUpper.rotation.set(rRotX, rRotY, rRotZ);
      if (b.rLower) b.rLower.rotation.x = rElbowX;
      if (b.rHand) b.rHand.rotation.x = rWristX;
    }

    if (isDiving && !this.wasDiving) {
      this.slashAnim = 1.0;
      this.slashMode = 'dive';
      this.triggerExertion(0.9);
    }
    this.wasDiving = isDiving;

    this._afterimageSpawnTimer -= dt;
    if (this.spikeAnim > 0.14 && this._afterimageSpawnTimer <= 0) {
      this._afterimageSpawnTimer = 0.022;
      this._spawnAfterimage(this.rightRig, this.wristSnapDir !== 0 ? 0xfacc15 : 0xfffbeb, 0.18);
    } else if (isDiving && this._afterimageSpawnTimer <= 0) {
      this._afterimageSpawnTimer = 0.036;
      this._spawnAfterimage(this.leftRig, 0xbae6fd, 0.20);
      this._spawnAfterimage(this.rightRig, 0xbae6fd, 0.20);
    }

    for (const g of this.afterimages) {
      if (g.life > 0) {
        g.life = Math.max(0, g.life - dt);
        if (g.life <= 0) {
          g.rig.shoulder.visible = false;
        } else {
          const frac = g.life / g.maxLife;
          g.mat.opacity = frac * 0.42;
          g.rig.shoulder.position.z += dt * 0.25;
        }
      }
    }

    if (this.slashAnim > 0) {
      this.slashAnim = Math.max(0, this.slashAnim - dt * (this.slashMode === 'dive' ? 4.4 : 5.6));
      if (this.slashAnim <= 0) {
        this.slashGroup.visible = false;
      } else {
        this.slashGroup.visible = true;
        const p = 1 - this.slashAnim;
        const fade = Math.sin(this.slashAnim * Math.PI * 0.85);
        this.slashMainMat.opacity = Math.min(0.95, fade * 0.92);
        this.slashSubMat.opacity = Math.min(0.75, fade * 0.72);
        if (this.slashMode === 'dive') {
          this.slashGroup.position.set(0, -0.22, -0.68 - p * 0.18);
          this.slashGroup.rotation.set(0.55, 0, Math.PI * 0.5 + (p - 0.5) * 0.4);
          this.slashGroup.scale.setScalar(0.85 + p * 0.45);
        } else {
          this.slashGroup.position.set(0.08 + this.wristSnapDir * 0.14, 0.06 - p * 0.28, -0.64);
          this.slashGroup.rotation.set(0.22, -0.35 + this.wristSnapDir * 0.45, -0.65 - p * 1.15);
          this.slashGroup.scale.setScalar(0.72 + p * 0.52);
        }
      }
    }
  }
}
