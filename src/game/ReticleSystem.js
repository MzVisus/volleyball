import * as THREE from 'three';
import { TIMING } from './constants.js';

/**
 * Clean Context-Only Reticle System (NO helper PCI box, NO shrinking timing ring!):
 * - IDLE: completely hidden
 * - ATTACK / SERVE: 1 Full Ball (60×60) + Left 1/3 Ball (20px) + Right 1/3 Ball (20px) = 100×60
 *   Left 1/3 = Right-curve side-spin | Center Ball = Sweet-spot MAX speed | Right 1/3 = Left-curve side-spin
 * - RECEIVE / HOLD-RECEIVE / BLOCK: Horizontal Bat (174×50) + Center Sweet-Spot
 *   Hold Left Click -> 180° Semi-Circle Swing Arc!
 */
export class ReticleSystem {
  constructor() {
    this.root = document.getElementById('reticle-root');
    this.mover = document.getElementById('reticle-mover');
    this.shotTypeBadge = document.getElementById('shot-type-badge');
    this.wristIndicator = document.getElementById('wrist-indicator');

    this.arcSvg = document.getElementById('receive-arc-svg');
    this.arcRay = document.getElementById('receive-arc-ray');

    this.vballReticle = document.getElementById('volleyball-reticle');
    this.contactMarker = document.getElementById('contact-marker');

    this.attackReticle = document.getElementById('attack-bat-reticle');
    this.attackContactMarker = document.getElementById('attack-contact-marker');

    this.timingSvg = document.getElementById('timing-ring-svg');
    this.timingOuter = document.getElementById('timing-ring-outer');
    this.timingInner = document.getElementById('timing-ring-inner');
    this.timingGuide = document.getElementById('timing-ring-guide');

    this.spinArrow = document.getElementById('spin-arrow');
    this.spinLabel = document.getElementById('spin-label');
    this.spinTag = document.getElementById('spin-tag');

    this.stickX = 0;
    this.stickY = 0;
    this.contactX = 0;
    this.contactY = 0;

    this.receiveZone = 'center';
    this.receivePowerFactor = 1.0; // Higher toward narrow front tip (+Y -> up to 1.28x), softer near base (-Y -> 0.84x)!
    this.ballTargetX = 0;
    this.ballTargetY = 0;
    this.receiveLockAccuracy = 1.0;

    this.receiveArcAngle = 0;
    this.lateralReach = 0;

    this.timingActive = false;
    this.timeToOptimal = 999;
    this.timingMode = 'idle';
    this.perfectWindow = TIMING.PERFECT_TOLERANCE;
    this.goodWindow = TIMING.GOOD_TOLERANCE;

    this.wristFlashTimer = 0;
    this.zoneHalfW = 110;
    this.zoneHalfH = 68;
  }

  isAnalogActive() {
    return (
      this.timingMode === 'receive' ||
      this.timingMode === 'spike' ||
      this.timingMode === 'serve'
    );
  }

  onMouseDelta(dx, dy, sensitivity = 1.0) {
    const scale = 0.0046 * sensitivity;
    this.stickX = THREE.MathUtils.clamp(this.stickX + dx * scale, -1.0, 1.0);
    this.stickY = THREE.MathUtils.clamp(this.stickY - dy * scale, -1.0, 1.0);
  }

  resetStick() {
    this.stickX = 0;
    this.stickY = 0;
    this.contactX = 0;
    this.contactY = 0;
    this.receiveArcAngle = 0;
  }

  setTimingWindowScale(scale = 1.0) {
    const s = Math.max(0.65, Math.min(2.0, scale));
    this.perfectWindow = TIMING.PERFECT_TOLERANCE * s;
    this.goodWindow = TIMING.GOOD_TOLERANCE * Math.min(1.5, s);
  }

  flashWrist(text) {
    this.wristIndicator.textContent = text;
    this.wristIndicator.classList.remove('hidden');
    this.wristFlashTimer = 0.85;
  }

