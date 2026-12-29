import * as THREE from 'three';

/**
 * RetinalGlareOverlay — True Screen-Space 2D Canvas Retinal Flash, Lamp-Over-Ball Occlusion & Afterimage System
 *
 * Renders strictly on top of the 3D WebGL viewport (pointer-events: none) so ceiling mercury lamps
 * deliver authentic "抬頭吃燈光 / 被燈閃到" volleyball sensation WITHOUT overexposing the white ball globally:
 *
 * 1. Instant Full-Screen Retinal Flash:
 *    - When screen center enters any ceiling lamp's 2D screen radius, flashes full-screen white in 0.08s
 *      (peak alpha 0.48 ~ 0.65), then smoothly decays over 0.50s (pupil constriction lag!).
 *    - Simultaneously paints razor-sharp Anamorphic Horizontal Streaks + 8-Ray Cross Starburst + radial bloom
 *      directly at each visible lamp's projected 2D screen position (covering 3D scene & ball!).
 * 2. Real Ball-Crossing-Lamp Occlusion (0.3s ~ 0.6s):
 *    - Projects live 3D ball into 2D screen space; when the ball passes across a ceiling lamp's 2D radius,
 *      fires an intense localized glare bloom directly OVER the ball's surface for 0.3s~0.6s so seams & spin
 *      vanish into white light!
 * 3. Complementary Retinal Afterimage (1.0s):
 *    - After gaze leaves a bright ceiling lamp, leaves 2 translucent pale-cyan & warm-yellow circular retinal
 *      afterimages near upper-center vision that gently drift and fade out over 1.0s.
 */
