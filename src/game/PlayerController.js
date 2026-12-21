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
    this.stamina = PLAYER.MAX_STAMINA;

    // Approach speed ratio captured at jump takeoff -> grants Spike Ball Speed bonus!
    this.jumpApproachRatio = 0;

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
    this.onTacticKey = null;       // Keys 1-5
    this.onDrillKey = null;        // F1-F4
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
        if (!this.isLocked) return;
        e.preventDefault();
        if (Math.abs(e.deltaY) > 4 && this.onWheelTip) {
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
        // Dedicated 1-button Dive key (F or V): lunges forward along body/WASD direction!
        if ((code === 'KeyF' || code === 'KeyV') && this.onDiveKey) this.onDiveKey();
        if (code === 'KeyR' && this.onShortTossKey) this.onShortTossKey();
        if (code === 'KeyQ' && this.onOverhandReceive) this.onOverhandReceive();
        if (code === 'Digit1' && this.onTacticKey) this.onTacticKey(1);
        if (code === 'Digit2' && this.onTacticKey) this.onTacticKey(2);
        if (code === 'Digit3' && this.onTacticKey) this.onTacticKey(3);
        if (code === 'Digit4' && this.onTacticKey) this.onTacticKey(4);
        if (code === 'Digit5' && this.onTacticKey) this.onTacticKey(5);
        if (code === 'F1' && this.onDrillKey) { e.preventDefault(); this.onDrillKey('spike'); }
        if (code === 'F2' && this.onDrillKey) { e.preventDefault(); this.onDrillKey('receive'); }
        if (code === 'F3' && this.onDrillKey) { e.preventDefault(); this.onDrillKey('block'); }
        if (code === 'F4' && this.onDrillKey) { e.preventDefault(); this.onDrillKey('serve'); }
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
          Boolean(e.target.closest('#menu-overlay, #practice-bar, button, input, select'));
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
   * - Dropping your center of gravity (`C / Ctrl` Low Stance) cuts knockback by 62%!
   * - Bracing (`isHoldingReceive`) cuts knockback by 35%!
   */
  applyRecoil(dirVec, baseStrength = 2.5) {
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
    if (mag > 7.5) {
      this.recoilVel.x = (this.recoilVel.x / mag) * 7.5;
      this.recoilVel.z = (this.recoilVel.z / mag) * 7.5;
    }
  }

  _tryJump() {
    if (!this.isGrounded || this.isDiving || this.diveRecoveryTimer > 0) return;
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const approachRatio = THREE.MathUtils.clamp(horizSpeed / PLAYER.SPRINT_SPEED, 0, 1);
    this.jumpApproachRatio = approachRatio;

    // Realistic, controllable approach jump bonus + stored for Spike Ball Speed bonus!
    this.vel.y = PLAYER.JUMP_VEL_BASE + approachRatio * PLAYER.JUMP_VEL_APPROACH_BONUS;
    this.isGrounded = false;
    this.isBlocking = false;
    this.isHoldingReceive = false;
    this.blockShift = 0;
    this.audio.playSqueak();
    if (approachRatio > 0.5 && this.onApproachJump) {
      this.onApproachJump(approachRatio);
    }
  }

  _tryBlockAction() {
    if (this.isDiving || this.diveRecoveryTimer > 0) return;
    if (!this.canBlock) {
      if (this.onBlockTrigger) this.onBlockTrigger(false, 'offense');
      return;
    }
    if (this.pos.z > 3.2) {
      if (this.onBlockTrigger) this.onBlockTrigger(false, 'far');
      return;
    }

    if (this.isGrounded) {
      this.vel.y = PLAYER.BLOCK_JUMP_VEL;
      if (this.pos.z > 1.15) this.vel.z = -3.0;
      this.isGrounded = false;
      this.isHoldingReceive = false;
      this.jumpApproachRatio = 0;
      this.audio.playSqueak();
    }
    this.isBlocking = true;
    this.blockShift = 0;
    if (this.onBlockTrigger) this.onBlockTrigger(true, 'ok');
  }

  // Dedicated 1-button Forward Body-Direction Dive (F / V)!
  triggerForwardDive() {
    if (this.isDiving || this.diveRecoveryTimer > 0 || this.diveCooldown > 0 || !this.isGrounded) {
      return false;
    }
    if (this.stamina < 30) return false;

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
    this.stamina = Math.max(0, this.stamina - PLAYER.DIVE_STAMINA_COST);
    this.diveDir.copy(move);

    this.audio.playDiveSlide();
    return true;
  }

  getForwardDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    dir.applyEuler(euler).normalize();
    return dir;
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
    if (this.manualLookTimer > 0) this.manualLookTimer = Math.max(0, this.manualLookTimer - dt);

    // Failsafe: never allow isHoldingReceive to stay stuck if left button isn't held or player jumped!
    if (!this.mouseButtons.left || !this.isGrounded || this.isDiving) {
      this.isHoldingReceive = false;
    }

    const forwardHeld = this.keys.has('KeyW');
    const backHeld = this.keys.has('KeyS');
    const leftHeld = this.keys.has('KeyA');
    const rightHeld = this.keys.has('KeyD');

    this.isCrouching =
      (this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight')) &&
      this.isGrounded &&
      !this.isDiving &&
      this.diveRecoveryTimer <= 0;

    if (!this.canBlock || this.isGrounded) {
      this.isBlocking = false;
    }

    // Stamina regenerates cleanly (no longer drained by running; reserved for Dive & body hits!)
    if (!this.isDiving && this.diveRecoveryTimer <= 0) {
      this.stamina = Math.min(PLAYER.MAX_STAMINA, this.stamina + dt * 24);
    }

    if (this.isDiving) {
      this.diveTimer -= dt;
      this.runMomentum = 0;
      const frac = Math.max(0, this.diveTimer / PLAYER.DIVE_DURATION);
      const speed = PLAYER.DIVE_SPEED * (0.35 + 0.65 * frac);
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
      if (isMoving) {
        move.normalize();
        // Realistic hardwood sneaker squeak on sharp direction cuts while moving fast!
        if (this.isGrounded && curHorizSpeed > 4.6 && this._prevMoveDir.lengthSq() > 0.5) {
          const cutDot = this._prevMoveDir.dot(move);
          if (cutDot < 0.35) {
            this.audio.playSqueak(0.9);
          }
        }
        this._prevMoveDir.copy(move);

        // Auto-accelerating run speed: starts at RUN_START_SPEED and smoothly accelerates up to SPRINT_SPEED cap!
        if (this.isGrounded && !this.isCrouching && !this.isHoldingReceive && this.diveRecoveryTimer <= 0) {
          if (this.runMomentum < PLAYER.RUN_START_SPEED) {
            this.runMomentum = PLAYER.RUN_START_SPEED;
          } else {
            this.runMomentum = Math.min(PLAYER.SPRINT_SPEED, this.runMomentum + PLAYER.RUN_ACCEL_RATE * dt);
          }
        } else {
          this.runMomentum = Math.min(this.runMomentum, PLAYER.RUN_START_SPEED);
        }
      } else {
        // Hard-braking sneaker squeak when stopping suddenly from a sprint!
        if (this.isGrounded && curHorizSpeed > 6.2) {
          this.audio.playSqueak(0.75);
        }
        this._prevMoveDir.set(0, 0, 0);
        this.runMomentum = Math.max(0, this.runMomentum - 18 * dt);
      }

      let targetSpeed = this.isCrouching ? PLAYER.CROUCH_SPEED : this.runMomentum;
      if (this.isHoldingReceive) {
        targetSpeed = Math.min(targetSpeed, PLAYER.RUN_START_SPEED) * PLAYER.HOLD_RECEIVE_SPEED_MULT;
      }
      if (this.diveRecoveryTimer > 0) {
        targetSpeed = PLAYER.RUN_START_SPEED * 0.42;
      }

      this.isSprinting = isMoving && targetSpeed > 6.6 && !this.isCrouching && !this.isHoldingReceive;

      const accel = this.isGrounded ? 15 : 3.2;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * targetSpeed, Math.min(1, dt * accel));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * targetSpeed, Math.min(1, dt * accel));
    }

    if (!this.isGrounded) {
      let g = this.isBlocking ? PLAYER.BLOCK_GRAVITY : PLAYER.JUMP_GRAVITY;
      if (Math.abs(this.vel.y) < 1.45) {
        g *= this.isBlocking ? PLAYER.BLOCK_APEX_MULT : PLAYER.APEX_GRAVITY_MULT;
      }
      this.vel.y += g * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= 0) {
        this.pos.y = 0;
        this.vel.y = 0;
        this.isGrounded = true;
        this.isBlocking = false;
        this.jumpApproachRatio = 0;
        this.blockShift = 0;
        this.audio.playLanding();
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
    if (this.isDiving) {
      targetEye = PLAYER.EYE_DIVE;
    } else if (this.diveRecoveryTimer > 0) {
      const recFrac = 1 - this.diveRecoveryTimer / PLAYER.DIVE_RECOVERY_TIME;
      targetEye = THREE.MathUtils.lerp(PLAYER.EYE_DIVE + 0.25, PLAYER.EYE_STAND, recFrac);
    } else if (this.isCrouching) {
      targetEye = PLAYER.EYE_CROUCH;
    }

    this.currentEyeY = THREE.MathUtils.lerp(this.currentEyeY, targetEye, Math.min(1, dt * 14));

    let targetRoll = 0;
    if (this.isDiving) {
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      targetRoll = -this.diveDir.dot(right) * 0.24;
    }
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetRoll, Math.min(1, dt * 12));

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
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilPitchKick, -1.08, 1.48);
    this.camera.rotation.z = this.cameraRoll + shakeRoll;
  }
}
