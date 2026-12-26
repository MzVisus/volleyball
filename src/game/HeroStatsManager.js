/**
 * HeroStatsManager.js — Protagonist 3-Attribute Allocation System (Attack / Defense / Jump)
 *
 * Physics-grounded nonlinear diminishing-returns curve inspired by kinetic energy (E = 1/2 m v^2 -> v ∝ sqrt(E)):
 *   getStatCurve(level) = Math.pow((level - 1) / 9, 0.55)   // Lv.1 = 0.000 ... Lv.10 = 1.000
 *
 * - Early upgrades give dramatic jumps (e.g. Lv.2 -> Lv.3 adds ~+13.9% of full curve / ~+20% relative gain)
 * - Late upgrades approaching Lv.10 exhibit diminishing returns (Lv.9 -> Lv.10 adds ~+6.3% of curve / ~+1.6%~3% relative gain)
 * - Persisted automatically to LocalStorage with one-click Reset Points for free build experimentation!
 */

const STATS_STORAGE_KEY = 'ace_point_3d_hero_stats_v1';
const SANDBOX_STORAGE_KEY = 'ace_point_3d_sandbox_stats_v1';

export const STAT_KEYS = ['attack', 'defense', 'jump'];
export const MIN_STAT_LEVEL = 1;
export const DEFAULT_STAT_LEVEL = 2;
export const MAX_STAT_LEVEL = 10;

/**
 * Shared 3D AI Stat & Difficulty Star Tier Table (1.0★ ~ 3.5★)
 * All opponent & ally AI agents use the EXACT same E = 1/2 m v^2 nonlinear stat curve as the player!
 * (Capped at Lv.7~8 for 3.5★ boss ceiling — realistic human peak, zero cheating Lv.10!)
 */