  evaluateTiming(isCrouching = false) {
    if (!this.timingActive) {
      return { grade: 'good', multiplier: 0.96, error: 0.08 };
    }
    const perfWin = this.perfectWindow + (isCrouching ? TIMING.CROUCH_WINDOW_BONUS : 0);
    const goodWin = this.goodWindow + (isCrouching ? TIMING.CROUCH_WINDOW_BONUS * 1.4 : 0);
    const absErr = Math.abs(this.timeToOptimal);

    if (absErr <= perfWin) return { grade: 'perfect', multiplier: 1.14, error: 0 };
    if (absErr <= goodWin) return { grade: 'good', multiplier: 0.97, error: absErr };
    return {
      grade: this.timeToOptimal > 0 ? 'early' : 'late',
      multiplier: 0.78,
      error: absErr,
    };
  }

  // Attack reticle: Left 1/3 (sx < -0.60) | Center Full Ball (-0.60..+0.60, inner sweet-spot |sx|<=0.32) | Right 1/3 (sx > +0.60)
  getSpinProfile(mode = 'spike') {
    const sx = this.stickX;
    const sy = this.stickY;

    if (mode === 'receive') {
      const powerTag =
        this.contactY > 0.32 ? '前端強彈' : this.contactY < -0.32 ? '後端緩衝' : '甜蜜區';
      if (this.receiveZone === 'center') {
        return {
          type: 'center',
          armZone: 'sweet',
          speedBonus: this.receivePowerFactor,
          sideSpin: 0,
          topSpin: 0,
          arrow: this.contactY > 0.32 ? '⬆' : '🎯',
          label: powerTag,
          colorHex: this.contactY > 0.32 ? 0xfacc15 : 0x34d399,
        };
      }
      if (this.receiveZone === 'left' || this.receiveZone === 'right') {
        return {
          type: 'side',
          armZone: this.receiveZone,
          speedBonus: this.receivePowerFactor,
          sideSpin: 0,
          topSpin: 0,
          arrow: this.receiveZone === 'left' ? '⬅' : '➡',
          label: `${this.receiveZone === 'left' ? '左側' : '右側'}・${powerTag}`,
          colorHex: 0x38bdf8,
        };
      }
      return {
        type: 'chasing',
        armZone: 'miss',
        speedBonus: this.receivePowerFactor,
        sideSpin: 0,
        topSpin: 0,
        arrow: this.ballTargetX < sx ? '⬅' : '➡',
        label: '調整',
        colorHex: 0xf59e0b,
      };
    }

    // Decoupled (X = Side-Spin, Y = Topspin) Rectangular Attack Reticle:
    // - Horizontal (sx): Side-Spin (側旋) -> boosts sweeping lateral banana curve!
    // - Vertical (-sy): Topspin (正旋) -> boosts BALL SPEED MORE (+up to 16%) AND steep late-phase drop!
    // - Both X and Y spin combine freely on every single strike!
    const inLeftThird = sx < -0.58;
    const inRightThird = sx > 0.58;
    const inSweetSpot = !inLeftThird && !inRightThird && Math.abs(sx) <= 0.34 && Math.abs(sy) <= 0.34;
    const downDrive = Math.max(0, -sy); // Lower on reticle -> stronger Topspin (正旋: faster + steeper late drop!)
    const deepLift = Math.max(0, sy);   // Higher on reticle -> flatter deep court drive!

    // Continuous 2-axis spin decomposition (x = sideSpin, y = topSpin)
    const rawSideSpin = -sx * (inLeftThird || inRightThird ? 38 : 20);
    const rawTopSpin =
      mode === 'spike'
        ? THREE.MathUtils.clamp(12 + downDrive * 32 - deepLift * 8, 3, 44)
        : THREE.MathUtils.clamp(8 + downDrive * 20 - deepLift * 5, 2, 30);

    // Topspin grants stronger ball-speed boost; extreme Side-Spin trades raw speed for wicked lateral curve!
    const topSpeedBoost = (rawTopSpin / 44) * 0.16;
    const sideSpeedTrade = (Math.abs(rawSideSpin) / 38) * 0.07;

    if (inSweetSpot) {
      return {
        type: 'sweet',
        armZone: 'sweet',
        speedBonus: 1.24 + topSpeedBoost * 0.55,
        sideSpin: rawSideSpin * 0.55,
        topSpin: rawTopSpin + 4,
        arrow: '⚡',
        label: '甜蜜正旋',
        colorHex: 0xfacc15,
      };
    }

    if (inLeftThird) {
      return {
        type: 'spin',
        armZone: 'left',
        speedBonus: 0.98 + topSpeedBoost - sideSpeedTrade,
        sideSpin: Math.max(28, rawSideSpin),
        topSpin: rawTopSpin,
        arrow: '↗',
        label: downDrive > 0.38 ? '左旋+正旋' : deepLift > 0.38 ? '左旋深遠' : '強左側旋',
        colorHex: 0x00d4ff,
      };
    }

    if (inRightThird) {
      return {
        type: 'spin',
        armZone: 'right',
        speedBonus: 0.98 + topSpeedBoost - sideSpeedTrade,
        sideSpin: Math.min(-28, rawSideSpin),
        topSpin: rawTopSpin,
        arrow: '↖',
        label: downDrive > 0.38 ? '右旋+正旋' : deepLift > 0.38 ? '右旋深遠' : '強右側旋',
        colorHex: 0x2dd4bf,
      };
    }

    if (sy < -0.34) {
      // Bottom of rectangle -> Max Topspin (高正旋: fastest ball speed + steepest late drop!)
      return {
        type: 'topspin',
        armZone: 'center',
        speedBonus: 1.14 + topSpeedBoost,
        sideSpin: rawSideSpin,
        topSpin: rawTopSpin + 6,
        arrow: '⬇',
        label: Math.abs(sx) > 0.25 ? '強正旋+側旋' : '超強正旋急墜',
        colorHex: 0xf43f5e,
      };
    }

    if (sy > 0.34) {
      // Top of rectangle -> Deep backcourt drive
      return {
        type: 'deep',
        armZone: 'center',
        speedBonus: 1.08 + topSpeedBoost * 0.4,
        sideSpin: rawSideSpin,
        topSpin: rawTopSpin,
        arrow: '⬆',
        label: '深遠推進',
        colorHex: 0x38bdf8,
      };
    }

    return {
      type: 'center',
      armZone: 'center',
      speedBonus: 1.12 + topSpeedBoost * 0.7,
      sideSpin: rawSideSpin,
      topSpin: rawTopSpin,
      arrow: '●',
      label: '正側混合旋',
      colorHex: 0xfde047,
    };
  }

