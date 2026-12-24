import * as THREE from 'three';
import { COURT, DIFFICULTY, PHYSICS, PLAYER, TACTICS } from './constants.js';
import { BallPhysics } from './BallPhysics.js';
import { CharacterMesh } from './CharacterMesh.js';
import { ANIME_HAIR_COLORS, ANIME_EYE_COLORS } from './CharacterModelLibrary.js';

class AIAgent {
  constructor(scene, config) {
    this.id = config.id;
    this.team = config.team; // 'player' | 'opp'
    this.role = config.role; // 'setter' | 'libero' | 'spiker' | 'blocker'
    this.homePos = config.homePos.clone();
    this.pos = config.homePos.clone();
    this.vel = new THREE.Vector3();
    this.targetPos = config.homePos.clone();
    this.facingYaw = config.team === 'player' ? Math.PI : 0; // Three.js +Z is front of CharacterMesh
    this.isGrounded = true;
    this.touchCooldown = 0;
    this.blockDelayTimer = 0;
    this.plannedBlock = false;
    this.glanceAtPlayerTimer = 0;

    this.mesh = new CharacterMesh(scene, {
      name: config.name,
      number: config.number,
      team: config.team,
      isLibero: config.role === 'libero',
      gender: config.gender || 'male',
      hairColor: config.hairColor ?? 0x181c2a,
      eyeColor: config.eyeColor || '#b45309',
      heightScale: config.heightScale || 1.0,
    });
    this.roleTitle = config.roleTitle || config.name;
    this.jerseyNumber = config.number;
    this.gender = config.gender || 'male';
  }

  reset() {
    this.pos.copy(this.homePos);
    this.vel.set(0, 0, 0);
    this.targetPos.copy(this.homePos);
    this.isGrounded = true;
    this.touchCooldown = 0;
    this.blockDelayTimer = 0;
    this.plannedBlock = false;
    this.glanceAtPlayerTimer = 0;
    this.facingYaw = this.team === 'player' ? Math.PI : 0;
  }

  jump(velY = 5.4) {
    if (!this.isGrounded) return;
    this.vel.y = velY;
    this.isGrounded = false;
  }

  updatePhysics(dt, moveSpeed, ballPos, playerPos, time) {
    if (this.touchCooldown > 0) this.touchCooldown = Math.max(0, this.touchCooldown - dt);
    if (this.glanceAtPlayerTimer > 0) this.glanceAtPlayerTimer = Math.max(0, this.glanceAtPlayerTimer - dt);

    const dx = this.targetPos.x - this.pos.x;
    const dz = this.targetPos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.08 && this.isGrounded) {
      const spd = Math.min(moveSpeed, dist * 5.2);
      this.vel.x = (dx / dist) * spd;
      this.vel.z = (dz / dist) * spd;
    } else if (this.isGrounded) {
      this.vel.x *= 0.8;
      this.vel.z *= 0.8;
    }

    if (!this.isGrounded) {
      this.vel.y += PLAYER.JUMP_GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= 0) {
        this.pos.y = 0;
        this.vel.y = 0;
        this.isGrounded = true;
      }
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // Allow AI to step tightly right up against the net (0.26m) so tight-net balls are NEVER ignored!
    const maxX = this.role === 'setter' ? COURT.HALF_WIDTH + 2.8 : COURT.HALF_WIDTH + 1.8;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -maxX, maxX);
    if (this.team === 'player') {
      const maxZ = this.role === 'setter' ? COURT.HALF_LENGTH + 2.0 : COURT.HALF_LENGTH + 1.5;
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, 0.26, maxZ);
    } else {
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, -COURT.HALF_LENGTH - 1.8, -0.26);
    }

    // === BODY ORIENTATION: ALWAYS FACE THE NET BY DEFAULT (NEVER spin around staring at player!) ===
    // Allies face -Z (Math.PI); Opponents face +Z (0). Gently angle torso up to ±30° toward the ball's X!
    const netYaw = this.team === 'player' ? Math.PI : 0;
    let targetYaw = netYaw;
    if (ballPos) {
      const ballAheadOfNetSide =
        this.team === 'player' ? ballPos.z < this.pos.z + 1.2 : ballPos.z > this.pos.z - 1.2;
      if (ballAheadOfNetSide) {
        const rawBallYaw = Math.atan2(ballPos.x - this.pos.x, ballPos.z - this.pos.z);
        let rel = rawBallYaw - netYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        targetYaw = netYaw + THREE.MathUtils.clamp(rel, -0.52, 0.52);
      }
    }
    let diff = targetYaw - this.facingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.facingYaw += diff * Math.min(1, dt * 8.5);

    // === HEAD & EYE TRACKING: Track the airborne volleyball! Only briefly glance at player on cheer / tactic call! ===
    let gazeTarget = null;
    if (this.glanceAtPlayerTimer > 0 && playerPos) {
      gazeTarget = new THREE.Vector3(playerPos.x, (playerPos.y || 0) + 1.65, playerPos.z);
    } else if (ballPos) {
      // During Player Serve Hold (ball behind teammates), look forward at the net/opponents instead of turning back!
      const ballBehindAlly = this.team === 'player' && ballPos.z > this.pos.z + 1.5;
      if (ballBehindAlly) {
        gazeTarget = new THREE.Vector3(0, 2.5, -2.5);
      } else {
        gazeTarget = ballPos;
      }
    }

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.mesh.update(dt, this.pos, this.facingYaw, horizSpeed, !this.isGrounded, time, gazeTarget);
  }
}

export class AIController {
  constructor(scene, ball, audio) {
    this.scene = scene;
    this.ball = ball;
    this.audio = audio;
    this.difficultyKey = 'normal';
    this.teamMode = 'mixed'; // 'mixed' (男女混排) | 'male' (男排) | 'female' (女排)

    // 2 AI Teammates (3v3 with Player — 熱血橘黑隊!)
    this.setter = new AIAgent(scene, {
      id: 'ally_setter',
      name: '舉球 #2',
      roleTitle: '舉球',
      number: 2,
      team: 'player',
      role: 'setter',
      homePos: new THREE.Vector3(1.2, 0, 1.45),
      heightScale: 1.01,
    });

    this.libero = new AIAgent(scene, {
      id: 'ally_libero',
      name: '自由 #5',
      roleTitle: '自由',
      number: 5,
      team: 'player',
      role: 'libero',
      homePos: new THREE.Vector3(2.3, 0, 5.7),
      heightScale: 0.92,
    });

    // 3 AI Opponents (冷酷藍白隊!)
    this.oppSetter = new AIAgent(scene, {
      id: 'opp_setter',
      name: '敵舉球 #10',
      roleTitle: '敵舉球',
      number: 10,
      team: 'opp',
      role: 'setter',
      homePos: new THREE.Vector3(-1.3, 0, -1.5),
      heightScale: 1.0,
    });

    this.oppSpiker = new AIAgent(scene, {
      id: 'opp_spiker',
      name: '敵主攻 #11',
      roleTitle: '敵主攻',
      number: 11,
      team: 'opp',
      role: 'spiker',
      homePos: new THREE.Vector3(2.1, 0, -4.4),
      heightScale: 1.02,
    });

    this.oppBlocker = new AIAgent(scene, {
      id: 'opp_blocker',
      name: '敵攔中 #4',
      roleTitle: '敵攔中',
      number: 4,
      team: 'opp',
      role: 'blocker',
      homePos: new THREE.Vector3(-2.1, 0, -1.05),
      heightScale: 1.06,
    });

    this.allies = [this.setter, this.libero];
    this.opponents = [this.oppSetter, this.oppSpiker, this.oppBlocker];
    this.all = [...this.allies, ...this.opponents];

    // Immediately generate randomized anime appearances (gender, hair, eyes, role height, unique 0–99 numbers!)
    this.regenerateTeamRoster(this.teamMode);

    // Explicitly tracks WHICH opponent is the active attacker on the current set!
    // Used by Ally Setter (#2 阿翔) so he reads & blocks the RIGHT attacker without jumping randomly!
    this.activeOppAttacker = this.oppSpiker;
    this.oppSetToggle = false; // Alternates sets cleanly between #11 (Wing) and #4 (D-Quick / Back)!
    this.lastAllyTouchId = 'player';
    this.oppJumpServeState = null;

    this.onAITouch = null; // (team, role, actionLabel) => void
  }

  setDifficulty(key) {
    this.difficultyKey = DIFFICULTY[key] ? key : 'normal';
  }