export const AI_STAR_TIERS = {
  star_1_0: {
    id: 'star_1_0',
    stars: 1.0,
    label: '1.0★ 高中野場',
    shortLabel: '1.0★',
    desc: 'Lv.1~2・反應 0.45s・無攔網',
    oppLevels: { attack: 1.3, defense: 1.3, jump: 1.2 }, // ~18.5 m/s, ~1.98m reach
    allyLevels: { attack: 2.0, defense: 2.2, jump: 2.0 },
    aiBlockReactDelay: 0.45,
    aiBlockChance: 0.08,
    allowDoubleBlock: false,
    aiErrorMargin: 0.44,
    aiFloatChance: 0.16,
    aiDiveChance: 0.16,
    aiWristCutChance: 0.04,
    aiJumpServeChance: 0.05,
  },
  star_1_5: {
    id: 'star_1_5',
    stars: 1.5,
    label: '1.5★ 野場進階',
    shortLabel: '1.5★',
    desc: 'Lv.2~3・反應 0.38s・初學單攔',
    oppLevels: { attack: 2.2, defense: 2.2, jump: 2.0 },
    allyLevels: { attack: 2.6, defense: 2.8, jump: 2.6 },
    aiBlockReactDelay: 0.38,
    aiBlockChance: 0.28,
    allowDoubleBlock: false,
    aiErrorMargin: 0.36,
    aiFloatChance: 0.22,
    aiDiveChance: 0.28,
    aiWristCutChance: 0.10,
    aiJumpServeChance: 0.18,
  },
  star_2_0: {
    id: 'star_2_0',
    stars: 2.0,
    label: '2.0★ 大學系隊',
    shortLabel: '2.0★',
    desc: 'Lv.3~4・20.8m/s・反應 0.32s・單攔',
    oppLevels: { attack: 3.3, defense: 3.3, jump: 3.2 }, // ~20.8 m/s
    allyLevels: { attack: 3.5, defense: 3.8, jump: 3.5 },
    aiBlockReactDelay: 0.32,
    aiBlockChance: 0.46,
    allowDoubleBlock: false,
    aiErrorMargin: 0.28,
    aiFloatChance: 0.28,
    aiDiveChance: 0.42,
    aiWristCutChance: 0.18,
    aiJumpServeChance: 0.35,
  },
  star_2_5: {
    id: 'star_2_5',
    stars: 2.5,
    label: '2.5★ 系際強校',
    shortLabel: '2.5★',
    desc: 'Lv.5~6・高打點・反應 0.24s・移位攔',
    oppLevels: { attack: 5.2, defense: 5.2, jump: 5.5 },
    allyLevels: { attack: 5.0, defense: 5.4, jump: 5.2 },
    aiBlockReactDelay: 0.24,
    aiBlockChance: 0.62,
    allowDoubleBlock: false,
    aiErrorMargin: 0.20,
    aiFloatChance: 0.34,
    aiDiveChance: 0.56,
    aiWristCutChance: 0.30,
    aiJumpServeChance: 0.56,
  },
  star_3_0: {
    id: 'star_3_0',
    stars: 3.0,
    label: '3.0★ 系際盃強敵',
    shortLabel: '3.0★',
    desc: 'Lv.6~7・2.40m打點・反應 0.22s・變線',
    oppLevels: { attack: 6.4, defense: 6.2, jump: 6.6 }, // ~2.40m reach
    allyLevels: { attack: 6.0, defense: 6.4, jump: 6.2 },
    aiBlockReactDelay: 0.22,
    aiBlockChance: 0.74,
    allowDoubleBlock: false,
    aiErrorMargin: 0.15,
    aiFloatChance: 0.36,
    aiDiveChance: 0.68,
    aiWristCutChance: 0.44,
    aiJumpServeChance: 0.72,
  },
  star_3_5: {
    id: 'star_3_5',
    stars: 3.5,
    label: '3.5★ 系際魔王戰',
    shortLabel: '3.5★',
    desc: 'Lv.7~8・反應 0.16s・雙人併跳攔網',
    oppLevels: { attack: 7.7, defense: 7.5, jump: 7.8 }, // Human ceiling Lv.7~8 (no cheating Lv.10!)
    allyLevels: { attack: 6.8, defense: 7.2, jump: 7.0 },
    aiBlockReactDelay: 0.16,
    aiBlockChance: 0.86,
    allowDoubleBlock: true, // Synchronized 2-Man Double Block Wall!
    aiErrorMargin: 0.10,
    aiFloatChance: 0.38,
    aiDiveChance: 0.78,
    aiWristCutChance: 0.56,
    aiJumpServeChance: 0.86,
  },
};

/**
 * Maps a Story Stage ID (1-1 .. 1-11) cleanly onto the aligned 3D AI Stat Curve
 */
export function getStoryAIStatTier(stageId) {
  if (stageId === '1-1') return AI_STAR_TIERS.star_1_0;
  if (stageId === '1-2') return {
    ...AI_STAR_TIERS.star_1_0,
    oppLevels: { attack: 1.7, defense: 1.7, jump: 1.5 },
    aiBlockReactDelay: 0.45,
    allowDoubleBlock: false,
  };
  if (stageId === '1-3' || stageId === '1-4' || stageId === '1-5') {
    const step = stageId === '1-3' ? 3.0 : stageId === '1-4' ? 3.4 : 3.9;
    return {
      ...AI_STAR_TIERS.star_2_0,
      oppLevels: { attack: step, defense: step, jump: step - 0.1 },
      aiBlockReactDelay: 0.32,
      allowDoubleBlock: false,
    };
  }
  if (stageId === '1-6' || stageId === '1-7') {
    return {
      ...AI_STAR_TIERS.star_2_5,
      oppLevels: { attack: 5.4, defense: 5.4, jump: 5.8 },
      aiBlockReactDelay: 0.22,
      allowDoubleBlock: false,
    };
  }
  if (stageId === '1-8' || stageId === '1-9') {
    return {
      ...AI_STAR_TIERS.star_3_0,
      oppLevels: { attack: 6.5, defense: 6.4, jump: 6.7 },
      aiBlockReactDelay: 0.22,
      allowDoubleBlock: false,
    };
  }
  // Senior Finals Bosses (1.10 ~ 1.11, 3.5★): Lv.7~8 + 0.16s reaction + 2-Man Double Block + Strong Jump Serves!
  return {
    ...AI_STAR_TIERS.star_3_5,
    oppLevels: stageId === '1-11'
      ? { attack: 7.9, defense: 7.8, jump: 8.0 }
      : { attack: 7.4, defense: 7.2, jump: 7.5 },
    aiBlockReactDelay: 0.16,
    allowDoubleBlock: true,
  };
}

