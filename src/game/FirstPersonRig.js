import * as THREE from 'three';
import { createCelMaterial, createAnimeSkinMaterial, addInvertedHullOutline } from './ToonShader.js';
import { getSkinTextureSet } from './SkinTextures.js';
import { characterModels } from './CharacterModelLibrary.js';

/**
 * First-Person Anime Arms Viewmodel v2 — Dual-Gender Sculpted Skin, 5-Finger Articulation & Living Micro-Motion
 *
 * Highlights:
 * 1. Dual-Gender Anime Skin Toon Shader (`createAnimeSkinMaterial`):
 *    - Warm Subsurface Scattering (SSS) bloodline transition across shadow terminators (zero plastic/wood look!)
 *    - Soft luminous Rim Light mimicking stadium floodlights on sweat / porcelain skin
 * 2. Male Hero Arms Specialization:
 *    - Sculpted LatheGeometry muscular forearm (flexor / brachioradialis contour) + broader athletic palm
 *    - Procedural Forearm & Dorsal Hand Vein Normal Maps + Extensor Tendons + Athletic Sweat Specular
 *    - Dynamic Exertion Surge (`uExertion` + live normalScale boost): veins & muscle contrast visibly pop
 *      when charging/jumping/triggering a Perfect Spike!
 * 3. Female Hero Arms Specialization:
 *    - Luminous ivory-pink porcelain satin skin (`satinMode = 1.0`, zero harsh muscle blocks!)
 *    - Slender tapered wrists & elongated graceful fingers + soft rose-peach knuckle/elbow blush gradients
 * 4. Living Procedural Hand Micro-Animation:
 *    - Multi-harmonic organic breathing rise & fall
 *    - Critically damped Camera-Turn & Movement Inertia Sway (hands trail & bank naturally!)
 *    - True 5-Finger Articulated Curl & Splay (relaxed natural cascade at idle, clamped rigid on receive/C/RMB,
 *      splayed wide & snapping down on spike whip, cupped on set, spread skyward on block!)
 */

