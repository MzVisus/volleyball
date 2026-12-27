/**
 * HeroStatsManager.js — Protagonist & AI Unified 4-Attribute System (Attack / Defense / Jump / Stamina, Lv.1 ~ Lv.15)
 *
 * Physics-grounded nonlinear diminishing-returns curve (E = 1/2 m v^2 -> v ∝ sqrt(E)):
 *   getStatCurve(level) = Math.pow((level - 1) / 14, 0.55)   // Lv.1 = 0.000 ... Lv.15 = 1.000
 *
 * - All 4 attributes start at Lv.2 (2 / 15 grids) on a new game with 0 unspent points.
 * - Low Defense (Lv.1 ~ Lv.4) induces realistic high receive error rates (out-of-bounds Shanks & Over-Net Overpasses).
 * - AI Star Generator (1.0★ ~ 6.0★) rolls per-agent 4-stat builds from Base Floor + Random Bonus Points (capped at Lv.15)
 *   using this EXACT same physical curve!
 */

const STATS_STORAGE_KEY = 'ace_point_3d_hero_stats_v2';

export const STAT_KEYS = ['attack', 'defense', 'jump', 'stamina'];
export const MIN_STAT_LEVEL = 1;
export const DEFAULT_STAT_LEVEL = 2;
export const MAX_STAT_LEVEL = 15;

// Story Stage clear rewards: 1 pt normally, 2 pts on special training / milestone stages
const BONUS_TWO_POINT_STAGES = new Set(['1-2', '1-3', '1-6', '1-7', '2-3', '2-7', '2-10']);

export function getStageRewardPoints(stageId) {
  if (!stageId) return 0;
  return BONUS_TWO_POINT_STAGES.has(stageId) ? 2 : 1;
}

/**
 * Standardized nonlinear diminishing-returns curve [0.0 .. 1.0] for Lv.1 .. Lv.15
 * Formula: Math.pow((level - 1) / 14, 0.55)
 */
export function getStatCurve(level) {
  const clamped = Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, level));
  const norm = (clamped - 1) / (MAX_STAT_LEVEL - 1);
  return Math.pow(norm, 0.55);
}

const BASE_CURVE_LV2 = getStatCurve(DEFAULT_STAT_LEVEL); // (1/14)^0.55 ≈ 0.2342

/**
 * Exact inverse vertical takeoff velocity (m/s) for PlayerController's gravity
 * (g = 10.4 m/s^2, with 0.76x apex float while |vel.y| < 1.45 m/s) to hit exact vertical leap height H!
 */
const STANDING_REACH_M = 2.10;
const APEX_VEL_BAND = 1.45;
const APEX_DIST_M = (APEX_VEL_BAND * APEX_VEL_BAND) / (2 * 10.4 * 0.76); // ~0.1330m

function takeoffVelForLeapHeight(leapH) {
  const h = Math.max(0.14, leapH);
  if (h <= APEX_DIST_M) {
    return Math.sqrt(2 * 10.4 * 0.76 * h);
  }
  return Math.sqrt(APEX_VEL_BAND * APEX_VEL_BAND + (h - APEX_DIST_M) * 2 * 10.4);
}

/**
 * Computes exact, unmistakably distinct physical gameplay values for a single attribute (Lv.1 ~ Lv.15):
 * Anchored directly to Lv.2 (rookie) vs Lv.15 (max monster) targets on the nonlinear ((Lv-1)/14)^0.55 curve!
 */