/**
 * Computes exact AI runtime physics multipliers from { attack, defense, jump } levels (1..10)
 * using the SAME E = 1/2 m v^2 nonlinear stat curve as the player!
 */
export function computeAIStatsFromLevels(levels = { attack: 3, defense: 3, jump: 3 }) {
  const atk = computeSingleStatValues('attack', levels.attack ?? 3);
  const def = computeSingleStatValues('defense', levels.defense ?? 3);
  const jmp = computeSingleStatValues('jump', levels.jump ?? 3);
  // Translate Attack baseSpeedMs (18.0..24.0) to AI court flight speeds + Jump reach (1.95..2.55m) to AI vertical jump vel!
  return {
    levels: { attack: levels.attack ?? 3, defense: levels.defense ?? 3, jump: levels.jump ?? 3 },
    attack: atk,
    defense: def,
    jump: jmp,
    aiMoveSpeed: 4.9 * def.moveSpeedMult,             // 4.9 m/s (Lv.1) -> 5.88 m/s (Lv.10)
    aiSpikeSpeed: 12.2 + atk.curve * 4.8,             // scales smoothly with 18.0 -> 24.0 m/s peak!
    aiServeSpeed: 13.6 + atk.curve * 5.6,             // scales smoothly with 18.0 -> 24.0 m/s peak!
    aiJumpVel: 5.05 * jmp.jumpVelMult,                // 4.78 (Lv.1 ~1.95m) -> 6.08 (Lv.8 ~2.47m) -> 6.32 (Lv.10)
    aiMaxReachY: jmp.maxReachHeightM,                 // 1.95m (Lv.1) -> 2.55m (Lv.10)
    aiSpinMult: atk.spinMult,
  };
}

// Story Stage clear rewards: 1 pt normally, 2 pts on special training / milestone stages (1.3, 1.6, 1.7)
const BONUS_TWO_POINT_STAGES = new Set(['1-3', '1-6', '1-7']);

export function getStageRewardPoints(stageId) {
  if (!stageId) return 0;
  return BONUS_TWO_POINT_STAGES.has(stageId) ? 2 : 1;
}

/**
 * Standardized nonlinear diminishing-returns curve [0.0 .. 1.0] for Lv.1 .. Lv.10
 * Formula: Math.pow((level - 1) / 9, 0.55)
 */
export function getStatCurve(level) {
  const clamped = Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, level));
  const norm = (clamped - 1) / (MAX_STAT_LEVEL - 1);
  return Math.pow(norm, 0.55);
}

const BASE_CURVE_LV2 = getStatCurve(DEFAULT_STAT_LEVEL); // ~0.2987

/**
 * Computes exact physical gameplay values for a single attribute at a given level (1..10)
 */
