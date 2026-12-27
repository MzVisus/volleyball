import { HERO_JERSEY_PRESETS } from './CharacterModelLibrary.js';

/**
 * AnimePortraitRenderer — Live 2D Cel-Shaded HUD Portrait & Dramatic Side Cut-In Generator
 *
 * Faithfully renders the player's customized Hero (or AI Teammate!) with their exact:
 * - Gender, Hair Style (spiky / long / ponytail / bob / twintail), Hair Color
 * - Skin Tone, Eye Color, Jersey Palette & Number
 * - Live Anime Expression:
 *     * 'fierce'    -> 🔥 熱血燃燒 (sharp angled brows, fiery eyes, shouting mouth, speed lines!)
 *     * 'confident' -> 😏 自信微笑 (sporty arched brows, confident smirk!)
 *     * 'cool'      -> ⚡ 專注冷靜 (level intense gaze, calm firm mouth!)
 *     * 'sweat'     -> 💦 流汗緊張 (wide tense eyes, worried brows, anime blue sweat drop, clenched teeth!)
 */

export const EXPRESSION_META = {
  fierce: { label: '熱血燃燒', icon: '🔥', accent: '#f97316', bgA: '#431407', bgB: '#ea580c' },
  confident: { label: '自信微笑', icon: '😏', accent: '#facc15', bgA: '#1e1b4b', bgB: '#0284c7' },
  cool: { label: '專注冷靜', icon: '⚡', accent: '#38bdf8', bgA: '#0f172a', bgB: '#0369a1' },
  sweat: { label: '流汗緊張', icon: '💦', accent: '#60a5fa', bgA: '#1e293b', bgB: '#3b82f6' },
  shock: { label: '震驚驚呼', icon: '❗', accent: '#fde047', bgA: '#3b0764', bgB: '#db2777' },
  pain: { label: '咬牙忍痛', icon: '💢', accent: '#ef4444', bgA: '#270909', bgB: '#991b1b' },
  warm: { label: '青春夕陽', icon: '🌅', accent: '#fb923c', bgA: '#451a03', bgB: '#ea580c' },
};

function toHex(c, fallback = '#181c2a') {
  if (!c) return fallback;
  return typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c;
}