export function computeSingleStatValues(statKey, level) {
  const lv = Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, level));
  const c = getStatCurve(lv);
  // Normalized curve progress anchored at Lv.2 = 0.0 and Lv.15 = 1.0 (Lv.1 = -0.306)
  const t2 = (c - BASE_CURVE_LV2) / (1.0 - BASE_CURVE_LV2);

  if (statKey === 'attack') {
    // Base Spike & Serve speed (real SI: 1 m/s = 3.6 km/h):
    // - Base lowered by -10 km/h (-2.778 m/s): Lv.2 starts at 14.22 m/s (51.2 km/h)
    // - Plus extra +2 km/h (+0.5556 m/s) for EVERY +1 Attack level above Lv.2 -> Lv.15 reaches 32.44 m/s (116.8 km/h)!
    const prevBaseMs = lv === 1 ? 16.0 : 17.0 + t2 * (28.0 - 17.0);
    const extraPerLevelMs = Math.max(0, lv - DEFAULT_STAT_LEVEL) * (2.0 / 3.6);
    const baseSpeedMs = prevBaseMs - 10.0 / 3.6 + extraPerLevelMs;
    const baseSpeedKmh = baseSpeedMs * 3.6;
    const speedMult = baseSpeedMs / (17.0 - 10.0 / 3.6);
    // Magnus cut-spin curve strength: Lv.1 = 0.78x | Lv.2 = 0.88x | Lv.15 = 1.75x!
    const spinMult = lv === 1 ? 0.78 : 0.88 + t2 * (1.75 - 0.88);
    return {
      level: lv,
      curve: c,
      baseSpeedMs,
      baseSpeedKmh,
      speedMult,
      spinMult,
    };
  }

  if (statKey === 'defense') {
    // Real Engine Walk & Sprint Speeds (ZERO hardcoded constants in PlayerController!):
    // Lv.1: walk 4.0 / sprint 5.8 | Lv.2: walk 4.5 / sprint 6.5 | Lv.15: walk 7.2 / sprint 10.5 m/s (+60% faster!)
    const walkSpeedMs = lv === 1 ? 4.0 : 4.5 + t2 * (7.2 - 4.5);
    const sprintSpeedMs = lv === 1 ? 5.8 : 6.5 + t2 * (10.5 - 6.5);
    const moveSpeedMult = walkSpeedMs / 4.5; // Lv.2 = 1.00x -> Lv.15 = 1.60x!
    const moveBonusPct = (moveSpeedMult - 1.0) * 100;
    // Dive lunge reach & speed bonus: Lv.1 = 0m -> Lv.15 = +0.85m
    const diveReachBonusM = c * 0.85;
    const diveSpeedMult = lv === 1 ? 0.92 : 1.0 + t2 * 0.36;
    // Receive Timing Ring tolerance scale: Lv.1 = 0.68x | Lv.2 = 0.78x (tight!) -> Lv.15 = 1.52x (super forgiving!)
    const receiveWindowMult = lv === 1 ? 0.68 : 0.78 + t2 * (1.52 - 0.78);
    const receiveWindowBonusPct = (receiveWindowMult - 1.0) * 100;

    // === LOW-DEFENSE HIGH ERROR MECHANISM (Lv.1 ~ Lv.4 high shank & over-net overpass risk!) ===
    const lowDefPenalty = lv <= 5 ? Math.pow((6 - lv) / 5, 1.45) * 0.34 : 0;
    const highDefMastery = lv > 5 ? ((lv - 5) / 10) * 0.24 : 0;
    const errorRateDelta = lowDefPenalty - highDefMastery;
    const displayErrorPct =
      lv <= 5
        ? 14 + lowDefPenalty * 100
        : Math.max(3.0, 14 - ((lv - 5) / 10) * 11.0);
    const overpassProb = lv <= 5 ? Math.pow((6 - lv) / 5, 1.55) * 0.26 : Math.max(0.005, 0.03 * (1 - (lv - 5) / 10));

    // Receive impact stamina mitigation: 0% (Lv.1) -> -30% (Lv.15)!
    const receiveStaminaSavePct = c * 30.0;
    const receiveStaminaMult = 1.0 - c * 0.30;

    return {
      level: lv,
      curve: c,
      walkSpeedMs,
      sprintSpeedMs,
      moveBonusPct,
      moveSpeedMult,
      diveReachBonusM,
      diveSpeedMult,
      receiveWindowMult,
      receiveWindowBonusPct,
      errorRateDelta,
      displayErrorPct,
      overpassProb,
      receiveStaminaSavePct,
      receiveStaminaMult,
    };
  }

  if (statKey === 'jump') {
    // Max vertical contact reach height (+20 cm base boost!):
    // Lv.1 = 2.55m | Lv.2 = 2.65m (0.55m vertical leap) | Lv.15 = 3.35m (1.25m vertical leap!)
    const maxReachHeightM = lv === 1 ? 2.55 : 2.65 + t2 * (3.35 - 2.65);
    const verticalLeapM = maxReachHeightM - STANDING_REACH_M; // Lv.2 = 0.55m -> Lv.15 = 1.25m!
    const jumpVelBase = takeoffVelForLeapHeight(verticalLeapM); // Exact takeoff vel for PlayerController gravity!
    const jumpApproachBonus = lv === 1 ? 0.32 : 0.36 + t2 * 0.22;
    const blockJumpVel = jumpVelBase * 1.05;
    const jumpVelMult = jumpVelBase / takeoffVelForLeapHeight(2.65 - STANDING_REACH_M);
    return {
      level: lv,
      curve: c,
      maxReachHeightM,
      verticalLeapM,
      jumpVelBase,
      jumpApproachBonus,
      blockJumpVel,
      jumpVelMult,
    };
  }

  // 'stamina'
  // Max Stamina Pool: Lv.1 = 72 | Lv.2 = 80 (gasses out fast!) | Lv.15 = 220 (2.75x stamina pool!)
  const maxStamina = lv === 1 ? 72 : Math.round(80 + t2 * (220 - 80));
  // Stamina drain cost multiplier for all actions: Lv.1 = 1.00x | Lv.2 = 0.94x (-6%) | Lv.15 = 0.60x (-40%!)
  const costReductionPct = lv === 1 ? 0 : 6.0 + t2 * 34.0;
  const staminaCostMult = 1.0 - costReductionPct / 100;
  return {
    level: lv,
    curve: c,
    maxStamina,
    costReductionPct,
    staminaCostMult,
  };
}