export function computeSingleStatValues(statKey, level) {
  const lv = Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, level));
  const c = getStatCurve(lv);

  if (statKey === 'attack') {
    // Base launch speed: 18.0 m/s (Lv.1) -> 24.0 m/s (Lv.10)
    const baseSpeedMs = 18.0 + c * 6.0;
    const refLv2SpeedMs = 18.0 + BASE_CURVE_LV2 * 6.0; // ~19.79 m/s
    // Multiplier relative to Lv.2 baseline (Lv.2 = 1.00x, Lv.10 = ~1.213x)
    const speedMult = baseSpeedMs / refLv2SpeedMs;
    // Magnus cut-spin peak strength: 0.90x (Lv.1) -> 1.35x (Lv.10)
    const spinMult = 0.90 + c * 0.45;
    return {
      level: lv,
      curve: c,
      baseSpeedMs,
      speedMult,
      spinMult,
    };
  }

  if (statKey === 'defense') {
    // Ground move & sprint speed bonus: +0% (Lv.1) -> +20% (Lv.10)
    const moveBonusPct = c * 20.0;
    const moveSpeedMult = 1.0 + c * 0.20;
    // Dive lunge reach bonus: +0.00m (Lv.1) -> +0.65m (Lv.10)
    const diveReachBonusM = c * 0.65;
    const diveSpeedMult = 1.0 + c * 0.16;
    // Underhand receive timing-ring tolerance bonus: +0% (Lv.1) -> +35% (Lv.10)
    const receiveWindowBonusPct = c * 35.0;
    const receiveWindowMult = 1.0 + c * 0.35;
    // Reduced shank chance on heavy spikes: 0% -> -28%
    const shankReductionMult = 1.0 - c * 0.28;
    return {
      level: lv,
      curve: c,
      moveBonusPct,
      moveSpeedMult,
      diveReachBonusM,
      diveSpeedMult,
      receiveWindowBonusPct,
      receiveWindowMult,
      shankReductionMult,
    };
  }

  // 'jump'
  // Max spike contact reach height: 1.95m (Lv.1) -> 2.55m (Lv.10)
  const maxReachHeightM = 1.95 + c * 0.60;
  const refLv2HeightM = 1.95 + BASE_CURVE_LV2 * 0.60; // ~2.129m
  // Vertical takeoff velocity scales with sqrt of height gain (h = v^2 / 2g): Lv.2 = 1.00x -> Lv.10 = ~1.165x
  const jumpVelMult = Math.sqrt((maxReachHeightM - 0.95) / (refLv2HeightM - 0.95));
  // Subtle jump stamina cost savings: 0% (Lv.1) -> -30% (Lv.10, e.g. 10 -> 7.0 stamina)
  const jumpStaminaSavePct = c * 30.0;
  const jumpStaminaMult = 1.0 - c * 0.30;
  return {
    level: lv,
    curve: c,
    maxReachHeightM,
    jumpVelMult,
    jumpStaminaSavePct,
    jumpStaminaMult,
  };
}

export class HeroStatsManager {
  constructor() {
    this.data = this._load();
    this.sandboxLevels = this._loadSandbox();
    this._listeners = [];
  }