function drawAnimeEye(ctx, cx, cy, rx, ry, eyeHex, expr, isFemale, isLeft) {
  // Sclera
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Upper eyelid shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 0.44);

  // Gradient anime iris
  const isWideShock = expr === 'sweat' || expr === 'shock';
  const irisRx = isWideShock ? rx * 0.44 : expr === 'pain' ? rx * 0.52 : rx * 0.68;
  const irisRy = isWideShock ? ry * 0.48 : expr === 'pain' ? ry * 0.55 : ry * 0.80;
  const irisY = cy + 1;
  const g = ctx.createLinearGradient(cx, irisY - irisRy, cx, irisY + irisRy);
  g.addColorStop(0.0, '#0f172a');
  g.addColorStop(0.30, eyeHex);
  g.addColorStop(0.80, eyeHex);
  g.addColorStop(1.0, '#fef08a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fiery sparkle ring on 'fierce'
  if (expr === 'fierce') {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.75)';
    ctx.lineWidth = Math.max(1.5, rx * 0.12);
    ctx.beginPath();
    ctx.ellipse(cx, irisY, irisRx * 0.72, irisRy * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Pupil
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.ellipse(cx, irisY + 1, irisRx * (expr === 'sweat' ? 0.34 : 0.45), irisRy * (expr === 'sweat' ? 0.34 : 0.45), 0, 0, Math.PI * 2);
  ctx.fill();

  // Catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - irisRx * 0.38, irisY - irisRy * 0.34, Math.max(2, rx * 0.22), 0, Math.PI * 2);
  ctx.arc(cx + irisRx * 0.34, irisY + irisRy * 0.34, Math.max(1.2, rx * 0.11), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Upper lash line
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = Math.max(2.5, rx * (isFemale ? 0.24 : 0.20));
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expr === 'fierce' || expr === 'pain') {
    const ox = cx + (isLeft ? -rx - 2 : rx + 2);
    const ix = cx + (isLeft ? rx : -rx);
    ctx.moveTo(ox, cy - ry * 0.55);
    ctx.quadraticCurveTo(cx, cy - ry * 1.08, ix, cy - ry * 0.12);
  } else if (expr === 'cool') {
    ctx.moveTo(cx - rx - 2, cy - ry * 0.48);
    ctx.quadraticCurveTo(cx, cy - ry * 0.85, cx + rx + 2, cy - ry * 0.48);
  } else {
    ctx.arc(cx, cy + 1, rx + 0.5, Math.PI * 1.06, Math.PI * 1.94);
  }
  ctx.stroke();

  // Eyebrow
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(2.2, rx * (expr === 'fierce' || expr === 'pain' ? 0.22 : isFemale ? 0.15 : 0.19));
  ctx.beginPath();
  if (expr === 'fierce') {
    const ox = cx + (isLeft ? -rx * 1.15 : rx * 1.15);
    const ix = cx + (isLeft ? rx * 0.95 : -rx * 0.95);
    ctx.moveTo(ox, cy - ry * 1.55);
    ctx.lineTo(ix, cy - ry * 0.88);
  } else if (expr === 'pain') {
    const ox = cx + (isLeft ? -rx * 1.12 : rx * 1.12);
    const ix = cx + (isLeft ? rx * 0.92 : -rx * 0.92);
    ctx.moveTo(ox, cy - ry * 0.95);
    ctx.quadraticCurveTo(cx, cy - ry * 1.38, ix, cy - ry * 1.58);
  } else if (expr === 'cool') {
    ctx.moveTo(cx - rx * 1.05, cy - ry * 1.32);
    ctx.lineTo(cx + rx * 1.05, cy - ry * 1.32);
  } else if (expr === 'sweat' || expr === 'shock') {
    const ox = cx + (isLeft ? -rx * 1.05 : rx * 1.05);
    const ix = cx + (isLeft ? rx * 0.90 : -rx * 0.90);
    ctx.moveTo(ox, cy - ry * 1.15);
    ctx.quadraticCurveTo(cx, cy - ry * 1.45, ix, cy - ry * 1.58);
  } else {
    ctx.moveTo(cx - rx * 1.02, cy - ry * 1.26);
    ctx.quadraticCurveTo(cx, cy - ry * 1.62, cx + rx * 1.02, cy - ry * 1.28);
  }
  ctx.stroke();
}

function drawSweatDrop(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const g = ctx.createLinearGradient(0, -14, 0, 14);
  g.addColorStop(0, '#e0f2fe');
  g.addColorStop(0.45, '#38bdf8');
  g.addColorStop(1, '#0284c7');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.bezierCurveTo(10, -2, 9, 13, 0, 14);
  ctx.bezierCurveTo(-9, 13, -10, -2, 0, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-2.5, 2, 1.8, 4.2, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw crisp 2D Anime Bust Portrait for the HUD Live Status Box!
 */
export function drawHeroPortrait(canvas, profile, overrideExpr = null) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const isFemale = profile.gender === 'female';
  const expr = overrideExpr || profile.faceStyle || 'confident';
  const meta = EXPRESSION_META[expr] || EXPRESSION_META.confident;
  const hairHex = toHex(profile.hairColor, '#181c2a');
  const skinHex = profile.skinHex || (isFemale ? '#fff0ea' : '#eed0bc');
  const eyeHex = profile.eyeColor || '#b45309';
  const hairStyle = profile.hairStyle || (isFemale ? 'long' : 'spiky');
  const pal = HERO_JERSEY_PRESETS[profile.jerseyPreset] || HERO_JERSEY_PRESETS.orange_black;

  ctx.clearRect(0, 0, w, h);

  // 1. Dynamic Manga Backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, meta.bgA);
  bg.addColorStop(1, meta.bgB);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Speed rays behind portrait
  ctx.save();
  ctx.translate(w * 0.5, h * 0.48);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(250,204,21,0.07)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * w, Math.sin(a) * h);
    ctx.lineTo(Math.cos(a + 0.14) * w, Math.sin(a + 0.14) * h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const cx = w * 0.5;
  const headY = h * 0.49;
  const headRx = w * (isFemale ? 0.27 : 0.285);
  const headRy = h * 0.305;

  // 2. Back Hair Layer
  ctx.fillStyle = hairHex;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3;
  if (hairStyle === 'long') {
    ctx.beginPath();
    ctx.roundRect(cx - headRx * 1.34, headY - headRy * 0.9, headRx * 2.68, h * 0.72, 26);
    ctx.fill();
    ctx.stroke();
  } else if (hairStyle === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(cx + headRx * 0.6, headY - headRy * 0.65);
    ctx.quadraticCurveTo(cx + headRx * 1.75, headY - headRy * 0.2, cx + headRx * 1.5, h * 0.95);
    ctx.lineTo(cx + headRx * 0.65, h * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hairStyle === 'twintail') {
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(cx + s * headRx * 0.92, headY - headRy * 0.35);
      ctx.quadraticCurveTo(cx + s * headRx * 1.65, headY + headRy * 0.4, cx + s * headRx * 1.42, h * 0.96);
      ctx.lineTo(cx + s * headRx * 0.78, h * 0.84);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  } else if (hairStyle === 'bob') {
    ctx.beginPath();
    ctx.ellipse(cx, headY + 4, headRx * 1.32, headRy * 1.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 3. Shoulders & Volleyball Jersey
  ctx.fillStyle = pal.main;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, h + 4);
  ctx.quadraticCurveTo(cx - w * 0.34, h * 0.78, cx - w * 0.14, h * 0.77);
  ctx.lineTo(cx + w * 0.14, h * 0.77);
  ctx.quadraticCurveTo(cx + w * 0.34, h * 0.78, cx + w * 0.42, h + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jersey V-collar
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(cx - 18, h * 0.77);
  ctx.lineTo(cx + 18, h * 0.77);
  ctx.lineTo(cx, h * 0.92);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = skinHex;
  ctx.beginPath();
  ctx.roundRect(cx - 11, headY + headRy * 0.62, 22, 26, 8);
  ctx.fill();
  ctx.stroke();

  // 4. Sculpted Anime Face Contour (tapered chin!)
  ctx.fillStyle = skinHex;
  ctx.beginPath();
  ctx.moveTo(cx - headRx, headY - headRy * 0.15);
  ctx.bezierCurveTo(cx - headRx, headY - headRy * 1.05, cx + headRx, headY - headRy * 1.05, cx + headRx, headY - headRy * 0.15);
  ctx.bezierCurveTo(cx + headRx * 0.98, headY + headRy * 0.62, cx + headRx * 0.42, headY + headRy * 0.98, cx, headY + headRy * 1.02);
  ctx.bezierCurveTo(cx - headRx * 0.42, headY + headRy * 0.98, cx - headRx * 0.98, headY + headRy * 0.62, cx - headRx, headY - headRy * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cheek blush
  const blAlpha = isFemale ? 0.36 : 0.2;
  ctx.fillStyle = `rgba(251, 113, 133, ${blAlpha})`;
  ctx.beginPath();
  ctx.ellipse(cx - headRx * 0.56, headY + headRy * 0.28, 12, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + headRx * 0.56, headY + headRy * 0.28, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. Crisp 2D Eyes & Brows
  const eyeOffsetX = headRx * 0.44;
  const eyeY = headY + headRy * 0.04;
  const eyeRx = isFemale ? 12.5 : 11.5;
  const eyeRy =
    expr === 'cool'
      ? 8.2
      : expr === 'fierce'
      ? 10
      : expr === 'pain'
      ? 7.5
      : expr === 'sweat' || expr === 'shock'
      ? 14.5
      : isFemale
      ? 13.5
      : 11;
  drawAnimeEye(ctx, cx - eyeOffsetX, eyeY, eyeRx, eyeRy, eyeHex, expr, isFemale, true);
  drawAnimeEye(ctx, cx + eyeOffsetX, eyeY, eyeRx, eyeRy, eyeHex, expr, isFemale, false);

  // Nose
  ctx.fillStyle = 'rgba(130, 74, 60, 0.55)';
  ctx.beginPath();
  ctx.moveTo(cx, headY + headRy * 0.24);
  ctx.lineTo(cx - 2.5, headY + headRy * 0.34);
  ctx.lineTo(cx + 2, headY + headRy * 0.33);
  ctx.closePath();
  ctx.fill();

  // 6. Mouth by expression
  const mouthY = headY + headRy * 0.58;
  ctx.strokeStyle = '#1e1418';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  if (expr === 'fierce') {
    ctx.fillStyle = '#9f1239';
    ctx.beginPath();
    ctx.moveTo(cx - 14, mouthY - 3);
    ctx.quadraticCurveTo(cx, mouthY - 8, cx + 14, mouthY - 3);
    ctx.quadraticCurveTo(cx + 12, mouthY + 14, cx, mouthY + 15);
    ctx.quadraticCurveTo(cx - 12, mouthY + 14, cx - 14, mouthY - 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 10, mouthY - 4, 20, 4.5);
    ctx.stroke();
  } else if (expr === 'cool') {
    ctx.beginPath();
    ctx.moveTo(cx - 10, mouthY + 2);
    ctx.lineTo(cx + 10, mouthY + 1);
    ctx.stroke();
  } else if (expr === 'shock') {
    ctx.fillStyle = '#9f1239';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 5, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'pain') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - 14, mouthY - 2, 28, 11, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 13, mouthY + 3.5);
    ctx.lineTo(cx + 13, mouthY + 3.5);
    ctx.stroke();
    drawSweatDrop(ctx, cx + headRx * 0.78, headY - headRy * 0.2, 0.92);
    drawSweatDrop(ctx, cx - headRx * 0.76, headY + headRy * 0.05, 0.65);
  } else if (expr === 'warm') {
    ctx.beginPath();
    ctx.moveTo(cx - 13, mouthY + 1);
    ctx.quadraticCurveTo(cx, mouthY + 11, cx + 13, mouthY + 1);
    ctx.stroke();
  } else if (expr === 'sweat') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - 13, mouthY - 3, 26, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 12, mouthY + 2);
    ctx.lineTo(cx + 12, mouthY + 2);
    ctx.stroke();
    drawSweatDrop(ctx, cx + headRx * 0.78, headY - headRy * 0.22, 0.85);
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 12, mouthY + 2);
    ctx.quadraticCurveTo(cx + 1, mouthY + 7, cx + 14, mouthY - 4);
    ctx.stroke();
  }

  // 7. Front Hair Crown & Parted Bangs (Framed cleanly ABOVE the eyes!)
  ctx.fillStyle = hairHex;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(cx, headY - headRy * 0.16, headRx * 1.12, Math.PI * 0.96, Math.PI * 2.04);
  ctx.lineTo(cx + headRx * 1.05, headY - headRy * 0.30);
  ctx.lineTo(cx + headRx * 0.45, headY - headRy * 0.56);
  ctx.lineTo(cx + headRx * 0.08, headY - headRy * 0.24);
  ctx.lineTo(cx - headRx * 0.28, headY - headRy * 0.56);
  ctx.lineTo(cx - headRx * 1.05, headY - headRy * 0.30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Iconic Ahoge cowlick for spiky style
  if (hairStyle === 'spiky') {
    ctx.beginPath();
    ctx.moveTo(cx - 2, headY - headRy * 1.12);
    ctx.quadraticCurveTo(cx + 12, headY - headRy * 1.48, cx + 22, headY - headRy * 1.24);
    ctx.quadraticCurveTo(cx + 10, headY - headRy * 1.22, cx + 4, headY - headRy * 1.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Anime Hair Highlight Band
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, headY - headRy * 0.24, headRx * 0.78, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
}

/**
 * Draw Dramatic Manga Eye/Face Cut-In Strip (460×120) for Perfect Spike / Monster Block / Mine!
 */
export function drawAnimeCutIn(canvas, profile, expr = 'fierce') {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const isFemale = profile.gender === 'female';
  const meta = EXPRESSION_META[expr] || EXPRESSION_META.fierce;
  const hairHex = toHex(profile.hairColor, '#181c2a');
  const skinHex = profile.skinHex || (isFemale ? '#fff0ea' : '#eed0bc');
  const eyeHex = profile.eyeColor || '#b45309';

  ctx.clearRect(0, 0, w, h);

  // Fiery horizontal speed-line backdrop
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, meta.bgA);
  grad.addColorStop(0.55, meta.bgB);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sharp horizontal manga speed lines
  for (let i = 0; i < 24; i++) {
    const y = (i / 24) * h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(9,13,22,0.35)';
    ctx.fillRect(0, y, w, i % 3 === 0 ? 2.5 : 4);
  }

  // Dramatic Zoomed Face & Eyes Close-Up centered on left-mid of the strip!
  const faceCx = w * 0.36;
  const faceCy = h * 0.56;

  // Skin band
  ctx.fillStyle = skinHex;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(faceCx, faceCy + 8, 128, 108, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cheek blush
  ctx.fillStyle = `rgba(251, 113, 133, ${isFemale ? 0.34 : 0.22})`;
  ctx.beginPath();
  ctx.ellipse(faceCx - 66, faceCy + 34, 24, 11, 0, 0, Math.PI * 2);
  ctx.ellipse(faceCx + 66, faceCy + 34, 24, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Giant Intense Cut-In Anime Eyes!
  drawAnimeEye(ctx, faceCx - 48, faceCy + 4, 28, expr === 'cool' ? 18 : 24, eyeHex, expr, isFemale, true);
  drawAnimeEye(ctx, faceCx + 48, faceCy + 4, 28, expr === 'cool' ? 18 : 24, eyeHex, expr, isFemale, false);

  if (expr === 'sweat') {
    drawSweatDrop(ctx, faceCx + 96, faceCy - 18, 1.35);
  }

  // Swept Bangs Framing Top Edge of Cut-In
  ctx.fillStyle = hairHex;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(faceCx - 140, -10);
  ctx.lineTo(faceCx + 140, -10);
  ctx.lineTo(faceCx + 124, 34);
  ctx.lineTo(faceCx + 62, 16);
  ctx.lineTo(faceCx + 10, 44);
  ctx.lineTo(faceCx - 38, 14);
  ctx.lineTo(faceCx - 118, 36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing flare sparkle across the eye line!
  const flare = ctx.createRadialGradient(faceCx + 48, faceCy + 2, 2, faceCx + 48, faceCy + 2, 56);
  flare.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
  flare.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Draw Full-Body / Knee-Up Cel-Shaded Sports-Anime Visual Novel Standing Character Sprite!
 * - Strictly transparent background (ZERO square avatar box, ZERO emoji/badge clutter!)
 * - Supports `facing: 'right' | 'left'` so left & right characters genuinely face each other
 * - Supports `roleId` props (e.g. Manager clipboard, Captain armband), `kneeTape: true` (Stage 1.9–1.11),
 *   and `hospitalBed: true` (Stage 1.11 Hospital Ward: Protagonist sitting up in bed with white right-leg plaster cast!)
 */
export function drawStandingCharacter(canvas, profile, options = {}) {
  if (!canvas || !profile) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const {
    expr = 'confident',
    facing = 'right',
    roleId = 'hero',
    kneeTape = false,
    hospitalBed = false,
  } = options;

  const isFemale = profile.gender === 'female';
  const hairHex = toHex(profile.hairColor, '#181c2a');
  const skinHex = profile.skinHex || (isFemale ? '#fff0ea' : '#eed0bc');
  const eyeHex = profile.eyeColor || '#b45309';
  const hairStyle = profile.hairStyle || (isFemale ? 'long' : 'spiky');
  const pal = HERO_JERSEY_PRESETS[profile.jerseyPreset] || HERO_JERSEY_PRESETS.orange_black;
  const isCivilian = roleId === 'girlfriend' || roleId === 'father' || roleId === 'mother';
  const jerseyMain = hospitalBed
    ? '#bfdbfe'
    : roleId === 'manager'
    ? '#f8fafc'
    : roleId === 'girlfriend'
    ? '#fff1f2'
    : roleId === 'father'
    ? '#334155'
    : roleId === 'mother'
    ? '#fed7aa'
    : pal.main;
  const jerseyAccent = hospitalBed
    ? '#60a5fa'
    : roleId === 'manager'
    ? '#ec4899'
    : roleId === 'girlfriend'
    ? '#f472b6'
    : roleId === 'father'
    ? '#94a3b8'
    : roleId === 'mother'
    ? '#fb923c'
    : pal.accent;
  const shortsCol = hospitalBed
    ? '#93c5fd'
    : roleId === 'manager'
    ? '#1e293b'
    : roleId === 'girlfriend'
    ? '#312e81'
    : roleId === 'father'
    ? '#1e293b'
    : roleId === 'mother'
    ? '#475569'
    : pal.shorts || '#0f172a';

  const ink = '#0b101c';
  const cx = w * 0.5;
  const flipX = facing === 'left' ? -1 : 1;

  ctx.save();
  if (flipX === -1) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  // === Special Hospital Bed Backdrop & White Right-Leg Plaster Cast (Stage 1.11 Ward Finale!) ===
  if (hospitalBed) {
    // White hospital headboard & soft pillow behind the protagonist
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - 122, h * 0.34, 178, h * 0.58, 18);
    ctx.fill();
    ctx.stroke();

    // Soft white pillow tucked behind shoulders
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 30, h * 0.42, 74, 48, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head & Body Anchor Proportions (320 x 520 knee-up sports-anime scale)
  const headY = hospitalBed ? h * 0.25 : h * 0.19;
  const headR = isFemale ? 44 : 46;
  const shoulderY = headY + headR + 24;
  const shoulderW = isFemale ? 58 : 72;
  const waistY = shoulderY + 128;
  const waistW = isFemale ? 42 : 52;
  const hipY = waistY + 46;
  const hipW = isFemale ? 54 : 58;

  // 1. Back Hair Layer (Long / Ponytail / Twintail / Bob)
  ctx.fillStyle = hairHex;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  if (hairStyle === 'long') {
    ctx.beginPath();
    ctx.moveTo(cx - headR - 10, headY - 6);
    ctx.quadraticCurveTo(cx - headR - 22, shoulderY + 86, cx - headR - 4, shoulderY + 148);
    ctx.lineTo(cx + headR + 6, shoulderY + 148);
    ctx.quadraticCurveTo(cx + headR + 20, shoulderY + 86, cx + headR + 10, headY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hairStyle === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(cx - 24, headY - 12);
    ctx.quadraticCurveTo(cx - 88, headY + 20, cx - 78, shoulderY + 82);
    ctx.quadraticCurveTo(cx - 48, shoulderY + 52, cx - 32, headY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hairStyle === 'twintail') {
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(cx + side * (headR - 4), headY - 12);
      ctx.quadraticCurveTo(cx + side * (headR + 36), headY + 34, cx + side * (headR + 22), shoulderY + 112);
      ctx.quadraticCurveTo(cx + side * (headR - 2), shoulderY + 70, cx + side * (headR - 6), headY + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  } else if (hairStyle === 'bob') {
    ctx.beginPath();
    ctx.moveTo(cx - headR - 8, headY - 4);
    ctx.quadraticCurveTo(cx - headR - 14, headY + 48, cx - headR + 4, headY + 62);
    ctx.lineTo(cx + headR - 4, headY + 62);
    ctx.quadraticCurveTo(cx + headR + 14, headY + 48, cx + headR + 8, headY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Legs & Athletic Shorts (Knee-Up Standing Silhouette OR Hospital Bed Blanket + Plaster Cast!)
  if (!hospitalBed) {
    // Thighs & knees
    ctx.fillStyle = skinHex;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    const thighW = isFemale ? 22 : 25;
    // Left thigh
    ctx.beginPath();
    ctx.roundRect(cx - hipW * 0.56 - 2, hipY + 26, thighW * 1.9, h - hipY, 12);
    ctx.fill();
    ctx.stroke();
    // Right thigh
    ctx.beginPath();
    ctx.roundRect(cx + hipW * 0.56 - thighW * 1.9 + 2, hipY + 26, thighW * 1.9, h - hipY, 12);
    ctx.fill();
    ctx.stroke();

    // Optional Right-Knee White Sports Tape (Act 4 Stages 1.9 ~ 1.11!)
    if (kneeTape) {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      const kx = cx + hipW * 0.56 - thighW * 1.9 + 2;
      ctx.fillRect(kx - 1, h - 54, thighW * 1.9 + 2, 34);
      ctx.strokeRect(kx - 1, h - 54, thighW * 1.9 + 2, 34);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(kx + 4, h - 52);
      ctx.lineTo(kx + thighW * 1.9 - 4, h - 22);
      ctx.moveTo(kx + thighW * 1.9 - 4, h - 52);
      ctx.lineTo(kx + 4, h - 22);
      ctx.stroke();
    }

    // Athletic Volleyball Shorts
    ctx.fillStyle = shortsCol;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - waistW - 2, waistY - 4);
    ctx.lineTo(cx + waistW + 2, waistY - 4);
    ctx.lineTo(cx + hipW + 6, hipY + 46);
    ctx.lineTo(cx + 6, hipY + 48);
    ctx.lineTo(cx, hipY + 24);
    ctx.lineTo(cx - 6, hipY + 48);
    ctx.lineTo(cx - hipW - 6, hipY + 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent side stripe on shorts
    ctx.fillStyle = jerseyAccent;
    ctx.fillRect(cx - hipW - 2, waistY + 6, 8, hipY - waistY + 34);
    ctx.fillRect(cx + hipW - 6, waistY + 6, 8, hipY - waistY + 34);
  }

  // 3. Arms (Natural Sporty Poses reacting to emotion & role!)
  const armW = isFemale ? 20 : 25;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;

  // Back Arm (left side of character facing right)
  ctx.fillStyle = skinHex;
  ctx.beginPath();
  ctx.moveTo(cx - shoulderW + 4, shoulderY + 14);
  ctx.quadraticCurveTo(cx - shoulderW - 26, shoulderY + 80, cx - shoulderW - 14, waistY + 38);
  ctx.lineTo(cx - shoulderW - 14 + armW, waistY + 40);
  ctx.quadraticCurveTo(cx - shoulderW - 4, shoulderY + 78, cx - shoulderW + armW + 4, shoulderY + 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Front Arm (right side of character facing right — dynamic pose!)
  ctx.fillStyle = skinHex;
  if (expr === 'fierce' && !hospitalBed) {
    // Raised clenched fist pump pose!
    ctx.beginPath();
    ctx.moveTo(cx + shoulderW - 6, shoulderY + 14);
    ctx.quadraticCurveTo(cx + shoulderW + 32, shoulderY + 62, cx + shoulderW + 16, shoulderY + 96);
    ctx.lineTo(cx + shoulderW + 38, shoulderY + 36);
    ctx.lineTo(cx + shoulderW + 16, shoulderY + 28);
    ctx.lineTo(cx + shoulderW + 2, shoulderY + 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Clenched fist
    ctx.beginPath();
    ctx.arc(cx + shoulderW + 28, shoulderY + 26, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Confident relaxed athletic arm / hand resting near waist or bed
    ctx.beginPath();
    ctx.moveTo(cx + shoulderW - 4, shoulderY + 14);
    ctx.quadraticCurveTo(cx + shoulderW + 28, shoulderY + 78, cx + shoulderW + 10, waistY + 42);
    ctx.lineTo(cx + shoulderW + 10 - armW, waistY + 44);
    ctx.quadraticCurveTo(cx + shoulderW + 4, shoulderY + 76, cx + shoulderW - armW - 4, shoulderY + 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 4. Upper Torso & Team Jersey / Hospital Pajamas
  ctx.fillStyle = jerseyMain;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - shoulderW, shoulderY + 4);
  ctx.quadraticCurveTo(cx - shoulderW - 14, shoulderY + 30, cx - shoulderW - 6, shoulderY + 52);
  ctx.lineTo(cx - waistW - 8, shoulderY + 48);
  ctx.lineTo(cx - waistW, waistY);
  ctx.lineTo(cx + waistW, waistY);
  ctx.lineTo(cx + waistW + 8, shoulderY + 48);
  ctx.lineTo(cx + shoulderW + 6, shoulderY + 52);
  ctx.quadraticCurveTo(cx + shoulderW + 14, shoulderY + 30, cx + shoulderW, shoulderY + 4);
  ctx.quadraticCurveTo(cx, shoulderY - 12, cx - shoulderW, shoulderY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jersey dynamic diagonal accent stripe (athletic jerseys only!) vs Civilian shirt/cardigan lapels
  ctx.save();
  ctx.clip();
  if (!isCivilian) {
    ctx.fillStyle = jerseyAccent;
    ctx.beginPath();
    ctx.moveTo(cx - shoulderW - 10, shoulderY + 82);
    ctx.lineTo(cx + shoulderW + 10, shoulderY + 50);
    ctx.lineTo(cx + shoulderW + 10, shoulderY + 72);
    ctx.lineTo(cx - shoulderW - 10, shoulderY + 104);
    ctx.closePath();
    ctx.fill();
  } else if (roleId === 'father') {
    // Crisp white inner dress shirt & navy tie under father's jacket
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 22, shoulderY - 4);
    ctx.lineTo(cx + 22, shoulderY - 4);
    ctx.lineTo(cx + 8, waistY);
    ctx.lineTo(cx - 8, waistY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(cx - 5, shoulderY + 16);
    ctx.lineTo(cx + 5, shoulderY + 16);
    ctx.lineTo(cx + 8, waistY - 12);
    ctx.lineTo(cx, waistY);
    ctx.lineTo(cx - 8, waistY - 12);
    ctx.closePath();
    ctx.fill();
  } else if (roleId === 'mother') {
    // Soft cream inner blouse under warm cardigan
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(cx - 16, shoulderY, 32, waistY - shoulderY);
  }
  // Subtle anime cel-shading shadow on back flank
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(cx - shoulderW - 10, shoulderY - 10, shoulderW * 0.52, waistY - shoulderY + 20);
  ctx.restore();

  // Re-stroke jersey outline crisply
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Collar V-neck trim / Girlfriend School Ribbon
  ctx.strokeStyle = jerseyAccent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 22, shoulderY - 1);
  ctx.lineTo(cx, shoulderY + 22);
  ctx.lineTo(cx + 22, shoulderY - 1);
  ctx.stroke();

  if (roleId === 'girlfriend') {
    // Sweet school-uniform pink ribbon bow at collar
    ctx.fillStyle = '#ec4899';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, shoulderY + 20);
    ctx.lineTo(cx - 18, shoulderY + 12);
    ctx.lineTo(cx - 14, shoulderY + 28);
    ctx.closePath();
    ctx.moveTo(cx, shoulderY + 20);
    ctx.lineTo(cx + 18, shoulderY + 12);
    ctx.lineTo(cx + 14, shoulderY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, shoulderY + 20, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Captain Armband for Senior / Devil Captain
  if (roleId === 'senior' || roleId === 'devil_captain') {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.fillRect(cx - shoulderW - 6, shoulderY + 34, 24, 10);
    ctx.strokeRect(cx - shoulderW - 6, shoulderY + 34, 24, 10);
  }

  // Team Manager Clipboard Prop!
  if (roleId === 'manager') {
    ctx.save();
    ctx.translate(cx + 18, shoulderY + 84);
    ctx.rotate(-0.14);
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-24, -32, 48, 64, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-18, -22, 36, 46);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-10, -35, 20, 9);
    ctx.restore();
  }

  // Readable Un-Mirrored Jersey Number on Chest (not shown in hospital pajamas, manager, or civilians!)
  if (!hospitalBed && !isCivilian && roleId !== 'manager' && profile.number !== undefined && profile.number !== 0) {
    ctx.save();
    if (flipX === -1) {
      ctx.translate(cx, shoulderY + 62);
      ctx.scale(-1, 1);
      ctx.translate(-cx, -(shoulderY + 62));
    }
    ctx.font = '900 32px "Segoe UI", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = ink;
    ctx.strokeText(String(profile.number), cx + (flipX === -1 ? -4 : 4), shoulderY + 62);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(profile.number), cx + (flipX === -1 ? -4 : 4), shoulderY + 62);
    ctx.restore();
  }

  // Hospital Blanket & Elevated White Plaster Cast on Right Leg (Stage 1.11 Ward Finale!)
  if (hospitalBed) {
    // Crisp white hospital sheet across waist/lap
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 115, waistY + 4);
    ctx.quadraticCurveTo(cx, waistY - 12, cx + 135, waistY + 18);
    ctx.lineTo(cx + 145, h);
    ctx.lineTo(cx - 125, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thick White Orthopedic Plaster Cast resting slightly elevated on pillow (Right Leg!)
    ctx.save();
    ctx.translate(cx + 58, waistY + 68);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-62, -22, 134, 44, 16);
    ctx.fill();
    ctx.stroke();
    // Plaster wrap bandage diagonal lines + supportive blue sling straps
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    for (let bx = -44; bx <= 54; bx += 18) {
      ctx.beginPath();
      ctx.moveTo(bx, -20);
      ctx.lineTo(bx + 10, 20);
      ctx.stroke();
    }
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-20, -23, 14, 46);
    ctx.fillRect(26, -23, 14, 46);
    ctx.restore();
  }

  // 5. Neck & Chin Shadow
  ctx.fillStyle = skinHex;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(cx - 13, headY + headR - 8, 26, 36, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(120, 62, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, headY + headR + 4, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 6. Anime Head / Face Shape (gently turned 3/4 toward facing direction!)
  ctx.fillStyle = skinHex;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - headR * 0.90, headY - headR * 0.22);
  ctx.quadraticCurveTo(cx - headR * 0.92, headY + headR * 0.62, cx + 4, headY + headR * 0.96);
  ctx.quadraticCurveTo(cx + headR * 0.90, headY + headR * 0.56, cx + headR * 0.88, headY - headR * 0.22);
  ctx.arc(cx, headY - headR * 0.16, headR * 0.90, 0, Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle warm anime cheek blush
  ctx.fillStyle = 'rgba(244, 114, 182, 0.18)';
  ctx.beginPath();
  ctx.ellipse(cx - 20, headY + 14, 8, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 24, headY + 14, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 7. Expressive Anime Eyes, Nose & Mouth (shifted slightly +3px right for 3/4 face-to-face gaze!)
  const gazeShift = 3.5;
  drawAnimeEye(ctx, cx - 16 + gazeShift, headY + 2, 10.5, expr === 'cool' ? 7.5 : 9.8, eyeHex, expr, isFemale, true);
  drawAnimeEye(ctx, cx + 17 + gazeShift, headY + 2, 10.0, expr === 'cool' ? 7.5 : 9.8, eyeHex, expr, isFemale, false);

  // Crisp anime nose flick
  ctx.strokeStyle = 'rgba(110, 62, 42, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 3 + gazeShift, headY + 11);
  ctx.lineTo(cx + 5 + gazeShift, headY + 17);
  ctx.stroke();

  // Live Expression Mouth
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const my = headY + 28;
  if (expr === 'fierce' || expr === 'shock') {
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.ellipse(cx + 2 + gazeShift, my, 10, expr === 'shock' ? 8 : 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 5 + gazeShift, my - 5, 14, 3.5);
  } else if (expr === 'pain' || expr === 'sweat') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - 8 + gazeShift, my - 3, 18, 6.5, 3);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'warm' || expr === 'confident') {
    ctx.beginPath();
    ctx.moveTo(cx - 8 + gazeShift, my - 1);
    ctx.quadraticCurveTo(cx + 3 + gazeShift, my + 7, cx + 12 + gazeShift, my - 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 7 + gazeShift, my);
    ctx.lineTo(cx + 9 + gazeShift, my);
    ctx.stroke();
  }

  if (expr === 'sweat') {
    drawSweatDrop(ctx, cx - 32, headY - 10, 0.72);
  }

  // 8. Front Hair Crown & Sweeping Anime Bangs
  ctx.fillStyle = hairHex;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, headY - 10, headR * 1.03, Math.PI * 0.94, Math.PI * 2.06);
  if (hairStyle === 'spiky') {
    // Dynamic sports-anime spiky bangs & crown tufts
    ctx.lineTo(cx + headR * 1.12, headY - 22);
    ctx.lineTo(cx + headR * 0.85, headY + 2);
    ctx.lineTo(cx + 24, headY - 12);
    ctx.lineTo(cx + 12, headY + 4);
    ctx.lineTo(cx - 2, headY - 16);
    ctx.lineTo(cx - 18, headY + 4);
    ctx.lineTo(cx - 32, headY - 14);
    ctx.lineTo(cx - headR * 0.92, headY + 4);
    ctx.lineTo(cx - headR * 1.14, headY - 20);
  } else {
    ctx.lineTo(cx + headR * 0.92, headY + 4);
    ctx.lineTo(cx + 22, headY - 12);
    ctx.lineTo(cx + 8, headY + 2);
    ctx.lineTo(cx - 6, headY - 14);
    ctx.lineTo(cx - 24, headY + 2);
    ctx.lineTo(cx - headR * 0.92, headY + 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp top anime hair shine arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, headY - 14, headR * 0.68, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  ctx.restore();
}