/**
 * Dynamic Receive Stamina Cost Formula (Bump / Overhand Receive / Overhand Set):
 * - Spike / Jump Serve (isSpike || isServe, !isFloater): highest drain — base 5 pts, nonlinearly ramps
 *   from 6.0 pts (15 m/s) up to 14.0 pts (26 m/s)!
 * - Floater (isFloater): independent medium-high formula — base 4 pts + lateral sway footwork correction
 *   -> steady 5.0 ~ 7.0 pts!
 * - Free Ball / Soft Touch (< 15 m/s normal): light 2.0 ~ 3.0 pts!
 * - Perfect Timing Mitigation: -40% (0.60x) shock absorption!
 * - Defense Stat Mitigation: up to -30% (0.70x at Lv.15)!
 */
export function computeReceiveStaminaCost({
  ballSpeed = 10,
  isSpike = false,
  isServe = false,
  isFloater = false,
  floaterLateralMag = 0.5,
  isPerfectTiming = false,
  defenseLevel = DEFAULT_STAT_LEVEL,
} = {}) {
  const spd = Math.max(0, Number.isFinite(ballSpeed) ? ballSpeed : 10);
  let category = 'free_ball';
  let rawCost = 2.0;

  if (isFloater) {
    // Independent Floater formula: Base 4 + lateral sway / abrupt brake correction -> 5.0 ~ 7.0 pts!
    category = 'floater';
    const swayTerm = Math.max(0, Math.min(1, floaterLateralMag)) * 1.45;
    const speedNudge = Math.max(0, Math.min(1, (spd - 10.0) / 8.0)) * 0.55;
    rawCost = Math.min(7.0, Math.max(5.0, 4.0 + 1.0 + swayTerm + speedNudge));
  } else if (isSpike || isServe || spd >= 15.0) {
    // Spike & Jump Serve: Base 5 -> 6.0 pts at 15 m/s, nonlinearly scaling up to 14.0 pts at 26 m/s!
    category = isServe ? 'serve' : 'spike';
    if (spd <= 15.0) {
      const lowT = Math.max(0, Math.min(1, (spd - 12.0) / 3.0));
      rawCost = 5.0 + lowT * 1.0;
    } else {
      const highT = Math.max(0, Math.min(1, (spd - 15.0) / 11.0));
      rawCost = 6.0 + Math.pow(highT, 1.32) * 8.0;
    }
  } else {
    // Free Ball / Soft Touch (< 15 m/s): 2.0 ~ 3.0 pts!
    category = 'free_ball';
    const softT = Math.max(0, Math.min(1, (spd - 6.0) / 9.0));
    rawCost = 2.0 + softT * 1.0;
  }

  const timingMult = isPerfectTiming ? 0.60 : 1.0; // Perfect Timing absorbs 40% impact!
  const defVals = computeSingleStatValues('defense', defenseLevel);
  const defenseMult = defVals.receiveStaminaMult;   // Up to -30% at Defense Lv.15!
  const finalCost = rawCost * timingMult * defenseMult;

  return {
    category,
    rawCost,
    timingMult,
    defenseMult,
    finalCost,
    isHeavyImpact: finalCost > 8.0,
  };
}

/**
 * Unified AI Star Tier Table (1.0★ ~ 6.0★)
 * Each star tier defines a guaranteed Base Floor across all 4 stats + Random Bonus Points
 * distributed randomly onto each individual AI's [attack, defense, jump, stamina] (capped at Lv.15)!
 */