function createSculptedLimbGeometry(profilePoints, radialSegs = 16, scaleX = 1.0, scaleY = 1.0) {
  // profilePoints: array of [radius, tFrom0To1] along length L
  const pts = profilePoints.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  // Lathe generates along +Y; rotate so limb extends cleanly along -Z (proximal at 0 -> distal at -L)!
  geo.rotateX(-Math.PI / 2);
  if (scaleX !== 1.0 || scaleY !== 1.0) {
    geo.scale(scaleX, scaleY, 1.0);
  }
  geo.computeVertexNormals();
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
      rimStrength: 0.44,
    });
    this.trimMat = createCelMaterial({
      color: 0x0f172a,
      bands: 2,
      shadowTint: 0x090d16,
      rimStrength: 0.3,
    });
    this.wristBandMat = createCelMaterial({
      color: 0xffffff,
      bands: 2,
      shadowTint: 0x47557a,
      rimStrength: 0.25,
    });

    // Dual-gender Anime Skin Materials (Forearm + Hand/Fingers)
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
   * Build gender-tailored Anime Skin Shaders + Sculpted Forearms & 5-Finger Articulated Hands!
   */
  _buildGenderProceduralArms(gender = 'male') {
    const isFemale = gender === 'female';
    const maps = getSkinTextureSet(gender);

    // Clear previous procedural arm meshes
    while (this.proceduralGroup.children.length > 0) {
      this.proceduralGroup.remove(this.proceduralGroup.children[0]);
    }

    // Default skin tone honors user customizer OR switches to luminous porcelain-ivory for Female!
    const baseSkinColor = this.customSkinHex
      ? new THREE.Color(this.customSkinHex).getHex()
      : isFemale
      ? 0xffe8dc // 白皙通透象牙粉膚色!
      : 0xf4c29a; // 健康運動小麥暖膚色!

    if (isFemale) {
      // FEMALE: Silky porcelain satin skin, soft pink SSS bloodline, luminous rim, ZERO harsh muscle shadows!
      this.forearmMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.forearmColorMap,
        normalMap: maps.forearmNormalMap,
        normalScale: 0.22,
        shadowTint: 0xc27e90,
        sssColor: 0xf98aa2,
        sssStrength: 0.44,
        sssWidth: 0.30,
        rimColor: 0xfff3f8,
        rimStrength: 0.52,
        rimThreshold: 0.38,
        rimSoftness: 0.26,
        specStrength: 0.36,
        satinMode: 1.0,
        highlightBoost: 1.12,
      });
      this.handMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.handColorMap,
        normalMap: maps.handNormalMap,
        normalScale: 0.20,
        shadowTint: 0xc27e90,
        sssColor: 0xfa859f,
        sssStrength: 0.48,
        sssWidth: 0.30,
        rimColor: 0xfff3f8,
        rimStrength: 0.54,
        rimThreshold: 0.38,
        rimSoftness: 0.26,
        specStrength: 0.38,
        satinMode: 1.0,
        highlightBoost: 1.13,
      });
    } else {
      // MALE: Sculpted athletic cel skin, warm orange-coral SSS bloodline, branching forearm/hand veins + sweat glint!
      this.forearmMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.forearmColorMap,
        normalMap: maps.forearmNormalMap,
        normalScale: 0.95,
        shadowTint: 0x8c515c,
        sssColor: 0xf26b42,
        sssStrength: 0.44,
        sssWidth: 0.22,
        rimColor: 0xffe6b5,
        rimStrength: 0.48,
        rimThreshold: 0.44,
        rimSoftness: 0.18,
        specStrength: 0.26,
        specThreshold: 0.85,
        satinMode: 0.0,
        highlightBoost: 1.10,
      });
      this.handMat = createAnimeSkinMaterial({
        color: baseSkinColor,
        map: maps.handColorMap,
        normalMap: maps.handNormalMap,
        normalScale: 1.05,
        shadowTint: 0x8c515c,
        sssColor: 0xf26b42,
        sssStrength: 0.46,
        sssWidth: 0.22,
        rimColor: 0xffe6b5,
        rimStrength: 0.50,
        rimThreshold: 0.44,
        rimSoftness: 0.18,
        specStrength: 0.28,
        specThreshold: 0.84,
        satinMode: 0.0,
        highlightBoost: 1.10,
      });
    }

    this.skinMat = this.forearmMat; // Backwards-compatible alias

    this.leftRig = this._createSculptedArticulatedArm(-1, isFemale);
    this.rightRig = this._createSculptedArticulatedArm(1, isFemale);
    this.leftArm = this.leftRig.shoulder;
    this.rightArm = this.rightRig.shoulder;
    this.proceduralGroup.add(this.leftArm, this.rightArm);
  }

  _createSculptedArticulatedArm(side, isFemale) {
    const outlineOpt = {
      color: isFemale ? 0x261a28 : 0x090d16, // Softer plum-ink outline for Female, bold manga ink for Male!
      thickness: isFemale ? 0.0056 : 0.0082,
      distanceScale: 0,
    };
    const fingerOutline = {
      color: outlineOpt.color,
      thickness: isFemale ? 0.0036 : 0.0052,
      distanceScale: 0,
    };

    // 1. Shoulder / Upper-Arm Pivot
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.33, -0.38, -0.06);

    const sleeveR = isFemale ? 0.052 : 0.064;
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(sleeveR * 0.94, sleeveR * 1.04, 0.19, 14),
      this.sleeveMat
    );
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, -0.06);
    addInvertedHullOutline(sleeve, outlineOpt);
    shoulder.add(sleeve);

    const trim = new THREE.Mesh(
      new THREE.CylinderGeometry(sleeveR * 0.96, sleeveR * 0.96, 0.022, 14),
      this.trimMat
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.set(0, 0, -0.155);
    addInvertedHullOutline(trim, outlineOpt);
    shoulder.add(trim);

    // Sculpted Upper Arm (bicep curve for Male, smooth slender arm for Female)
    const upperProfile = isFemale
      ? [[0.043, 0.0], [0.041, 0.06], [0.038, 0.13], [0.036, 0.17]]
      : [[0.055, 0.0], [0.059, 0.065], [0.054, 0.13], [0.048, 0.17]];
    const upperGeo = createSculptedLimbGeometry(upperProfile, 14, 1.0, isFemale ? 0.96 : 1.04);
    const upperArm = new THREE.Mesh(upperGeo, this.forearmMat);
    upperArm.position.set(0, 0, -0.13);
    addInvertedHullOutline(upperArm, outlineOpt);
    shoulder.add(upperArm);

    // 2. Elbow Pivot -> Sculpted Anatomical Forearm + Sport Wristband
    const elbow = new THREE.Group();
    elbow.position.set(0, 0, -0.29);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(
      new THREE.SphereGeometry(isFemale ? 0.037 : 0.049, 12, 10),
      this.forearmMat
    );
    addInvertedHullOutline(elbowJoint, outlineOpt);
    elbow.add(elbowJoint);

    // Sculpted Forearm Lathe Profile:
    // Male: pronounced flexor & brachioradialis muscle bulge tapering to strong athletic wrist!
    // Female: smooth graceful slender taper to delicate fine wrist!
    const forearmProfile = isFemale
      ? [
          [0.036, 0.0],
          [0.039, 0.055],
          [0.037, 0.13],
          [0.031, 0.22],
          [0.026, 0.285],
          [0.025, 0.305],
        ]
      : [
          [0.048, 0.0],
          [0.057, 0.065], // Pronounced flexor/brachioradialis muscular belly!
          [0.054, 0.135],
          [0.045, 0.215],
          [0.038, 0.275],
          [0.036, 0.305], // Strong athletic wrist
        ];
    const forearmGeo = createSculptedLimbGeometry(
      forearmProfile,
      18,
      isFemale ? 0.96 : 1.08, // Wider anatomical forearm width for Male
      isFemale ? 0.92 : 0.94
    );
    const forearm = new THREE.Mesh(forearmGeo, this.forearmMat);
    addInvertedHullOutline(forearm, outlineOpt);
    elbow.add(forearm);

    // Athletic wristband / wrist tape
    const bandR = isFemale ? 0.0285 : 0.0405;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(bandR, bandR * 1.03, 0.046, 14),
      this.wristBandMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0, -0.268);
    addInvertedHullOutline(band, outlineOpt);
    elbow.add(band);

    // 3. Wrist Pivot -> Sculpted Anatomical Palm + True 5 Articulated Fingers!
    const wrist = new THREE.Group();
    wrist.position.set(0, 0, -0.305);
    elbow.add(wrist);

    const palmW = isFemale ? 0.072 : 0.094;
    const palmH = isFemale ? 0.022 : 0.030;
    const palmL = isFemale ? 0.088 : 0.098;

    // Rounded anatomical palm (ellipsoid-sculpted metacarpal body — ZERO boxy wood feel!)
    const palmGeo = new THREE.SphereGeometry(0.5, 16, 12);
    palmGeo.scale(palmW * 1.08, palmH * 1.18, palmL * 1.12);
    const palm = new THREE.Mesh(palmGeo, this.handMat);
    palm.position.set(0, 0, -palmL * 0.50);
    addInvertedHullOutline(palm, outlineOpt);
    wrist.add(palm);

    // Soft thumb muscle pad (Thenar Eminence) on the inner palm side
    const thenarGeo = new THREE.SphereGeometry(isFemale ? 0.018 : 0.024, 10, 8);
    thenarGeo.scale(1.0, 0.85, 1.35);
    const thenar = new THREE.Mesh(thenarGeo, this.handMat);
    thenar.position.set(-side * palmW * 0.34, -palmH * 0.25, -palmL * 0.34);
    wrist.add(thenar);

    // === 4 Articulated Fingers (Index, Middle, Ring, Pinky — each with MCP + PIP joints!) ===
    const fingerSpecs = [
      // Index (innermost toward thumb)
      { name: 'index',  xNorm: -0.36, len: isFemale ? 0.082 : 0.078, r: isFemale ? 0.0074 : 0.0098, restCurl: 0.28 },
      // Middle (longest)
      { name: 'middle', xNorm: -0.12, len: isFemale ? 0.090 : 0.086, r: isFemale ? 0.0076 : 0.0102, restCurl: 0.36 },
      // Ring
      { name: 'ring',   xNorm:  0.13, len: isFemale ? 0.084 : 0.080, r: isFemale ? 0.0072 : 0.0096, restCurl: 0.45 },
      // Pinky (outermost)
      { name: 'pinky',  xNorm:  0.37, len: isFemale ? 0.068 : 0.066, r: isFemale ? 0.0063 : 0.0085, restCurl: 0.54 },
    ];

    const fingers = [];
    fingerSpecs.forEach((spec, idx) => {
      const mcp = new THREE.Group();
      // Mirror x across left/right hands so index is always on the thumb side!
      const xPos = side * spec.xNorm * palmW * 0.94;
      const zArch = -palmL * (0.94 - Math.abs(spec.xNorm) * 0.14);
      mcp.position.set(xPos, 0.001, zArch);
      wrist.add(mcp);

      // Knuckle sphere for organic silhouette + blush/tendon highlight
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 1.08, 8, 8), this.handMat);
      mcp.add(knuckle);

      const seg1Len = spec.len * 0.54;
      const seg1Geo = createSculptedLimbGeometry(
        [[spec.r * 1.02, 0], [spec.r * 0.94, seg1Len * 0.55], [spec.r * 0.86, seg1Len]],
        8
      );
      const seg1 = new THREE.Mesh(seg1Geo, this.handMat);
      addInvertedHullOutline(seg1, fingerOutline);
      mcp.add(seg1);

      // Mid-finger PIP joint
      const pip = new THREE.Group();
      pip.position.set(0, 0, -seg1Len);
      mcp.add(pip);

      const seg2Len = spec.len * 0.46;
      const seg2Geo = createSculptedLimbGeometry(
        [[spec.r * 0.86, 0], [spec.r * 0.78, seg2Len * 0.65], [spec.r * 0.58, seg2Len]],
        8
      );
      const seg2 = new THREE.Mesh(seg2Geo, this.handMat);
      addInvertedHullOutline(seg2, fingerOutline);
      pip.add(seg2);

      // Soft rounded fingertip!
      const tip = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.60, 8, 6), this.handMat);
      tip.position.set(0, 0, -seg2Len);
      pip.add(tip);

      fingers.push({
        name: spec.name,
        idx,
        side,
        splaySign: spec.xNorm, // negative = toward thumb, positive = toward pinky
        restCurl: spec.restCurl,
        mcp,
        pip,
      });
    });

    // === Articulated Thumb (2 joints, angled organically on inner side!) ===
    const thumbMcp = new THREE.Group();
    thumbMcp.position.set(-side * palmW * 0.48, -palmH * 0.22, -palmL * 0.42);
    thumbMcp.rotation.set(0.08, side * 0.52, -side * 0.35);
    wrist.add(thumbMcp);

    const thumbR = isFemale ? 0.0086 : 0.0114;
    const tSeg1Len = isFemale ? 0.036 : 0.038;
    const tSeg1 = new THREE.Mesh(
      createSculptedLimbGeometry([[thumbR * 1.05, 0], [thumbR * 0.92, tSeg1Len]], 8),
      this.handMat
    );
    addInvertedHullOutline(tSeg1, fingerOutline);
    thumbMcp.add(tSeg1);

    const thumbPip = new THREE.Group();
    thumbPip.position.set(0, 0, -tSeg1Len);
    thumbMcp.add(thumbPip);

    const tSeg2Len = isFemale ? 0.030 : 0.031;
    const tSeg2 = new THREE.Mesh(
      createSculptedLimbGeometry([[thumbR * 0.90, 0], [thumbR * 0.64, tSeg2Len]], 8),
      this.handMat
    );
    addInvertedHullOutline(tSeg2, fingerOutline);
    thumbPip.add(tSeg2);

    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(thumbR * 0.66, 8, 6), this.handMat);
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
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.26, 8), ghostMat);
    upper.rotation.x = Math.PI / 2;
    upper.position.z = -0.14;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.z = -0.29;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.048, 0.30, 8), ghostMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.z = -0.15;
    elbow.add(forearm);

    const wrist = new THREE.Group();
    wrist.position.z = -0.305;
    elbow.add(wrist);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.024, 0.16), ghostMat);
    palm.position.z = -0.08;
    wrist.add(palm);

    return { shoulder, elbow, wrist };
  }

  /**
   * Lock & switch First-Person Arms Viewmodel to match the selected Hero ('male' or 'female'):
   * Rebuilds the gender-specific sculpted arm anatomy, skin shader (SSS + veins vs satin + blush),
   * and 5-finger proportions!
   */
  setHeroGender(gender = 'male') {
    const nextGender = gender === 'female' ? 'female' : 'male';
    const genderChanged = nextGender !== this.heroGender;
    this.heroGender = nextGender;

    // Remove previous external VRM viewmodel if any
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

  /**
   * Synchronize customized Hero appearance (skin tone, jersey sleeve color, trim & gender)
   * directly onto the First-Person Arms Viewmodel!
   */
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
      this.customSkinHex = profile.skinHex;
    }
    if (profile.gender && profile.gender !== this.heroGender) {
      // When switching to Female, default to porcelain ivory if user hadn't explicitly picked a darker tone
      if (profile.gender === 'female' && (!profile.skinHex || profile.skinHex === '#f7c9a2')) {
        this.customSkinHex = '#ffe8dc';
      }
      this.setHeroGender(profile.gender);
    }
    if (this.customSkinHex && this.forearmMat && this.handMat) {
      this.forearmMat.color.set(this.customSkinHex);
      this.handMat.color.set(this.customSkinHex);
    }
  }

  /**
   * Surge Male forearm veins & muscle shadow contrast during explosive actions (Perfect Spike / Jump Serve!)
   */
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
    slot.mat.opacity = 0.46;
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
      let mcpX = -f.restCurl + breathMicro; // Negative X curls fingers gracefully downward toward palm!
      let pipX = -f.restCurl * 1.12 + breathMicro * 0.8;
      let splayY = -f.side * f.splaySign * 0.08;

      if (poseMode === 'RECEIVE_TENSE') {
        // Ten fingers clamped straight & rigidly pressed together for crisp passing platform!
        mcpX = -0.08;
        pipX = -0.10;
        splayY = f.side * f.splaySign * 0.06; // Drawn tightly inward together!
      } else if (poseMode === 'SPIKE_SPLAY_WRAP') {
        // Wide splayed athletic fingers snapping aggressively downward over the volleyball!
        const snap = Math.min(1, spikeProgress * 1.75);
        mcpX = THREE.MathUtils.lerp(0.18, -0.52, snap);
        pipX = THREE.MathUtils.lerp(-0.06, -0.62, snap);
        splayY = -f.side * f.splaySign * (0.36 - snap * 0.10);
      } else if (poseMode === 'SPIKE_WINDUP') {
        // Cocked hand open & tense ready to whip!
        mcpX = 0.14;
        pipX = -0.12;
        splayY = -f.side * f.splaySign * 0.34;
      } else if (poseMode === 'BLOCK') {
        // Fingers rigid & splayed wide skyward to maximize blocking area!
        mcpX = 0.10;
        pipX = -0.05;
        splayY = -f.side * f.splaySign * 0.38;
      } else if (poseMode === 'SET') {
        // Graceful volleyball setting cradle (softly cupped open fingers!)
        mcpX = -0.22;
        pipX = -0.44;
        splayY = -f.side * f.splaySign * 0.26;
      } else if (poseMode === 'DIVE') {
        // Outstretched desperate save hand reaching flat!
        mcpX = 0.06;
        pipX = -0.08;
        splayY = -f.side * f.splaySign * 0.12;
      }

      f.mcp.rotation.x = THREE.MathUtils.lerp(f.mcp.rotation.x, mcpX, lerp);
      f.mcp.rotation.y = THREE.MathUtils.lerp(f.mcp.rotation.y, splayY, lerp);
      f.pip.rotation.x = THREE.MathUtils.lerp(f.pip.rotation.x, pipX, lerp);
    }

    // Articulated Thumb pose
    if (rig.thumb) {
      const s = rig.thumb.side;
      let tY = s * 0.48;
      let tX = -0.14 + breathMicro * 0.5;
      let tPipX = -0.22;
      if (poseMode === 'RECEIVE_TENSE') {
        // Thumbs pressed straight & parallel downward along platform!
        tY = s * 0.14;
        tX = -0.04;
        tPipX = -0.05;
      } else if (poseMode === 'SPIKE_SPLAY_WRAP' || poseMode === 'BLOCK') {
        // Thumb spread wide open for maximum palm coverage!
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

  update(dt, state) {
    this.bumpAnim = Math.max(0, this.bumpAnim - dt * 4.5);
    this.spikeAnim = Math.max(0, this.spikeAnim - dt * 5.2);
    this.tossAnim = Math.max(0, this.tossAnim - dt * 3.8);
    this.setAnim = Math.max(0, this.setAnim - dt * 4.2);
    this.recoilJolt = Math.max(0, this.recoilJolt - dt * 6.5);
    this.exertionBurst = Math.max(0, this.exertionBurst - dt * 1.45);

    const {
      isCrouching,
      isAirborne,
      isBlocking,
      isDiving,
      isHoldingServe,
      isHoldingReceive = false,
      isRightMouseDown = false,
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
      isAirborne ? 0.62 : 0,
      isBlocking ? 0.68 : 0,
      isDiving ? 0.85 : 0
    );
    const exRate = targetExertion > this.exertionLevel ? 14 : 3.2;
    this.exertionLevel = THREE.MathUtils.lerp(this.exertionLevel, targetExertion, Math.min(1, dt * exRate));

    if (this.forearmMat?.userData?.skinUniforms && this.handMat?.userData?.skinUniforms) {
      const ex = this.heroGender === 'male' ? this.exertionLevel : 0.0;
      this.forearmMat.userData.skinUniforms.uExertion.value = ex;
      this.handMat.userData.skinUniforms.uExertion.value = ex;
      if (this.heroGender === 'male') {
        // Dynamically bulge procedural veins & dorsal tendons in 3D normal-mapped lighting!
        const armNS = 0.95 + ex * 0.98;
        const handNS = 1.05 + ex * 1.12;
        this.forearmMat.normalScale.set(armNS, armNS);
        this.handMat.normalScale.set(handNS, handNS);
      }
    }

    // === 2. Living Camera-Turn & Movement Inertia Sway (Hand Sway!) ===
    const swayGain = isBlocking ? 0.35 : 1.0;
    const targetSwayX = THREE.MathUtils.clamp(-lookDeltaX * 0.00055 - localVelX * 0.0042, -0.055, 0.055) * swayGain;
    const targetSwayY = THREE.MathUtils.clamp(lookDeltaY * 0.00048 - Math.abs(localVelZ) * 0.0016, -0.045, 0.045) * swayGain;
    const targetSwayZ = THREE.MathUtils.clamp(localVelZ * 0.0032, -0.032, 0.032) * swayGain;
    const targetRotY = THREE.MathUtils.clamp(-lookDeltaX * 0.0014, -0.14, 0.14) * swayGain;
    const targetRotX = THREE.MathUtils.clamp(-lookDeltaY * 0.0012, -0.10, 0.10) * swayGain;
    const targetRotZ = THREE.MathUtils.clamp(-localVelX * 0.011 - lookDeltaX * 0.0008, -0.11, 0.11) * swayGain;

    const swayLerp = Math.min(1, dt * 11.5);
    this.swayPos.x = THREE.MathUtils.lerp(this.swayPos.x, targetSwayX, swayLerp);
    this.swayPos.y = THREE.MathUtils.lerp(this.swayPos.y, targetSwayY, swayLerp);
    this.swayPos.z = THREE.MathUtils.lerp(this.swayPos.z, targetSwayZ, swayLerp);
    this.swayRot.x = THREE.MathUtils.lerp(this.swayRot.x, targetRotX, swayLerp);
    this.swayRot.y = THREE.MathUtils.lerp(this.swayRot.y, targetRotY, swayLerp);
    this.swayRot.z = THREE.MathUtils.lerp(this.swayRot.z, targetRotZ, swayLerp);

    // Multi-harmonic natural breathing micro-float on the whole upper-body viewmodel
    const breathPrimary = Math.sin(time * 2.15);
    const breathHarmonic = Math.sin(time * 4.3 + 0.6) * 0.25;
    const breathWave = breathPrimary + breathHarmonic;

    this.swayGroup.position.set(
      this.swayPos.x,
      this.swayPos.y + breathWave * 0.0055,
      this.swayPos.z
    );
    this.swayGroup.rotation.set(
      this.swayRot.x + breathWave * 0.012,
      this.swayRot.y,
      this.swayRot.z
    );

    // === 3. Resolve Current Animator State Machine State ===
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

    // Subtle organic breathing + running stride bob
    const breathY = breathWave * 0.0065;
    const breathRot = breathWave * 0.022;
    const bobX = Math.sin(time * 8.6) * 0.014 * moveSpeedRatio;
    const bobY = Math.abs(Math.cos(time * 8.6)) * 0.016 * moveSpeedRatio;
    const runSwing = Math.sin(time * 8.6) * 0.065 * moveSpeedRatio;

    // Default IDLE poses (Shoulder pos/rot + Elbow bend + Wrist curl)
    let lx = -0.34, ly = -0.38 + breathY, lz = -0.06;
    let rx = 0.34, ry = -0.38 + breathY, rz = -0.06;
    let lRotX = 0.14 + breathRot + runSwing, lRotY = -0.22, lRotZ = 0.06;
    let rRotX = 0.14 + breathRot - runSwing, rRotY = 0.22, rRotZ = -0.06;
    let lElbowX = 0.34, lElbowY = -0.18;
    let rElbowX = 0.34, rElbowY = 0.18;
    let lWristX = -0.06, rWristX = -0.06;

    // Finger pose modes for Left & Right hands
    let leftFingerMode = 'IDLE';
    let rightFingerMode = 'IDLE';
    let spikeProgress = 0;

    if (isBlocking) {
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
      lElbowX = 0.06;
      rElbowX = 0.06;
      lElbowY = 0;
      rElbowY = 0;
      lWristX = 0.18;
      rWristX = 0.18;
      leftFingerMode = 'BLOCK';
      rightFingerMode = 'BLOCK';
    } else if (isDiving) {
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
      lElbowX = 0.04;
      rElbowX = 0.04;
      lElbowY = -0.06;
      rElbowY = 0.06;
      lWristX = -0.18;
      rWristX = -0.18;
      leftFingerMode = 'DIVE';
      rightFingerMode = 'DIVE';
    } else if (isHoldingServe) {
      lx = -0.15;
      ly = -0.24 - tossCharge * 0.16;
      lz = -0.28;
      lRotX = 0.18 - tossCharge * 0.32;
      lRotY = -0.16;
      lElbowX = 0.22;
      lWristX = 0.25;

      rx = 0.36;
      ry = -0.24 + tossCharge * 0.14;
      rz = 0.04;
      rRotX = -0.12 + tossCharge * 0.28;
      rRotY = 0.14;
      rElbowX = 0.45;
      leftFingerMode = 'SET';
      rightFingerMode = tossCharge > 0.2 ? 'SPIKE_WINDUP' : 'IDLE';
    } else if (isAirborne) {
      lx = -0.24;
      ly = -0.14;
      lz = -0.26;
      lRotX = 0.52;
      lRotY = -0.22;
      lElbowX = 0.18;

      rx = 0.30;
      ry = 0.16;
      rz = -0.02;
      rRotX = 0.85;
      rRotY = 0.24;
      rRotZ = -0.28;
      rElbowX = 0.92;
      rWristX = 0.32;
      leftFingerMode = 'IDLE';
      rightFingerMode = 'SPIKE_WINDUP';
    } else if (isReceiveReady) {
      const reachX = lateralReach * (isHoldingReceive ? 0.34 : 0.26);
      lx = -0.085 + reachX;
      rx = 0.085 + reachX;
      ly = isHoldingReceive ? -0.24 : -0.27;
      ry = isHoldingReceive ? -0.24 : -0.27;
      lz = isHoldingReceive ? -0.28 : -0.24;
      rz = isHoldingReceive ? -0.28 : -0.24;
      lRotX = isHoldingReceive ? 0.34 : 0.26;
      rRotX = isHoldingReceive ? 0.34 : 0.26;
      lRotY = -0.34 - lateralReach * 0.30;
      rRotY = 0.34 - lateralReach * 0.30;
      lRotZ = -lateralReach * 0.42;
      rRotZ = -lateralReach * 0.42;
      lElbowX = 0.05;
      rElbowX = 0.05;
      lElbowY = -0.14;
      rElbowY = 0.14;
      lWristX = -0.35;
      rWristX = -0.35;
      leftFingerMode = 'RECEIVE_TENSE';
      rightFingerMode = 'RECEIVE_TENSE';
    } else {
      const reachX = lateralReach * 0.22;
      lx += reachX + bobX;
      rx += reachX + bobX;
      ly -= bobY;
      ry -= bobY;
      lRotZ += -lateralReach * 0.26;
      rRotZ += -lateralReach * 0.26;
    }

    // === 4. Overlay Active One-Shot Animations ===
    if (this.bumpAnim > 0) {
      const s = Math.sin(this.bumpAnim * Math.PI);
      lx = THREE.MathUtils.lerp(lx, -0.075 + lateralReach * 0.28, s);
      rx = THREE.MathUtils.lerp(rx, 0.075 + lateralReach * 0.28, s);
      ly += s * 0.22;
      ry += s * 0.22;
      lz -= s * 0.16;
      rz -= s * 0.16;
      lRotX += s * 0.68;
      rRotX += s * 0.68;
      lRotY = THREE.MathUtils.lerp(lRotY, -0.32, s);
      rRotY = THREE.MathUtils.lerp(rRotY, 0.32, s);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.04, s);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.04, s);
      lWristX = THREE.MathUtils.lerp(lWristX, -0.42, s);
      rWristX = THREE.MathUtils.lerp(rWristX, -0.42, s);
      leftFingerMode = 'RECEIVE_TENSE';
      rightFingerMode = 'RECEIVE_TENSE';
    }

    if (this.spikeAnim > 0) {
      const p = 1 - this.spikeAnim;
      spikeProgress = p;
      const swing = Math.sin(p * Math.PI);
      rx = THREE.MathUtils.lerp(0.30, 0.03 + this.wristSnapDir * 0.15, swing);
      ry = THREE.MathUtils.lerp(0.24, -0.28, p);
      rz = -0.14 - swing * 0.34;
      rRotX = THREE.MathUtils.lerp(1.18, -0.82, p);
      rRotY = 0.20 * swing + this.wristSnapDir * 0.85 * swing;
      rRotZ = -this.wristSnapDir * 0.62 * swing;
      rElbowX = THREE.MathUtils.lerp(0.95, 0.05, Math.min(1, p * 1.6));
      rWristX = THREE.MathUtils.lerp(0.35, -0.82, Math.min(1, p * 1.8));
      ly = THREE.MathUtils.lerp(ly, -0.42, p);
      lRotX = THREE.MathUtils.lerp(lRotX, -0.25, p);
      rightFingerMode = 'SPIKE_SPLAY_WRAP';
    }

    if (this.tossAnim > 0) {
      const s = Math.sin(this.tossAnim * Math.PI);
      ly += s * 0.28;
      lz -= s * 0.14;
      lRotX += s * 0.58;
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.08, s);
      lWristX = THREE.MathUtils.lerp(lWristX, 0.45, s);
      leftFingerMode = 'SET';
    }

    if (this.setAnim > 0) {
      const s = Math.sin(this.setAnim * Math.PI);
      lx = THREE.MathUtils.lerp(lx, -0.16, s);
      rx = THREE.MathUtils.lerp(rx, 0.16, s);
      ly += s * 0.38;
      ry += s * 0.38;
      lz -= s * 0.22;
      rz -= s * 0.22;
      lRotX += s * 0.88;
      rRotX += s * 0.88;
      lRotY = THREE.MathUtils.lerp(lRotY, -0.42, s);
      rRotY = THREE.MathUtils.lerp(rRotY, 0.42, s);
      lElbowX = THREE.MathUtils.lerp(0.75, 0.08, s);
      rElbowX = THREE.MathUtils.lerp(0.75, 0.08, s);
      lWristX = THREE.MathUtils.lerp(0.45, -0.25, s);
      rWristX = THREE.MathUtils.lerp(0.45, -0.25, s);
      leftFingerMode = 'SET';
      rightFingerMode = 'SET';
    }

    // 5. Tactile Recoil Jolt & Vibration on Fast Impacts
    if (this.recoilJolt > 0.01) {
      const vib = Math.sin(performance.now() * 0.12) * 0.024 * this.recoilJolt;
      const pushBack = this.recoilJolt * 0.13;
      lz += pushBack;
      rz += pushBack;
      lx += vib;
      rx -= vib;
      ly -= this.recoilJolt * 0.04;
      ry -= this.recoilJolt * 0.04;
      lRotX -= this.recoilJolt * 0.22;
      rRotX -= this.recoilJolt * 0.22;
    }

    const lerpAmt = Math.min(1, dt * 18);
    this._targetLeftPos.set(lx, ly, lz);
    this._targetRightPos.set(rx, ry, rz);
    this.leftRig.shoulder.position.lerp(this._targetLeftPos, lerpAmt);
    this.rightRig.shoulder.position.lerp(this._targetRightPos, lerpAmt);

    this.leftRig.shoulder.rotation.x = THREE.MathUtils.lerp(this.leftRig.shoulder.rotation.x, lRotX, lerpAmt);
    this.leftRig.shoulder.rotation.y = THREE.MathUtils.lerp(this.leftRig.shoulder.rotation.y, lRotY, lerpAmt);
    this.leftRig.shoulder.rotation.z = THREE.MathUtils.lerp(this.leftRig.shoulder.rotation.z, lRotZ, lerpAmt);
    this.leftRig.elbow.rotation.x = THREE.MathUtils.lerp(this.leftRig.elbow.rotation.x, lElbowX, lerpAmt);
    this.leftRig.elbow.rotation.y = THREE.MathUtils.lerp(this.leftRig.elbow.rotation.y, lElbowY, lerpAmt);
    this.leftRig.wrist.rotation.x = THREE.MathUtils.lerp(this.leftRig.wrist.rotation.x, lWristX, lerpAmt);

    this.rightRig.shoulder.rotation.x = THREE.MathUtils.lerp(this.rightRig.shoulder.rotation.x, rRotX, lerpAmt);
    this.rightRig.shoulder.rotation.y = THREE.MathUtils.lerp(this.rightRig.shoulder.rotation.y, rRotY, lerpAmt);
    this.rightRig.shoulder.rotation.z = THREE.MathUtils.lerp(this.rightRig.shoulder.rotation.z, rRotZ, lerpAmt);
    this.rightRig.elbow.rotation.x = THREE.MathUtils.lerp(this.rightRig.elbow.rotation.x, rElbowX, lerpAmt);
    this.rightRig.elbow.rotation.y = THREE.MathUtils.lerp(this.rightRig.elbow.rotation.y, rElbowY, lerpAmt);
    this.rightRig.wrist.rotation.x = THREE.MathUtils.lerp(this.rightRig.wrist.rotation.x, rWristX, lerpAmt);

    // Update all 10 articulated fingers + thumbs!
    this._updateFingers(this.leftRig, leftFingerMode, dt, time, spikeProgress);
    this._updateFingers(this.rightRig, rightFingerMode, dt, time, spikeProgress);

    // Mirror procedural joint state to optional imported external character skeleton bones if loaded!
    if (this.externalModelRoot) {
      const b = this.externalBones;
      if (b.lUpper) b.lUpper.rotation.set(lRotX, lRotY, lRotZ);
      if (b.lLower) b.lLower.rotation.x = lElbowX;
      if (b.lHand) b.lHand.rotation.x = lWristX;
      if (b.rUpper) b.rUpper.rotation.set(rRotX, rRotY, rRotZ);
      if (b.rLower) b.rLower.rotation.x = rElbowX;
      if (b.rHand) b.rHand.rotation.x = rWristX;
    }

    // Trigger white dive wind-slash on dive initiation!
    if (isDiving && !this.wasDiving) {
      this.slashAnim = 1.0;
      this.slashMode = 'dive';
      this.triggerExertion(0.9);
    }
    this.wasDiving = isDiving;

    // Spawn Semi-Transparent Arm Afterimages during Spike Swing & Dive Save!
    this._afterimageSpawnTimer -= dt;
    if (this.spikeAnim > 0.14 && this._afterimageSpawnTimer <= 0) {
      this._afterimageSpawnTimer = 0.022;
      this._spawnAfterimage(this.rightRig, this.wristSnapDir !== 0 ? 0xfacc15 : 0xfffbeb, 0.18);
    } else if (isDiving && this._afterimageSpawnTimer <= 0) {
      this._afterimageSpawnTimer = 0.036;
      this._spawnAfterimage(this.leftRig, 0xbae6fd, 0.20);
      this._spawnAfterimage(this.rightRig, 0xbae6fd, 0.20);
    }

    // Fade & slightly trail existing afterimages
    for (const g of this.afterimages) {
      if (g.life > 0) {
        g.life = Math.max(0, g.life - dt);
        if (g.life <= 0) {
          g.rig.shoulder.visible = false;
        } else {
          const frac = g.life / g.maxLife;
          g.mat.opacity = frac * 0.44;
          g.rig.shoulder.position.z += dt * 0.25;
        }
      }
    }

    // Animate White Wind-Pressure Slash Arc (白色風壓弧線!)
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