  /**
   * AI Team Generator:
   * - Picks Male/Female base models per `teamMode` ('mixed' | 'male' | 'female')
   * - Assigns unique non-repeating 0–99 jersey numbers per team
   * - Applies vibrant anime hair & eye colors
   * - Applies authentic volleyball role heights (Blocker 1.06x, Libero 0.92x, others 0.98~1.03x)
   * - Unified Team Palettes: Player Team = 熱血橘黑 / Opponent Team = 冷酷藍白
   */
  regenerateTeamRoster(teamMode = this.teamMode) {
    this.teamMode = teamMode;
    const pickUniqueNumbers = (count, reserved = []) => {
      const used = new Set(reserved);
      const out = [];
      while (out.length < count) {
        const n = Math.floor(Math.random() * 100); // 0–99 inclusive!
        if (!used.has(n)) {
          used.add(n);
          out.push(n);
        }
      }
      return out;
    };

    const shuffledHairs = [...ANIME_HAIR_COLORS].sort(() => Math.random() - 0.5);
    const shuffledEyes = [...ANIME_EYE_COLORS].sort(() => Math.random() - 0.5);
    const allyNums = pickUniqueNumbers(this.allies.length, [10]); // Reserve #10 for Hero!
    const oppNums = pickUniqueNumbers(this.opponents.length, []);

    const assignGroup = (agents, nums, colorOffset) => {
      agents.forEach((agent, idx) => {
        const gender =
          teamMode === 'male'
            ? 'male'
            : teamMode === 'female'
            ? 'female'
            : Math.random() < 0.5
            ? 'male'
            : 'female';

        // Distinct athletic height & build variation across roles (no clone silhouette!)
        let heightScale;
        if (agent.role === 'blocker') {
          heightScale = 1.09; // Towering long-limbed Middle Blocker!
        } else if (agent.role === 'libero') {
          heightScale = 0.89; // Agile compact Libero!
        } else if (agent.role === 'spiker') {
          heightScale = 1.04; // Athletic tall Ace Spiker!
        } else {
          heightScale = 0.96; // Nimble Setter!
        }

        // Every AI player gets a unique non-repeating anime hair color & distinct eye iris color!
        const hairColor = shuffledHairs[(idx + colorOffset) % shuffledHairs.length];
        const eyeColor = shuffledEyes[(idx + colorOffset) % shuffledEyes.length];
        const num = nums[idx];
        const genderBadge = gender === 'female' ? '♀' : '♂';

        agent.gender = gender;
        agent.jerseyNumber = num;
        agent.mesh.rebuildAppearance({
          name: `${agent.roleTitle} #${num} ${genderBadge}`,
          number: num,
          team: agent.team,
          isLibero: agent.role === 'libero',
          role: agent.role,
          gender,
          faceStyle: agent.team === 'player' ? 'confident' : 'cool',
          customHairTint: hairColor,
          customEyeTint: eyeColor,
          heightScale,
        });
      });
    };

    assignGroup(this.allies, allyNums, 0);
    assignGroup(this.opponents, oppNums, 2);
  }

  /**
   * Brief Setter head-turn acknowledgment when Player presses tactic keys (1/2/3/4)!
   */
  acknowledgeTacticCall() {
    if (this.setter) {
      this.setter.glanceAtPlayerTimer = 0.9;
    }
  }

  /**
   * Dynamically drive AI teammate & opponent VRM facial expressions based on live match flow!
   * - Leading / Scored -> 'confident' / 'fierce' (+ brief cheer glance toward player!)
   * - Got spiked on / Conceded point -> 'sweat' (with animated 2D forehead sweat drop!)
   * - Serve ready / Tension -> 'fierce' / 'cool'
   */
  updateMatchExpressions(playerScore = 0, oppScore = 0, eventType = 'serve_ready') {
    if (eventType === 'player_scored') {
      this.allies.forEach((a) => {
        a.mesh.setExpression(playerScore >= oppScore ? 'confident' : 'fierce');
        a.glanceAtPlayerTimer = 1.45;
        a.mesh.triggerPose('victory', 0.95);
      });
      this.opponents.forEach((o) => o.mesh.setExpression('sweat'));
    } else if (eventType === 'opp_scored') {
      this.allies.forEach((a) => a.mesh.setExpression('sweat'));
      this.opponents.forEach((o) => o.mesh.setExpression('confident'));
    } else if (eventType === 'player_serve') {
      this.allies.forEach((a) => a.mesh.setExpression(playerScore > oppScore + 1 ? 'confident' : 'fierce'));
      this.opponents.forEach((o) => o.mesh.setExpression(oppScore < playerScore - 2 ? 'sweat' : 'cool'));
    } else if (eventType === 'opp_serve') {
      this.allies.forEach((a) => a.mesh.setExpression('cool'));
      this.opponents.forEach((o) => o.mesh.setExpression(oppScore > playerScore + 1 ? 'confident' : 'fierce'));
    } else {
      const allyMood = playerScore > oppScore ? 'confident' : playerScore < oppScore - 2 ? 'sweat' : 'cool';
      const oppMood = oppScore > playerScore ? 'confident' : oppScore < playerScore - 2 ? 'sweat' : 'cool';
      this.allies.forEach((a) => a.mesh.setExpression(allyMood));
      this.opponents.forEach((o) => o.mesh.setExpression(oppMood));
    }
  }

  getDiff() {
    return DIFFICULTY[this.difficultyKey];
  }

  resetAll() {
    this.all.forEach((a) => a.reset());
    this.lastAllyTouchId = 'player';
    this.oppJumpServeState = null;
  }

  setVisibilityForDrill(drillType) {
    this.setter.mesh.root.visible = drillType === 'spike' || drillType === 'receive';
    this.libero.mesh.root.visible = false;
    // OPP Setter (#10) is now Opponent's dedicated net blocker (visible in spike & block drills!)
    this.oppSetter.mesh.root.visible = drillType === 'block' || drillType === 'spike' || drillType === 'serve';
    this.oppSpiker.mesh.root.visible = drillType === 'block' || drillType === 'receive';
    this.oppBlocker.mesh.root.visible = false;
  }

  setAllVisible() {
    this.all.forEach((a) => (a.mesh.root.visible = true));
  }

  // Opponent serves the ball toward player's court
  // Opponent Serve: now performs real Approach + Jump Power Serve OR Jump Float Serve!
  performOpponentServe(targetPlayerPos) {
    const diff = this.getDiff();
    const server = this.oppSpiker;
    const startX = (Math.random() - 0.5) * 3.6;
    const isJumpServe = Math.random() < diff.aiJumpServeChance;
    const isFloatServe = Math.random() < diff.aiFloatChance;

    if (isJumpServe) {
      // Stage 1: Opponent tosses high & runs up to JUMP SERVE!
      server.pos.set(startX, 0, -COURT.HALF_LENGTH - 2.1);
      server.targetPos.set(startX, 0, -COURT.HALF_LENGTH - 0.2);
      server.mesh.triggerPose('set', 0.45);
      server.mesh.showCallout(
        isFloatServe ? '準備跳飄發球！🌀' : '助跑大力跳發！！🔥',
        1.0,
        isFloatServe ? 'rgba(168, 85, 247, 0.96)' : 'rgba(244, 63, 94, 0.96)'
      );
      this.ball.pos.set(startX, 1.5, -COURT.HALF_LENGTH - 1.5);
      this.ball.launch(
        new THREE.Vector3(0, isFloatServe ? 3.9 : 5.4, isFloatServe ? 1.5 : 2.3),
        new THREE.Vector3(),
        isFloatServe ? 0xc084fc : 0xfacc15,
        'normal'
      );
      this.oppJumpServeState = {
        timer: isFloatServe ? 0.52 : 0.74,
        jumped: false,
        isFloat: isFloatServe,
        targetPlayerPos: targetPlayerPos ? targetPlayerPos.clone() : new THREE.Vector3(0, 0, 5.8),
      };
      return;
    }

    // Standing serve fallback
    server.pos.set(startX, 0, -COURT.HALF_LENGTH - 0.55);
    this._fireOpponentServeStrike(server, isFloatServe, false, targetPlayerPos);
  }

