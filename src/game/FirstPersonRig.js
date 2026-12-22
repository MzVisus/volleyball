import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';

/**
 * First-Person Anime Arms Viewmodel + Volleyball Arm Animation State Machine
 *
 * Features:
 * 1. Articulated Upper-Arm -> Elbow -> Forearm -> Wrist -> Palm + Fingers Cel-Shaded Viewmodel
 *    with bold black Inverted-Hull Outlines mounted under Main Camera (zero clipping!).
 * 2. Optional Custom 3D Anime Character Loader (`public/models/manifest.json` for .glb/.gltf/.fbx):
 *    Automatically hides Head/Torso/Legs, keeps only Left/Right Upper Arms, Forearms & Hands,
 *    applies our custom Cel-Shaded Toon Shader + Black Outlines, and binds its bones to the State Machine!
 * 3. Explicit Volleyball Animator State Machine (Procedural IK / Joint Lerp):
 *    - IDLE       : Natural breathing sway & athletic ready guard
 *    - BUMP       : Both forearms pressed tightly together into an angled passing platform + crisp upward lift
 *    - SET        : Both elbows flared high above forehead, palms cupped inward + crisp upward finger push
 *    - SPIKE      : Left guide arm raised, right arm cocked back like a bow -> explosive overhead whip + wrist snap
 *    - DIVE       : Full-reach outstretched forward floor lunge
 *    - BLOCK      : Twin straight vertical arms & open palms above the net
 *    - SERVE_HOLD : Left hand holds toss ball, right arm cocked back
 * 4. Semi-transparent Arm Afterimages + White Wind-Pressure Slash Arcs on Spike & Dive!
 */
