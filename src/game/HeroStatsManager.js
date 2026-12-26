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

export const STAT_KEYS = ['attack', 'defense', 'jump'];
export const MIN_STAT_LEVEL = 1;
export const DEFAULT_STAT_LEVEL = 2;
export const MAX_STAT_LEVEL = 10;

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
    this._listeners = [];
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
      availablePoints: this.data.availablePoints,
      totalEarnedPoints: this.data.totalEarnedPoints,
      spentPoints: this.getSpentPoints(),
      rewardedStages: [...this.data.rewardedStages],
      effective: eff,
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
