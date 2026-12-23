import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAnimePalmTree,
  createChainLinkTexture,
  createCrowdController,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #2: CampusNightCourt (校園星光夜場 — 忠實還原使用者上傳的實景照片！)
 * - Olive-green PU playing rectangle inside a Sky/Slate-Blue PU apron with crisp white lines
 * - Perimeter metallic chain-link fence (鐵絲圍網) with vertical steel posts
 * - Cream/white multi-story campus dormitory building on the right with warm glowing windows + tall palm trees
 * - Dark wooded mountain ridge across the back with twinkling hilltop lights + leafy campus trees + neighbor basketball hoop
 * - 4 bright outdoor stadium night floodlights with warm volumetric cones + drifting night sparkles
 * - Silver steel referee stand, campus benches, portable court-side LED scoreboard & cheering students outside the fence!
 */

function createPUTexture(baseHex, grainColor = 'rgba(255,255,255,0.06)') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle outdoor PU court matte grain + realistic scuffed court character
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? grainColor : 'rgba(15, 23, 42, 0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 6, 3 + Math.random() * 5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDormWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Cream/off-white Taiwanese university dorm facade
  ctx.fillStyle = '#e7dfd1';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal floor balcony slabs
  for (let floor = 0; floor < 5; floor++) {
    const y = floor * 98 + 20;
    ctx.fillStyle = '#bfb4a2';
    ctx.fillRect(0, y + 76, 512, 14);
    for (let col = 0; col < 4; col++) {
      const x = col * 120 + 24;
      const lit = (floor + col * 2) % 3 !== 0;
      ctx.fillStyle = lit ? '#fef08a' : '#263348';
      ctx.fillRect(x, y + 8, 76, 58);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y + 8, 76, 58);
      // Window cross muntins
      ctx.beginPath();
      ctx.moveTo(x + 38, y + 8);
      ctx.lineTo(x + 38, y + 66);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CampusNightCourt {
  constructor(scene) {
    this.id = 'night_campus';
    this.displayName = '校園星光夜場（實景還原）';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.palmCrowns = [];
    this.nightSparks = null;

    this._buildNightLighting();
    this._buildPUCourts();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xdbeafe, padColor: null, tapeColor: 0xffffff });
    this._buildChainLinkFence();
    this._buildCampusSurroundings();
    this._buildFloodlightsAndProps();
    this._buildScoreboard();
    this._buildWatchingStudents();
  }

  _buildNightLighting() {
    // Deep velvety warm-night campus sky
    this.scene.background = new THREE.Color(0x0b101b);
    this.scene.fog = new THREE.Fog(0x0d1422, 34, 78);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    this.group.add(hemi);

    // Bright overhead outdoor stadium floodlight (warm-white high contrast!)
    const floodMain = new THREE.DirectionalLight(0xfff4d6, 2.05);
    floodMain.position.set(11, 16, 7);
    floodMain.castShadow = true;
    floodMain.shadow.mapSize.set(2048, 2048);
    floodMain.shadow.camera.near = 2;
    floodMain.shadow.camera.far = 48;
    floodMain.shadow.camera.left = -15;
    floodMain.shadow.camera.right = 15;
    floodMain.shadow.camera.top = 16;
    floodMain.shadow.camera.bottom = -16;
    floodMain.shadow.bias = -0.0005;
    this.group.add(floodMain);

    const floodBack = new THREE.DirectionalLight(0xbae6fd, 0.55);
    floodBack.position.set(-12, 13, -10);
    this.group.add(floodBack);
  }

  _buildPUCourts() {
    // 1. Wide Sky-Teal Blue PU Apron (exact color match to the photo's blue outer court!)
    const bluePuMat = createCelMaterial({
      map: createPUTexture('#5b9eb8'),
      bands: 2,
      shadowTint: 0x25445e,
      highlightBoost: 1.08,
      rimStrength: 0.0,
      specStrength: 0.12,
      specThreshold: 0.94,
    });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(36, 44), bluePuMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.018;
    apron.receiveShadow = true;
    this.group.add(apron);

    // Outer dark night grass beyond the PU pad
    const grassMat = createCelMaterial({ color: 0x1c3523, bands: 2, rimStrength: 0 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.04;
    this.group.add(grass);

    // 2. Olive/Sage Green PU Main Volleyball Court (18m x 9m, exact photo palette!)
    const greenPuMat = createCelMaterial({
      map: createPUTexture('#769658'),
      bands: 3,
      shadowTint: 0x2f472d,
      highlightBoost: 1.12,
      rimStrength: 0.0,
      specStrength: 0.14,
      specThreshold: 0.94,
    });
    const courtSlab = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.036, COURT.LENGTH + 0.14), greenPuMat);
    courtSlab.position.y = -0.018;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x090d16, thickness: 0.025, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xffffff, 0.075, 0.006);

    // Neighboring background green court patch off to the left/front like in the photo!
    const neighborCourt = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 16), greenPuMat);
    neighborCourt.rotation.x = -Math.PI / 2;
    neighborCourt.position.set(-13.8, -0.012, -1);
    this.group.add(neighborCourt);
  }

  _buildChainLinkFence() {
    // Iconic perimeter metallic chain-link fence (鐵絲圍網) from the photo!
    const fenceH = 4.2;
    const postMat = createCelMaterial({ color: 0x94a3b8, bands: 2, rimStrength: 0.3 });
    const fenceMatSide = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(24, 4),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fenceMatEnd = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(16, 4),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const fx = 9.2;
    const fzBack = -14.8;
    const fzFront = 15.8;
    const sideLen = fzFront - fzBack;
    const midZ = (fzBack + fzFront) * 0.5;

    // Left & Right Fence Panels + Vertical Posts + Top/Mid Rails
    [-fx, fx].forEach((x) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sideLen, fenceH), fenceMatSide);
      mesh.position.set(x, fenceH / 2, midZ);
      mesh.rotation.y = Math.PI / 2;
      this.group.add(mesh);

      [fenceH, fenceH * 0.5].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, sideLen, 6), postMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(x, ry, midZ);
        this.group.add(rail);
      });

      for (let z = fzBack; z <= fzFront + 0.1; z += 3.8) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, fenceH + 0.15, 8), postMat);
        post.position.set(x, fenceH / 2, z);
        this.group.add(post);
      }
    });

    // Far-End & Behind-Player Fence Panels
    [fzBack, fzFront].forEach((z) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fx * 2, fenceH), fenceMatEnd);
      mesh.position.set(0, fenceH / 2, z);
      this.group.add(mesh);

      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, fx * 2, 6), postMat);
      topRail.rotation.z = Math.PI / 2;
      topRail.position.set(0, fenceH, z);
      this.group.add(topRail);

      for (let x = -fx; x <= fx + 0.1; x += 3.68) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, fenceH + 0.15, 8), postMat);
        post.position.set(x, fenceH / 2, z);
        this.group.add(post);
      }
    });
  }

  _buildCampusSurroundings() {
    // 1. Cream/White Multi-Story Campus Dormitory Building on the Right (just like the photo!)
    const dormMat = createCelMaterial({
      map: createDormWallTexture(),
      bands: 2,
      shadowTint: 0x3b4259,
      rimStrength: 0.15,
    });
    const dorm = new THREE.Mesh(new THREE.BoxGeometry(10, 17, 22), dormMat);
    dorm.position.set(19.5, 8.5, -13.5);
    addInvertedHullOutline(dorm, { color: 0x090d16, thickness: 0.05, distanceScale: 0 });
    this.group.add(dorm);

    // 2. Tall Royal Palm Trees right in front of the Dorm Building (iconic silhouette in the photo!)
    [
      [13.2, -11.5, 11.2],
      [14.6, -15.8, 12.6],
      [12.8, -5.2, 9.8],
      [-13.5, -17.5, 10.4],
    ].forEach(([px, pz, ph]) => {
      const { tree, crown } = createAnimePalmTree(ph, 0x4b3b2f, 0x163826);
      tree.position.set(px, 0, pz);
      tree.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(tree);
      this.palmCrowns.push({ crown, phase: Math.random() * Math.PI * 2 });
    });

    // 3. Leafy Dark Campus Trees along Left & Back
    const trunkMat = createCelMaterial({ color: 0x3f2e24, bands: 2 });
    const leafMat = createCelMaterial({ color: 0x1b3a24, bands: 2, rimStrength: 0.25, rimColor: 0xfef08a });
    [
      [-12.5, -16.8, 2.5],
      [-7.2, -18.5, 2.8],
      [-1.8, -19.2, 2.6],
      [4.2, -18.8, 2.7],
      [8.8, -18.2, 2.4],
      [-14.2, -9.5, 2.6],
      [-14.5, -2.5, 2.4],
      [-14.0, 5.5, 2.7],
    ].forEach(([tx, tz, rad]) => {
      const t = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 3.6, 8), trunkMat);
      trunk.position.y = 1.8;
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), leafMat);
      canopy.position.y = 4.6;
      canopy.scale.set(1.15, 0.85, 1.15);
      addInvertedHullOutline(canopy, { color: 0x070a12, thickness: 0.04, distanceScale: 0 });
      t.add(trunk, canopy);
      t.position.set(tx, 0, tz);
      this.group.add(t);
    });

    // 4. Distant Dark Mountain Ridge Silhouette + Twinkling Hilltop Lights!
    const mtnMat = new THREE.MeshBasicMaterial({ color: 0x0e1522 });
    [
      [-24, 6.5, -48, 22, 14],
      [-4, 8.5, -52, 28, 18],
      [18, 7.2, -50, 24, 15],
    ].forEach(([mx, my, mz, mr, mh]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 6), mtnMat);
      m.position.set(mx, my - 2, mz);
      this.group.add(m);
    });
    // Tiny warm distant hilltop lights (just like the photo!)
    const dotGeo = new THREE.SphereGeometry(0.14, 6, 6);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    [[-6, 11.2, -40], [-3.8, 11.6, -40], [1.4, 12.1, -41], [2.2, 12.0, -41]].forEach(([dx, dy, dz]) => {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.position.set(dx, dy, dz);
      this.group.add(d);
    });

    // 5. Neighboring Illuminated Basketball Hoop off to the far-left!
    const hoopGroup = new THREE.Group();
    hoopGroup.position.set(-14.5, 0, -14.2);
    const hPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 8), createCelMaterial({ color: 0x1d4ed8, bands: 2 }));
    hPole.position.y = 1.8;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.08), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    board.position.set(0, 3.45, 0.4);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 16), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 3.05, 0.65);
    hoopGroup.add(hPole, board, rim);
    this.group.add(hoopGroup);
  }

  _buildFloodlightsAndProps() {
    const poleMat = createCelMaterial({ color: 0x475569, bands: 2, rimStrength: 0.25 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 4 Tall Night Stadium Floodlight Poles around the court!
    [
      [-9.5, -10.5],
      [9.5, -10.5],
      [-9.5, 10.5],
      [9.5, 10.5],
    ].forEach(([fx, fz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 11.2, 10), poleMat);
      pole.position.set(fx, 5.6, fz);
      addInvertedHullOutline(pole, { color: 0x05070d, thickness: 0.02, distanceScale: 0 });
      this.group.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 0.36), lampMat);
      head.position.set(fx, 11.2, fz);
      head.lookAt(0, 1, 0);
      this.group.add(head);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 11.0, 12, 1, true), coneMat);
      cone.position.set(fx * 0.72, 5.8, fz * 0.78);
      cone.rotation.z = fx > 0 ? -0.32 : 0.32;
      this.group.add(cone);
    });

    // Silver Metal Referee Stand (exact match to the photo's right-side silver ref chair!)
    const steelMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, rimStrength: 0.4 });
    const refChair = new THREE.Group();
    refChair.position.set(5.75, 0, 0);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.7), steelMat);
    plat.position.y = 1.35;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.7), steelMat);
    rail.position.set(-0.32, 1.8, 0);
    refChair.add(plat, rail);
    [[-0.32, -0.32], [-0.32, 0.32], [0.32, -0.32], [0.32, 0.32]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.35, 8), steelMat);
      leg.position.set(lx, 0.675, lz);
      refChair.add(leg);
    });
    this.group.add(refChair);

    // Subtle glowing night air / floodlight sparkles
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 1] = 2.0 + Math.random() * 9.0;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.nightSparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xfef08a,
        size: 0.085,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.group.add(this.nightSparks);
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frameMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.25 });
    const screenMat = new THREE.MeshBasicMaterial({ map: this.sb.tex });

    // Glowing Court-Side Portable Digital Scoreboard mounted on the Far Fence!
    const board = new THREE.Group();
    board.position.set(0, 3.1, -14.55);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.75, 0.22), frameMat);
    addInvertedHullOutline(frame, { color: 0x090d16, thickness: 0.025, distanceScale: 0 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.52), screenMat);
    screen.position.z = 0.12;
    board.add(frame, screen);
    this.group.add(board);

    this.updateScoreboard3D(0, 0, 'CAMPUS NIGHT 3v3', 0, 0);
  }

  _buildWatchingStudents() {
    this.crowd = createCrowdController(this.group, [0x1e293b, 0x334155, 0x1e3a5f, 0x3f2e3e], 0xfef08a);
    // Campus students standing and cheering right outside the chain-link fence!
    [-10.2, 10.2].forEach((x) => {
      for (let z = -8; z <= 8; z += 2.6) {
        if (Math.random() < 0.35) continue;
        this.crowd.spawn(x, 0, z + (Math.random() - 0.5) * 0.7, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0.25);
      }
    });
    for (let x = -6; x <= 6; x += 2.4) {
      if (Math.random() < 0.35) continue;
      this.crowd.spawn(x, 0, -15.8, 0, 0.3);
    }
  }

  updateScoreboard3D(pScore, oScore, label = 'CAMPUS NIGHT 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#38bdf8');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0) {
    this.crowd.triggerCheer(intensity);
  }

  update(dt) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);

    // Gentle night breeze swaying the tall palm crowns!
    this.palmCrowns.forEach((p) => {
      p.crown.rotation.z = Math.sin(this.elapsed * 1.3 + p.phase) * 0.05;
    });
    if (this.nightSparks) {
      this.nightSparks.rotation.y = Math.sin(this.elapsed * 0.2) * 0.06;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