export const AI_STAR_TIERS = {
  star_1_0: {
    id: 'star_1_0',
    stars: 1.0,
    label: '1.0★ 野場入門',
    shortLabel: '1.0★',
    desc: '保底 Lv.1 ＋ 隨機 2 點・極易接飛噴球・起跳矮',
    baseLevel: 1,
    randomBonusPoints: 2,
    allyBaseLevel: 2,
    allyBonusPoints: 2,
    aiBlockReactDelay: 0.45,
    aiBlockChance: 0.08,
    allowDoubleBlock: false,
    aiFloatChance: 0.14,
    aiDiveChance: 0.12,
    aiWristCutChance: 0.04,
    aiJumpServeChance: 0.05,
  },
  star_1_5: {
    id: 'star_1_5',
    stars: 1.5,
    label: '1.5★ 野場進階',
    shortLabel: '1.5★',
    desc: '保底 Lv.1 ＋ 隨機 4 點・偶爾接飛・初學攔網',
    baseLevel: 1,
    randomBonusPoints: 4,
    allyBaseLevel: 2,
    allyBonusPoints: 3,
    aiBlockReactDelay: 0.39,
    aiBlockChance: 0.22,
    allowDoubleBlock: false,
    aiFloatChance: 0.20,
    aiDiveChance: 0.22,
    aiWristCutChance: 0.08,
    aiJumpServeChance: 0.14,
  },
  star_2_0: {
    id: 'star_2_0',
    stars: 2.0,
    label: '2.0★ 系隊新手',
    shortLabel: '2.0★',
    desc: '保底 Lv.2 ＋ 隨機 4 點・明顯弱於玩家・單人攔網',
    baseLevel: 2,
    randomBonusPoints: 4,
    allyBaseLevel: 3,
    allyBonusPoints: 3,
    aiBlockReactDelay: 0.33,
    aiBlockChance: 0.38,
    allowDoubleBlock: false,
    aiFloatChance: 0.25,
    aiDiveChance: 0.34,
    aiWristCutChance: 0.14,
    aiJumpServeChance: 0.28,
  },
  star_2_5: {
    id: 'star_2_5',
    stars: 2.5,
    label: '2.5★ 系隊校內',
    shortLabel: '2.5★',
    desc: '保底 Lv.3 ＋ 隨機 4 點・移位單攔・基本變線',
    baseLevel: 3,
    randomBonusPoints: 4,
    allyBaseLevel: 4,
    allyBonusPoints: 3,
    aiBlockReactDelay: 0.27,
    aiBlockChance: 0.50,
    allowDoubleBlock: false,
    aiFloatChance: 0.30,
    aiDiveChance: 0.45,
    aiWristCutChance: 0.24,
    aiJumpServeChance: 0.44,
  },
  star_3_0: {
    id: 'star_3_0',
    stars: 3.0,
    label: '3.0★ 系際盃強校',
    shortLabel: '3.0★',
    desc: '保底 Lv.4 ＋ 隨機 4 點・具備基本攔網與斜線變化',
    baseLevel: 4,
    randomBonusPoints: 4,
    allyBaseLevel: 5,
    allyBonusPoints: 4,
    aiBlockReactDelay: 0.23,
    aiBlockChance: 0.62,
    allowDoubleBlock: false,
    aiFloatChance: 0.34,
    aiDiveChance: 0.56,
    aiWristCutChance: 0.36,
    aiJumpServeChance: 0.60,
  },
  star_3_5: {
    id: 'star_3_5',
    stars: 3.5,
    label: '3.5★ 第一章魔王',
    shortLabel: '3.5★',
    desc: '保底 Lv.5 ＋ 隨機 5 點・接近玩家水準・雙人併跳攔網',
    baseLevel: 5,
    randomBonusPoints: 5,
    allyBaseLevel: 5,
    allyBonusPoints: 5,
    aiBlockReactDelay: 0.18,
    aiBlockChance: 0.74,
    allowDoubleBlock: true,
    aiFloatChance: 0.36,
    aiDiveChance: 0.66,
    aiWristCutChance: 0.46,
    aiJumpServeChance: 0.72,
  },
  star_4_0: {
    id: 'star_4_0',
    stars: 4.0,
    label: '4.0★ 全國預賽',
    shortLabel: '4.0★',
    desc: '保底 Lv.7 ＋ 隨機 6 點・高打點雙攔・強勁跳發',
    baseLevel: 7,
    randomBonusPoints: 6,
    allyBaseLevel: 7,
    allyBonusPoints: 5,
    aiBlockReactDelay: 0.15,
    aiBlockChance: 0.80,
    allowDoubleBlock: true,
    aiFloatChance: 0.38,
    aiDiveChance: 0.74,
    aiWristCutChance: 0.54,
    aiJumpServeChance: 0.80,
  },
  star_4_5: {
    id: 'star_4_5',
    stars: 4.5,
    label: '4.5★ 乙組全國決賽',
    shortLabel: '4.5★',
    desc: '保底 Lv.8 ＋ 隨機 7 點・第二章巔峰・全能攻防與變線切球',
    baseLevel: 8,
    randomBonusPoints: 7,
    allyBaseLevel: 8,
    allyBonusPoints: 6,
    aiBlockReactDelay: 0.13,
    aiBlockChance: 0.84,
    allowDoubleBlock: true,
    aiFloatChance: 0.39,
    aiDiveChance: 0.79,
    aiWristCutChance: 0.60,
    aiJumpServeChance: 0.84,
  },
  star_5_0: {
    id: 'star_5_0',
    stars: 5.0,
    label: '5.0★ 全國四強',
    shortLabel: '5.0★',
    desc: '保底 Lv.10 ＋ 隨機 8 點・與玩家實力完全持平！',
    baseLevel: 10,
    randomBonusPoints: 8,
    allyBaseLevel: 9,
    allyBonusPoints: 7,
    aiBlockReactDelay: 0.11,
    aiBlockChance: 0.88,
    allowDoubleBlock: true,
    aiFloatChance: 0.40,
    aiDiveChance: 0.84,
    aiWristCutChance: 0.66,
    aiJumpServeChance: 0.88,
  },
  star_6_0: {
    id: 'star_6_0',
    stars: 6.0,
    label: '6.0★ 傳說王者',
    shortLabel: '6.0★',
    desc: '保底 Lv.13 ＋ 隨機 8 點・全面超越玩家・多位單項 Lv.15 滿級！',
    baseLevel: 13,
    randomBonusPoints: 8,
    allyBaseLevel: 11,
    allyBonusPoints: 7,
    aiBlockReactDelay: 0.075,
    aiBlockChance: 0.94,
    allowDoubleBlock: true,
    aiFloatChance: 0.42,
    aiDiveChance: 0.92,
    aiWristCutChance: 0.78,
    aiJumpServeChance: 0.94,
  },
};

