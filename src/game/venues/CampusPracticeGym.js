import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createBallCart,
  createCrowdController,
  createFoldingChair,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #2: CampusPracticeGym (② 一般校園練習場 — 室內場・新增)
 * - Classic Taiwanese/Japanese school old gymnasium vibe for after-school varsity/club practice!
 * - Subtly worn honey-maple hardwood floorboards with scuffed sneaker marks
 * - High clerestory windows on BOTH left & right walls pouring warm afternoon light inside
 * - Court-side rolling volleyball carts (球車), folding chairs (折疊椅), wooden bench & scattered students
 */

function createWornWoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  // Richer deep honey-amber hardwood tone so warm angled sunlight & white-yellow-blue ball pop with crisp 3D contrast!
  ctx.fillStyle = '#a8652d';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 18;
  for (let y = 0; y < 512; y += plankH) {
    for (let x = 0; x < 512; x += 128) {
      const shade = (Math.random() - 0.5) * 30;
      const r = Math.min(255, Math.max(0, 176 + shade));
      const g = Math.min(255, Math.max(0, 110 + shade * 0.78));
      const b = Math.min(255, Math.max(0, 52 + shade * 0.52));
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      const off = ((y / plankH) % 2) * 64;
      ctx.fillRect((x + off) % 512, y, 128, plankH - 1);
      ctx.fillStyle = 'rgba(72, 38, 14, 0.34)';
      ctx.fillRect((x + off) % 512, y, 2, plankH);
    }
    ctx.fillStyle = 'rgba(58, 30, 10, 0.36)';
    ctx.fillRect(0, y + plankH - 1.5, 512, 1.5);
  }
  // Subtle polished varnish streaks & sneaker scuff marks
  for (let i = 0; i < 52; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,210,0.09)' : 'rgba(42,22,8,0.11)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 28, 3 + Math.random() * 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CampusPracticeGym {
  constructor(scene, options = {}) {
    this.id = options.id || 'campus_practice_gym';
    this.displayName = options.displayName || '學校體育館（日・陽光＋燈炫）';
    this.isNight = Boolean(options.isNight);
    this.isDim = Boolean(options.isDim);
    this.enableWindowGlare = options.enableWindowGlare !== false && !this.isNight;
    this.enableLampGlare = options.enableLampGlare !== false;

    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.lightFixturePositions = [];
    this.windowGlareSources = []; // High side clerestory sunlit window emitters (Daytime + Window Glare ONLY!)
    this._daytimeSunObjects = []; // Sun shafts & floor sunlit patches (hidden on Night variants!)

    this._buildLighting();
    this._buildSchoolGymShell();
    this._buildFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x475569, padColor: 0x0284c7, tapeColor: 0xffffff });
    this._buildPracticeProps();
    this._buildScoreboard();
    this._buildWatchingStudents();
  }

  _buildLighting() {
    const bgHex = this.isDim ? 0x080d17 : this.isNight ? 0x101827 : 0x243040;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 36, 82);

    // Comfortable, natural School Gym brightness (Day = warm afternoon | Night = crisp overhead | Dim = moody old dark gym!)
    const hemi = new THREE.HemisphereLight(
      this.isDim ? 0x9db4cc : this.isNight ? 0xdbeafe : 0xfff4dc,
      this.isDim ? 0x0e131d : this.isNight ? 0x1e2533 : 0x342317,
      this.isDim ? 0.34 : this.isNight ? 0.64 : 0.72
    );
    this.group.add(hemi);

    const key = new THREE.DirectionalLight(
      this.isDim ? 0xffe4ad : this.isNight ? 0xf0f7ff : 0xffdfab,
      this.isDim ? 0.68 : this.isNight ? 1.18 : 1.32
    );
    key.position.set(this.isNight ? 0 : -16.5, this.isNight ? 14.5 : 11.2, this.isNight ? 4.0 : 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 50;
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 18;
    key.shadow.camera.bottom = -18;
    key.shadow.bias = -0.0005;
    this.group.add(key);

    const fill = new THREE.DirectionalLight(
      this.isDim ? 0x64748b : 0xc2dcf8,
      this.isDim ? 0.14 : this.isNight ? 0.28 : 0.34
    );
    fill.position.set(14, 12, -8);
    this.group.add(fill);

    // Minimal 4-fixture school gym ceiling fluorescent lamps (dim aging yellow on dim gym, bright crisp on glare gym!)
    const lampColor = this.isDim ? 0xc2b280 : this.enableLampGlare ? 0xffffff : 0xe2e8f0;
    const lampMat = new THREE.MeshBasicMaterial({ color: lampColor });
    const frameMat = createCelMaterial({ color: 0x334155, bands: 2 });
    [-5.5, 5.5].forEach((z) => {
      [-3.8, 3.8].forEach((x) => {
        if (this.enableLampGlare) {
          this.lightFixturePositions.push(new THREE.Vector3(x, 10.6, z));
        }
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.20, 0.56), frameMat);
        body.position.set(x, 10.74, z);
        const tube = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.40), lampMat);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(x, 10.62, z);
        this.group.add(body, tube);
      });
    });
  }

  _buildSchoolGymShell() {
    // Classic Cream Upper Wall + Sage/Wood Lower Wainscoting!
    const upperWallMat = createCelMaterial({ color: 0xe6dfd3, bands: 2, shadowTint: 0x6b7280, rimStrength: 0.05 });
    const lowerWallMat = createCelMaterial({ color: 0x8a6d4b, bands: 2, shadowTint: 0x3f2e1f, rimStrength: 0.05 });
    const trussMat = createCelMaterial({ color: 0x475569, bands: 2 });
    const roofMat = createCelMaterial({ color: 0x334155, bands: 2 });

    // Perimeter Walls (29m x 38m, cozy school gymnasium proportions)
    [
      [0, 5.8, -19, 29, 11.6, 0.5],
      [0, 5.8, 19, 29, 11.6, 0.5],
      [-14.5, 5.8, 0, 0.5, 11.6, 38],
      [14.5, 5.8, 0, 0.5, 11.6, 38],
    ].forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), upperWallMat);
      m.position.set(x, y, z);
      this.group.add(m);
    });
    // Wood protective wainscoting panels along lower 2.4m of walls
    [
      [0, 1.2, -18.7, 28.5, 2.4, 0.12],
      [0, 1.2, 18.7, 28.5, 2.4, 0.12],
      [-14.2, 1.2, 0, 0.12, 2.4, 37.5],
      [14.2, 1.2, 0, 0.12, 2.4, 37.5],
    ].forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lowerWallMat);
      m.position.set(x, y, z);
      this.group.add(m);
    });

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(30, 39), roofMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 11.4;
    this.group.add(ceiling);

    // Steel ceiling cross beams
    for (let z = -14; z <= 14; z += 7) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.32, 0.26), trussMat);
      beam.position.set(0, 11.0, z);
      this.group.add(beam);
    }

    // High Clerestory Windows: Bright sunlit glass in Daytime vs Deep Night Navy Glass at Night!
    const winMat = new THREE.MeshBasicMaterial({
      color: this.isNight ? 0x0f1a2e : this.enableWindowGlare ? 0xfff8dc : 0xdce8f4,
    });
    const mullionMat = createCelMaterial({ color: 0x334155, bands: 2 });
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0xffebb8,
      transparent: true,
      opacity: this.enableWindowGlare ? 0.055 : 0.025,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const floorPatchMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b0,
      transparent: true,
      opacity: this.enableWindowGlare ? 0.055 : 0.025,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    [-1, 1].forEach((side) => {
      [-12, -6, 0, 6, 12].forEach((z) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 4.3), winMat);
        win.position.set(side * 14.18, 7.65, z);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 4.4), mullionMat);
        sill.position.set(side * 14.1, 6.45, z);
        const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.1), mullionMat);
        midBar.position.set(side * 14.1, 7.65, z);
        this.group.add(win, sill, midBar);

        // Daytime sun shafts & floor patches (completely omitted on Night School Gym variants!)
        if (side < 0 && !this.isNight) {
          if (this.enableWindowGlare) {
            this.windowGlareSources.push(new THREE.Vector3(-14.0, 7.7, z));
          }

          const ray = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 17.2), rayMat);
          ray.position.set(-7.8, 4.0, z + 0.5);
          ray.rotation.y = Math.PI / 2;
          ray.rotation.x = -0.82;
          this.group.add(ray);
          this._daytimeSunObjects.push(ray);

          const patch = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.8), floorPatchMat);
          patch.rotation.x = -Math.PI / 2;
          patch.position.set(-2.6, 0.002, z + 0.6);
          this.group.add(patch);
          this._daytimeSunObjects.push(patch);
        }
      });
    });

    // School gym stage curtain platform at far end (classic Taiwanese/Japanese school gym!)
    const stageMat = createCelMaterial({ color: 0x7c4a26, bands: 2 });
    const curtainMat = createCelMaterial({ color: 0x7f1d1d, bands: 2, shadowTint: 0x3b0d0d });
    const stage = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, 3.2), stageMat);
    stage.position.set(0, 0.55, -17.3);
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(14.5, 4.6, 0.3), curtainMat);
    curtain.position.set(0, 3.4, -18.3);
    this.group.add(stage, curtain);
  }

  _buildFloor() {
    const woodTex = createWornWoodTexture();
    // Deeper warm hardwood floor with polished soft-gloss sheen so high-contrast shadows & volleyball stand out!
    const fullFloorMat = createCelMaterial({
      map: woodTex,
      bands: 3,
      shadowTint: 0x3a2416,
      highlightBoost: 1.18,
      rimStrength: 0.0,
      specStrength: 0.25,
      specThreshold: 0.84,
    });
    const fullFloor = new THREE.Mesh(new THREE.PlaneGeometry(29, 38), fullFloorMat);
    fullFloor.rotation.x = -Math.PI / 2;
    fullFloor.position.y = -0.015;
    fullFloor.receiveShadow = true;
    this.group.add(fullFloor);

    // Painted court boundary + faint multi-sport school gym accent lines
    addStandardCourtLines(this.group, 0xffffff, 0.072, 0.006);
    // Faint faded green badminton/basketball school gym paint hints outside sidelines
    const faintMat = new THREE.MeshBasicMaterial({ color: 0x15803d, transparent: true, opacity: 0.25 });
    [-6.2, 6.2].forEach((x) => {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 22), faintMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(x, 0.004, 0);
      this.group.add(l);
    });
  }

  _buildPracticeProps() {
    // Rolling Volleyball Carts (球車) stacked with balls along the sideline & baseline corners!
    createBallCart(this.group, -7.8, 3.2, 0.2);
    createBallCart(this.group, 7.6, -5.8, -0.35);
    createBallCart(this.group, -9.2, -11.4, 0.5);

    // Folding Chairs (折疊椅) lined along the walls & bench area!
    [1.8, 2.55, 3.3, 4.05, 4.8].forEach((z) => {
      createFoldingChair(this.group, 8.8, z, -Math.PI / 2, 0x1e3a5f);
    });
    [-3.2, -2.4, -1.6].forEach((z) => {
      createFoldingChair(this.group, -11.5, z, Math.PI / 2, 0x334155);
    });

    // Simple Wooden Practice Bench + Stacked Gym Mats against the wall
    const benchWood = createCelMaterial({ color: 0xb45309, bands: 2 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.45, 3.6), benchWood);
    bench.position.set(8.6, 0.225, -2.5);
    this.group.add(bench);

    const matBlue = createCelMaterial({ color: 0x0369a1, bands: 2 });
    const gymMat = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.9, 2.8), matBlue);
    gymMat.position.set(-13.8, 0.95, 7.5);
    gymMat.rotation.z = -0.14;
    this.group.add(gymMat);
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frameMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
    const board = new THREE.Group();
    board.position.set(0, 7.4, -18.5);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.85, 0.22), frameMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 1.58), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.z = 0.12;
    board.add(frame, screen);
    this.group.add(board);

    this.updateScoreboard3D(0, 0, 'PRACTICE GYM', 0, 0);
  }

  _buildWatchingStudents() {
    // Club teammates & classmates watching practice: dense seated front row along court sidelines + standing rows behind!
    this.crowd = createCrowdController(this.group, [0xf97316, 0x1e293b, 0xf8fafc, 0x0284c7, 0x475569, 0xfacc15], 0xffe4a8);
    [-1, 1].forEach((side) => {
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-9.0, 9.0],
        frontCoord: side * 8.2,
        outwardSign: side,
        faceYaw: side === -1 ? Math.PI / 2 : -Math.PI / 2,
        baseY: 0,
        rows: 3,
        rowSpacing: 1.02,
        rowDensities: [0.78, 0.50, 0.26],
        rowBaseSteps: [1.0, 1.25, 1.58],
        stickProb: 0.12,
        rowPostures: ['seated', 'standing', 'standing'],
      });
    });
    // Far stage edge students sitting/standing overlooking the court
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-7.0, 7.0],
      frontCoord: -16.6,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 1.1,
      rows: 2,
      rowSpacing: 0.95,
      rowDensities: [0.68, 0.36],
      rowBaseSteps: [1.15, 1.48],
      stickProb: 0.14,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'PRACTICE GYM', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#fbbf24');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
  }

  setDaylightActive(isDaytime = true) {
    if (!this._daytimeSunObjects) return;
    this._daytimeSunObjects.forEach((obj) => {
      obj.visible = Boolean(isDaytime);
    });
  }

  update(dt) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