  _fireOpponentServeStrike(server, isFloatServe, isJumpServe, targetPlayerPos) {
    const diff = this.getDiff();
    server.mesh.triggerPose('spike', 0.58);

    // Random ±10 km/h speed variation (fast cannon vs medium heavy-curve serve!)
    const speedVarianceMs = (Math.random() - 0.5) * 3.8; // ~±10 km/h spread!
    const effectivePower = Math.max(10.5, diff.aiServePower + speedVarianceMs) * (isJumpServe ? 1.12 : 1.0);

    // Strong side-spin curve on non-float serves!
    const sideSpinDir = Math.random() < 0.5 ? -1 : 1;
    const sideSpinMag = isFloatServe ? 0 : (16 + Math.random() * 14) * sideSpinDir;
    const topSpinMag = isFloatServe ? 0 : isJumpServe ? 16 : 9;

    const curveTag =
      !isFloatServe && Math.abs(sideSpinMag) > 18
        ? sideSpinDir > 0
          ? '右拐旋球跳發！'
          : '左拐旋球跳發！'
        : isFloatServe
        ? isJumpServe
          ? '跳飄發球！🌀'
          : '發飄球！🌀'
        : isJumpServe
        ? '強力跳發！！⚡'
        : '強力發球！🔥';

    server.mesh.showCallout(
      curveTag,
      1.25,
      isFloatServe ? 'rgba(168, 85, 247, 0.95)' : 'rgba(244, 63, 94, 0.95)'
    );

    const spreadX = (Math.random() - 0.5) * 4.2;
    const targetX = THREE.MathUtils.clamp(
      (targetPlayerPos ? targetPlayerPos.x * 0.45 : 0) + spreadX,
      -COURT.HALF_WIDTH + 0.7,
      COURT.HALF_WIDTH - 0.7
    );
    const targetZ = isJumpServe ? 4.6 + Math.random() * 3.4 : 4.2 + Math.random() * 3.4;

    const strikePos = new THREE.Vector3(server.pos.x, isJumpServe ? 3.2 : 2.7, server.pos.z + 0.35);
    const serveHorizDist = Math.hypot(targetX - strikePos.x, targetZ - strikePos.z);
    const aiFloatSpeed = THREE.MathUtils.clamp(
      11.9 + (effectivePower - 14.0) * 0.32 + (Math.random() - 0.5) * 1.1,
      11.5,
      14.6
    );
    const flightTime = isFloatServe
      ? THREE.MathUtils.clamp(serveHorizDist / aiFloatSpeed, 0.92, 1.48)
      : THREE.MathUtils.clamp(19.0 / effectivePower, 0.72, 1.38);

    this.ball.pos.copy(strikePos);
    const vel = BallPhysics.computeArcVelocity(strikePos, new THREE.Vector3(targetX, 0.35, targetZ), flightTime);

    const omega = isFloatServe
      ? new THREE.Vector3(0, 0, 0)
      : new THREE.Vector3(topSpinMag, sideSpinMag, 0);

    // Pre-aim opposite to side-curve so the banana curve bends cleanly inside the court!
    vel.x -= sideSpinMag * 0.085;

    // Exact Magnus-aware net-clearance solver: simulates real gravity + drag + Magnus spin so AI serves ALWAYS clear the net!
    for (let iter = 0; iter < 8; iter++) {
      const p = strikePos.clone();
      const v = vel.clone();
      const w = omega.clone();
      const mag = new THREE.Vector3();
      const dtSim = 0.02;
      let yAtNet = 0;
      for (let t = 0; t < 2.2; t += dtSim) {
        v.y += PHYSICS.GRAVITY * dtSim;
        const spd = v.length();
        if (spd > 0.01) v.multiplyScalar(1 - Math.min(0.4, PHYSICS.AIR_DRAG * spd * dtSim));
        if (w.lengthSq() > 0.001) {
          BallPhysics.applySpinAerodynamics(v, w, t, dtSim, mag);
        }
        p.addScaledVector(v, dtSim);
        if (p.z >= 0) {
          yAtNet = p.y;
          break;
        }
      }
      if (yAtNet >= COURT.NET_HEIGHT + 0.36) break;
      vel.y += 0.65;
    }

    this.ball.lastTouchTeam = 'opp';
    this.ball.lastTouchRole = 'serve';
    this.ball.launch(
      vel,
      omega,
      isFloatServe ? 0xc084fc : Math.abs(sideSpinMag) > 18 ? 0x38bdf8 : 0xf43f5e,
      isFloatServe ? 'float' : 'spike'
    );
    this.audio.playHit(
      isFloatServe ? 'float' : isJumpServe ? 'spike_sweet' : 'serve',
      isJumpServe ? 'perfect' : 'good',
      omega.length()
    );
    if (this.onAITouch) {
      this.onAITouch('opp', 'serve', curveTag);
    }
  }

  // Practice Drill: Setter immediately feeds a High or Quick set to the player!
  feedPracticeSet(tactic, playerPos) {
    this.setter.pos.set(1.2, 0, 1.35);
    this.ball.pos.set(1.2, 2.25, 1.35);
    this._executeAllySet(tactic, playerPos);
  }

