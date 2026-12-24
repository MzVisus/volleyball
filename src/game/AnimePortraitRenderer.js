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
  const irisRx = expr === 'sweat' ? rx * 0.46 : rx * 0.68;
  const irisRy = expr === 'sweat' ? ry * 0.50 : ry * 0.80;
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
  if (expr === 'fierce') {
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
  ctx.lineWidth = Math.max(2.2, rx * (expr === 'fierce' ? 0.22 : isFemale ? 0.15 : 0.19));
  ctx.beginPath();
  if (expr === 'fierce') {
    const ox = cx + (isLeft ? -rx * 1.15 : rx * 1.15);
    const ix = cx + (isLeft ? rx * 0.95 : -rx * 0.95);
    ctx.moveTo(ox, cy - ry * 1.55);
    ctx.lineTo(ix, cy - ry * 0.88);
  } else if (expr === 'cool') {
    ctx.moveTo(cx - rx * 1.05, cy - ry * 1.32);
    ctx.lineTo(cx + rx * 1.05, cy - ry * 1.32);
  } else if (expr === 'sweat') {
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
  const eyeRy = expr === 'cool' ? 8.2 : expr === 'fierce' ? 10 : expr === 'sweat' ? 14 : isFemale ? 13.5 : 11;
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