export const FREE_MATCH_STAR_LIST = [
  AI_STAR_TIERS.star_1_0,
  AI_STAR_TIERS.star_2_0,
  AI_STAR_TIERS.star_3_0,
  AI_STAR_TIERS.star_3_5,
  AI_STAR_TIERS.star_4_0,
  AI_STAR_TIERS.star_4_5,
  AI_STAR_TIERS.star_5_0,
  AI_STAR_TIERS.star_6_0,
];

/**
 * Rolls a randomized 4-attribute Lv.1~15 build for a single AI agent:
 * Starts every stat at `baseLevel`, then distributes `randomBonusPoints` randomly (never exceeding Lv.15).
 */
export function rollAgentLevels(baseLevel = 1, randomBonusPoints = 0) {
  const b = Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, Math.round(baseLevel)));
  const levels = { attack: b, defense: b, jump: b, stamina: b };
  let remaining = Math.max(0, Math.round(randomBonusPoints));

  while (remaining > 0) {
    const eligible = STAT_KEYS.filter((k) => levels[k] < MAX_STAT_LEVEL);
    if (eligible.length === 0) break;
    const pick = eligible[Math.floor(Math.random() * eligible.length)];
    levels[pick] += 1;
    remaining -= 1;
  }
  return levels;
}

/**
 * Computes exact AI runtime physics stats from a 4-stat build { attack, defense, jump, stamina } (Lv.1~15)
 */
export function computeAIStatsFromLevels(levels = { attack: 2, defense: 2, jump: 2, stamina: 2 }) {
  const atk = computeSingleStatValues('attack', levels.attack ?? 2);
  const def = computeSingleStatValues('defense', levels.defense ?? 2);
  const jmp = computeSingleStatValues('jump', levels.jump ?? 2);
  const sta = computeSingleStatValues('stamina', levels.stamina ?? 2);

  return {
    levels: {
      attack: atk.level,
      defense: def.level,
      jump: jmp.level,
      stamina: sta.level,
    },
    attack: atk,
    defense: def,
    jump: jmp,
    stamina: sta,
    aiMoveSpeed: 4.1 + def.curve * 2.55,                // 4.10 m/s (Lv.1) -> 6.65 m/s (Lv.15)
    aiSpikeSpeed: 11.8 + atk.curve * 7.6,               // scales cleanly with Lv.1 -> Lv.15!
    aiServeSpeed: 13.0 + atk.curve * 8.2,               // scales cleanly with Lv.1 -> Lv.15!
    aiJumpVel: 4.55 + jmp.curve * 1.95,                 // 4.55 (Lv.1) -> 6.50 (Lv.15)
    aiMaxReachY: Math.min(2.85, jmp.maxReachHeightM),   // 2.35m (Lv.1) -> 2.85m (Lv.15)
    aiSpinMult: atk.spinMult,
    aiReceiveErrorDelta: def.errorRateDelta,            // Low-Def AI shanks & overpasses often!
    aiOverpassProb: def.overpassProb,
  };
}