  update(dt, ctx) {
    const {
      camera,
      ballPos,
      ballActive,
      ballShotType = 'normal',
      ballSpeed = 0,
      playerPos,
      isCrouching,
      isAirborne,
      isBlocking,
      isHoldingReceive = false,
      blockShift = 0,
      mode,
      timeToOptimal,
      timingActive,
    } = ctx;

    this.timingMode = mode;
    this.timingActive = timingActive;
    this.timeToOptimal = timeToOptimal;

    if (this.wristFlashTimer > 0) {
      this.wristFlashTimer -= dt;
      if (this.wristFlashTimer <= 0) this.wristIndicator.classList.add('hidden');
    }

    const isAttackView = mode === 'spike' || mode === 'serve';
    const isActiveReticle = isAttackView || mode === 'receive' || isHoldingReceive || isBlocking;

    this.root.classList.toggle('reticle-idle-hidden', !isActiveReticle);

    if (!isActiveReticle) {
      this.stickX = THREE.MathUtils.lerp(this.stickX, 0, Math.min(1, dt * 8.0));
      this.stickY = THREE.MathUtils.lerp(this.stickY, 0, Math.min(1, dt * 8.0));
      this.shotTypeBadge.classList.add('hidden');
      this.arcSvg.classList.add('hidden');
      if (this.timingSvg) this.timingSvg.classList.add('hidden');
      return;
    }

    this.attackReticle.classList.toggle('hidden', !isAttackView);
    this.vballReticle.classList.toggle('hidden', isAttackView);

    this.contactX = THREE.MathUtils.lerp(this.contactX, this.stickX * 0.92, Math.min(1, dt * 18));
    this.contactY = THREE.MathUtils.lerp(this.contactY, this.stickY * 0.82, Math.min(1, dt * 18));

    // Semi-circle receive arc when holding Left Click
    const showArc = isHoldingReceive && !isAttackView && !isBlocking;
    this.arcSvg.classList.toggle('hidden', !showArc);

    if (showArc) {
      const targetAngle = THREE.MathUtils.clamp(this.stickX, -1, 1);
      this.receiveArcAngle = THREE.MathUtils.lerp(this.receiveArcAngle, targetAngle, Math.min(1, dt * 18));
      const rad = this.receiveArcAngle * (Math.PI * 0.44);
      const arcR = 112;
      this.arcRay.setAttribute('x2', (160 + Math.sin(rad) * arcR).toFixed(1));
      this.arcRay.setAttribute('y2', (172 - Math.cos(rad) * arcR).toFixed(1));
    } else {
      this.receiveArcAngle = THREE.MathUtils.lerp(this.receiveArcAngle, this.stickX * 0.6, Math.min(1, dt * 12));
    }

    if ((mode === 'receive' || isHoldingReceive) && ballActive) {
      const toBall = ballPos.clone().sub(playerPos);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      right.y = 0;
      right.normalize();
      const sideDist = toBall.dot(right);
      const targetX = THREE.MathUtils.clamp(sideDist / 1.9, -0.92, 0.92);
      const targetY = THREE.MathUtils.clamp((ballPos.y - 1.3) / 1.35, -0.82, 0.82);

      this.ballTargetX = THREE.MathUtils.lerp(this.ballTargetX, targetX, Math.min(1, dt * 14));
      this.ballTargetY = THREE.MathUtils.lerp(this.ballTargetY, targetY, Math.min(1, dt * 14));

      const dx = this.ballTargetX - this.stickX;
      const dy = this.ballTargetY - this.stickY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      const centerThresh = (isCrouching ? 0.34 : 0.26) + (isHoldingReceive ? 0.08 : 0);
      const wingThresh = (isCrouching ? 0.78 : 0.62) + (isHoldingReceive ? 0.08 : 0);

      if (absDx <= centerThresh && absDy <= 0.6) {
        this.receiveZone = 'center';
        this.receiveLockAccuracy = 1.0;
      } else if (absDx <= wingThresh && absDy <= 0.72) {
        this.receiveZone = dx < 0 ? 'left' : 'right';
        this.receiveLockAccuracy = 0.75;
      } else {
        this.receiveZone = 'miss';
        this.receiveLockAccuracy = THREE.MathUtils.clamp(1 - Math.hypot(dx, dy) / 1.4, 0.1, 0.45);
      }

      if (mode === 'receive') {
        this.shotTypeBadge.classList.remove('hidden', 'badge-float', 'badge-spike');
        const kmh = Math.round(ballSpeed * 3.6 * 1.45);
        if (ballShotType === 'float') {
          this.shotTypeBadge.classList.add('badge-float');
          this.shotTypeBadge.textContent = `🌀 飄球 ${kmh}km/h`;
        } else if (ballShotType === 'spike' || ballSpeed > 13.0) {
          this.shotTypeBadge.classList.add('badge-spike');
          this.shotTypeBadge.textContent = `🔥 重扣 ${kmh}km/h`;
        } else {
          this.shotTypeBadge.textContent = `🏐 ${kmh}km/h`;
        }
      } else {
        this.shotTypeBadge.classList.add('hidden');
      }
    } else {
      this.shotTypeBadge.classList.add('hidden');
      this.receiveZone = 'center';
      this.receiveLockAccuracy = 1.0;
    }

    this.lateralReach = isBlocking ? blockShift : this.receiveArcAngle;

    let moveX = 0;
    let moveY = 0;
    let tiltDeg = 0;
    if (showArc) {
      const rad = this.receiveArcAngle * (Math.PI * 0.44);
      const arcR = 112;
      moveX = Math.sin(rad) * arcR;
      moveY = (1 - Math.cos(rad)) * arcR * 0.72 - 14;
      tiltDeg = this.receiveArcAngle * 34;
    } else if (isAttackView || mode === 'receive') {
      moveX = this.stickX * this.zoneHalfW;
      moveY = -this.stickY * this.zoneHalfH;
    } else if (isBlocking) {
      moveX = blockShift * 88;
    }

    this.mover.style.transform = `translate(${moveX.toFixed(1)}px, ${moveY.toFixed(1)}px)`;
    this.vballReticle.style.transform = `rotate(${tiltDeg.toFixed(1)}deg)`;

    this.vballReticle.classList.toggle('crouch-expand', (isCrouching || isHoldingReceive) && !isAirborne);
    this.vballReticle.classList.toggle('block-mode', isBlocking);
    this.vballReticle.classList.toggle('receive-locked', (mode === 'receive' || isHoldingReceive) && this.receiveZone === 'center');

    // Tapered receive platform power: further forward (higher contactY toward narrow tip) -> stronger rebound!
    this.receivePowerFactor = THREE.MathUtils.clamp(1.0 + this.contactY * 0.28, 0.82, 1.3);

    // Contact dot inside tapered receive platform & tall rectangular attack zone!
    const taperWidth = THREE.MathUtils.lerp(24, 9, (this.contactY + 1) * 0.5);
    this.contactMarker.style.transform = `translate(${(this.contactX * taperWidth).toFixed(1)}px, ${(-this.contactY * 68).toFixed(1)}px)`;
    this.attackContactMarker.style.transform = `translate(${(this.contactX * 44).toFixed(1)}px, ${(-this.contactY * 48).toFixed(1)}px)`;

    const spin = this.getSpinProfile(isHoldingReceive && !isAttackView ? 'receive' : mode);
    if (isBlocking) {
      this.spinArrow.textContent = '✋✋';
      this.spinLabel.textContent = '攔網';
      this.spinTag.style.borderColor = 'rgba(251, 113, 133, 0.85)';
    } else {
      this.spinArrow.textContent = spin.arrow;
      this.spinLabel.textContent = spin.label;
      this.spinTag.style.borderColor = '#' + spin.colorHex.toString(16).padStart(6, '0');
    }

    // Place minimal pill cleanly BELOW taller vertical receive bat (178px) or rectangular attack reticle (124px)
    this.spinTag.style.top = isAttackView ? '132px' : isBlocking ? '132px' : '186px';

    // Dual-Layer Glowing Timing Ring: shrinks from White -> Dazzling Golden Pulse inside Perfect window!
    const activeReticle = isAttackView ? this.attackReticle : this.vballReticle;
    const absErr = Math.abs(timeToOptimal);
    const inPerfect = timingActive && absErr <= this.perfectWindow;
    const inGood = timingActive && !inPerfect && absErr <= this.goodWindow;

    activeReticle.classList.toggle('timing-perfect', inPerfect);
    activeReticle.classList.toggle('timing-good', inGood);

    if (this.timingSvg) {
      const showRing =
        timingActive &&
        !isBlocking &&
        timeToOptimal <= TIMING.RING_ACTIVATION_TIME &&
        timeToOptimal >= -0.32;
      this.timingSvg.classList.toggle('hidden', !showRing);
      if (showRing) {
        const tNorm = THREE.MathUtils.clamp(timeToOptimal / TIMING.RING_ACTIVATION_TIME, 0, 1);
        const guideR = isAttackView ? 62 : 52;
        const outerR = guideR + tNorm * 58;
        const innerR = Math.max(guideR - 8, outerR - 10);
        this.timingGuide.setAttribute('r', guideR.toFixed(1));
        this.timingOuter.setAttribute('r', outerR.toFixed(1));
        this.timingInner.setAttribute('r', innerR.toFixed(1));
        this.timingSvg.classList.toggle('timing-perfect', inPerfect);
        this.timingSvg.classList.toggle('timing-good', inGood);
      }
    }
  }
}
