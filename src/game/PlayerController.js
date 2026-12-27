import * as THREE from 'three';
import { COURT, PLAYER } from './constants.js';

export class PlayerController {
  constructor(camera, domElement, audio, reticle) {
    this.camera = camera;
    this.domElement = domElement;
    this.audio = audio;
    this.reticle = reticle;

    this.pos = new THREE.Vector3(-1.8, 0, 5.8);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0.08;
    this.sensitivity = 1.0;

    this.isLocked = false;
    this.isGameActive = false; // True while actively playing (menu hidden) so keyboard NEVER freezes if browser delays Pointer Lock!
    this.keys = new Set();
    this.mouseButtons = { left: false, right: false };

    // Movement & Action States
    this.isGrounded = true;
    this.isCrouching = false;
    this.isSprinting = false;
    this.runMomentum = 0; // Auto-accelerating run speed (0 -> SPRINT_SPEED cap, no Shift needed!)
    this.isHoldingReceive = false;
    this.isBlocking = false;
    this.canBlock = false;
    this.isDiving = false;
    this.diveTimer = 0;
    this.diveCatchActive = false; // Active scoop window while lunging forward!
    this.diveRecoveryTimer = 0;
    this.diveCooldown = 0;
    this.diveDir = new THREE.Vector3();
    this.maxStamina = PLAYER.MAX_STAMINA;
    this.stamina = this.maxStamina;

    // Recoil Recovery, Heavy-Impact Knockdown (倒地), and Height-Scaled Jump Landing Cushion!
    this.recoilRecoveryTimer = 0;
    this.recoilRecoveryTotal = 0;
    this.isKnockedDown = false;
    this.knockdownTimer = 0;
    this.knockdownTotal = 0;
    this.knockdownRollSign = 1;
    this.jumpPeakY = 0;
    this.landingRecoveryTimer = 0;
    this.landingRecoveryTotal = 0;
    this.pendingAirImpactRecovery = 0;

    // Approach speed ratio captured at jump takeoff -> grants Spike Ball Speed bonus!
    this.jumpApproachRatio = 0;

    // Story Mode dynamic multipliers (speed, jump, stamina recovery for Ch.1 & Ch.2 buffs!)
    this.speedMult = 1.0;
    this.storyJumpMult = 1.0;
    this.staminaRegenMult = 1.0;
    // Live Engine Physics Properties dynamically overwritten by applyHeroStats() (ZERO hardcoded speed/jump caps!)
    this.walkCruiseSpeed = 4.5;
    this.sprintSpeed = 6.5;
    this.runStartSpeed = 3.1;
    this.crouchSpeed = 2.6;
    this.jumpVelBase = 2.57;
    this.jumpApproachBonus = 0.36;
    this.blockJumpVel = 2.70;
    this.liveReachHeightM = 2.45;
    this.statMoveMult = 1.0;
    this.statDiveSpeedMult = 1.0;
    this.statJumpVelMult = 1.0;
    this.statStaminaCostMult = 1.0;
    // Outdoor wet-court surface slipperiness (0 = dry crisp grip, 1 = subtle wet stopping slide!)
    this.wetSlipFactor = 0.0;

    this.currentEyeY = PLAYER.EYE_STAND;
    this.cameraRoll = 0;
    this.shakeTime = 0;
    this.shakeDuration = 0.14;
    this.shakeAmp = 0;
    this.recoilPitchKick = 0;  // Crisp upward/backward shock kick on heavy ball impacts!
    this.recoilVel = new THREE.Vector3(); // Decaying knockback momentum from fast receives / blocks / spikes
    this.blockShift = 0;
    this.manualLookTimer = 0;
    this._prevMoveDir = new THREE.Vector3();
    this._swayAccumDx = 0;
    this._swayAccumDy = 0;

    this.mouseHistory = [];

    // Callbacks wired by VolleyballGame
    this.onLeftClick = null;
    this.onLeftRelease = null;
    this.onRightClick = null;
    this.onOverhandReceive = null; // Key Q
    this.onDiveKey = null;         // Key F / V
    this.onShortTossKey = null;    // Key R (Short low toss for Jump-Float Serve!)
    this.onWheelTip = null;        // Mouse Wheel
    this.onBlockTrigger = null;    // Key E
    this.onApproachJump = null;
    this.onJumpTriggered = null;   // Fired on every jump (used by Story 1.4 Knee Status!)
    this.onDiveTriggered = null;   // Fired on every dive (used by Story 1.4 Knee Status!)
    this.onHardStopTriggered = null; // Fired on hard-braking stop / sharp cut (used by Story 1.11 Knee Status!)
    this._lastHardStopAt = 0;
    this.onKnockdown = null;       // Fired when an ultra-fast ball knocks player onto the floor!
    this.onTacticKey = null;       // Keys 1-5
    this.onDrillKey = null;        // F1-F4
    this.onHeroSwitchKey = null;   // F1/F2 (in Match) or F5/F6 (anytime) -> Switch Male/Female Hero!
    this.onLockChange = null;
    this.onLockError = null;
    this.onPauseEscape = null;
    this.onMouseMoveRaw = null;

    this._bindEvents();
  }