/**
 * Maps a Story Stage ID (Chapter 1: 1-1..1-11, Chapter 2: 2-1..2-10) onto the matching AI Star Tier (1.0★ ~ 4.5★)
 */
export function getStoryAIStatTier(stageId) {
  // Chapter 1 (1.0★ -> 3.5★)
  if (stageId === '1-1') return AI_STAR_TIERS.star_1_0;
  if (stageId === '1-2') return AI_STAR_TIERS.star_1_5;
  if (stageId === '1-3' || stageId === '1-4' || stageId === '1-5') return AI_STAR_TIERS.star_2_0;
  if (stageId === '1-6' || stageId === '1-7') return AI_STAR_TIERS.star_2_5;
  if (stageId === '1-8' || stageId === '1-9') return AI_STAR_TIERS.star_3_0;
  if (stageId === '1-10' || stageId === '1-11') return AI_STAR_TIERS.star_3_5;

  // Chapter 2: 熱血乙組！青春的起跳線 (2.5★ -> 4.5★)
  if (stageId === '2-1' || stageId === '2-2') return AI_STAR_TIERS.star_2_5;
  if (stageId === '2-3' || stageId === '2-4' || stageId === '2-5') return AI_STAR_TIERS.star_3_0;
  if (stageId === '2-6' || stageId === '2-7') return AI_STAR_TIERS.star_3_5;
  if (stageId === '2-8' || stageId === '2-9') return AI_STAR_TIERS.star_4_0;
  if (stageId === '2-10') return AI_STAR_TIERS.star_4_5;

  return AI_STAR_TIERS.star_3_5;
}

export class HeroStatsManager {
  constructor() {
    this.data = this._load();
    this._listeners = [];
  }

  _defaultData() {
    return {
      levels: {
        attack: DEFAULT_STAT_LEVEL,
        defense: DEFAULT_STAT_LEVEL,
        jump: DEFAULT_STAT_LEVEL,
        stamina: DEFAULT_STAT_LEVEL,
      },
      freeLevels: {
        attack: DEFAULT_STAT_LEVEL,
        defense: DEFAULT_STAT_LEVEL,
        jump: DEFAULT_STAT_LEVEL,
        stamina: DEFAULT_STAT_LEVEL,
      },
      availablePoints: 0,
      totalEarnedPoints: 0,
      rewardedStages: [],
    };
  }