  // Practice Drill: Opponent spikes at net so player can practice Two-Hand Block
  feedPracticeBlockSpike(playerPos) {
    const spiker = this.oppSpiker;
    this.activeOppAttacker = spiker;
    const attackX = THREE.MathUtils.clamp((Math.random() - 0.5) * 4.2, -2.5, 2.5);
    spiker.pos.set(attackX, 0, -4.0);
    spiker.targetPos.set(attackX, 0, -0.85);
    this.oppSetter.pos.set(attackX > 0 ? -1.4 : 1.4, 0, -1.4);
    this.ball.pos.set(this.oppSetter.pos.x, 2.35, this.oppSetter.pos.z);

    const setTarget = new THREE.Vector3(attackX, 2.9, -0.82);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, setTarget, 1.25);
    this.ball.lastTouchTeam = 'opp';
    this.ball.lastTouchRole = 'set';
    this.ball.launch(vel, new THREE.Vector3(), 0xfb7185);
    this.oppSetter.mesh.triggerPose('set', 0.45);
    this.oppSetter.mesh.showCallout('對手舉球！準備攔網', 1.2, 'rgba(244, 63, 94, 0.9)');
  }

  update(dt, state, time) {
    const {
      rallyActive,
      playerPos,
      playerIsGrounded = true,
      teamTouches,
      activeTeamSide,
      tactic,
      mineTimer,
      practiceDrill,
    } = state;

    const diff = this.getDiff();
    const ballPos = this.ball.pos;
    const land = this.ball.predictedLanding;

    // Handle active Opponent Jump Serve approach -> leap -> strike!
    if (this.oppJumpServeState && rallyActive) {
      const js = this.oppJumpServeState;
      js.timer -= dt;
      this.oppSpiker.targetPos.set(this.oppSpiker.pos.x, 0, -COURT.HALF_LENGTH - 0.15);
      if (!js.jumped && js.timer < 0.32) {
        js.jumped = true;
        this.oppSpiker.jump(js.isFloat ? 4.4 : 5.6);
        this.oppSpiker.mesh.triggerPose('spike_charge', 0.55);
      }
      if (js.timer <= 0) {
        this.oppJumpServeState = null;
        this.oppSpiker.mesh.triggerPose('spike_swing', 0.45);
        this._fireOpponentServeStrike(this.oppSpiker, js.isFloat, true, js.targetPlayerPos);
      }
    } else if (rallyActive && this.ball.active && !this.ball.floorBounced) {
      this._updateAllies(dt, playerPos, teamTouches, activeTeamSide, tactic, mineTimer, practiceDrill, diff);
      this._updateOpponents(dt, playerPos, playerIsGrounded, teamTouches, activeTeamSide, tactic, practiceDrill, diff);
    } else {
      this.all.forEach((a) => {
        a.targetPos.copy(a.homePos);
      });
    }

    // Boost hustle speed for active ball-chasers on BOTH teams so tight-net & rebound balls are ALWAYS chased!
    const allyChasing =
      rallyActive && this.ball.active && !this.ball.floorBounced && (this.ball.pos.z >= -0.05 || (land.valid && land.pos.z >= 0));
    const oppChasing =
      rallyActive && this.ball.active && !this.ball.floorBounced && (this.ball.pos.z <= 0.08 || (land.valid && land.pos.z <= 0.08));

    this.all.forEach((a) => {
      if (!a.mesh.root.visible) return;
      let spd = diff.aiMoveSpeed;
      if (a.team === 'player' && allyChasing) spd *= 1.5;
      if (a.team === 'opp' && oppChasing) spd *= 1.42;
      a.updatePhysics(dt, spd, ballPos, playerPos, time);
    });
  }

  _updateAllies(dt, playerPos, teamTouches, activeTeamSide, tactic, mineTimer, practiceDrill, diff) {
    const ball = this.ball;
    const land = ball.predictedLanding;
    const ballOnOurSide = (land.valid && land.pos.z > -0.05) || (ball.pos.z > 0.05 && ball.vel.z >= -0.5);

    // === 1. FIRST TOUCH COVERAGE (including tight-net & net-rebound balls!): Closest teammate takes it! ===
    const needFirstTouch =
      !practiceDrill &&
      ballOnOurSide &&
      (activeTeamSide === 'opp' || teamTouches === 0);

    let firstTouchClaimedBy = null;
    if (needFirstTouch && mineTimer <= 0) {
      const targetPt = land.valid && land.pos.z > 0.02 ? land.pos : ball.pos;
      const dPlayer = Math.hypot(targetPt.x - playerPos.x, targetPt.z - playerPos.z);
      const dSetter = this.setter.mesh.root.visible
        ? Math.hypot(targetPt.x - this.setter.pos.x, targetPt.z - this.setter.pos.z)
        : Infinity;
      const dLibero = this.libero.mesh.root.visible
        ? Math.hypot(targetPt.x - this.libero.pos.x, targetPt.z - this.libero.pos.z)
        : Infinity;

      const isTightNetBall = targetPt.z < 2.35;
      // Closest teammate claims tight-net balls immediately, or any back/side ball clearly closer than player!
      if (dSetter <= dLibero && (isTightNetBall ? dSetter < dPlayer + 0.45 : dSetter + 0.85 < dPlayer)) {
        firstTouchClaimedBy = this.setter;
      } else if (dLibero < dSetter && (isTightNetBall ? dLibero < dPlayer + 0.45 : dLibero + 0.85 < dPlayer)) {
        firstTouchClaimedBy = this.libero;
      }

      if (firstTouchClaimedBy) {
        firstTouchClaimedBy.targetPos.set(
          targetPt.x,
          0,
          THREE.MathUtils.clamp(targetPt.z, 0.28, 9.8)
        );
        const curDist = Math.hypot(ball.pos.x - firstTouchClaimedBy.pos.x, ball.pos.z - firstTouchClaimedBy.pos.z);
        // Normal receive OR Athletic AI Diving Save when ball is low & slightly out of reach!
        const canNormalCatch =
          firstTouchClaimedBy.touchCooldown <= 0 &&
          curDist < 1.85 &&
          ball.pos.z > 0.04 &&
          ball.pos.y >= 0.16 &&
          ball.pos.y <= 2.75 &&
          ball.vel.y <= 2.4;
        const canAIDive =
          firstTouchClaimedBy === this.libero &&
          firstTouchClaimedBy.touchCooldown <= 0 &&
          curDist >= 1.85 &&
          curDist <= 3.35 &&
          ball.pos.z > 0.3 &&
          ball.pos.y >= 0.14 &&
          ball.pos.y <= 1.15 &&
          ball.vel.y < -0.5 &&
          Math.random() < diff.aiDiveChance * 0.25;

        if (canNormalCatch || canAIDive) {
          if (canAIDive) {
            // Lunge forward across floor!
            const dx = ball.pos.x - firstTouchClaimedBy.pos.x;
            const dz = ball.pos.z - firstTouchClaimedBy.pos.z;
            firstTouchClaimedBy.pos.x += dx * 0.55;
            firstTouchClaimedBy.pos.z += dz * 0.55;
            firstTouchClaimedBy.mesh.triggerPose('dive', 0.68);
            this.audio.playDiveSlide();
          }
          this._executeAllyReceive(firstTouchClaimedBy, isTightNetBall, canAIDive);
          return;
        }
      }
    }

    // === 2. SECOND TOUCH SETTING: Whoever did NOT take 1st touch sprints to set/high-correct to Player! ===
    const needSecondTouch = activeTeamSide === 'player' && teamTouches === 1;
    const setterTookFirst = this.lastAllyTouchId === 'ally_setter';
    const secondTouchAgent =
      setterTookFirst && this.libero.mesh.root.visible ? this.libero : this.setter;

    if (needSecondTouch && secondTouchAgent.mesh.root.visible) {
      const arrival = ball.predictArrivalAtHeight(2.35, true);
      if (arrival && arrival.pos.z > 0.08) {
        secondTouchAgent.targetPos.set(arrival.pos.x, 0, THREE.MathUtils.clamp(arrival.pos.z, 0.3, 10.4));
      } else if (land.valid && land.pos.z > 0.05) {
        secondTouchAgent.targetPos.set(land.pos.x, 0, THREE.MathUtils.clamp(land.pos.z, 0.3, 10.4));
      } else {
        secondTouchAgent.targetPos.set(ball.pos.x, 0, THREE.MathUtils.clamp(ball.pos.z, 0.35, 10.0));
      }

      const horizDist = Math.hypot(ball.pos.x - secondTouchAgent.pos.x, ball.pos.z - secondTouchAgent.pos.z);
      const distFromIdeal = Math.hypot(secondTouchAgent.pos.x - 1.15, secondTouchAgent.pos.z - 1.4);

      // Jump Set for our main Setter when high tight pass arrives near net!
      if (
        secondTouchAgent === this.setter &&
        secondTouchAgent.isGrounded &&
        secondTouchAgent.touchCooldown <= 0 &&
        horizDist < 1.9 &&
        ball.pos.z > 0.2 &&
        ball.pos.z < 2.8 &&
        ball.pos.y > 2.45 &&
        ball.pos.y < 4.1 &&
        distFromIdeal < 2.6 &&
        (arrival ? arrival.time < 0.42 : ball.vel.y < 1.2)
      ) {
        secondTouchAgent.jump(4.75);
        secondTouchAgent.mesh.triggerPose('set', 0.65);
      }

      const reachYMax = secondTouchAgent.isGrounded ? 3.25 : 3.95;
      const canReachSet =
        secondTouchAgent.touchCooldown <= 0 &&
        horizDist < 2.25 &&
        ball.pos.z > 0.04 &&
        ball.pos.y >= 0.18 &&
        ball.pos.y <= reachYMax &&
        (ball.vel.y <= 3.5 || ball.pos.y < 1.5);

      if (canReachSet) {
        const isJumpSetting = !secondTouchAgent.isGrounded;
        const forceHighCorrection =
          secondTouchAgent === this.libero || distFromIdeal > 3.1 || ball.pos.y < 1.35;

        if (
          secondTouchAgent === this.setter &&
          isJumpSetting &&
          !forceHighCorrection &&
          !practiceDrill &&
          ball.pos.z < 2.2
        ) {
          const roll = Math.random();
          if (roll < 0.11) {
            this._executeSetterDump();
            return;
          } else if (roll < 0.18) {
            this._executeSetterSpike();
            return;
          }
        }

        this._executeAllySet(tactic, playerPos, forceHighCorrection, isJumpSetting, secondTouchAgent);
        return;
      }
    }

    // === 3. SETTER BLOCKING & IDLE POSITIONING (when not claiming 1st or 2nd touch) ===
    if (this.setter.mesh.root.visible && firstTouchClaimedBy !== this.setter && !(needSecondTouch && secondTouchAgent === this.setter)) {
      if (activeTeamSide === 'opp' && !practiceDrill && !ballOnOurSide) {
        // Smart Read-Blocking while opponent is building their attack on opp side!
        const attacker = this.activeOppAttacker || this.oppSpiker;
        if (teamTouches >= 2 && attacker) {
          const arrival = ball.predictArrivalAtHeight(2.75, true);
          const blockX = arrival
            ? THREE.MathUtils.clamp(arrival.pos.x * 0.65 + attacker.pos.x * 0.35, -3.6, 3.6)
            : THREE.MathUtils.clamp(attacker.pos.x, -3.6, 3.6);
          this.setter.targetPos.set(blockX, 0, 0.72);

          const attackerInAirAtNet = !attacker.isGrounded && attacker.pos.z > -3.4;
          const ballNearStrike = arrival ? arrival.time < 0.45 : ball.pos.z > -2.5 && ball.vel.y < 1.5;

          if (
            attackerInAirAtNet &&
            ballNearStrike &&
            this.setter.isGrounded &&
            Math.abs(this.setter.pos.x - blockX) < 1.35 &&
            this.setter.pos.z < 1.25
          ) {
            this.setter.jump(5.7);
            this.setter.mesh.triggerPose('block', 0.78);
            const atkNum = attacker === this.oppBlocker ? '#4' : '#11';
            this.setter.mesh.showCallout(`封鎖 ${atkNum} 扣球！✋`, 1.0, 'rgba(56, 189, 248, 0.96)');
          }
        } else {
          this.setter.targetPos.set(THREE.MathUtils.clamp(ball.pos.x * 0.4, -2.0, 2.0), 0, 0.85);
        }

        if (!this.setter.isGrounded && this.setter.touchCooldown <= 0 && ball.vel.z > 1.5) {
          const blockCenter = new THREE.Vector3(this.setter.pos.x, this.setter.pos.y + 2.38, 0.45);
          const dx = Math.abs(ball.pos.x - blockCenter.x);
          const signedDy = ball.pos.y - blockCenter.y;
          const dz = Math.abs(ball.pos.z - blockCenter.z);

          if (dx < 0.8 && signedDy >= -0.76 && signedDy <= 0.72 && dz < 0.74) {
            this.setter.touchCooldown = 0.65;
            const res = BallPhysics.computeBlockDeflection(ball.pos, blockCenter, ball.vel, 'player');
            const badgeBg = res.isCleanStuff
              ? 'rgba(250, 204, 21, 0.98)'
              : res.kind === 'head'
              ? 'rgba(251, 146, 60, 0.96)'
              : 'rgba(56, 189, 248, 0.96)';
            this.setter.mesh.showCallout(`阿翔${res.callout}`, 1.25, badgeBg);
            ball.lastTouchTeam = 'player';
            ball.lastTouchRole = res.role;
            ball.launch(res.vel, res.omega, res.colorHex, 'normal');
            this.audio.playHit('block', res.audioQuality, 0);
            if (res.isCleanStuff) this.audio.playCheer(true);
            else if (res.kind === 'head') this.audio.playCrowdGasp();
            if (this.onAITouch) this.onAITouch('player', 'block', `阿翔：${res.status}`);
          }
        }
      } else {
        this.setter.targetPos.set(1.25, 0, 1.45);
      }
    }

    // === 4. LIBERO BASE POSITIONING (when not claiming 1st or 2nd touch) ===
    if (this.libero.mesh.root.visible && !practiceDrill && firstTouchClaimedBy !== this.libero && !(needSecondTouch && secondTouchAgent === this.libero)) {
      const mirrorX = THREE.MathUtils.clamp(playerPos.x < 0 ? 2.2 : -2.2, -3.2, 3.2);
      if (mineTimer > 0) {
        const awayDir = this.libero.pos.x >= playerPos.x ? 1 : -1;
        this.libero.targetPos.set(THREE.MathUtils.clamp(playerPos.x + awayDir * 3.4, -3.8, 3.8), 0, 7.2);
      } else {
        this.libero.targetPos.set(mirrorX, 0, 5.4);
      }
    }
  }

  _executeAllyReceive(agent, isTightNet = false, wasDive = false) {
    agent.touchCooldown = wasDive ? 0.95 : 0.65;
    if (!wasDive) agent.mesh.triggerPose('bump', 0.5);
    this.lastAllyTouchId = agent.id;

    const isSetter = agent === this.setter;
    agent.mesh.showCallout(
      wasDive
        ? '小宇魚躍救起！！'
        : isTightNet
        ? isSetter
          ? '阿翔救網前！'
          : '小宇救網前！'
        : '接起來了！',
      1.2,
      wasDive ? 'rgba(52, 211, 153, 0.98)' : 'rgba(56, 189, 248, 0.95)'
    );

    const dest = isSetter
      ? new THREE.Vector3(this.libero.pos.x * 0.4 + 0.5, 2.5, 3.2)
      : new THREE.Vector3(1.15, 2.55, 1.45);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, dest, wasDive ? 1.85 : 1.55);
    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = agent.role;
    this.ball.launch(vel, new THREE.Vector3(0, 0, 0), wasDive ? 0x34d399 : 0x38bdf8, 'normal');
    this.audio.playHit('receive', wasDive ? 'perfect' : 'good', 0);
    if (wasDive) this.audio.playCrowdGasp();
    if (this.onAITouch) {
      this.onAITouch(
        'player',
        agent.role,
        wasDive ? '小宇魚躍神救！' : isSetter ? '阿翔救球・小宇補位修正！' : '小宇接起給阿翔！'
      );
    }
  }

  // Setter 2nd-Touch Surprise Dump / Tip (跳舉二次吊球!)
  _executeSetterDump() {
    this.setter.touchCooldown = 0.7;
    this.setter.mesh.triggerPose('set', 0.55);
    this.setter.mesh.showCallout('跳舉二次吊球！🪶', 1.4, 'rgba(52, 211, 153, 0.96)');

    const targetX = THREE.MathUtils.clamp((Math.random() - 0.5) * 6.2, -3.6, 3.6);
    const targetZ = -(1.9 + Math.random() * 1.6);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, new THREE.Vector3(targetX, 0.25, targetZ), 1.15);

    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'tip';
    this.ball.launch(vel, new THREE.Vector3(0, 0, 0), 0x34d399, 'tip');
    this.audio.playHit('tip', 'perfect', 0);
    this.audio.playCrowdGasp();
    if (this.onAITouch) this.onAITouch('player', 'tip', '阿翔跳舉二次吊球！');
  }

  // Setter 2nd-Touch Surprise Spike (跳舉二次偷扣!)
  _executeSetterSpike() {
    this.setter.touchCooldown = 0.7;
    this.setter.mesh.triggerPose('spike', 0.6);
    this.setter.mesh.showCallout('跳舉二次偷扣！！⚡', 1.4, 'rgba(250, 204, 21, 0.98)');

    const targetX = THREE.MathUtils.clamp((Math.random() - 0.5) * 6.5, -3.8, 3.8);
    const targetZ = -(3.4 + Math.random() * 3.6);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, new THREE.Vector3(targetX, 0.2, targetZ), 0.72);

    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'spike';
    this.ball.launch(vel, new THREE.Vector3(8, (Math.random() - 0.5) * 8, 0), 0xfacc15, 'spike');
    this.audio.playHit('spike', 'perfect', 10);
    if (this.onAITouch) this.onAITouch('player', 'spike', '阿翔跳舉二次偷扣！！');
  }

  _executeAllySet(tactic, playerPos, forceHighCorrection = false, isJumpSetting = false, actingAgent = null) {
    const actor = actingAgent || this.setter;
    actor.touchCooldown = 0.65;
    actor.mesh.triggerPose(forceHighCorrection && this.ball.pos.y < 1.4 ? 'bump' : 'set', 0.52);
    this.lastAllyTouchId = actor.id;

    const effectiveTactic = forceHighCorrection ? TACTICS.HIGH : tactic;
    const isQuick = effectiveTactic === TACTICS.QUICK;
    const isFlat = effectiveTactic === TACTICS.FLAT;
    const isBackRow = effectiveTactic === TACTICS.BACK_ROW;

    // 1. Base target coordinates BEFORE distance-scaled random scatter
    // Front-row sets randomize smoothly between tight-to-net (貼網 ~0.28–0.32m) and current off-net distance (~0.95–1.12m)!
    const tightMix = Math.random(); // 0 = tight-net (貼網), 1 = current normal set distance
    let baseX, baseZ, baseY, baseT, trailHex;
    if (isBackRow) {
      baseX = THREE.MathUtils.clamp(playerPos ? playerPos.x * 0.55 : -0.6, -2.4, 1.6);
      baseZ = 3.65;
      baseY = 3.48;
      baseT = 2.15;
      trailHex = 0xc084fc;
    } else if (isQuick) {
      baseX = -1.05;
      baseZ = THREE.MathUtils.lerp(0.28, 0.95, tightMix);
      baseY = 3.18;
      baseT = 1.08;
      trailHex = 0xfacc15;
    } else if (isFlat) {
      // Front-row Outside Hitter ("大砲") Flat Set: pushed further outside so landing spot goes outside the sideline!
      baseX = -4.22;
      baseZ = THREE.MathUtils.lerp(0.30, 1.02, tightMix);
      baseY = 3.26;
      baseT = 1.42;
      trailHex = 0x2dd4bf;
    } else {
      // Front-row Outside Hitter ("大砲") High Set: pushed further outside so landing spot goes outside the sideline!
      baseX = -4.18;
      baseZ = THREE.MathUtils.lerp(0.32, 1.12, tightMix);
      baseY = forceHighCorrection ? 3.54 : 3.38;
      baseT = forceHighCorrection ? 2.04 : 1.88;
      trailHex = forceHighCorrection ? 0xf59e0b : 0x38bdf8;
    }

    // 2. Universal Distance-Based Setting Scatter: farther from ideal spot OR longer set travel = wider drift!
    const offSystemDist = Math.hypot(this.ball.pos.x - 1.15, this.ball.pos.z - 1.4);
    const setTravelDist = Math.hypot(baseX - this.ball.pos.x, baseZ - this.ball.pos.z);
    const distScatter = THREE.MathUtils.clamp(
      Math.max(0, setTravelDist - 2.0) * 0.22 + offSystemDist * 0.26,
      0,
      1.65
    );
    const scatterScale = 0.65 + distScatter;

    const randX = (Math.random() - 0.5) * 0.68 * scatterScale;
    const randZ = (Math.random() - 0.5) * 0.44 * scatterScale;
    const randY = (Math.random() - 0.5) * 0.22 * scatterScale;
    const randT = (Math.random() - 0.5) * 0.18 * scatterScale;

    let attackX, attackZ, attackY, flightTime;
    let backRowInFrontOfLine = false;
    if (isBackRow) {
      // Random probability that Back-Row Pipe set drifts IN FRONT of the 3m attack line (higher when setting from farther away!)
      const frontLineProb = THREE.MathUtils.clamp(0.24 + distScatter * 0.14, 0.22, 0.46);
      backRowInFrontOfLine = Math.random() < frontLineProb;
      attackX = THREE.MathUtils.clamp(baseX + randX, -3.2, 2.2);
      if (backRowInFrontOfLine) {
        // Drifts forward past the 3.0m attack line (between 2.15m and 2.90m)!
        attackZ = THREE.MathUtils.clamp(2.58 + (Math.random() - 0.5) * 0.55 - distScatter * 0.15, 2.05, 2.92);
      } else {
        attackZ = THREE.MathUtils.clamp(baseZ + randZ, 3.05, 4.65);
      }
      attackY = THREE.MathUtils.clamp(baseY + randY, 3.15, 3.85);
      flightTime = THREE.MathUtils.clamp(baseT + randT, 1.85, 2.45);
    } else if (isQuick) {
      attackX = THREE.MathUtils.clamp(baseX + randX * 0.78, -2.35, 0.45);
      attackZ = THREE.MathUtils.clamp(baseZ + randZ * 0.35, 0.22, 1.32);
      attackY = THREE.MathUtils.clamp(baseY + randY * 0.65, 2.82, 3.35);
      flightTime = THREE.MathUtils.clamp(baseT + randT * 0.55, 0.92, 1.28);
    } else if (isFlat) {
      attackX = THREE.MathUtils.clamp(baseX + randX * 0.75, -4.75, -3.55);
      attackZ = THREE.MathUtils.clamp(baseZ + randZ * 0.42, 0.24, 1.45);
      attackY = THREE.MathUtils.clamp(baseY + randY * 0.75, 2.95, 3.65);
      flightTime = THREE.MathUtils.clamp(baseT + randT * 0.7, 1.22, 1.68);
    } else {
      attackX = THREE.MathUtils.clamp(baseX + randX * 0.85, -4.85, -3.45);
      attackZ = THREE.MathUtils.clamp(baseZ + randZ * 0.48, 0.24, 1.68);
      attackY = THREE.MathUtils.clamp(baseY + randY * 0.85, 3.05, 3.92);
      flightTime = THREE.MathUtils.clamp(baseT + randT * 0.85, 1.62, 2.32);
    }

    const isTightSet = !isBackRow && attackZ <= 0.48;
    const tightPrefix = isTightSet ? '貼網' : '';
    const jumpPrefix = isJumpSetting ? '跳舉' : '';
    const calloutText =
      actor === this.libero
        ? '小宇補位高修正！⬆'
        : forceHighCorrection
        ? '遠球高修正！⬆'
        : isBackRow
        ? backRowInFrontOfLine
          ? `${jumpPrefix}後排偏前過線！🚀`
          : `${jumpPrefix}後排慢高球！🚀`
        : isQuick
        ? `${jumpPrefix}${tightPrefix}快攻！⚡`
        : isFlat
        ? `${jumpPrefix}${tightPrefix}大砲外拉平球！➡`
        : `${jumpPrefix}${tightPrefix}大砲外拉高球！⬆`;
    const calloutBg = forceHighCorrection
      ? 'rgba(245, 158, 11, 0.96)'
      : isBackRow
      ? 'rgba(168, 85, 247, 0.96)'
      : isQuick
      ? 'rgba(250, 204, 21, 0.96)'
      : isFlat
      ? 'rgba(45, 212, 191, 0.96)'
      : 'rgba(56, 189, 248, 0.95)';
    actor.mesh.showCallout(calloutText, 1.3, calloutBg);

    const target = new THREE.Vector3(attackX, attackY, attackZ);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, target, flightTime);

    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'setter';
    this.ball.launch(vel, new THREE.Vector3(0, 0, 0), trailHex, 'normal');
    this.audio.playHit('set', forceHighCorrection ? 'good' : 'perfect', 0);

    const diff = this.getDiff();
    const blockProb = isQuick
      ? diff.aiBlockChance * 0.45
      : isBackRow
      ? diff.aiBlockChance * 0.55
      : isFlat
      ? diff.aiBlockChance * 0.7
      : diff.aiBlockChance;
    // BOTH Setters (#2 and #10) are now the dedicated Net Blockers!
    this.oppSetter.plannedBlock = Math.random() < blockProb;
    this.oppSetter.blockDelayTimer = isQuick
      ? diff.aiBlockReactDelay + 0.36
      : isBackRow
      ? diff.aiBlockReactDelay + 0.24
      : isFlat
      ? diff.aiBlockReactDelay + 0.16
      : diff.aiBlockReactDelay;

    if (this.onAITouch) {
      const msg = forceHighCorrection
        ? '阿翔遠球高修正'
        : isBackRow
        ? '後排舉球'
        : isQuick
        ? '中路快攻'
        : isFlat
        ? '邊線平球'
        : '邊線高球';
      this.onAITouch('player', 'setter', msg);
    }
  }

  _updateOpponents(dt, playerPos, playerIsGrounded, teamTouches, activeTeamSide, tactic, practiceDrill, diff) {
    const ball = this.ball;
    const land = ball.predictedLanding;

    // --- 1. OPPONENT SETTER (#10) DISCIPLINED READ-BLOCKING (NO MORE RANDOM EARLY JUMPS!) ---
    if (this.oppSetter.mesh.root.visible && activeTeamSide === 'player' && teamTouches === 2) {
      if (this.oppSetter.blockDelayTimer > 0) {
        this.oppSetter.blockDelayTimer -= dt;
      } else {
        // Track predicted strike point X cleanly along the net while staying planted on the floor!
        const arrival = ball.predictArrivalAtHeight(3.1, true);
        const trackX = arrival
          ? THREE.MathUtils.clamp(arrival.pos.x * 0.75 + playerPos.x * 0.25, -4.35, 4.35)
          : THREE.MathUtils.clamp(ball.pos.x, -4.35, 4.35);
        this.oppSetter.targetPos.set(trackX, 0, -0.74);

        // Disciplined jump rule: ONLY jump when the PLAYER actually jumps near the attack zone
        // AND the ball is descending/arriving near the player's hitting window!
        const playerAirAttacking = !playerIsGrounded && playerPos.z < 4.8;
        const playerNearBall = Math.hypot(ball.pos.x - playerPos.x, ball.pos.z - playerPos.z) < 2.6;
        const ballReadyToHit = arrival ? arrival.time < 0.48 : ball.vel.y < 1.2 && ball.pos.y > 2.25;

        if (
          this.oppSetter.plannedBlock &&
          this.oppSetter.isGrounded &&
          playerAirAttacking &&
          playerNearBall &&
          ballReadyToHit &&
          Math.abs(this.oppSetter.pos.x - trackX) < 1.45
        ) {
          this.oppSetter.jump(5.85);
          this.oppSetter.mesh.triggerPose('block', 0.78);
          this.oppSetter.mesh.showCallout('敵舉球攔網！✋', 0.9, 'rgba(244, 63, 94, 0.94)');
        }
      }

      if (!this.oppSetter.isGrounded && this.oppSetter.touchCooldown <= 0 && ball.vel.z < -4.0) {
        const blockCenter = new THREE.Vector3(this.oppSetter.pos.x, this.oppSetter.pos.y + 2.38, -0.45);
        const dx = Math.abs(ball.pos.x - blockCenter.x);
        const signedDy = ball.pos.y - blockCenter.y;
        const dz = Math.abs(ball.pos.z - blockCenter.z);
        if (dx < 0.78 && signedDy >= -0.76 && signedDy <= 0.70 && dz < 0.68) {
          this.oppSetter.touchCooldown = 0.65;
          const res = BallPhysics.computeBlockDeflection(ball.pos, blockCenter, ball.vel, 'opp');
          const badgeBg = res.isCleanStuff
            ? 'rgba(244, 63, 94, 0.98)'
            : res.kind === 'head'
            ? 'rgba(251, 146, 60, 0.98)'
            : 'rgba(168, 85, 247, 0.96)';
          this.oppSetter.mesh.showCallout(res.callout, 1.25, badgeBg);
          ball.lastTouchTeam = 'opp';
          ball.lastTouchRole = res.role;
          ball.launch(res.vel, res.omega, res.colorHex, 'normal');
          this.audio.playHit('block', res.audioQuality, 0);
          if (res.kind === 'head' || res.kind === 'outside_hand') {
            this.audio.playCrowdGasp();
          }
          if (this.onAITouch) this.onAITouch('opp', 'block', res.status);
          return;
        }
      }
    }

    // --- 2. OPPONENT 3-TOUCH LOOP: Chases EVERY tight-net & net-rebound ball! ONLY returns home AFTER ball crosses net! ---
    const ballCrossedToPlayer = ball.pos.z > 0.15 && ball.vel.z > 0 && (!land.valid || land.pos.z > 0.15);
    const ballStillOnOppSide = !ballCrossedToPlayer && (ball.pos.z <= 0.1 || (land.valid && land.pos.z <= 0.1));

    if (!ballStillOnOppSide) {
      if (this.oppSetter.mesh.root.visible && !(activeTeamSide === 'player' && teamTouches === 2)) {
        this.oppSetter.targetPos.set(THREE.MathUtils.clamp(playerPos.x * 0.6, -3.2, 3.2), 0, -0.85);
      }
      // Both #11 and #4 cover backcourt defense while #10 blocks at the net!
      if (this.oppSpiker.mesh.root.visible) this.oppSpiker.targetPos.set(2.3, 0, -5.2);
      if (this.oppBlocker.mesh.root.visible) this.oppBlocker.targetPos.set(-2.3, 0, -5.0);
      return;
    }

    // Target chase spot (works even when ball hits the net & drops straight down right at z ≈ -0.25!)
    const chasePt = land.valid && land.pos.z <= 0.08 ? land.pos : ball.pos;
    const clampedChaseZ = THREE.MathUtils.clamp(chasePt.z, -10.5, -0.26);

    // If ball is coming from player's side (0 touches on opp side) -> Closest Opp ALWAYS chases!
    if (activeTeamSide === 'player' || teamTouches === 0) {
      if (practiceDrill === 'spike' || practiceDrill === 'serve') return;

      const candidates = [this.oppSpiker, this.oppBlocker, this.oppSetter].filter((a) => a.mesh.root.visible);
      let receiver = candidates[0];
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = Math.hypot(chasePt.x - c.pos.x, clampedChaseZ - c.pos.z);
        if (d < bestDist) {
          bestDist = d;
          receiver = c;
        }
      }
      if (!receiver) return;
      receiver.targetPos.set(chasePt.x, 0, clampedChaseZ);

      const curDist = Math.hypot(ball.pos.x - receiver.pos.x, ball.pos.z - receiver.pos.z);
      const canOppNormalDig =
        receiver.touchCooldown <= 0 &&
        curDist < 1.9 &&
        ball.pos.y < 2.55 &&
        ball.pos.y > 0.14 &&
        ball.vel.y < 2.6;
      const canOppDiveDig =
        receiver.touchCooldown <= 0 &&
        curDist >= 1.9 &&
        curDist <= 3.45 &&
        ball.pos.y > 0.14 &&
        ball.pos.y < 1.2 &&
        ball.vel.y < -0.4 &&
        Math.random() < diff.aiDiveChance * 0.35;

      if (canOppNormalDig || canOppDiveDig) {
        if (canOppDiveDig) {
          // Pro AI Diving Save! Lunges horizontally across floor and pops ball high!
          receiver.pos.x += (ball.pos.x - receiver.pos.x) * 0.58;
          receiver.pos.z += (ball.pos.z - receiver.pos.z) * 0.58;
          receiver.touchCooldown = 0.95;
          receiver.mesh.triggerPose('dive', 0.72);
          receiver.mesh.showCallout('敵方魚躍撲救！！', 1.2, 'rgba(250, 204, 21, 0.98)');
          this.audio.playDiveSlide();
          const setDest = new THREE.Vector3(-1.0, 2.6, -1.5);
          const vel = BallPhysics.computeArcVelocity(ball.pos, setDest, 1.75);
          ball.lastTouchTeam = 'opp';
          ball.lastTouchRole = 'dive';
          ball.launch(vel, new THREE.Vector3(), 0xfb923c, 'normal');
          this.audio.playHit('receive', 'perfect', 0);
          this.audio.playCrowdGasp();
          if (this.onAITouch) this.onAITouch('opp', 'receive', '對手魚躍神救！！');
          return;
        }

        // Stronger AI defense: still vulnerable to extreme speed/float, but much tougher overall!
        const speed = ball.vel.length();
        const spin = ball.omega.length();
        const floatPenalty = ball.shotType === 'float' ? 0.24 : 0;
        const tipPenalty = ball.shotType === 'tip' ? 0.16 : 0;
        const digDifficulty = Math.max(0, (speed - 13.5) * 0.045) + spin * 0.009 + floatPenalty + tipPenalty;
        if (Math.random() < digDifficulty - (this.difficultyKey === 'pro' ? 0.28 : 0.14)) {
          receiver.touchCooldown = 0.8;
          receiver.mesh.triggerPose('bump', 0.5);
          receiver.mesh.showCallout(
            ball.shotType === 'float' ? '飄球接噴了！' : '接飛了！',
            1.2,
            'rgba(251, 146, 60, 0.95)'
          );
          const shankVel = new THREE.Vector3((Math.random() - 0.5) * 4.5, 7.2, -3.5);
          ball.lastTouchTeam = 'opp';
          ball.lastTouchRole = 'dig_error';
          ball.launch(shankVel, new THREE.Vector3(), 0xfb923c, 'normal');
          this.audio.playHit('shank', 'weak', 0);
          if (this.onAITouch) {
            this.onAITouch('opp', 'receive', ball.shotType === 'float' ? '對手接飄球接噴！' : '對手一傳接飛！');
          }
          return;
        }

        // Clean receive to OPP Setter
        receiver.touchCooldown = 0.55;
        receiver.mesh.triggerPose('bump', 0.45);
        const setDest = new THREE.Vector3(-1.1, 2.35, -1.45);
        const vel = BallPhysics.computeArcVelocity(ball.pos, setDest, 1.38);
        ball.lastTouchTeam = 'opp';
        ball.lastTouchRole = 'receive';
        ball.launch(vel, new THREE.Vector3(), 0xfb7185);
        this.audio.playHit('receive', 'good', 0);
        if (this.onAITouch) this.onAITouch('opp', 'receive', '對手防守接起');
      }
      return;
    }

    // OPP Touch 2 -> OPP Setter ALWAYS chases (including tight-net & off-net balls!)
    if (activeTeamSide === 'opp' && teamTouches === 1 && this.oppSetter.mesh.root.visible) {
      const arrival = ball.predictArrivalAtHeight(2.3, true);
      if (arrival && arrival.pos.z <= 0.05) {
        this.oppSetter.targetPos.set(arrival.pos.x, 0, THREE.MathUtils.clamp(arrival.pos.z, -10.0, -0.28));
      } else {
        this.oppSetter.targetPos.set(chasePt.x, 0, clampedChaseZ);
      }
      // Both OPP Attackers pull back behind 3m line to stage a full 3-step Approach Run!
      const spikerX = this.oppSpiker.pos.x >= 0 ? 2.6 : -2.6;
      this.oppSpiker.targetPos.set(spikerX, 0, -4.6);
      if (this.oppBlocker.mesh.root.visible) {
        this.oppBlocker.targetPos.set(-0.3, 0, -4.1);
      }

      const dist = Math.hypot(ball.pos.x - this.oppSetter.pos.x, ball.pos.z - this.oppSetter.pos.z);
      if (
        this.oppSetter.touchCooldown <= 0 &&
        dist < 2.05 &&
        ball.pos.y >= 0.2 &&
        ball.pos.y <= 3.3 &&
        ball.vel.y <= 2.8
      ) {
        this.oppSetter.touchCooldown = 0.65;

        // Opponent Setter (#10) 2nd-Touch Attack (二次吊球 / 二次偷扣) when tight & high near net!
        if (!practiceDrill && ball.pos.z > -2.3 && ball.pos.y > 2.15 && Math.random() < 0.18) {
          const isSetterDump = Math.random() < 0.6;
          this.oppSetter.jump(4.7);
          this.oppSetter.mesh.triggerPose(isSetterDump ? 'set' : 'spike', 0.55);
          this.oppSetter.mesh.showCallout(
            isSetterDump ? '敵舉球二次吊球！🪶' : '敵舉球二次偷扣！！⚡',
            1.3,
            isSetterDump ? 'rgba(52, 211, 153, 0.96)' : 'rgba(250, 204, 21, 0.98)'
          );
          const tx = THREE.MathUtils.clamp((Math.random() - 0.5) * 6.2, -3.7, 3.7);
          const tz = isSetterDump ? 1.8 + Math.random() * 1.6 : 3.6 + Math.random() * 3.4;
          const ft = isSetterDump ? 1.15 : 0.67;
          const vel = BallPhysics.computeArcVelocity(ball.pos, new THREE.Vector3(tx, 0.25, tz), ft);
          ball.lastTouchTeam = 'opp';
          ball.lastTouchRole = isSetterDump ? 'tip' : 'spike';
          ball.launch(vel, new THREE.Vector3(), isSetterDump ? 0x34d399 : 0xfacc15, isSetterDump ? 'tip' : 'spike');
          this.audio.playHit(isSetterDump ? 'tip' : 'spike_sweet', 'perfect', 0);
          this.audio.playCrowdGasp();
          if (this.onAITouch) {
            this.onAITouch('opp', 'spike', isSetterDump ? '敵舉球二次吊球！' : '敵舉球二次偷扣！！');
          }
          return;
        }

        // Alternate sets cleanly between #11 (Wing) and #4 (D-Quick or Back Set)!
        this.oppSetter.mesh.triggerPose('set', 0.48);
        const canUseSecondAttacker = this.oppBlocker.mesh.root.visible;
        const sendToNum4 = canUseSecondAttacker ? this.oppSetToggle : false;
        this.oppSetToggle = !this.oppSetToggle;
        this.activeOppAttacker = sendToNum4 ? this.oppBlocker : this.oppSpiker;

        let attackX, attackY, flightT, setLabel, allyReadTag;
        if (sendToNum4) {
          const isDQuick = Math.random() < 0.52;
          if (isDQuick) {
            // D快 (Fast D-Quick behind/right of setter!)
            attackX = -2.4;
            attackY = 2.85;
            flightT = 0.96;
            setLabel = '對手舉 D快給 #4！⚡';
            allyReadTag = '盯防 #4 D快！';
          } else {
            // 一般 Back (Back Set — pushed out near antenna!)
            attackX = -3.95;
            attackY = 3.25;
            flightT = 1.48;
            setLabel = '對手背舉 (Back) 給 #4！';
            allyReadTag = '盯防 #4 背舉！';
          }
        } else {
          // Wing set to #11 (pushed out toward sideline!)
          attackX = 3.95;
          attackY = 3.22;
          flightT = 1.44;
          setLabel = '對手舉邊線球給 #11！';
          allyReadTag = '盯防 #11 邊線！';
        }

        // Apply universal distance-based setting scatter + tight-to-normal net distance randomization to opponent sets too!
        const oppOffSys = Math.hypot(ball.pos.x + 1.1, ball.pos.z + 1.45);
        const oppBaseZ = THREE.MathUtils.lerp(-0.30, -0.95, Math.random());
        const oppSetDist = Math.hypot(attackX - ball.pos.x, oppBaseZ - ball.pos.z);
        const oppScatter = 0.6 + THREE.MathUtils.clamp(Math.max(0, oppSetDist - 2.0) * 0.2 + oppOffSys * 0.24, 0, 1.5);
        attackX = THREE.MathUtils.clamp(attackX + (Math.random() - 0.5) * 0.65 * oppScatter, -4.65, 4.65);
        const attackZ = THREE.MathUtils.clamp(oppBaseZ + (Math.random() - 0.5) * 0.28 * oppScatter, -1.48, -0.24);
        attackY = THREE.MathUtils.clamp(attackY + (Math.random() - 0.5) * 0.2 * oppScatter, 2.72, 3.65);

        const setTarget = new THREE.Vector3(attackX, attackY, attackZ);
        const vel = BallPhysics.computeArcVelocity(ball.pos, setTarget, flightT);
        ball.lastTouchTeam = 'opp';
        ball.lastTouchRole = 'set';
        ball.launch(vel, new THREE.Vector3(), 0xfb7185, 'normal');
        this.audio.playHit('set', 'good', 0);

        if (this.setter.mesh.root.visible && !practiceDrill) {
          this.setter.mesh.showCallout(allyReadTag, 1.1, 'rgba(56, 189, 248, 0.92)');
        }
        if (this.onAITouch) this.onAITouch('opp', 'set', setLabel);
      }
      return;
    }

    // OPP Touch 3 -> Active OPP Attacker executes a FULL APPROACH RUN + FORWARD LEAP + FAST SPIKE!
    const attacker = this.activeOppAttacker || this.oppSpiker;
    if (activeTeamSide === 'opp' && teamTouches === 2 && attacker.mesh.root.visible) {
      const arrival = ball.predictArrivalAtHeight(3.05, true);
      const tgt = arrival && arrival.pos.z <= 0.05 ? arrival.pos : chasePt;
      const strikeZ = THREE.MathUtils.clamp(tgt.z - 0.15, -10.0, -0.35);

      // Hold back briefly while ball is still high/rising, then SPRINT forward into approach jump!
      const waitApproach = arrival && arrival.time > 0.72 && attacker.pos.z < -3.0;
      if (waitApproach) {
        attacker.targetPos.set(THREE.MathUtils.clamp(tgt.x * 1.05, -4.0, 4.0), 0, -4.4);
      } else {
        attacker.targetPos.set(tgt.x, 0, strikeZ);
      }

      const dist = Math.hypot(ball.pos.x - attacker.pos.x, ball.pos.z - attacker.pos.z);
      if (attacker.isGrounded && dist < 2.2 && arrival && arrival.time < 0.52 && ball.pos.y > 2.2) {
        // Athletic forward approach leap -> Full Airborne Bow-and-Arrow Cock!
        attacker.jump(6.05);
        attacker.vel.z = Math.max(attacker.vel.z, 2.4);
        attacker.mesh.triggerPose('spike_charge', 0.65);
        attacker.mesh.showCallout('助跑重扣！！', 0.9, 'rgba(225, 29, 72, 0.96)');
      }

      if (
        attacker.touchCooldown <= 0 &&
        dist < 2.05 &&
        ball.pos.y >= 0.2 &&
        ball.pos.y <= 3.75 &&
        (!attacker.isGrounded || ball.pos.y < 2.45)
      ) {
        attacker.touchCooldown = 0.65;
        attacker.mesh.triggerPose('spike_swing', 0.48);

        const blockerNear =
          practiceDrill !== 'block' &&
          ((!this.setter.isGrounded && Math.abs(this.setter.pos.x - ball.pos.x) < 1.45) ||
            (playerPos.z < 2.2 && Math.abs(playerPos.x - ball.pos.x) < 1.45));
        // Opponent Tip / Dink (電腦吊球!) when blocker is up or tactical mix (~18%)!
        const doOppTip = practiceDrill !== 'block' && Math.random() < (blockerNear ? 0.24 : 0.14);
        const doWristCut = !doOppTip && practiceDrill !== 'block' && Math.random() < (blockerNear ? diff.aiWristCutChance : diff.aiWristCutChance * 0.45);
        const doFloatAttack = !doOppTip && !doWristCut && practiceDrill !== 'block' && Math.random() < 0.16;

        if (doOppTip) {
          attacker.mesh.triggerPose('set', 0.5);
          attacker.mesh.showCallout('輕巧吊球！🪶', 1.15, 'rgba(52, 211, 153, 0.96)');
          const tipX = THREE.MathUtils.clamp((Math.random() - 0.5) * 6.8, -3.7, 3.7);
          const tipZ = 1.65 + Math.random() * 2.1;
          const vel = BallPhysics.computeArcVelocity(ball.pos, new THREE.Vector3(tipX, 0.25, tipZ), 1.32);
          ball.lastTouchTeam = 'opp';
          ball.lastTouchRole = 'tip';
          ball.launch(vel, new THREE.Vector3(0, 0, 0), 0x34d399, 'tip');
          this.audio.playHit('tip', 'perfect', 0);
          if (this.onAITouch) this.onAITouch('opp', 'tip', '對手網前輕巧吊球！快救！');
          return;
        }

        let aimX =
          practiceDrill === 'block'
            ? THREE.MathUtils.clamp(playerPos.x + (Math.random() - 0.5) * 1.4, -3.5, 3.5)
            : THREE.MathUtils.clamp((Math.random() - 0.5) * 7.2, -3.9, 3.9);
        let sideSpin = (Math.random() - 0.5) * 14;

        if (doWristCut) {
          const blockerX = !this.setter.isGrounded ? this.setter.pos.x : playerPos.x;
          const cutDir = blockerX >= ball.pos.x ? -1 : 1;
          aimX = THREE.MathUtils.clamp(ball.pos.x + cutDir * (2.6 + Math.random() * 1.6), -4.1, 4.1);
          sideSpin = cutDir * 26;
          attacker.mesh.showCallout(cutDir < 0 ? '轉腕左切！！↺' : '轉腕右切！！↻', 1.2, 'rgba(250, 204, 21, 0.98)');
        }

        const aimZ =
          practiceDrill === 'block'
            ? 3.8 + Math.random() * 2.4
            : doWristCut
            ? 2.6 + Math.random() * 3.8
            : 3.0 + Math.random() * 5.0;

        const targetPt = new THREE.Vector3(aimX, 0.22, aimZ);
        const horizDist = Math.hypot(aimX - ball.pos.x, aimZ - ball.pos.z);
        // Faster pro AI spike speed + approach bonus!
        const approachBonus = !attacker.isGrounded ? 1.12 : 1.0;
        const aiFloatAtkSpd = THREE.MathUtils.clamp(12.2 + (diff.aiSpikePower - 14.2) * 0.42, 11.6, 14.5);
        const flightTime = doFloatAttack
          ? THREE.MathUtils.clamp(horizDist / aiFloatAtkSpd, 0.62, 1.16)
          : THREE.MathUtils.clamp(horizDist / (diff.aiSpikePower * approachBonus), 0.46, 0.92);
        const vel = BallPhysics.computeArcVelocity(ball.pos, targetPt, flightTime);

        const topSpin = doFloatAttack ? 0 : doWristCut ? 18 : 13;
        if (!doFloatAttack) {
          vel.x -= sideSpin * 0.08;
          vel.y += topSpin * 0.038;
        }
        const omega = doFloatAttack
          ? new THREE.Vector3(0, 0, 0)
          : new THREE.Vector3(topSpin, sideSpin, 0);
        ball.lastTouchTeam = 'opp';
        ball.lastTouchRole = 'spike';
        ball.launch(
          vel,
          omega,
          doFloatAttack ? 0xc084fc : doWristCut ? 0xfacc15 : 0xf43f5e,
          doFloatAttack ? 'float' : 'spike'
        );
        this.audio.playHit(
          doFloatAttack ? 'float' : doWristCut ? 'spike_sweet' : 'spike',
          'perfect',
          omega.length()
        );
        if (this.onAITouch) {
          this.onAITouch(
            'opp',
            'spike',
            doWristCut ? '對手助跑轉腕重扣！！' : doFloatAttack ? '對手空中飄球！(按Q)' : '對手助跑重扣！！'
          );
        }
      }
    }
  }
}