  _bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.domElement;
      if (!this.isLocked) {
        this.keys.clear();
        this.mouseButtons.left = false;
        this.mouseButtons.right = false;
        this.isBlocking = false;
        this.isHoldingReceive = false;
      }
      if (this.onLockChange) this.onLockChange(this.isLocked);
    });

    document.addEventListener('pointerlockerror', () => {
      if (this.onLockError) this.onLockError();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseButtons.left = false;
      this.mouseButtons.right = false;
      this.isHoldingReceive = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isLocked) return;
      // Guard against browser Pointer Lock single-frame delta spikes!
      const rawDx = e.movementX || 0;
      const rawDy = e.movementY || 0;
      if (Math.abs(rawDx) > 240 || Math.abs(rawDy) > 240) return;

      const dx = rawDx;
      const dy = rawDy;
      this._swayAccumDx = THREE.MathUtils.clamp(this._swayAccumDx + dx, -140, 140);
      this._swayAccumDy = THREE.MathUtils.clamp(this._swayAccumDy + dy, -140, 140);

      const now = performance.now();
      this.mouseHistory.push({ t: now, dx, dy });
      if (this.mouseHistory.length > 24) this.mouseHistory.shift();

      if (this.onMouseMoveRaw) this.onMouseMoveRaw(dx, dy);

      // Immediately yield auto-tracking on ANY mouse motion so camera NEVER feels locked/stuck!
      if (dx !== 0 || dy !== 0) {
        this.manualLookTimer = 0.85;
      }

      if (this.isBlocking) {
        this.blockShift = THREE.MathUtils.clamp(
          this.blockShift + dx * 0.0045 * this.sensitivity,
          -1,
          1
        );
        this.yaw -= dx * 0.0014 * this.sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0018 * this.sensitivity, -0.95, 1.42);
        return;
      }

      if (this.reticle.isAnalogActive() || this.isHoldingReceive) {
        this.reticle.onMouseDelta(dx, dy, this.sensitivity);
        // Keep camera turn responsive & fluid even while steering reticle (never feels frozen!)
        const lookScale = this.isHoldingReceive ? 0.0012 * this.sensitivity : 0.00185 * this.sensitivity;
        this.yaw -= dx * lookScale;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * lookScale, -1.05, 1.45);
      } else {
        const s = 0.0021 * this.sensitivity;
        this.yaw -= dx * s;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * s, -1.05, 1.45);
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.isLocked && !this.isGameActive) return;
        e.preventDefault();
        if (Math.abs(e.deltaY) > 4 && this.onWheelTip) {
          // dir < 0 = Wheel Up (往上搓球) | dir > 0 = Wheel Down (往下搓球)
          this.onWheelTip(Math.sign(e.deltaY));
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      const code = e.code;

      // Always let Escape open Pause Menu cleanly even if browser delayed/rejected Pointer Lock!
      if (code === 'Escape' && this.isGameActive && !this.isLocked) {
        if (this.onPauseEscape) this.onPauseEscape();
        return;
      }

      if (!this.isLocked && !this.isGameActive) return;

      if (code === 'Space' || code === 'ControlLeft' || code === 'ControlRight') {
        e.preventDefault();
      }

      if (!this.keys.has(code)) {
        this.keys.add(code);
        if (code === 'Space') this._tryJump();
        if (code === 'KeyE') this._tryBlockAction();
        // Dedicated 1-button Dive keys: F or V (Shift is now Hold-to-Sprint, and Shift + Right-Click also dives!)
        if ((code === 'KeyF' || code === 'KeyV') && this.onDiveKey) {
          this.onDiveKey();
        }
        if (code === 'KeyR' && this.onShortTossKey) this.onShortTossKey();
        if (code === 'KeyQ' && this.onOverhandReceive) this.onOverhandReceive();
        if (code === 'Digit1' && this.onTacticKey) this.onTacticKey(1);
        if (code === 'Digit2' && this.onTacticKey) this.onTacticKey(2);
        if (code === 'Digit3' && this.onTacticKey) this.onTacticKey(3);
        if (code === 'Digit4' && this.onTacticKey) this.onTacticKey(4);
        if (code === 'Digit5' && this.onTacticKey) this.onTacticKey(5);
        if (code === 'F1') { e.preventDefault(); if (this.onDrillKey) this.onDrillKey('spike', 'male'); }
        if (code === 'F2') { e.preventDefault(); if (this.onDrillKey) this.onDrillKey('receive', 'female'); }
        if (code === 'F3' && this.onDrillKey) { e.preventDefault(); this.onDrillKey('block'); }
        if (code === 'F4' && this.onDrillKey) { e.preventDefault(); this.onDrillKey('serve'); }
        if (code === 'F5' && this.onHeroSwitchKey) { e.preventDefault(); this.onHeroSwitchKey('male'); }
        if (code === 'F6' && this.onHeroSwitchKey) { e.preventDefault(); this.onHeroSwitchKey('female'); }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousedown', (e) => {
      // 1-click auto-recovery: if playing and Pointer Lock was delayed/rejected by browser, clicking viewport locks immediately!
      if (!this.isLocked) {
        const hitUI =
          e.target instanceof Element &&
          Boolean(
            e.target.closest(
              '#vrm-error-banner, #title-screen, #tutorial-overlay, #free-match-overlay, #story-hub-overlay, #story-chapter-overlay, #story-prep-overlay, #character-studio-overlay, #venue-showcase-overlay, #pause-overlay, #result-overlay, #practice-bar, #story-select-overlay, #story-dialogue-overlay, #story-epilogue-overlay, #upgrade-modal-overlay, button, input, select, label'
            )
          );
        if (this.isGameActive && !hitUI) {
          this.lockPointer();
        } else {
          return;
        }
      }
      if (e.button === 0) {
        this.mouseButtons.left = true;
        if (this.onLeftClick) this.onLeftClick();
      } else if (e.button === 2) {
        this.mouseButtons.right = true;
        if (this.onRightClick) this.onRightClick();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseButtons.left = false;
        this.isHoldingReceive = false;
        if ((this.isLocked || this.isGameActive) && this.onLeftRelease) this.onLeftRelease();
      }
      if (e.button === 2) this.mouseButtons.right = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.isLocked || this.isGameActive) e.preventDefault();
    });
  }

  getRecentMouseFlick(windowMs = 115) {
    const cutoff = performance.now() - windowMs;
    let sumX = 0;
    let sumY = 0;
    for (let i = this.mouseHistory.length - 1; i >= 0; i--) {
      const m = this.mouseHistory[i];
      if (m.t < cutoff) break;
      sumX += m.dx;
      sumY += m.dy;
    }
    return { dx: sumX, dy: sumY };
  }

  lockPointer() {
    if (this.domElement.requestPointerLock) {
      try {
        const res = this.domElement.requestPointerLock();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            if (this.onLockError) this.onLockError();
          });
        }
      } catch {
        if (this.onLockError) this.onLockError();
      }
    }
  }

  unlockPointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  setPose(x, z, yaw = 0, pitch = 0.08) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = pitch;
    this.isGrounded = true;
    this.isDiving = false;
    this.diveTimer = 0;
    this.diveCatchActive = false;
    this.diveRecoveryTimer = 0;
    this.recoilRecoveryTimer = 0;
    this.recoilRecoveryTotal = 0;
    this.isKnockedDown = false;
    this.knockdownTimer = 0;
    this.knockdownTotal = 0;
    this.jumpPeakY = 0;
    this.landingRecoveryTimer = 0;
    this.landingRecoveryTotal = 0;
    this.pendingAirImpactRecovery = 0;
    this.isBlocking = false;
    this.isHoldingReceive = false;
    this.runMomentum = 0;
    this.recoilVel.set(0, 0, 0);
    this.recoilPitchKick = 0;
    this.jumpApproachRatio = 0;
    this.blockShift = 0;
    this.reticle.resetStick();
    this._syncCamera(0.016);
  }

  triggerShake(amp = 0.06, duration = 0.14, pitchKick = 0) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeDuration = Math.max(duration, 0.08);
    this.shakeTime = Math.max(this.shakeTime, duration);
    if (pitchKick !== 0) {
      this.recoilPitchKick = THREE.MathUtils.clamp(this.recoilPitchKick + pitchKick, -0.14, 0.14);
    }
  }

  /**
   * Apply real Newtonian knockback reaction force when receiving/blocking/spiking fast balls!
   * - Scales with ball speed
   * - Dropping your center of gravity (`C / Ctrl` Low Stance) cuts knockback & recovery by 64% and prevents Knockdown!
   * - Bracing (`isHoldingReceive`) cuts knockback by 35%!
   * - When `causeStagger = true` (receives / shanks / blocks), stronger force causes longer Recovery Time,
   *   and extreme cannon shots while standing upright can trigger full Knockdown (倒地)!
   */
  applyRecoil(dirVec, baseStrength = 2.5, causeStagger = false) {
    const dir = dirVec.clone();
    dir.y = 0;
    if (dir.lengthSq() < 0.001) {
      // Default push directly backward relative to where player is facing
      dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    } else {
      dir.normalize();
    }

    let stanceMult = 1.0;
    if (this.isGrounded) {
      if (this.isCrouching) {
        stanceMult = 0.36; // Low center of gravity absorbs heavy cannon shots cleanly!
      } else if (this.isHoldingReceive) {
        stanceMult = 0.65;
      }
    } else {
      // Mid-air has no floor friction -> crisp athletic airborne pushback!
      stanceMult = 1.12;
    }

    const push = baseStrength * stanceMult;
    this.recoilVel.x += dir.x * push;
    this.recoilVel.z += dir.z * push;
    // Clamp peak knockback so it feels weighty & punchy without teleporting off court
    const mag = Math.hypot(this.recoilVel.x, this.recoilVel.z);
    if (mag > 7.8) {
      this.recoilVel.x = (this.recoilVel.x / mag) * 7.8;
      this.recoilVel.z = (this.recoilVel.z / mag) * 7.8;
    }

    if (!causeStagger) return;

    if (this.isGrounded) {
      // Extreme cannon force while standing upright -> knocked flat onto the floor (倒地)!
      if (push >= 4.95 && !this.isDiving) {
        const kdDur = THREE.MathUtils.clamp(0.78 + (push - 4.95) * 0.22, 0.80, 1.38);
        this.isKnockedDown = true;
        this.knockdownTotal = kdDur;
        this.knockdownTimer = kdDur;
        this.knockdownRollSign = Math.random() < 0.5 ? -1 : 1;
        this.isHoldingReceive = false;
        this.runMomentum = 0;
        this.recoilPitchKick = Math.min(0.14, this.recoilPitchKick + 0.12);
        this.audio.playDiveSlide();
        if (this.onKnockdown) this.onKnockdown(kdDur);
      } else if (push >= 1.55) {
        // Speed-scaled recoil stagger recovery time (longer for harder hits!)
        const recDur = THREE.MathUtils.clamp((push - 1.25) * 0.175, 0.14, 0.72);
        this.recoilRecoveryTimer = Math.max(this.recoilRecoveryTimer, recDur);
        this.recoilRecoveryTotal = Math.max(this.recoilRecoveryTotal, recDur);
        this.runMomentum *= 0.45;
      }
    } else if (push >= 3.2) {
      // Heavy mid-air block shock adds extra landing cushion time when touching back down!
      this.pendingAirImpactRecovery = Math.max(
        this.pendingAirImpactRecovery,
        THREE.MathUtils.clamp((push - 3.0) * 0.08, 0.08, 0.26)
      );
    }
  }

  applyHeroStats(effectiveStats) {
    if (!effectiveStats) return;
    const def = effectiveStats.defense;
    const jmp = effectiveStats.jump;
    const stam = effectiveStats.stamina;

    // Directly bind real Lv.1~Lv.15 engine speeds & jump takeoff velocity (eliminating hardcoded caps!)
    this.walkCruiseSpeed = def?.walkSpeedMs ?? 4.5;
    this.sprintSpeed = def?.sprintSpeedMs ?? 6.5;
    this.runStartSpeed = this.walkCruiseSpeed * 0.68;
    this.crouchSpeed = this.walkCruiseSpeed * 0.56;
    this.statMoveMult = def?.moveSpeedMult ?? 1.0;
    this.statDiveSpeedMult = def?.diveSpeedMult ?? 1.0;

    this.jumpVelBase = jmp?.jumpVelBase ?? 2.57;
    this.jumpApproachBonus = jmp?.jumpApproachBonus ?? 0.36;
    this.blockJumpVel = jmp?.blockJumpVel ?? this.jumpVelBase * 1.05;
    this.liveReachHeightM = jmp?.maxReachHeightM ?? 2.45;
    this.statJumpVelMult = jmp?.jumpVelMult ?? 1.0;

    this.statStaminaCostMult = stam?.staminaCostMult ?? 1.0;
    const prevMax = this.maxStamina || 80;
    const nextMax = stam?.maxStamina ?? 80;
    if (nextMax !== prevMax) {
      const ratio = THREE.MathUtils.clamp(this.stamina / Math.max(1, prevMax), 0, 1);
      this.maxStamina = nextMax;
      this.stamina = Math.min(nextMax, ratio * nextMax);
    }
  }

  consumeStamina(amount, options = null) {
    if (!amount || amount <= 0) return 0;
    const mult = options?.skipStaminaCostMult ? 1.0 : this.statStaminaCostMult;
    const deducted = amount * mult;
    this.stamina = Math.max(0, this.stamina - deducted);
    return deducted;
  }

  recoverStamina(amount) {
    if (!amount || amount <= 0) return;
    this.stamina = Math.min(this.maxStamina, this.stamina + amount);
  }

  /**
   * Computes current Stamina & Fatigue multipliers (scales dynamically with Stamina Lv.1~15 max pool 80..200!):
   * - Below 40% stamina: jump height scales down to 65%, move speed scales down to 70%,
   *   Perfect timing window shrinks to 55%, receive shank rate rises (+24% max), spike power softens (-18%).
   * - Below 15% stamina: critical red exhaustion + panting sweat expression!
   */
  getFatigueMetrics() {
    const pct = THREE.MathUtils.clamp((this.stamina / Math.max(1, this.maxStamina)) * 100, 0, 100);
    const thresh = PLAYER.FATIGUE_THRESHOLD;
    const fatigueFactor = pct < thresh ? (thresh - pct) / thresh : 0; // 0 at >=40%, 1 at 0%
    const jumpHeightMult = 1.0 - fatigueFactor * 0.35; // 1.00 -> 0.65
    return {
      staminaPct: pct,
      fatigueFactor,
      jumpHeightMult,
      jumpVelMult: Math.sqrt(jumpHeightMult), // physics h = v^2 / 2g -> 1.00 -> 0.806
      speedMult: 1.0 - fatigueFactor * 0.30, // 1.00 -> 0.70
      timingWindowMult: 1.0 - fatigueFactor * 0.45, // 1.00 -> 0.55
      shankPenalty: fatigueFactor * 0.24, // +0% -> +24%
      spikePowerMult: 1.0 - fatigueFactor * 0.18, // 1.00 -> 0.82
      isWarn: pct < PLAYER.WARN_STAMINA_THRESHOLD && pct >= PLAYER.EXHAUSTED_THRESHOLD,
      isExhausted: pct < PLAYER.EXHAUSTED_THRESHOLD,
    };
  }

  _tryJump() {
    if (
      !this.isGrounded ||
      this.isDiving ||
      this.diveRecoveryTimer > 0 ||
      this.isKnockedDown ||
      this.landingRecoveryTimer > 0.08 ||
      this.recoilRecoveryTimer > 0.22
    ) {
      return;
    }
    const fatigue = this.getFatigueMetrics();
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const approachRatio = THREE.MathUtils.clamp(horizSpeed / Math.max(4.0, this.sprintSpeed), 0, 1);
    this.jumpApproachRatio = approachRatio;

    // Deduct Jump Stamina (-10, scaled by Stamina Lv.1~15 costMult!) & apply exact live Jump Lv.1~15 takeoff velocity!
    this.consumeStamina(PLAYER.JUMP_STAMINA_COST);
    this.vel.y =
      (this.jumpVelBase + approachRatio * this.jumpApproachBonus) *
      (this.storyJumpMult || 1.0) *
      fatigue.jumpVelMult;
    this.isGrounded = false;
    this.jumpPeakY = 0;
    this.isBlocking = false;
    this.isHoldingReceive = false;
    this.blockShift = 0;
    this.audio.playSqueak();
    if (this.onJumpTriggered) {
      this.onJumpTriggered(false);
    }
    if (approachRatio > 0.5 && this.onApproachJump) {
      this.onApproachJump(approachRatio);
    }
  }

  _tryBlockAction() {
    if (this.isDiving || this.diveRecoveryTimer > 0 || this.isKnockedDown || this.landingRecoveryTimer > 0.08) return;
    if (!this.canBlock) {
      if (this.onBlockTrigger) this.onBlockTrigger(false, 'offense');
      return;
    }
    if (this.pos.z > 3.2) {
      if (this.onBlockTrigger) this.onBlockTrigger(false, 'far');
      return;
    }

    if (this.isGrounded) {
      const fatigue = this.getFatigueMetrics();
      this.consumeStamina(PLAYER.JUMP_STAMINA_COST);
      this.vel.y = this.blockJumpVel * (this.storyJumpMult || 1.0) * fatigue.jumpVelMult;
      if (this.pos.z > 1.15) this.vel.z = -3.0 * fatigue.speedMult * this.statMoveMult;
      this.isGrounded = false;
      this.jumpPeakY = 0;
      this.isHoldingReceive = false;
      this.jumpApproachRatio = 0;
      this.audio.playSqueak();
      if (this.onJumpTriggered) {
        this.onJumpTriggered(true);
      }
    }
    this.isBlocking = true;
    this.blockShift = 0;
    if (this.onBlockTrigger) this.onBlockTrigger(true, 'ok');
  }

  // Dedicated Forward Body-Direction Dive (F / V or Shift + Right-Click)!
  triggerForwardDive() {
    if (
      this.isDiving ||
      this.diveRecoveryTimer > 0 ||
      this.diveCooldown > 0 ||
      this.isKnockedDown ||
      !this.isGrounded
    ) {
      return false;
    }
    if (this.stamina < 12) return false;

    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (this.keys.has('KeyW')) move.add(fwd);
    if (this.keys.has('KeyS')) move.sub(fwd);
    if (this.keys.has('KeyD')) move.add(right);
    if (this.keys.has('KeyA')) move.sub(right);

    // Blend with forward facing direction so diving always lunges noticeably forward in body direction!
    if (move.lengthSq() > 0.01) {
      move.normalize().addScaledVector(fwd, 0.35).normalize();
    } else {
      move.copy(fwd).normalize();
    }

    this.isDiving = true;
    this.isHoldingReceive = false;
    this.diveCatchActive = true;
    this.diveTimer = PLAYER.DIVE_DURATION;
    this.diveCooldown = PLAYER.DIVE_COOLDOWN;
    this.consumeStamina(PLAYER.DIVE_STAMINA_COST);
    this.diveDir.copy(move);

    this.audio.playDiveSlide();
    if (this.onDiveTriggered) {
      this.onDiveTriggered();
    }
    return true;
  }

  getForwardDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    dir.applyEuler(euler).normalize();
    return dir;
  }

  consumeLookSwayDelta() {
    const out = { dx: this._swayAccumDx, dy: this._swayAccumDy };
    this._swayAccumDx *= 0.25;
    this._swayAccumDy *= 0.25;
    return out;
  }

  getHandWorldPosition() {
    const fwd = this.getForwardDirection();
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.currentEyeY, this.pos.z);
    if (!this.isGrounded) {
      return eye.add(new THREE.Vector3(0, 0.56, 0)).addScaledVector(fwd, 0.55);
    }
    return eye.add(new THREE.Vector3(0, -0.35, 0)).addScaledVector(fwd, 0.6);
  }

  softFollowBall(ballPos, dt, strength = 1.65) {
    if (this.manualLookTimer > 0) return;

    const dx = ballPos.x - this.pos.x;
    const dz = ballPos.z - this.pos.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    let diffYaw = desiredYaw - this.yaw;
    while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
    while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
    this.yaw += diffYaw * Math.min(1, dt * strength);

    const horizDist = Math.max(0.8, Math.hypot(dx, dz));
    const dy = ballPos.y - (this.pos.y + this.currentEyeY);
    const desiredPitch = THREE.MathUtils.clamp(Math.atan2(dy, horizDist) * 0.85, -0.35, 1.25);
    this.pitch = THREE.MathUtils.lerp(this.pitch, desiredPitch, Math.min(1, dt * strength));
  }

  update(dt, restrictBehindBaseline = false) {
    if (this.diveCooldown > 0) this.diveCooldown = Math.max(0, this.diveCooldown - dt);
    if (this.diveRecoveryTimer > 0) this.diveRecoveryTimer = Math.max(0, this.diveRecoveryTimer - dt);
    if (this.recoilRecoveryTimer > 0) this.recoilRecoveryTimer = Math.max(0, this.recoilRecoveryTimer - dt);
    if (this.landingRecoveryTimer > 0) this.landingRecoveryTimer = Math.max(0, this.landingRecoveryTimer - dt);
    if (this.knockdownTimer > 0) {
      this.knockdownTimer = Math.max(0, this.knockdownTimer - dt);
      if (this.knockdownTimer <= 0) this.isKnockedDown = false;
    }
    if (this.manualLookTimer > 0) this.manualLookTimer = Math.max(0, this.manualLookTimer - dt);

    // Failsafe: never allow isHoldingReceive to stay stuck if left button isn't held or player jumped/knocked down!
    if (!this.mouseButtons.left || !this.isGrounded || this.isDiving || this.isKnockedDown) {
      this.isHoldingReceive = false;
    }

    const forwardHeld = this.keys.has('KeyW');
    const backHeld = this.keys.has('KeyS');
    const leftHeld = this.keys.has('KeyA');
    const rightHeld = this.keys.has('KeyD');
    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    this.isCrouching =
      (this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight')) &&
      this.isGrounded &&
      !this.isDiving &&
      this.diveRecoveryTimer <= 0;

    if (!this.canBlock || this.isGrounded) {
      this.isBlocking = false;
    }

    const fatigue = this.getFatigueMetrics();
    // Dynamic story/fatigue multiplier applied directly onto live Defense-driven walkCruiseSpeed / sprintSpeed!
    const envSpeedMult = this.speedMult * fatigue.speedMult;

    if (this.isDiving) {
      this.diveTimer -= dt;
      this.runMomentum = 0;
      this.isSprinting = false;
      const frac = Math.max(0, this.diveTimer / PLAYER.DIVE_DURATION);
      const speed = PLAYER.DIVE_SPEED * (0.35 + 0.65 * frac) * this.statDiveSpeedMult * fatigue.speedMult;
      this.vel.x = this.diveDir.x * speed;
      this.vel.z = this.diveDir.z * speed;
      if (this.diveTimer <= 0) {
        this.isDiving = false;
        this.diveCatchActive = false;
        this.diveRecoveryTimer = PLAYER.DIVE_RECOVERY_TIME;
      }
    } else {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const move = new THREE.Vector3();

      if (forwardHeld) move.add(fwd);
      if (backHeld) move.sub(fwd);
      if (rightHeld) move.add(right);
      if (leftHeld) move.sub(right);

      const isMoving = move.lengthSq() > 0;
      const curHorizSpeed = Math.hypot(this.vel.x, this.vel.z);
      const inRecovery =
        this.diveRecoveryTimer > 0 ||
        this.isKnockedDown ||
        this.recoilRecoveryTimer > 0 ||
        this.landingRecoveryTimer > 0;
      const canShiftSprint =
        shiftHeld &&
        isMoving &&
        this.isGrounded &&
        !this.isCrouching &&
        !this.isHoldingReceive &&
        !inRecovery &&
        this.stamina > 0.5;

      // === Stamina Consumption & Idle Recovery ===
      if (this.isGrounded && !this.isKnockedDown) {
        if (canShiftSprint) {
          this.consumeStamina(PLAYER.SPRINT_STAMINA_RATE * dt);
        } else if (isMoving) {
          this.consumeStamina(PLAYER.WALK_STAMINA_RATE * dt);
        } else if (this.diveRecoveryTimer <= 0) {
          this.recoverStamina(PLAYER.STAMINA_IDLE_REGEN * dt * (this.staminaRegenMult || 1.0));
        }
      }

      if (isMoving) {
        move.normalize();
        // Realistic hardwood sneaker squeak on sharp direction cuts while moving fast!
        if (this.isGrounded && curHorizSpeed > 4.6 && this._prevMoveDir.lengthSq() > 0.5) {
          const cutDot = this._prevMoveDir.dot(move);
          if (cutDot < 0.35) {
            this.audio.playSqueak(0.9);
            const nowMs = performance.now();
            if (this.onHardStopTriggered && nowMs - this._lastHardStopAt > 850) {
              this._lastHardStopAt = nowMs;
              this.onHardStopTriggered();
            }
          }
        }
        this._prevMoveDir.copy(move);

        // Live Defense-driven Walk (4.5 -> 7.2 m/s) & Sprint (6.5 -> 10.5 m/s) speeds (ZERO hardcoded speed caps!)
        const effRunStart = this.runStartSpeed * envSpeedMult;
        const effCap = (canShiftSprint ? this.sprintSpeed : this.walkCruiseSpeed) * envSpeedMult;
        const effAccel = (canShiftSprint ? PLAYER.RUN_ACCEL_RATE * 1.75 : PLAYER.RUN_ACCEL_RATE * 1.15) * this.statMoveMult * envSpeedMult;
        if (this.isGrounded && !this.isCrouching && !this.isHoldingReceive && !inRecovery) {
          if (this.runMomentum < effRunStart) {
            this.runMomentum = effRunStart;
          } else if (this.runMomentum < effCap) {
            this.runMomentum = Math.min(effCap, this.runMomentum + effAccel * dt);
          } else {
            this.runMomentum = Math.max(effCap, this.runMomentum - 8.5 * dt);
          }
        } else {
          this.runMomentum = Math.min(this.runMomentum, effRunStart);
        }
      } else {
        // Hard-braking sneaker squeak when stopping suddenly from a sprint!
        if (this.isGrounded && curHorizSpeed > this.walkCruiseSpeed * 0.92) {
          this.audio.playSqueak(0.75);
          const nowMs = performance.now();
          if (this.onHardStopTriggered && nowMs - this._lastHardStopAt > 850) {
            this._lastHardStopAt = nowMs;
            this.onHardStopTriggered();
          }
        }
        this._prevMoveDir.set(0, 0, 0);
        this.runMomentum = Math.max(0, this.runMomentum - 18 * dt);
      }

      let targetSpeed = this.isCrouching ? this.crouchSpeed * envSpeedMult : this.runMomentum;
      if (this.isHoldingReceive) {
        targetSpeed = Math.min(targetSpeed, this.runStartSpeed * envSpeedMult) * PLAYER.HOLD_RECEIVE_SPEED_MULT;
      }
      if (this.diveRecoveryTimer > 0) {
        targetSpeed = Math.min(targetSpeed, this.runStartSpeed * 0.42 * envSpeedMult);
      }
      if (this.isKnockedDown) {
        // First 55% of knockdown: flat on floor; final 45%: slowly pushing up to feet!
        const kdProgress = 1 - this.knockdownTimer / Math.max(0.1, this.knockdownTotal);
        targetSpeed = kdProgress < 0.55 ? 0 : this.runStartSpeed * 0.25 * ((kdProgress - 0.55) / 0.45);
      } else {
        if (this.recoilRecoveryTimer > 0) {
          const frac = this.recoilRecoveryTimer / Math.max(0.08, this.recoilRecoveryTotal);
          targetSpeed *= THREE.MathUtils.lerp(1.0, 0.36, frac);
        }
        if (this.landingRecoveryTimer > 0) {
          const frac = this.landingRecoveryTimer / Math.max(0.08, this.landingRecoveryTotal);
          targetSpeed *= THREE.MathUtils.lerp(1.0, 0.38, frac);
        }
      }

      this.isSprinting =
        canShiftSprint &&
        targetSpeed > this.walkCruiseSpeed * 0.96 &&
        !this.isCrouching &&
        !this.isHoldingReceive &&
        !this.isKnockedDown &&
        this.recoilRecoveryTimer <= 0 &&
        this.landingRecoveryTimer <= 0;

      const isBrakingOrCutting = !isMoving || (this.vel.x * move.x + this.vel.z * move.z < 0.25);
      const wetBrakeMult = this.wetSlipFactor > 0.1 && isBrakingOrCutting ? 0.56 : 1.0;
      const accel = this.isGrounded ? 15 * wetBrakeMult : 3.2;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * targetSpeed, Math.min(1, dt * accel));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * targetSpeed, Math.min(1, dt * accel));
    }

    if (!this.isGrounded) {
      // Allow holding Right Mouse while airborne near the net to raise Two-Hand Net Block (in addition to E key!)
      if (this.mouseButtons.right && this.canBlock && this.pos.z <= 3.4) {
        this.isBlocking = true;
      }
      let g = this.isBlocking ? PLAYER.BLOCK_GRAVITY : PLAYER.JUMP_GRAVITY;
      if (Math.abs(this.vel.y) < 1.45) {
        g *= this.isBlocking ? PLAYER.BLOCK_APEX_MULT : PLAYER.APEX_GRAVITY_MULT;
      }
      this.vel.y += g * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y > this.jumpPeakY) {
        this.jumpPeakY = this.pos.y;
      }
      if (this.pos.y <= 0) {
        const peakH = Math.max(0, this.jumpPeakY);
        this.pos.y = 0;
        this.vel.y = 0;
        this.isGrounded = true;
        this.isBlocking = false;
        this.jumpApproachRatio = 0;
        this.blockShift = 0;
        this.jumpPeakY = 0;
        this.audio.playLanding();

        // Height-scaled Jump Landing Cushion Time (跳越高落地緩衝時間越長!)
        const landDur = THREE.MathUtils.clamp(
          0.10 + Math.pow(peakH, 1.35) * 0.135 + this.pendingAirImpactRecovery,
          0.16,
          0.66
        );
        this.pendingAirImpactRecovery = 0;
        this.landingRecoveryTimer = Math.max(this.landingRecoveryTimer, landDur);
        this.landingRecoveryTotal = Math.max(this.landingRecoveryTotal, landDur);
        this.runMomentum *= THREE.MathUtils.clamp(1 - peakH * 0.32, 0.25, 0.75);
        // Subtle downward knee-absorption landing thud on camera
        this.triggerShake(0.015 + peakH * 0.014, 0.11, -Math.min(0.06, peakH * 0.024));
      }
    }

    // Decay recoil knockback (faster grip on floor, slower floaty drift in mid-air!)
    const recoilDecay = this.isGrounded ? (this.isCrouching ? 11.5 : 7.8) : 3.2;
    this.recoilVel.x = THREE.MathUtils.lerp(this.recoilVel.x, 0, Math.min(1, dt * recoilDecay));
    this.recoilVel.z = THREE.MathUtils.lerp(this.recoilVel.z, 0, Math.min(1, dt * recoilDecay));

    this.pos.x += (this.vel.x + this.recoilVel.x) * dt;
    this.pos.z += (this.vel.z + this.recoilVel.z) * dt;

    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -COURT.PLAYABLE_X, COURT.PLAYABLE_X);
    const minZ = restrictBehindBaseline ? COURT.HALF_LENGTH + 0.12 : COURT.PLAYABLE_Z_MIN;
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, minZ, COURT.PLAYABLE_Z_MAX);

    this._syncCamera(dt);
  }

  _syncCamera(dt) {
    let targetEye = PLAYER.EYE_STAND;
    let extraPitch = 0;
    let targetRoll = 0;

    if (this.isDiving) {
      targetEye = PLAYER.EYE_DIVE;
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      targetRoll = -this.diveDir.dot(right) * 0.24;
    } else if (this.isKnockedDown) {
      // Knocked backward onto the gym floor -> drops low with upward/back-tilted view, then rises back up!
      const prog = 1 - this.knockdownTimer / Math.max(0.1, this.knockdownTotal);
      if (prog < 0.45) {
        targetEye = PLAYER.EYE_DIVE + 0.06;
        extraPitch = 0.24;
        targetRoll = this.knockdownRollSign * 0.16;
      } else {
        const rise = (prog - 0.45) / 0.55;
        targetEye = THREE.MathUtils.lerp(PLAYER.EYE_DIVE + 0.06, PLAYER.EYE_STAND, rise);
        extraPitch = THREE.MathUtils.lerp(0.24, 0, rise);
        targetRoll = THREE.MathUtils.lerp(this.knockdownRollSign * 0.16, 0, rise);
      }
    } else if (this.diveRecoveryTimer > 0) {
      const recFrac = 1 - this.diveRecoveryTimer / PLAYER.DIVE_RECOVERY_TIME;
      targetEye = THREE.MathUtils.lerp(PLAYER.EYE_DIVE + 0.25, PLAYER.EYE_STAND, recFrac);
    } else if (this.isCrouching) {
      targetEye = PLAYER.EYE_CROUCH;
    }

    // Smooth knee-bend dip during jump landing cushion & heavy recoil recovery!
    if (this.isGrounded && !this.isDiving && !this.isKnockedDown) {
      if (this.landingRecoveryTimer > 0) {
        const lFrac = this.landingRecoveryTimer / Math.max(0.08, this.landingRecoveryTotal);
        // Quick deep bend on touchdown, smooth spring back up to standing
        const dipDepth = Math.min(0.42, 0.14 + this.landingRecoveryTotal * 0.48);
        targetEye -= Math.sin(lFrac * Math.PI) * dipDepth;
      }
      if (this.recoilRecoveryTimer > 0) {
        const rFrac = this.recoilRecoveryTimer / Math.max(0.08, this.recoilRecoveryTotal);
        targetEye -= rFrac * 0.14;
      }
    }

    this.currentEyeY = THREE.MathUtils.lerp(this.currentEyeY, targetEye, Math.min(1, dt * 14));
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetRoll, Math.min(1, dt * 11));

    let sx = 0, sy = 0, shakeRoll = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / Math.max(0.05, this.shakeDuration);
      const vib = this.shakeAmp * decay;
      // High-frequency crisp tremor vibration!
      const tOsc = performance.now() * 0.095;
      sx = Math.sin(tOsc) * vib + (Math.random() - 0.5) * vib * 0.7;
      sy = Math.cos(tOsc * 1.35) * vib + (Math.random() - 0.5) * vib * 0.7;
      shakeRoll = Math.sin(tOsc * 0.85) * vib * 0.55;
      if (this.shakeTime <= 0) this.shakeAmp = 0;
    }
    this.recoilPitchKick = THREE.MathUtils.lerp(this.recoilPitchKick, 0, Math.min(1, dt * 16));

    this.camera.position.set(
      this.pos.x + sx,
      this.pos.y + this.currentEyeY + sy,
      this.pos.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilPitchKick + extraPitch, -1.08, 1.48);
    this.camera.rotation.z = this.cameraRoll + shakeRoll;
  }
}