  _loadSandbox() {
    try {
      const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
      if (!raw) {
        return { attack: 4, defense: 4, jump: 4 };
      }
      const p = JSON.parse(raw);
      const clampLv = (v) =>
        Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, Number.isFinite(v) ? Math.round(v) : 4));
      return {
        attack: clampLv(p?.attack),
        defense: clampLv(p?.defense),
        jump: clampLv(p?.jump),
      };
    } catch {
      return { attack: 4, defense: 4, jump: 4 };
    }
  }

  _saveSandbox() {
    try {
      localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(this.sandboxLevels));
    } catch {
      // ignore storage errors
    }
  }

  getSandboxLevels() {
    return { ...this.sandboxLevels };
  }

  getSandboxEffectiveStats() {
    return {
      attack: computeSingleStatValues('attack', this.sandboxLevels.attack),
      defense: computeSingleStatValues('defense', this.sandboxLevels.defense),
      jump: computeSingleStatValues('jump', this.sandboxLevels.jump),
    };
  }

  adjustSandboxStat(statKey, delta) {
    if (!STAT_KEYS.includes(statKey)) return { ok: false };
    const cur = this.sandboxLevels[statKey];
    const next = Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, cur + delta));
    if (next === cur) return { ok: false, level: cur };
    this.sandboxLevels[statKey] = next;
    this._saveSandbox();
    this._emit();
    return { ok: true, newLevel: next };
  }

  setSandboxMaxAll() {
    this.sandboxLevels.attack = MAX_STAT_LEVEL;
    this.sandboxLevels.defense = MAX_STAT_LEVEL;
    this.sandboxLevels.jump = MAX_STAT_LEVEL;
    this._saveSandbox();
    this._emit();
  }

  syncSandboxFromStory() {
    this.sandboxLevels.attack = this.data.levels.attack;
    this.sandboxLevels.defense = this.data.levels.defense;
    this.sandboxLevels.jump = this.data.levels.jump;
    this._saveSandbox();
    this._emit();
  }

  _defaultData() {
    return {
      levels: {
        attack: DEFAULT_STAT_LEVEL,
        defense: DEFAULT_STAT_LEVEL,
        jump: DEFAULT_STAT_LEVEL,
      },
      availablePoints: 0,
      totalEarnedPoints: 0,
      rewardedStages: [],
    };
  }

  _load() {
    try {
      const raw = localStorage.getItem(STATS_STORAGE_KEY);
      if (!raw) return this._defaultData();
      const p = JSON.parse(raw);
      const clampLv = (v) =>
        Math.max(MIN_STAT_LEVEL, Math.min(MAX_STAT_LEVEL, Number.isFinite(v) ? Math.round(v) : DEFAULT_STAT_LEVEL));
      const levels = {
        attack: clampLv(p?.levels?.attack),
        defense: clampLv(p?.levels?.defense),
        jump: clampLv(p?.levels?.jump),
      };
      const spent =
        Math.max(0, levels.attack - DEFAULT_STAT_LEVEL) +
        Math.max(0, levels.defense - DEFAULT_STAT_LEVEL) +
        Math.max(0, levels.jump - DEFAULT_STAT_LEVEL);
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
    const snap = this.getSnapshot();
    this._listeners.forEach((cb) => cb(snap));
  }

  getLevel(statKey) {
    return this.data.levels[statKey] ?? DEFAULT_STAT_LEVEL;
  }

  getAvailablePoints() {
    return this.data.availablePoints;
  }

  getTotalEarnedPoints() {
    return this.data.totalEarnedPoints;
  }

  getSpentPoints() {
    return (
      Math.max(0, this.data.levels.attack - DEFAULT_STAT_LEVEL) +
      Math.max(0, this.data.levels.defense - DEFAULT_STAT_LEVEL) +
      Math.max(0, this.data.levels.jump - DEFAULT_STAT_LEVEL)
    );
  }

  /**
   * Returns all derived physical gameplay multipliers for live use in PlayerController & VolleyballGame
   */
  getEffectiveStats() {
    return {
      attack: computeSingleStatValues('attack', this.data.levels.attack),
      defense: computeSingleStatValues('defense', this.data.levels.defense),
      jump: computeSingleStatValues('jump', this.data.levels.jump),
    };
  }

  /**
   * Returns next-level preview delta for hover UI (makes nonlinear diminishing returns immediately visible!)
   */
  getNextLevelPreview(statKey) {
    const curLv = this.getLevel(statKey);
    if (curLv >= MAX_STAT_LEVEL) {
      return { isMax: true, curLv, nextLv: curLv };
    }
    const nextLv = curLv + 1;
    const cur = computeSingleStatValues(statKey, curLv);
    const next = computeSingleStatValues(statKey, nextLv);
    const curveDelta = next.curve - cur.curve;

    if (statKey === 'attack') {
      const speedDelta = next.baseSpeedMs - cur.baseSpeedMs;
      const relPct = (speedDelta / cur.baseSpeedMs) * 100;
      const spinDeltaPct = (next.spinMult - cur.spinMult) * 100;
      return {
        isMax: false,
        curLv,
        nextLv,
        curveDeltaPct: curveDelta * 100,
        relPct,
        headline: `Lv.${nextLv} 預覽：初速 +${speedDelta.toFixed(2)} m/s（→ ${next.baseSpeedMs.toFixed(1)} m/s）｜ 切球旋轉 +${spinDeltaPct.toFixed(1)}%`,
      };
    }

    if (statKey === 'defense') {
      const moveDeltaPct = next.moveBonusPct - cur.moveBonusPct;
      const recvDeltaPct = next.receiveWindowBonusPct - cur.receiveWindowBonusPct;
      const diveDeltaCm = (next.diveReachBonusM - cur.diveReachBonusM) * 100;
      return {
        isMax: false,
        curLv,
        nextLv,
        curveDeltaPct: curveDelta * 100,
        relPct: moveDeltaPct,
        headline: `Lv.${nextLv} 預覽：移速 +${moveDeltaPct.toFixed(1)}% ｜ 接球容錯 +${recvDeltaPct.toFixed(1)}% ｜ 魚躍 +${diveDeltaCm.toFixed(0)}cm`,
      };
    }

    const heightDeltaCm = (next.maxReachHeightM - cur.maxReachHeightM) * 100;
    const staminaDeltaPct = next.jumpStaminaSavePct - cur.jumpStaminaSavePct;
    return {
      isMax: false,
      curLv,
      nextLv,
      curveDeltaPct: curveDelta * 100,
      relPct: (heightDeltaCm / (cur.maxReachHeightM * 100)) * 100,
      headline: `Lv.${nextLv} 預覽：最高打點 +${heightDeltaCm.toFixed(1)} cm（→ ${next.maxReachHeightM.toFixed(2)} m）｜ 起跳省力 +${staminaDeltaPct.toFixed(1)}%`,
    };
  }

  getSnapshot() {
    const eff = this.getEffectiveStats();
    const powerRating = Math.round(
      (eff.attack.curve + eff.defense.curve + eff.jump.curve) * 33.33
    );
    return {
      levels: { ...this.data.levels },
      sandboxLevels: { ...this.sandboxLevels },
      availablePoints: this.data.availablePoints,
      totalEarnedPoints: this.data.totalEarnedPoints,
      spentPoints: this.getSpentPoints(),
      rewardedStages: [...this.data.rewardedStages],
      effective: eff,
      sandboxEffective: this.getSandboxEffectiveStats(),
      powerRating,
    };
  }

  /**
   * Awards training points on first clear of a Story Stage (prevents duplicate farming on replays!)
   * Returns number of newly granted points (0 if stage already rewarded).
   */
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

  /**
   * Spends 1 available point to upgrade a stat by +1 (up to Lv.10)
   */
  upgradeStat(statKey) {
    if (!STAT_KEYS.includes(statKey)) return { ok: false, reason: 'invalid' };
    if (this.data.availablePoints <= 0) return { ok: false, reason: 'no_points' };
    if (this.data.levels[statKey] >= MAX_STAT_LEVEL) return { ok: false, reason: 'max' };

    this.data.levels[statKey] += 1;
    this.data.availablePoints -= 1;
    this._save();
    this._emit();
    return { ok: true, newLevel: this.data.levels[statKey] };
  }

  /**
   * Refunds ALL spent points above default Lv.2 back into availablePoints so players can freely try new builds!
   */
  resetPoints() {
    const spent = this.getSpentPoints();
    if (spent <= 0) return false;
    this.data.levels.attack = DEFAULT_STAT_LEVEL;
    this.data.levels.defense = DEFAULT_STAT_LEVEL;
    this.data.levels.jump = DEFAULT_STAT_LEVEL;
    this.data.availablePoints = this.data.totalEarnedPoints;
    this._save();
    this._emit();
    return true;
  }

  /**
   * Full wipe (used only when user explicitly resets Story Mode progress from scratch)
   */
  resetAllProgress() {
    this.data = this._defaultData();
    this._save();
    this._emit();
  }
}