export class FirstPersonRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    camera.add(this.root);

    this.animState = 'IDLE'; // 'IDLE' | 'BUMP' | 'SET' | 'SPIKE' | 'DIVE' | 'BLOCK' | 'SERVE_HOLD'

    const skinMat = createCelMaterial({
      color: 0xf7c9a2,
      bands: 3,
      shadowTint: 0x6b4d68,
      rimStrength: 0.44,
      specStrength: 0.05,
    });
    const sleeveMat = createCelMaterial({
      color: 0x0ea5e9,
      bands: 3,
      shadowTint: 0x26386b,
      rimStrength: 0.42,
    });
    const trimMat = createCelMaterial({
      color: 0xfacc15,
      bands: 2,
      shadowTint: 0x7c5814,
      rimStrength: 0.3,
    });
    const wristBandMat = createCelMaterial({
      color: 0xffffff,
      bands: 2,
      shadowTint: 0x47557a,
      rimStrength: 0.25,
    });
    const fpOutline = { color: 0x090d16, thickness: 0.0085, distanceScale: 0 };

    // Build full articulated Upper-Arm -> Elbow -> Forearm -> Wrist -> Palm + Fingers rig!
    const createArticulatedArm = (side, withOutline = true, customMat = null) => {
      const mSkin = customMat || skinMat;
      const mSleeve = customMat || sleeveMat;
      const mTrim = customMat || trimMat;
      const mBand = customMat || wristBandMat;

      // 1. Shoulder / Upper-Arm Pivot
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.33, -0.38, -0.06);

      // Jersey short sleeve + yellow anime team trim
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.056, 0.19, 12), mSleeve);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, 0, -0.06);
      if (withOutline) addInvertedHullOutline(sleeve, fpOutline);
      shoulder.add(sleeve);

      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 12), mTrim);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 0, -0.155);
      if (withOutline) addInvertedHullOutline(trim, fpOutline);
      shoulder.add(trim);

      // Bare upper arm extending to elbow
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.054, 0.14, 12), mSkin);
      upperArm.rotation.x = Math.PI / 2;
      upperArm.position.set(0, 0, -0.22);
      if (withOutline) addInvertedHullOutline(upperArm, fpOutline);
      shoulder.add(upperArm);

      // 2. Elbow Pivot -> Forearm + Wrist Tape
      const elbow = new THREE.Group();
      elbow.position.set(0, 0, -0.28);
      shoulder.add(elbow);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 8), mSkin);
      if (withOutline) addInvertedHullOutline(elbowJoint, fpOutline);
      elbow.add(elbowJoint);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.049, 0.30, 12), mSkin);
      forearm.rotation.x = Math.PI / 2;
      forearm.position.set(0, 0, -0.15);
      if (withOutline) addInvertedHullOutline(forearm, fpOutline);
      elbow.add(forearm);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.048, 12), mBand);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0, -0.27);
      if (withOutline) addInvertedHullOutline(band, fpOutline);
      elbow.add(band);

      // 3. Wrist Pivot -> Palm + Articulated Fingers + Thumb
      const wrist = new THREE.Group();
      wrist.position.set(0, 0, -0.31);
      elbow.add(wrist);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.032, 0.095), mSkin);
      palm.position.set(0, 0, -0.048);
      if (withOutline) addInvertedHullOutline(palm, fpOutline);
      wrist.add(palm);

      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.024, 0.072), mSkin);
      fingers.position.set(0, -0.004, -0.125);
      fingers.rotation.x = -0.14;
      if (withOutline) addInvertedHullOutline(fingers, fpOutline);
      wrist.add(fingers);

      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.056), mSkin);
      thumb.position.set(-side * 0.052, -0.004, -0.055);
      thumb.rotation.y = side * 0.42;
      if (withOutline) addInvertedHullOutline(thumb, fpOutline);
      wrist.add(thumb);

      return { shoulder, elbow, wrist, fingers };
    };

    this.leftRig = createArticulatedArm(-1);
    this.rightRig = createArticulatedArm(1);
    this.leftArm = this.leftRig.shoulder;
    this.rightArm = this.rightRig.shoulder;

    this.proceduralGroup = new THREE.Group();
    this.proceduralGroup.add(this.leftArm, this.rightArm);
    this.root.add(this.proceduralGroup);

    // Optional External Imported 3D Model Viewmodel (.glb / .gltf / .fbx from public/models/manifest.json)
    this.externalModelRoot = null;
    this.externalBones = { lUpper: null, lLower: null, lHand: null, rUpper: null, rLower: null, rHand: null };
    this._tryLoadCustomModel();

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
      const ghostRig = createArticulatedArm(1, false, ghostMat);
      ghostRig.shoulder.visible = false;
      this.root.add(ghostRig.shoulder);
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
    this.root.add(this.slashGroup);

    // Animation timers
    this.bumpAnim = 0;
    this.spikeAnim = 0;
    this.tossAnim = 0;
    this.setAnim = 0;
    this.slashAnim = 0;
    this.slashMode = 'spike'; // 'spike' | 'dive'
    this.wasDiving = false;
    this.recoilJolt = 0;
    this.wristSnapDir = 0;
  }

  /**
   * Automatically scans `public/models/manifest.json` for an imported anime character (.glb/.gltf/.fbx).
   * If configured, clones it under Main Camera, hides Head/Torso/Legs, keeps only Arms & Hands,
   * converts all kept meshes to our custom Anime Toon Shader + Black Outlines, and binds arm bones!
   */
  async _tryLoadCustomModel() {
    try {
      const res = await fetch('./models/manifest.json', { cache: 'no-store' });
      if (!res.ok) return;
      const manifest = await res.json();
      const file = manifest && typeof manifest.characterModel === 'string' ? manifest.characterModel.trim() : '';
      if (!file) return;

      const url = `./models/${file}`;
      const isFbx = file.toLowerCase().endsWith('.fbx');
      let model = null;

      if (isFbx) {
        const loader = new FBXLoader();
        model = await loader.loadAsync(url);
        model.scale.setScalar(0.01);
      } else {
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(url);
        model = gltf.scene;
      }

      if (!model) return;

      const hidePattern = /(head|face|hair|eye|brow|mouth|neck|torso|chest|spine|body|pelvis|hip|leg|thigh|calf|shin|foot|shoe|shorts|skirt)/i;
      const keepArmPattern = /(arm|hand|wrist|finger|thumb|sleeve|shoulder|forearm|elbow)/i;

      model.traverse((obj) => {
        if (obj.isBone) {
          const n = obj.name.toLowerCase();
          if (n.includes('left') || n.includes('_l') || n.includes('.l')) {
            if (n.includes('upper') || n.includes('arm') && !n.includes('fore')) this.externalBones.lUpper ||= obj;
            if (n.includes('fore') || n.includes('lower')) this.externalBones.lLower ||= obj;
            if (n.includes('hand') || n.includes('wrist')) this.externalBones.lHand ||= obj;
          } else if (n.includes('right') || n.includes('_r') || n.includes('.r')) {
            if (n.includes('upper') || n.includes('arm') && !n.includes('fore')) this.externalBones.rUpper ||= obj;
            if (n.includes('fore') || n.includes('lower')) this.externalBones.rLower ||= obj;
            if (n.includes('hand') || n.includes('wrist')) this.externalBones.rHand ||= obj;
          }
        }
        if (obj.isMesh) {
          const n = obj.name || '';
          if (hidePattern.test(n) && !keepArmPattern.test(n)) {
            obj.visible = false;
            return;
          }
          // Apply Anime Cel-Shaded Toon Shader + Bold Black Inverted Hull Outline!
          const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          obj.material = createCelMaterial({
            color: srcMat?.color ? srcMat.color.getHex() : 0xffffff,
            map: srcMat?.map || null,
            bands: 3,
            rimStrength: 0.42,
          });
          addInvertedHullOutline(obj, { color: 0x090d16, thickness: 0.0085, distanceScale: 0 });
        }
      });

      model.position.set(0, -1.52, 0.14);
      model.rotation.y = Math.PI;
      this.externalModelRoot = model;
      this.root.add(model);
      this.proceduralGroup.visible = false;
    } catch {
      // No external model imported yet — seamlessly uses our articulated cel-shaded Anime FPS Arms!
    }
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
    slot.mat.opacity = 0.48;
    slot.rig.shoulder.visible = true;
    slot.maxLife = maxLife;
    slot.life = maxLife;
  }

  triggerRecoilJolt(intensity = 1.0) {
    this.recoilJolt = Math.min(1.5, Math.max(this.recoilJolt, intensity));
  }

  triggerBump() {
    this.bumpAnim = 1.0;
    this.animState = 'BUMP';
  }

  triggerSpike(wristDir = 0) {
    this.spikeAnim = 1.0;
    this.wristSnapDir = wristDir;
    this.slashAnim = 1.0;
    this.slashMode = 'spike';
    this.animState = 'SPIKE';
  }

  triggerToss() {
    this.tossAnim = 1.0;
    this.animState = 'SERVE_HOLD';
  }

  triggerSet() {
    this.setAnim = 1.0;
    this.animState = 'SET';
  }

  update(dt, state) {
    this.bumpAnim = Math.max(0, this.bumpAnim - dt * 4.5);
    this.spikeAnim = Math.max(0, this.spikeAnim - dt * 5.2);
    this.tossAnim = Math.max(0, this.tossAnim - dt * 3.8);
    this.setAnim = Math.max(0, this.setAnim - dt * 4.2);
    this.recoilJolt = Math.max(0, this.recoilJolt - dt * 6.5);

    const {
      isCrouching,
      isAirborne,
      isBlocking,
      isDiving,
      isHoldingServe,
      isHoldingReceive = false,
      tossCharge = 0,
      lateralReach = 0,
      blockShift = 0,
      moveSpeedRatio = 0,
      time = 0,
    } = state;

    // === Resolve Current Animator State Machine State ===
    if (this.spikeAnim > 0) this.animState = 'SPIKE';
    else if (this.setAnim > 0) this.animState = 'SET';
    else if (this.bumpAnim > 0) this.animState = 'BUMP';
    else if (isDiving) this.animState = 'DIVE';
    else if (isBlocking) this.animState = 'BLOCK';
    else if (isHoldingServe) this.animState = 'SERVE_HOLD';
    else if (isCrouching || isHoldingReceive) this.animState = 'BUMP';
    else if (isAirborne) this.animState = 'SPIKE';
    else this.animState = 'IDLE';

    // Subtle idle breathing + running stride bob
    const breathY = Math.sin(time * 2.4) * 0.008;
    const breathRot = Math.sin(time * 2.4) * 0.025;
    const bobX = Math.sin(time * 8.5) * 0.012 * moveSpeedRatio;
    const bobY = Math.abs(Math.cos(time * 8.5)) * 0.014 * moveSpeedRatio;

    // Default IDLE poses (Shoulder pos/rot + Elbow bend + Wrist curl)
    let lx = -0.34, ly = -0.38 + breathY, lz = -0.06;
    let rx = 0.34, ry = -0.38 + breathY, rz = -0.06;
    let lRotX = 0.14 + breathRot, lRotY = -0.22, lRotZ = 0.06;
    let rRotX = 0.14 + breathRot, rRotY = 0.22, rRotZ = -0.06;
    let lElbowX = 0.32, lElbowY = -0.18;
    let rElbowX = 0.32, rElbowY = 0.18;
    let lWristX = -0.08, rWristX = -0.08;

    if (isBlocking) {
      // BLOCK: Twin straight arms & open palms reaching straight up above the net!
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
    } else if (isDiving) {
      // DIVE: Both arms fully locked & outstretched forward for floor lunge!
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
    } else if (isHoldingServe) {
      // SERVE_HOLD: Left hand cradles ball forward, right arm cocked back!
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
    } else if (isAirborne) {
      // SPIKE WIND-UP (Bow-and-Arrow): Left guide arm aims at ball, right elbow cocks high behind!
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
      rElbowX = 0.92; // Bent back ready to whip!
      rWristX = 0.32;
    } else if (isCrouching || isHoldingReceive) {
      // BUMP PLATFORM: Forearms pressed tightly together into unified angled receive platform!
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
      // Straight locked elbows & thumbs pressed down for crisp volleyball bump platform!
      lElbowX = 0.05;
      rElbowX = 0.05;
      lElbowY = -0.14;
      rElbowY = 0.14;
      lWristX = -0.35;
      rWristX = -0.35;
    } else {
      // IDLE / RUNNING READY
      const reachX = lateralReach * 0.22;
      lx += reachX + bobX;
      rx += reachX + bobX;
      ly -= bobY;
      ry -= bobY;
      lRotZ += -lateralReach * 0.26;
      rRotZ += -lateralReach * 0.26;
    }

    // === Overlay Active One-Shot Animations ===
    // 1. BUMP SWING (Forearms clamp together & lift smoothly upward!)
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
    }

    // 2. SPIKE WHIP SWING (Right shoulder whips overhead, elbow snaps straight, wrist snaps down/sideways!)
    if (this.spikeAnim > 0) {
      const p = 1 - this.spikeAnim;
      const swing = Math.sin(p * Math.PI);
      rx = THREE.MathUtils.lerp(0.30, 0.03 + this.wristSnapDir * 0.15, swing);
      ry = THREE.MathUtils.lerp(0.24, -0.28, p);
      rz = -0.14 - swing * 0.34;
      rRotX = THREE.MathUtils.lerp(1.18, -0.82, p);
      rRotY = 0.20 * swing + this.wristSnapDir * 0.85 * swing;
      rRotZ = -this.wristSnapDir * 0.62 * swing;
      rElbowX = THREE.MathUtils.lerp(0.95, 0.05, Math.min(1, p * 1.6)); // Explosive elbow whip!
      rWristX = THREE.MathUtils.lerp(0.35, -0.78, Math.min(1, p * 1.8)); // Crisp downward palm-wrap snap!
      // Left arm pulls cleanly down for athletic counter-rotation
      ly = THREE.MathUtils.lerp(ly, -0.42, p);
      lRotX = THREE.MathUtils.lerp(lRotX, -0.25, p);
    }

    // 3. SERVE TOSS MOTION
    if (this.tossAnim > 0) {
      const s = Math.sin(this.tossAnim * Math.PI);
      ly += s * 0.28;
      lz -= s * 0.14;
      lRotX += s * 0.58;
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.08, s);
      lWristX = THREE.MathUtils.lerp(lWristX, 0.45, s);
    }

    // 4. OVERHAND SET / TIP PUSH (Both elbows flare wide above forehead, palms push cleanly up!)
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
    }

    // 5. TACTILE RECOIL JOLT & VIBRATION ON FAST IMPACTS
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
    // Apply smooth joint interpolation to procedural articulated rig
    this.leftRig.shoulder.position.lerp(new THREE.Vector3(lx, ly, lz), lerpAmt);
    this.rightRig.shoulder.position.lerp(new THREE.Vector3(rx, ry, rz), lerpAmt);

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
          g.mat.opacity = frac * 0.46;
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
        this.slashMainMat.opacity = Math.min(0.95, fade * 1.15);
        this.slashSubMat.opacity = Math.min(0.75, fade * 0.85);

        if (this.slashMode === 'spike') {
          this.slashGroup.position.set(
            0.10 + this.wristSnapDir * 0.12 - p * 0.14,
            0.08 - p * 0.28,
            -0.68 - p * 0.12
          );
          this.slashGroup.rotation.set(
            0.35 + p * 0.65,
            -0.38 + this.wristSnapDir * 0.45,
            -0.55 - p * 1.15 + this.wristSnapDir * 0.4
          );
          this.slashGroup.scale.setScalar(0.82 + p * 0.48);
        } else {
          this.slashGroup.position.set(0, -0.22 + p * 0.06, -0.62 - p * 0.26);
          this.slashGroup.rotation.set(1.22, 0, Math.PI * 0.5);
          this.slashGroup.scale.set(1.15 + p * 0.45, 0.9 + p * 0.3, 1.0);
        }
      }
    }
  }
}
