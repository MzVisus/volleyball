import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createCrowdController,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #14 (Indoor): RoyalCastleCourt (歐式古堡大廳排球場 — 依歐式石廊古堡實景照片＋哥德彩窗大廳設計)
 * - Photo-inspired warm brick-and-limestone arched cloister galleries on BOTH sides & far end,
 *   crowned by an elevated 2nd-floor stone viewing balustrade with sculpted medieval stone statues & brick turret domes!
 * - Soaring vaulted Gothic stone hall ceiling (17m) with stone cross-ribs, giant arched Stained-Glass Windows
 *   casting soft luminous rainbow light pools onto the polished royal marble & inlaid herringbone parquet floor!
 * - Crimson-and-gold heraldic royal banners, medieval knight shields, 3 grand golden chandeliers & flickering wall torches!
 * - Full-body spectators cheering from both the lower arched stone viewing terraces & upper stone balustrade galleries!
 */

function createCastleMasonryTexture(baseHex = '#a68976', brickAccent = '#8c5a46') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Warm European castle limestone & aged terracotta brick courses (matching Photo #1's iconic stonework!)
  const rows = 16;
  const rowH = 512 / rows;
  const blockShades = [baseHex, '#9d8270', '#b59d8a', brickAccent, '#7d685c', '#c2ae99'];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let x = -64; x < 576; x += 64) {
      ctx.fillStyle = blockShades[(r * 7 + Math.floor((x + 64) / 64) * 3) % blockShades.length];
      ctx.fillRect(x + offset + 2, r * rowH + 2, 60, rowH - 4);
      // Subtle weathered mortar & stone highlight
      ctx.fillStyle = 'rgba(255,250,240,0.08)';
      ctx.fillRect(x + offset + 2, r * rowH + 2, 60, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRoyalParquetMarbleTexture(isInnerCourt = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (isInnerCourt) {
    // Classical warm inlaid oak herringbone royal parquet floor
    ctx.fillStyle = '#c48f52';
    ctx.fillRect(0, 0, 512, 512);
    const cols = ['#b88044', '#cb975a', '#d6a468', '#ae763c'];
    const step = 32;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        ctx.fillStyle = cols[((x / step) + (y / step)) % cols.length];
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
        ctx.strokeStyle = 'rgba(66, 36, 12, 0.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
  } else {
    // Polished cream & slate royal castle marble diamond tile apron!
    ctx.fillStyle = '#dfd8cc';
    ctx.fillRect(0, 0, 512, 512);
    const tile = 64;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const alt = ((x / tile) + (y / tile)) % 2 === 0;
        ctx.fillStyle = alt ? '#e8e2d5' : '#bfb5a4';
        ctx.fillRect(x, y, tile, tile);
        ctx.strokeStyle = 'rgba(72, 62, 50, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, tile, tile);
      }
    }
    // Subtle marble veining
    ctx.strokeStyle = 'rgba(120, 108, 92, 0.14)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      const sx = Math.random() * 512;
      const sy = Math.random() * 512;
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 60, sy + (Math.random() - 0.5) * 60, sx + 120, sy + (Math.random() - 0.5) * 80);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(isInnerCourt ? 4 : 7, isInnerCourt ? 8 : 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Luminous Gothic Arched Stained-Glass Window Texture (256x512)
 */
function createStainedGlassTexture(isRose = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = isRose ? 256 : 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#141824';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const jewelCols = ['#ef4444', '#f59e0b', '#facc15', '#10b981', '#0ea5e9', '#6366f1', '#ec4899'];

  if (isRose) {
    // Monumental Gothic Rose Window!
    const cx = 128;
    const cy = 128;
    const petals = 12;
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * Math.PI * 2;
      const a1 = ((i + 1) / petals) * Math.PI * 2;
      ctx.fillStyle = jewelCols[i % jewelCols.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 118, a0, a1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else {
    // Tall Arched Gothic Lancet Stained-Glass Window
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(14, 502);
    ctx.lineTo(14, 150);
    ctx.quadraticCurveTo(14, 24, 128, 12);
    ctx.quadraticCurveTo(242, 24, 242, 150);
    ctx.lineTo(242, 502);
    ctx.closePath();
    ctx.clip();

    const cols = 4;
    const rows = 10;
    const cw = 256 / cols;
    const ch = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = jewelCols[(r * 3 + c * 2) % jewelCols.length];
        ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      }
    }
    // Glowing golden medallion in the upper lancet arch
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(128, 130, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft Multicolored Stained-Glass Floor Light Decal Texture (256x256, transparent background!)
 */
function createStainedGlassFloorPoolTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const spots = [
    [95, 110, 72, 'rgba(239, 68, 68, 0.34)'],
    [152, 96, 68, 'rgba(56, 189, 248, 0.34)'],
    [128, 150, 74, 'rgba(250, 204, 21, 0.34)'],
    [106, 154, 62, 'rgba(168, 85, 247, 0.28)'],
    [156, 148, 60, 'rgba(16, 185, 129, 0.28)'],
  ];
  spots.forEach(([x, y, r, col]) => {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crimson & Gold Royal Heraldic Castle Banner Texture (128x256)
 */
function createRoyalBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#881322';
  ctx.fillRect(0, 0, 128, 256);

  // Gold embroidered border
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 108, 236);

  // Golden Crown & Crossed Volleyball Emblem in center
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(32, 116);
  ctx.lineTo(38, 78);
  ctx.lineTo(54, 98);
  ctx.lineTo(64, 68);
  ctx.lineTo(74, 98);
  ctx.lineTo(90, 78);
  ctx.lineTo(96, 116);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 166, 26, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RoyalCastleCourt {
  constructor(scene) {
    this.id = 'royal_castle';
    this.displayName = '歐式古堡大廳排球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.torchFlames = [];
    this.torchLights = [];
    this.lightFixturePositions = [];

    this._buildCastleLighting();
    this._buildMarbleParquetFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xd4af37, padColor: 0x881322, tapeColor: 0xfef08a });
    this._buildGothicHallAndCloisterArcades();
    this._buildStainedGlassAndLightPools();
    this._buildRoyalBannersShieldsTorchesAndChandeliers();
    this._buildScoreboard();
    this._buildRoyalGalleryCrowd();
  }

  _buildCastleLighting() {
    this.scene.background = new THREE.Color(0x1f1916);
    this.scene.fog = new THREE.Fog(0x2b221c, 36, 86);

    const hemi = new THREE.HemisphereLight(0xffe9c2, 0x3b2c22, 0.96);
    this.group.add(hemi);

    const key = new THREE.DirectionalLight(0xffe2a8, 2.05);
    key.position.set(10, 16, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 48;
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 18;
    key.shadow.camera.bottom = -18;
    key.shadow.bias = -0.0005;
    this.group.add(key);

    const stainedFill = new THREE.DirectionalLight(0x93c5fd, 0.58);
    stainedFill.position.set(-14, 12, -8);
    this.group.add(stainedFill);
  }

  _buildMarbleParquetFloor() {
    // Polished Royal Marble Tile Hall Floor
    const marbleMat = new THREE.MeshStandardMaterial({
      map: createRoyalParquetMarbleTexture(false),
      roughness: 0.28,
      metalness: 0.08,
    });
    const hallFloor = new THREE.Mesh(new THREE.BoxGeometry(34, 0.2, 42), marbleMat);
    hallFloor.position.y = -0.11;
    hallFloor.receiveShadow = true;
    this.group.add(hallFloor);

    // Classical Inlaid Herringbone Royal Oak Playing Court with Gold Trim Border
    const parquetMat = new THREE.MeshStandardMaterial({
      map: createRoyalParquetMarbleTexture(true),
      roughness: 0.34,
      metalness: 0.06,
    });
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.16, 0.036, COURT.LENGTH + 0.16),
      parquetMat
    );
    courtSlab.position.y = -0.012;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x451a03, thickness: 0.024, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xfef3c7, 0.078, 0.008);
  }

  /**
   * Builds the Grand European Castle Architecture blending Photo #1's Arched Brick-Limestone Cloister & Statues
   * with a soaring Indoor Gothic Ribbed Vault Hall (17m ceiling):
   */
  _buildGothicHallAndCloisterArcades() {
    const wallTex = createCastleMasonryTexture('#a68b76', '#8d5945');
    wallTex.repeat.set(4, 2);
    const masonryMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.86, metalness: 0.03 });
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      map: createCastleMasonryTexture('#cfc5b4', '#b8ad9b'),
      roughness: 0.80,
      metalness: 0.04,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x4a3f38, roughness: 0.88 });
    const redDomeMat = createCelMaterial({ color: 0x9b3a32, bands: 2, shadowTint: 0x4a1814 });
    const statueMat = createCelMaterial({ color: 0xdad4c8, bands: 2, shadowTint: 0x6b655c, rimStrength: 0.22 });

    // 1. Enclosing Outer Hall Stone Walls (Left, Right, Far North, Near South)
    const hallW = 31.0;
    const hallL = 40.0;
    const wallH = 16.5;

    [-hallW * 0.5, hallW * 0.5].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.9, wallH, hallL), masonryMat);
      w.position.set(wx, wallH * 0.5, 0);
      w.receiveShadow = true;
      this.group.add(w);
    });
    [-hallL * 0.5, hallL * 0.5].forEach((wz) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(hallW, wallH, 0.9), masonryMat);
      w.position.set(0, wallH * 0.5, wz);
      w.receiveShadow = true;
      this.group.add(w);
    });

    // 2. Soaring Gothic Vaulted Stone Ceiling + Carved Cross-Rib Arches!
    const roof = new THREE.Mesh(new THREE.BoxGeometry(hallW + 1, 0.7, hallL + 1), darkStoneMat);
    roof.position.set(0, wallH + 0.3, 0);
    this.group.add(roof);

    for (let z = -16; z <= 16; z += 6.4) {
      // Ribbed Gothic ceiling arch spanning left-to-right across the hall!
      const archGeo = new THREE.TorusGeometry(15.2, 0.42, 8, 22, Math.PI);
      const arch = new THREE.Mesh(archGeo, stoneTrimMat);
      arch.position.set(0, wallH - 3.6, z);
      arch.scale.set(1.0, 0.30, 1.0);
      this.group.add(arch);
    }

    // 3. Photo #1-Inspired Arched Stone Cloister Galleries + Elevated 2nd-Floor Viewing Balustrades + Medieval Stone Statues!
    const buildStoneStatue = (x, y, z, yaw) => {
      const st = new THREE.Group();
      st.position.set(x, y, z);
      st.rotation.y = yaw;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.68), stoneTrimMat);
      ped.position.y = 0.36;
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.30, 1.35, 8), statueMat);
      robe.position.y = 1.38;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 7), statueMat);
      head.position.y = 2.18;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.14, 6), statueMat);
      crown.position.y = 2.34;
      st.add(ped, robe, head, crown);
      this.group.add(st);
    };

    const archSpanZ = 4.6;
    [-1, 1].forEach((side) => {
      const colX = side * 11.4;
      const galFloorX = side * 13.4;

      // Lower stone viewing step inside the arched cloister (for lower spectators!)
      const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.52, 34), stoneTrimMat);
      lowerStep.position.set(galFloorX, 0.26, 0);
      lowerStep.receiveShadow = true;
      this.group.add(lowerStep);

      // Elevated 2nd-Floor Stone Viewing Gallery Walkway (y = 4.5m, matching Photo #1's elevated stone promenade!)
      const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 36), stoneTrimMat);
      upperDeck.position.set(galFloorX, 4.5, 0);
      upperDeck.castShadow = true;
      upperDeck.receiveShadow = true;
      this.group.add(upperDeck);

      // Carved stone parapet balustrade railing along the upper viewing gallery
      const para = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 36), stoneTrimMat);
      para.position.set(colX, 5.18, 0);
      this.group.add(para);

      // Arched masonry cloister columns + semicircular arches + crowning carved medieval stone statues!
      for (let i = 0; i < 8; i++) {
        const cz = -16.1 + i * archSpanZ;
        // Carved stone column + base + ornate capital
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.55, 0.88), stoneTrimMat);
        base.position.set(colX, 0.28, cz);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 3.8, 10), stoneTrimMat);
        shaft.position.set(colX, 2.35, cz);
        shaft.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.36, 0.88), stoneTrimMat);
        cap.position.set(colX, 4.28, cz);
        this.group.add(base, shaft, cap);

        // Tall upper hall Gothic stone pilaster rising behind the gallery up to the vaulted ribs
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.95, wallH, 0.95), stoneTrimMat);
        pilaster.position.set(side * 15.0, wallH * 0.5, cz);
        this.group.add(pilaster);

        // Sculpted Medieval Stone King/Knight Statue perched atop alternating gallery balustrade piers (Photo #1!)
        if (i % 2 === 0) {
          buildStoneStatue(colX, 5.65, cz, side < 0 ? Math.PI / 2 : -Math.PI / 2);
        }

        // Semicircular masonry cloister arch connecting consecutive columns!
        if (i < 7) {
          const midZ = cz + archSpanZ * 0.5;
          const archRing = new THREE.Mesh(
            new THREE.TorusGeometry(archSpanZ * 0.45, 0.28, 7, 14, Math.PI),
            masonryMat
          );
          archRing.rotation.y = Math.PI / 2;
          archRing.position.set(colX, 2.55, midZ);
          this.group.add(archRing);
        }
      }
    });

    // Far North End (-Z) Arched Stone Cloister & Twin Red-Domed Castle Turrets (directly echoing Photo #1!)
    const farGallery = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 3.8), stoneTrimMat);
    farGallery.position.set(0, 4.5, -17.8);
    this.group.add(farGallery);
    const farPara = new THREE.Mesh(new THREE.BoxGeometry(23, 0.95, 0.32), stoneTrimMat);
    farPara.position.set(0, 5.18, -16.1);
    this.group.add(farPara);

    for (let x = -9.6; x <= 9.7; x += 3.84) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.1, 10), stoneTrimMat);
      col.position.set(x, 2.15, -16.1);
      this.group.add(col);
      if (x < 8.5) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.26, 7, 12, Math.PI), masonryMat);
        arch.position.set(x + 1.92, 2.75, -16.1);
        this.group.add(arch);
      }
    }

    // Twin brick castle turret pavilions with terracotta domes framing the far gallery corners!
    [-11.8, 11.8].forEach((tx) => {
      const turret = new THREE.Mesh(new THREE.BoxGeometry(3.6, 8.6, 3.6), masonryMat);
      turret.position.set(tx, 4.3, -16.6);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.05, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), redDomeMat);
      dome.position.set(tx, 8.55, -16.6);
      this.group.add(turret, dome);
    });
  }

  /**
   * Giant Arched Gothic Stained-Glass Windows + Soft Multicolored Light Pools cast onto the Royal Floor!
   */
  _buildStainedGlassAndLightPools() {
    const lancetTex = createStainedGlassTexture(false);
    const roseTex = createStainedGlassTexture(true);
    const poolTex = createStainedGlassFloorPoolTexture();

    const glassMat = new THREE.MeshBasicMaterial({ map: lancetTex });
    const roseMat = new THREE.MeshBasicMaterial({ map: roseTex });
    const frameMat = createCelMaterial({ color: 0x262220, bands: 2 });

    // 4 Giant Arched Stained-Glass Windows on BOTH left & right upper hall walls (y = 7.6..13.8m)
    [-1, 1].forEach((side) => {
      const wx = side * 14.95;
      const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      [-10.5, -3.5, 3.5, 10.5].forEach((wz) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 0.28), frameMat);
        frame.position.set(wx, 10.6, wz);
        frame.rotation.y = rotY;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 5.85), glassMat);
        pane.position.set(wx - side * 0.16, 10.6, wz);
        pane.rotation.y = rotY;
        this.group.add(frame, pane);

        // Soft glowing rainbow light pool cast diagonally onto the polished marble & oak court floor!
        const pool = new THREE.Mesh(
          new THREE.PlaneGeometry(5.6, 4.4),
          new THREE.MeshBasicMaterial({
            map: poolTex,
            transparent: true,
            opacity: 0.44,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(side * 4.8, 0.005, wz);
        this.group.add(pool);
      });
    });

    // Monumental Rose Stained-Glass Window high on the far north stone wall!
    const roseFrame = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.45, 24), frameMat);
    roseFrame.position.set(0, 11.4, -19.42);
    const rosePane = new THREE.Mesh(new THREE.CircleGeometry(3.15, 24), roseMat);
    rosePane.position.set(0, 11.4, -19.4);
    this.group.add(roseFrame, rosePane);
  }

  /**
   * Crimson-Gold Heraldic Banners, Medieval Knight Shields, 3 Grand Golden Chandeliers & Flickering Wall Torches!
   */
  _buildRoyalBannersShieldsTorchesAndChandeliers() {
    const bannerMat = new THREE.MeshStandardMaterial({
      map: createRoyalBannerTexture(),
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const goldMat = createCelMaterial({ color: 0xd4af37, bands: 2, rimStrength: 0.45 });
    const ironMat = createCelMaterial({ color: 0x262930, bands: 2 });
    const shieldMatA = createCelMaterial({ color: 0x991b1b, bands: 2, rimStrength: 0.35 });
    const shieldMatB = createCelMaterial({ color: 0x1e3a8a, bands: 2, rimStrength: 0.35 });
    const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 1. Royal Crimson-Gold Banners & Knight Shields mounted along the cloister columns
    [-1, 1].forEach((side) => {
      const bx = side * 11.0;
      const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      [-11.5, -2.3, 6.9].forEach((bz) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), goldMat);
        rod.rotation.x = Math.PI / 2;
        rod.position.set(bx, 4.18, bz);
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.55), bannerMat);
        cloth.position.set(bx - side * 0.04, 2.9, bz);
        cloth.rotation.y = rotY;
        this.group.add(rod, cloth);
      });

      // Medieval Heater Shields + Wall Torches on alternating stone columns!
      [-13.8, -6.9, 0.0, 6.9, 13.8].forEach((tz, idx) => {
        // Shield
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.08, 6), idx % 2 === 0 ? shieldMatA : shieldMatB);
        shield.rotation.z = Math.PI / 2;
        shield.scale.set(1.3, 1.0, 0.9);
        shield.position.set(side * 11.05, 3.05, tz);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 6, 6), goldMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(side * 10.99, 3.05, tz);
        this.group.add(shield, rim);

        // Flickering Wall Torch Bracket + Sculpted Glowing Teardrop Flame (ZERO square particles!)
        const tx = side * 10.88;
        const ty = 2.25;
        const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.55, 6), ironMat);
        sconce.position.set(tx, ty, tz);
        sconce.rotation.z = side < 0 ? -0.35 : 0.35;
        const flameGroup = new THREE.Group();
        flameGroup.position.set(tx - side * 0.10, ty + 0.32, tz);
        const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 7), flameOuterMat);
        fOuter.position.y = 0.14;
        const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), flameCoreMat);
        fCore.position.y = 0.06;
        flameGroup.add(fOuter, fCore);
        this.group.add(sconce, flameGroup);
        this.torchFlames.push({ group: flameGroup, phase: idx * 1.3 + side });
      });
    });

    // Warm Torch Accent PointLights at the 4 hall corners for cozy golden castle warmth!
    [
      [-9.8, 3.2, -12.5],
      [9.8, 3.2, -12.5],
      [-9.8, 3.2, 12.5],
      [9.8, 3.2, 12.5],
    ].forEach(([px, py, pz], idx) => {
      const pt = new THREE.PointLight(0xffa94d, 4.5, 22, 1.6);
      pt.position.set(px, py, pz);
      this.group.add(pt);
      this.torchLights.push({ light: pt, baseInt: 4.5, phase: idx * 1.7 });
    });

    // 2. Three Grand Wrought-Iron & Gold Royal Chandeliers suspended from the Gothic Vault!
    [-9.2, 0.0, 9.2].forEach((cz) => {
      const chan = new THREE.Group();
      chan.position.set(0, 12.4, cz);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.2, 6), ironMat);
      chain.position.y = 2.1;
      const ringMain = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.09, 8, 20), goldMat);
      ringMain.rotation.x = Math.PI / 2;
      const ringTop = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 8, 16), goldMat);
      ringTop.rotation.x = Math.PI / 2;
      ringTop.position.y = 0.85;
      chan.add(chain, ringMain, ringTop);

      // Glowing candle bulbs around chandelier ring
      for (let c = 0; c < 10; c++) {
        const a = (c / 10) * Math.PI * 2;
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), flameCoreMat);
        candle.position.set(Math.cos(a) * 2.1, 0.16, Math.sin(a) * 2.1);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), flameOuterMat);
        bulb.position.set(Math.cos(a) * 2.1, 0.34, Math.sin(a) * 2.1);
        chan.add(candle, bulb);
      }
      this.group.add(chan);
      this.lightFixturePositions.push(new THREE.Vector3(0, 12.4, cz));
    });
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(5.0, 1.65, 0.24),
      createCelMaterial({ color: 0x3b1f14, bands: 2 })
    );
    const goldRim = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 1.82, 0.16),
      createCelMaterial({ color: 0xd4af37, bands: 2 })
    );
    goldRim.position.z = -0.04;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.65, 1.42),
      new THREE.MeshBasicMaterial({ map: this.sb.tex })
    );
    screen.position.z = 0.13;
    const board = new THREE.Group();
    board.position.set(0, 6.8, -16.15);
    board.add(goldRim, frame, screen);
    this.group.add(board);
    this.updateScoreboard3D(0, 0, 'ROYAL CASTLE 3v3', 0, 0);
  }

  _buildRoyalGalleryCrowd() {
    this.crowd = createCrowdController(
      this.group,
      [0x881322, 0x1e3a8a, 0xd4af37, 0x065f46, 0x4c1d95, 0xf8fafc, 0x334155],
      0xfde68a
    );

    // Lower Arched Stone Cloister Viewing Steps (y = 0.52m, Row 1 seated -> Row 2 standing behind!)
    [-1, 1].forEach((side) => {
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-13.5, 13.5],
        frontCoord: side * 12.4,
        outwardSign: side,
        faceYaw: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        baseY: 0.52,
        rows: 2,
        rowSpacing: 0.95,
        rowDensities: [0.80, 0.50],
        rowBaseSteps: [1.05, 1.32],
        stickProb: 0.22,
        rowPostures: ['seated', 'standing'],
      });

      // Elevated 2nd-Floor Stone Viewing Balustrade Gallery (y = 4.72m — matching visitors in Photo #1!)
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-14.0, 14.0],
        frontCoord: side * 12.15,
        outwardSign: side,
        faceYaw: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        baseY: 4.72,
        rows: 2,
        rowSpacing: 1.0,
        rowDensities: [0.70, 0.36],
        rowBaseSteps: [1.18, 1.55],
        stickProb: 0.18,
        rowPostures: ['standing', 'standing'],
      });
    });

    // Far North 2nd-Floor Viewing Gallery overlooking the court!
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-9.0, 9.0],
      frontCoord: -16.85,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 4.72,
      rows: 1,
      rowDensities: [0.68],
      rowBaseSteps: [1.22],
      stickProb: 0.2,
      rowPostures: ['standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'ROYAL CASTLE 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#eab308');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
  }

  update(dt) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);

    // Subtle organic flickering of royal wall torches!
    for (const f of this.torchFlames) {
      const flicker = 0.88 + Math.sin(this.elapsed * 13.5 + f.phase) * 0.12 + Math.cos(this.elapsed * 21.0 + f.phase) * 0.08;
      f.group.scale.set(0.92 + flicker * 0.14, 0.85 + flicker * 0.28, 0.92 + flicker * 0.14);
    }
    for (const tl of this.torchLights) {
      tl.light.intensity = tl.baseInt * (0.90 + Math.sin(this.elapsed * 11.2 + tl.phase) * 0.10);
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