export class RetinalGlareOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.maxPixelRatio = 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._hasDrawn = false; // Skip clearing (and re-compositing) the canvas while it is already blank

    // Retinal Flash State (0.08s snap-in -> 0.30s brisk fade, capped cleanly at 0.18~0.25!)
    this.flashValue = 0;         // Current full-screen white flash opacity [0 .. 0.25]
    this.flashPeak = 0;          // Target peak opacity (0.18 Day ~ 0.25 Night)
    this.flashPhase = 'idle';    // 'idle' | 'attack' | 'decay'
    this.flashTimer = 0;
    this.sustainedStare = 0;     // Gentle sustained brightness while staring directly at lamp center
    this._wasInsideLampIdx = -1; // Tracks lamp entry for crisp instant flash impulse!
    this._lampCooldowns = new Map(); // Per-lamp 1.5s flash trigger cooldown (prevents rapid re-flashes!)

    // Ball-in-Lamp Occlusion State (subtle glare veil — obscures seams while keeping ball silhouette visible!)
    this.ballOcclusionTimer = 0;
    this.ballOcclusionDuration = 0.36;
    this.ballOcclusionStrength = 0;
    this.lastBallScreenX = 0;
    this.lastBallScreenY = 0;

    // Subtle Retinal Afterimage Spots (0.50s fade, 0.08~0.12 alpha after gaze leaves lamp!)
    this.afterimages = []; // [{ xNorm, yNorm, radius, age, life, kind }]
    this._peakGlareBeforeExit = 0;

    // Scratch vectors (zero GC allocations per frame!)
    this._proj = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();

    this.resize();
  }

  setMaxPixelRatio(ratio) {
    this.maxPixelRatio = ratio;
    this.resize();
  }

  resize() {
    if (!this.canvas) return;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
  }

  clear() {
    this.flashValue = 0;
    this.flashPeak = 0;
    this.flashPhase = 'idle';
    this.flashTimer = 0;
    this.sustainedStare = 0;
    this._wasInsideLampIdx = -1;
    this._lampCooldowns.clear();
    this.ballOcclusionTimer = 0;
    this.ballOcclusionStrength = 0;
    this.afterimages.length = 0;
    this._peakGlareBeforeExit = 0;
    if (this.ctx && this.canvas) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  /**
   * Projects a 3D world point to 2D screen pixel coordinates.
   * Returns null if behind camera or far offscreen.
   */
  _projectToScreen(worldPos, camera) {
    this._toTarget.subVectors(worldPos, camera.position);
    const dist = this._toTarget.length();
    if (dist < 0.8) return null;
    this._toTarget.divideScalar(dist);
    const dot = this._camFwd.dot(this._toTarget);
    if (dot <= 0.15) return null; // Behind camera or near-perpendicular

    this._proj.copy(worldPos).project(camera);
    if (this._proj.z >= 1.0) return null;

    const sx = (this._proj.x * 0.5 + 0.5) * this.width;
    const sy = (-this._proj.y * 0.5 + 0.5) * this.height;
    if (sx < -260 || sx > this.width + 260 || sy < -260 || sy > this.height + 260) {
      return null;
    }
    const angleDeg = Math.acos(THREE.MathUtils.clamp(dot, -1, 1)) * (180 / Math.PI);
    return { sx, sy, dist, angleDeg, dot };
  }

  _triggerRetinalFlash(peakAlpha, lampIdx = -1) {
    if (lampIdx >= 0 && (this._lampCooldowns.get(lampIdx) || 0) > 0) {
      return false;
    }
    this.flashPeak = Math.min(0.25, Math.max(this.flashPeak * 0.65, peakAlpha));
    this.flashPhase = 'attack';
    this.flashTimer = 0;
    if (lampIdx >= 0) {
      this._lampCooldowns.set(lampIdx, 1.5); // 1.5s per-lamp cooldown!
    }
    return true;
  }

  _spawnAfterimages(intensity) {
    const cx = 0.5 + (Math.random() - 0.5) * 0.04;
    const cy = 0.37 + (Math.random() - 0.5) * 0.03;
    const baseR = Math.min(this.width, this.height) * (0.048 + intensity * 0.025);
    this.afterimages = [
      {
        xNorm: cx,
        yNorm: cy,
        radius: baseR,
        age: 0,
        life: 0.50,
        peakAlpha: THREE.MathUtils.clamp(0.08 + intensity * 0.04, 0.08, 0.12),
        kind: 'cyan',
      },
      {
        xNorm: cx + (Math.random() < 0.5 ? -0.045 : 0.045),
        yNorm: cy + 0.05,
        radius: baseR * 0.65,
        age: 0,
        life: 0.45,
        peakAlpha: THREE.MathUtils.clamp(0.07 + intensity * 0.03, 0.07, 0.10),
        kind: 'warm',
      },
    ];
  }

  /**
   * Main per-frame update & 2D canvas draw!
   */
  updateAndRender(dt, { active, camera, venue, venueMeta, ballPos = null, ballActive = false }) {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    if (this._hasDrawn) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this._hasDrawn = false;
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const hasLampGlare =
      active &&
      Boolean(camera) &&
      Boolean(venueMeta?.hasDirectLampGlare) &&
      Boolean(venue?.lightFixturePositions?.length);

    if (!hasLampGlare) {
      if (this.flashValue > 0 || this.afterimages.length > 0 || this.ballOcclusionTimer > 0) {
        this.clear();
      }
      return;
    }
    this._hasDrawn = true;

    const W = this.width;
    const H = this.height;
    const minDim = Math.min(W, H);
    const centerX = W * 0.5;
    const centerY = H * 0.5;
    const lampScale = venueMeta.lampGlareScale ?? 1.0; // 0.96 Day School Gym | 1.18 Night Strong-Light School Gym!
    const isNightGlare = Boolean(venueMeta.isNightVenue);

    camera.getWorldDirection(this._camFwd);
    // Tick per-lamp 1.5s flash trigger cooldowns
    for (const [idx, cd] of this._lampCooldowns.entries()) {
      const nextCd = cd - dt;
      if (nextCd <= 0) this._lampCooldowns.delete(idx);
      else this._lampCooldowns.set(idx, nextCd);
    }

    // 1. Project live airborne ball to 2D screen coordinates (for real Lamp-Over-Ball Occlusion!)
    let ballProj = null;
    if (ballActive && ballPos && ballPos.y > 1.8) {
      ballProj = this._projectToScreen(ballPos, camera);
      if (ballProj) {
        this.lastBallScreenX = ballProj.sx;
        this.lastBallScreenY = ballProj.sy;
      }
    }

    // 2. Tighter (-40%) 2D screen trigger radii so only near-center lamp stares or dead-on ball-over-lamp trigger glare!
    const triggerRadiusPx = minDim * 0.144; // -40% from 0.24 -> must aim very close to bulb center!
    const ballOverlapRadiusPx = minDim * 0.12; // -40% from 0.20 -> ball must pass directly across bulb!
    const visibleLamps = [];

    let closestCrosshairIdx = -1;
    let closestCrosshairDist = Infinity;
    let bestStareIntensity = 0;
    let ballHitLampIdx = -1;
    let ballHitIntensity = 0;

    venue.lightFixturePositions.forEach((lampWorldPos, idx) => {
      const p = this._projectToScreen(lampWorldPos, camera);
      if (!p) return;

      const distToCenter = Math.hypot(p.sx - centerX, p.sy - centerY);
      const distAtten = THREE.MathUtils.clamp(18 / Math.max(7.5, p.dist), 0.72, 1.15);

      // Tighter 18° view cone so subtle starburst only appears when looking genuinely near the lamp
      const viewIntensity =
        p.angleDeg < 18
          ? THREE.MathUtils.clamp(Math.pow((18 - p.angleDeg) / 18, 1.4) * distAtten * lampScale, 0, 1.0)
          : 0;

      if (distToCenter < triggerRadiusPx && distToCenter < closestCrosshairDist) {
        closestCrosshairDist = distToCenter;
        closestCrosshairIdx = idx;
      }
      if (distToCenter < triggerRadiusPx * 1.15) {
        const proximity = 1 - distToCenter / (triggerRadiusPx * 1.15);
        const stare = THREE.MathUtils.clamp(Math.pow(proximity, 1.05) * distAtten * lampScale, 0, 1.0);
        if (stare > bestStareIntensity) bestStareIntensity = stare;
      }

      // Check 2D Screen-Space Ball-Crossing-Lamp Overlap!
      let ballOverlap = 0;
      if (ballProj) {
        const ballLampDistPx = Math.hypot(ballProj.sx - p.sx, ballProj.sy - p.sy);
        if (ballLampDistPx < ballOverlapRadiusPx) {
          ballOverlap = Math.pow(1 - ballLampDistPx / ballOverlapRadiusPx, 0.9) * distAtten * lampScale;
          if (ballOverlap > ballHitIntensity) {
            ballHitIntensity = ballOverlap;
            ballHitLampIdx = idx;
          }
        }
      }

      if (viewIntensity > 0.02 || ballOverlap > 0.05) {
        visibleLamps.push({
          sx: p.sx,
          sy: p.sy,
          dist: p.dist,
          angleDeg: p.angleDeg,
          intensity: Math.max(viewIntensity, ballOverlap * 0.85),
          ballOverlap,
        });
      }
    });

    // 3. Trigger Subtle 0.08s -> 0.30s Full-Screen Retinal Flash (max 0.18~0.25, 1.5s per-lamp cooldown!)
    if (closestCrosshairIdx !== -1) {
      const enteringNewLamp = this._wasInsideLampIdx !== closestCrosshairIdx;
      if (enteringNewLamp) {
        const peakTarget = isNightGlare
          ? THREE.MathUtils.clamp(0.21 + bestStareIntensity * 0.04, 0.20, 0.25)
          : THREE.MathUtils.clamp(0.18 + bestStareIntensity * 0.04, 0.18, 0.22);
        this._triggerRetinalFlash(peakTarget, closestCrosshairIdx);
      }
      this._wasInsideLampIdx = closestCrosshairIdx;
      this._peakGlareBeforeExit = Math.max(this._peakGlareBeforeExit, bestStareIntensity);
    } else {
      if (this._wasInsideLampIdx !== -1 && this._peakGlareBeforeExit > 0.38) {
        this._spawnAfterimages(this._peakGlareBeforeExit);
      }
      this._wasInsideLampIdx = -1;
      this._peakGlareBeforeExit = Math.max(0, this._peakGlareBeforeExit - dt * 3.0);
    }

    // Advance Full-Screen Retinal Flash Envelope (0.08s snap-in -> 0.30s brisk smooth fade-out!)
    if (this.flashPhase === 'attack') {
      this.flashTimer += dt;
      const t = Math.min(1, this.flashTimer / 0.08);
      this.flashValue = this.flashPeak * (1 - Math.pow(1 - t, 2.2));
      if (this.flashTimer >= 0.08) {
        this.flashPhase = 'decay';
        this.flashTimer = 0;
      }
    } else if (this.flashPhase === 'decay') {
      this.flashTimer += dt;
      const t = Math.min(1, this.flashTimer / 0.30);
      this.flashValue = this.flashPeak * Math.pow(1 - t, 1.85);
      if (t >= 1) {
        this.flashPhase = 'idle';
        this.flashValue = 0;
        this.flashPeak = 0;
      }
    }

    // Very subtle sustained screen wash while holding crosshair dead-on bulb center (never exceeds 0.11!)
    const sustainedTarget = bestStareIntensity * (isNightGlare ? 0.11 : 0.08);
    this.sustainedStare = THREE.MathUtils.lerp(
      this.sustainedStare,
      sustainedTarget,
      Math.min(1, dt * (sustainedTarget > this.sustainedStare ? 10 : 4.5))
    );

    // 4. Advance Ball-Crossing-Lamp Occlusion Timer (hides seams/spin while keeping ball outline faintly visible!)
    if (ballHitLampIdx !== -1) {
      this.ballOcclusionDuration = isNightGlare ? 0.42 : 0.34;
      this.ballOcclusionTimer = this.ballOcclusionDuration;
      this.ballOcclusionStrength = Math.max(this.ballOcclusionStrength, Math.min(0.62, 0.36 + ballHitIntensity * 0.26));
      if (ballHitIntensity > 0.5) {
        this._triggerRetinalFlash(isNightGlare ? 0.22 : 0.18, ballHitLampIdx);
      }
    } else if (this.ballOcclusionTimer > 0) {
      this.ballOcclusionTimer = Math.max(0, this.ballOcclusionTimer - dt);
    }
    const ballOccAlpha =
      this.ballOcclusionTimer > 0
        ? (this.ballOcclusionTimer / Math.max(0.1, this.ballOcclusionDuration)) * this.ballOcclusionStrength
        : 0;

    // ==================== RENDER TO 2D SCREEN-SPACE OVERLAY CANVAS (~50% Refined Size & Brightness!) ====================
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // A. Refined (-50% scale & alpha) Lamp Anamorphic Streak + Cross Starburst + Core Halo
    for (const lamp of visibleLamps) {
      const k = Math.min(1.0, lamp.intensity);
      const radius = minDim * (0.11 + k * 0.13); // ~50% tighter halo!

      // 1) Delicate radial core glow (never wipes out nearby space!)
      const radGrad = ctx.createRadialGradient(lamp.sx, lamp.sy, 1, lamp.sx, lamp.sy, radius);
      if (isNightGlare) {
        radGrad.addColorStop(0.0, `rgba(255, 255, 255, ${(0.28 + k * 0.28).toFixed(3)})`);
        radGrad.addColorStop(0.26, `rgba(230, 245, 255, ${(k * 0.36).toFixed(3)})`);
        radGrad.addColorStop(0.58, `rgba(186, 230, 253, ${(k * 0.14).toFixed(3)})`);
        radGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      } else {
        radGrad.addColorStop(0.0, `rgba(255, 254, 245, ${(0.25 + k * 0.26).toFixed(3)})`);
        radGrad.addColorStop(0.28, `rgba(255, 244, 212, ${(k * 0.32).toFixed(3)})`);
        radGrad.addColorStop(0.58, `rgba(254, 232, 165, ${(k * 0.12).toFixed(3)})`);
        radGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      }
      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(lamp.sx, lamp.sy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 2) Fine Anamorphic Horizontal Streak (-50% width, thickness & opacity!)
      const streakHalfW = W * (0.11 + k * 0.15);
      const streakH = 4 + k * 10;
      const streakGrad = ctx.createLinearGradient(lamp.sx - streakHalfW, lamp.sy, lamp.sx + streakHalfW, lamp.sy);
      const streakTint = isNightGlare ? '205, 238, 255' : '255, 244, 210';
      streakGrad.addColorStop(0.0, `rgba(${streakTint}, 0)`);
      streakGrad.addColorStop(0.32, `rgba(${streakTint}, ${(k * 0.16).toFixed(3)})`);
      streakGrad.addColorStop(0.50, `rgba(255, 255, 255, ${(k * 0.48).toFixed(3)})`);
      streakGrad.addColorStop(0.68, `rgba(${streakTint}, ${(k * 0.16).toFixed(3)})`);
      streakGrad.addColorStop(1.0, `rgba(${streakTint}, 0)`);
      ctx.fillStyle = streakGrad;
      ctx.beginPath();
      ctx.ellipse(lamp.sx, lamp.sy, streakHalfW, streakH * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3) Fine Crisp Cross Starburst Spikes (-50% length, width & alpha!)
      const rayLen = minDim * (0.09 + k * 0.12);
      const rotBase = ((lamp.sx - centerX) / W) * 0.45;
      const angles = [0, Math.PI * 0.5, Math.PI * 0.25, Math.PI * 0.75];
      angles.forEach((a, i) => {
        const len = i < 2 ? rayLen : rayLen * 0.62;
        const thick = i < 2 ? 2.2 + k * 3.0 : 1.3 + k * 1.8;
        ctx.save();
        ctx.translate(lamp.sx, lamp.sy);
        ctx.rotate(a + rotBase);
        const rg = ctx.createLinearGradient(-len, 0, len, 0);
        rg.addColorStop(0, 'rgba(255,255,255,0)');
        rg.addColorStop(0.38, `rgba(${streakTint}, ${(k * 0.24).toFixed(3)})`);
        rg.addColorStop(0.5, `rgba(255,255,255, ${(k * 0.48).toFixed(3)})`);
        rg.addColorStop(0.62, `rgba(${streakTint}, ${(k * 0.24).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(0, -thick);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, thick);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // 4) Delicate Chromatic Optical Flare Rings
      const flareRings = [
        { t: 0.44, r: 22 + k * 14, c1: 'rgba(56,189,248,0.16)', c2: 'rgba(250,204,21,0.12)' },
        { t: 0.92, r: 14 + k * 9, c1: 'rgba(254,240,138,0.18)', c2: 'rgba(251,146,60,0.09)' },
        { t: 1.38, r: 30 + k * 18, c1: 'rgba(168,85,247,0.10)', c2: 'rgba(56,189,248,0.13)' },
      ];
      for (const fr of flareRings) {
        const fx = centerX + (centerX - lamp.sx) * fr.t;
        const fy = centerY + (centerY - lamp.sy) * fr.t;
        const fg = ctx.createRadialGradient(fx, fy, fr.r * 0.35, fx, fy, fr.r);
        fg.addColorStop(0, 'rgba(255,255,255,0)');
        fg.addColorStop(0.65, fr.c1);
        fg.addColorStop(0.88, fr.c2);
        fg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = Math.min(0.55, k * 0.50);
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fx, fy, fr.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;
    }

    // B. Translucent Ball-Crossing-Lamp Glare (interferes with seams/spin while keeping ball silhouette dimly readable!)
    if (ballOccAlpha > 0.02) {
      const bx = ballProj ? ballProj.sx : this.lastBallScreenX;
      const by = ballProj ? ballProj.sy : this.lastBallScreenY;
      const occR = minDim * (0.075 + ballOccAlpha * 0.08);
      const bg = ctx.createRadialGradient(bx, by, 2, bx, by, occR);
      bg.addColorStop(0.0, `rgba(255, 255, 255, ${Math.min(0.62, ballOccAlpha * 0.92).toFixed(3)})`);
      bg.addColorStop(0.45, `rgba(240, 249, 255, ${Math.min(0.42, ballOccAlpha * 0.62).toFixed(3)})`);
      bg.addColorStop(0.80, `rgba(212, 238, 255, ${(ballOccAlpha * 0.18).toFixed(3)})`);
      bg.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, occR, 0, Math.PI * 2);
      ctx.fill();
    }

    // C. Full-Screen Retinal Flash Overlay (strictly capped at 0.25 maxOpacity, fades out cleanly in 0.30s!)
    const totalScreenFlash = Math.min(0.25, Math.max(this.flashValue, this.sustainedStare));
    if (totalScreenFlash > 0.005) {
      ctx.globalCompositeOperation = 'source-over';
      const flashTint = isNightGlare ? '248, 252, 255' : '255, 252, 242';
      ctx.fillStyle = `rgba(${flashTint}, ${totalScreenFlash.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // D. Retinal Afterimages (1~2 translucent pale-cyan / warm-yellow discs lingering for 1.0s after looking away!)
    if (this.afterimages.length > 0) {
      ctx.globalCompositeOperation = 'screen';
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        const ai = this.afterimages[i];
        ai.age += dt;
        if (ai.age >= ai.life) {
          this.afterimages.splice(i, 1);
          continue;
        }
        const frac = 1 - ai.age / ai.life;
        const alpha = ai.peakAlpha * Math.pow(frac, 1.45);
        const ax = ai.xNorm * W;
        const ay = ai.yNorm * H;
        const r = ai.radius * (0.92 + (1 - frac) * 0.22);

        const ag = ctx.createRadialGradient(ax, ay, r * 0.1, ax, ay, r);
        if (ai.kind === 'cyan') {
          ag.addColorStop(0.0, `rgba(110, 238, 255, ${(alpha * 0.92).toFixed(3)})`);
          ag.addColorStop(0.55, `rgba(56, 189, 248, ${(alpha * 0.55).toFixed(3)})`);
          ag.addColorStop(0.85, `rgba(168, 85, 247, ${(alpha * 0.22).toFixed(3)})`);
          ag.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
        } else {
          ag.addColorStop(0.0, `rgba(254, 240, 138, ${(alpha * 0.88).toFixed(3)})`);
          ag.addColorStop(0.55, `rgba(251, 191, 36, ${(alpha * 0.45).toFixed(3)})`);
          ag.addColorStop(1.0, 'rgba(251, 191, 36, 0)');
        }
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