  _load() {
    try {
      // Seamlessly migrate v1 save if v2 doesn't exist yet
      const raw = localStorage.getItem(STATS_STORAGE_KEY) || localStorage.getItem('ace_point_3d_hero_stats_v1');
      if (!raw) return this._defaultData();
      const p = JSON.parse(raw);
      const clampLv = (v) =>
        Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, Number.isFinite(v) ? Math.round(v) : DEFAULT_STAT_LEVEL));
      const levels = {
        attack: clampLv(p?.levels?.attack),
        defense: clampLv(p?.levels?.defense),
        jump: clampLv(p?.levels?.jump),
        stamina: clampLv(p?.levels?.stamina),
      };
      const freeLevels = {
        attack: clampLv(p?.freeLevels?.attack),
        defense: clampLv(p?.freeLevels?.defense),
        jump: clampLv(p?.freeLevels?.jump),
        stamina: clampLv(p?.freeLevels?.stamina),
      };
      const spent =
        Math.max(0, levels.attack - DEFAULT_STAT_LEVEL) +
        Math.max(0, levels.defense - DEFAULT_STAT_LEVEL) +
        Math.max(0, levels.jump - DEFAULT_STAT_LEVEL) +
        Math.max(0, levels.stamina - DEFAULT_STAT_LEVEL);
      const rewardedStages = Array.isArray(p?.rewardedStages) ? Array.from(new Set(p.rewardedStages)) : [];
      const totalEarnedPoints = Math.max(
        spent,
        Number.isFinite(p?.totalEarnedPoints) ? Math.max(0, Math.round(p.totalEarnedPoints)) : 0
      );
      const availablePoints = Math.max(
        0,
        Number.isFinite(p?.availablePoints) ? Math.round(p.availablePoints) : totalEarnedPoints - spent
      );
      return {
        levels,
        freeLevels,
        availablePoints,
        totalEarnedPoints: Math.max(totalEarnedPoints, spent + availablePoints),
        rewardedStages,
      };
    } catch {
      return this._defaultData();
    }
  }

  _save() {
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore storage errors
    }
  }

  onChange(cb) {
    if (typeof cb === 'function') this._listeners.push(cb);
  }

  _emit() {
    const snap = this.getSnapshot('story');
    this._listeners.forEach((cb) => cb(snap));
  }

  _getLevelsMap(profile = 'story') {
    return profile === 'free' ? this.data.freeLevels : this.data.levels;
  }

  getLevel(statKey, profile = 'story') {
    return this._getLevelsMap(profile)[statKey] ?? DEFAULT_STAT_LEVEL;
  }

  getAvailablePoints(profile = 'story') {
    if (profile === 'free') {
      // Free Match grants FULL points to max all 4 attributes to Lv.15!
      return STAT_KEYS.reduce(
        (sum, k) => sum + Math.max(0, MAX_STAT_LEVEL - (this.data.freeLevels[k] ?? DEFAULT_STAT_LEVEL)),
        0
      );
    }
    return this.data.availablePoints;
  }

  getTotalEarnedPoints(profile = 'story') {
    if (profile === 'free') {
      return STAT_KEYS.length * (MAX_STAT_LEVEL - DEFAULT_STAT_LEVEL); // 52 pts to max all 4 from Lv.2 -> Lv.15!
    }
    return this.data.totalEarnedPoints;
  }

  getSpentPoints(profile = 'story') {
    const map = this._getLevelsMap(profile);
    if (profile === 'free') {
      return STAT_KEYS.reduce((sum, k) => sum + Math.abs((map[k] ?? DEFAULT_STAT_LEVEL) - DEFAULT_STAT_LEVEL), 0);
    }
    return STAT_KEYS.reduce((sum, k) => sum + Math.max(0, (map[k] ?? DEFAULT_STAT_LEVEL) - DEFAULT_STAT_LEVEL), 0);
  }

  getEffectiveStats(profile = 'story') {
    const map = this._getLevelsMap(profile);
    return {
      attack: computeSingleStatValues('attack', map.attack),
      defense: computeSingleStatValues('defense', map.defense),
      jump: computeSingleStatValues('jump', map.jump),
      stamina: computeSingleStatValues('stamina', map.stamina),
    };
  }

  getNextLevelPreview(statKey, profile = 'story') {
    const curLv = this.getLevel(statKey, profile);
    if (curLv >= MAX_STAT_LEVEL) {
      return { isMax: true, curLv, nextLv: curLv };
    }
    const nextLv = curLv + 1;
    const cur = computeSingleStatValues(statKey, curLv);
    const next = computeSingleStatValues(statKey, nextLv);
    const curveDeltaPct = (next.curve - cur.curve) * 100;

    if (statKey === 'attack') {
      const kmhDelta = next.baseSpeedKmh - cur.baseSpeedKmh;
      const spinDeltaPct = (next.spinMult - cur.spinMult) * 100;
      return {
        isMax: false,
        curLv,
        nextLv,
        curveDeltaPct,
        headline: `Lv.${nextLv} 預覽：球速 +${kmhDelta.toFixed(1)} km/h（→ ${next.baseSpeedKmh.toFixed(0)} km/h）｜ 旋轉 +${spinDeltaPct.toFixed(1)}%`,
      };
    }

    if (statKey === 'defense') {
      const errDrop = cur.displayErrorPct - next.displayErrorPct;
      const spdGain = next.walkSpeedMs - cur.walkSpeedMs;
      const winGain = next.receiveWindowBonusPct - cur.receiveWindowBonusPct;
      return {
        isMax: false,
        curLv,
        nextLv,
        curveDeltaPct,
        headline: `Lv.${nextLv} 預覽：跑速 +${spdGain.toFixed(2)} m/s（→ ${next.walkSpeedMs.toFixed(1)}）｜ 失誤 -${errDrop.toFixed(1)}% ｜ 容錯 +${winGain.toFixed(1)}%`,
      };
    }

    if (statKey === 'jump') {
      const hGainCm = (next.maxReachHeightM - cur.maxReachHeightM) * 100;
      return {
        isMax: false,
        curLv,
        nextLv,
        curveDeltaPct,
        headline: `Lv.${nextLv} 預覽：最高打點 +${hGainCm.toFixed(1)} cm（→ ${next.maxReachHeightM.toFixed(2)} m）`,
      };
    }

    // stamina
    const stamGain = next.maxStamina - cur.maxStamina;
    const costSaveGain = next.costReductionPct - cur.costReductionPct;
    return {
      isMax: false,
      curLv,
      nextLv,
      curveDeltaPct,
      headline: `Lv.${nextLv} 預覽：體力上限 +${stamGain}（→ ${next.maxStamina}）｜ 消耗再省 -${costSaveGain.toFixed(1)}%`,
    };
  }

  getSnapshot(profile = 'story') {
    const map = this._getLevelsMap(profile);
    const eff = this.getEffectiveStats(profile);
    const powerRating = Math.round(
      ((eff.attack.curve + eff.defense.curve + eff.jump.curve + eff.stamina.curve) / 4) * 100
    );
    return {
      profile,
      levels: { ...map },
      availablePoints: this.getAvailablePoints(profile),
      totalEarnedPoints: this.getTotalEarnedPoints(profile),
      spentPoints: this.getSpentPoints(profile),
      minEditableLevel: profile === 'free' ? MIN_STAT_LEVEL : DEFAULT_STAT_LEVEL,
      rewardedStages: [...this.data.rewardedStages],
      effective: eff,
      powerRating,
    };
  }

  awardStageClear(stageId) {
    if (!stageId) return 0;
    if (this.data.rewardedStages.includes(stageId)) {
      return 0;
    }
    const pts = getStageRewardPoints(stageId);
    this.data.rewardedStages.push(stageId);
    this.data.availablePoints += pts;
    this.data.totalEarnedPoints += pts;
    this._save();
    this._emit();
    return pts;
  }

  awardStagesBatch(stageIds = []) {
    let added = 0;
    for (const sid of stageIds) {
      if (!sid || this.data.rewardedStages.includes(sid)) continue;
      const pts = getStageRewardPoints(sid);
      this.data.rewardedStages.push(sid);
      this.data.availablePoints += pts;
      this.data.totalEarnedPoints += pts;
      added += pts;
    }
    if (added > 0) {
      this._save();
      this._emit();
    }
    return added;
  }

  upgradeStat(statKey, profile = 'story') {
    if (!STAT_KEYS.includes(statKey)) return { ok: false, reason: 'invalid' };
    const map = this._getLevelsMap(profile);
    if (map[statKey] >= MAX_STAT_LEVEL) return { ok: false, reason: 'max' };
    if (profile !== 'free' && this.data.availablePoints <= 0) return { ok: false, reason: 'no_points' };

    map[statKey] += 1;
    if (profile !== 'free') {
      this.data.availablePoints -= 1;
    }
    this._save();
    this._emit();
    return { ok: true, newLevel: map[statKey], profile };
  }

  downgradeStat(statKey, profile = 'story') {
    if (!STAT_KEYS.includes(statKey)) return { ok: false, reason: 'invalid' };
    const map = this._getLevelsMap(profile);
    const minLv = profile === 'free' ? MIN_STAT_LEVEL : DEFAULT_STAT_LEVEL;
    if (map[statKey] <= minLv) return { ok: false, reason: 'min' };

    map[statKey] -= 1;
    if (profile !== 'free') {
      this.data.availablePoints += 1;
    }
    this._save();
    this._emit();
    return { ok: true, newLevel: map[statKey], profile };
  }

  maxAllFreeStats() {
    let changed = false;
    STAT_KEYS.forEach((k) => {
      if (this.data.freeLevels[k] !== MAX_STAT_LEVEL) {
        this.data.freeLevels[k] = MAX_STAT_LEVEL;
        changed = true;
      }
    });
    if (changed) {
      this._save();
      this._emit();
    }
    return changed;
  }

  resetPoints(profile = 'story') {
    const map = this._getLevelsMap(profile);
    const anyNonDefault = STAT_KEYS.some((k) => map[k] !== DEFAULT_STAT_LEVEL);
    if (!anyNonDefault) return false;
    STAT_KEYS.forEach((k) => {
      map[k] = DEFAULT_STAT_LEVEL;
    });
    if (profile !== 'free') {
      this.data.availablePoints = this.data.totalEarnedPoints;
    }
    this._save();
    this._emit();
    return true;
  }

  resetAllProgress() {
    const keepFree = { ...this.data.freeLevels };
    this.data = this._defaultData();
    this.data.freeLevels = keepFree;
    this._save();
    this._emit();
  }
}
