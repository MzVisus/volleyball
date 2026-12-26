export const COURT = {
  WIDTH: 9.0,
  HALF_WIDTH: 4.5,
  LENGTH: 18.0,
  HALF_LENGTH: 9.0,
  ATTACK_LINE: 3.0,
  NET_HEIGHT: 2.50,
  NET_BOTTOM: 1.50,
  NET_THICKNESS: 0.08,
  PLAYABLE_X: 8.4,
  PLAYABLE_Z_MIN: 0.38,
  PLAYABLE_Z_MAX: 14.6, // Extra deep service run-up room behind the 9m baseline!
  CEILING_Y: 14.5,
};

export const PHYSICS = {
  GRAVITY: -6.5,
  BALL_RADIUS: 0.125,
  AIR_DRAG: 0.011,
  // Decoupled 2-axis Spin Physics:
  // - Side-Spin (X-axis lateral cut): higher sweeping banana curve arc!
  // - Topspin (Y-axis forward roll): higher speed bonus + steeper LATE-PHASE downward drop!
  MAGNUS_COEFF: 0.029,
  SIDESPIN_CURVE_MULT: 1.42,
  TOPSPIN_DROP_MULT: 1.38,
  SPIN_DECAY: 0.997,
  FLOOR_RESTITUTION: 0.74,
  NET_RESTITUTION: 0.34,
  SUBSTEPS: 3,
  FLOAT_FLUTTER_ACCEL: 3.85,
};

export const PLAYER = {
  EYE_STAND: 1.72,
  EYE_CROUCH: 1.22,
  EYE_DIVE: 0.56,
  // Auto-accelerating movement (NO Shift needed!): starts nimble, ramps up smoothly to 8.2 m/s cap!
  RUN_START_SPEED: 4.0,
  SPRINT_SPEED: 8.2,         // Max run speed cap
  RUN_ACCEL_RATE: 5.2,       // m/s^2 ramp-up rate while running continuously
  CROUCH_SPEED: 3.6,
  HOLD_RECEIVE_SPEED_MULT: 0.52,
  JUMP_VEL_BASE: 5.35,
  JUMP_VEL_APPROACH_BONUS: 0.62, // Balanced realistic approach jump height boost
  JUMP_GRAVITY: -10.4,
  APEX_GRAVITY_MULT: 0.76,
  BLOCK_JUMP_VEL: 6.05,
  BLOCK_GRAVITY: -8.6,
  BLOCK_APEX_MULT: 0.66,
  DIVE_SPEED: 9.8,
  DIVE_DURATION: 0.46,
  DIVE_RECOVERY_TIME: 0.95,
  DIVE_COOLDOWN: 1.5,
  // === Stamina & Fatigue Weights (Max 100) ===
  DIVE_STAMINA_COST: 18,          // Dive save: -18 per dive
  JUMP_STAMINA_COST: 10,          // Jump (spike / block): -10 per jump
  SPRINT_STAMINA_RATE: 8,         // Hold Shift sprint: -8 / sec
  WALK_STAMINA_RATE: 2,           // Normal WASD positioning: -2 / sec
  TOUCH_STAMINA_COST: 2,          // Bump / Receive / Set: -2 per touch
  STAMINA_IDLE_REGEN: 6,          // Standing still recovery: +6 / sec
  STAMINA_POINT_RECOVERY: 25,     // Instant recovery on whistle / point scored: +25
  FATIGUE_THRESHOLD: 40,          // Below 40%: jump/speed/accuracy degrade linearly
  WARN_STAMINA_THRESHOLD: 35,     // Below 35%: stamina bar turns yellow
  EXHAUSTED_THRESHOLD: 15,        // Below 15%: flashing red bar + panting sweat mood
  WALK_CRUISE_SPEED: 6.65,        // Normal WASD cruise cap (hold Shift to sprint up to SPRINT_SPEED!)
  BODY_SHANK_STAMINA_COST: 18,
  SHOULDER_OFFSET_FROM_EYE: -0.04, // Slightly higher underhand limit (~1.76m standing) for smooth bumping
  FOOT_HIT_HEIGHT: 0.34,          // Below 0.34m right at feet counts as hitting body!
  BODY_HIT_RADIUS: 0.80,
  MAX_STAMINA: 100,
  // Realistic, fair reach radii (no more hitting balls 3m away!)
  RECEIVE_BASE_REACH: 1.28,
  RECEIVE_CROUCH_BONUS: 0.30,
  RECEIVE_LATERAL_REACH: 0.42,
  OVERHAND_REACH: 1.42,
  DIVE_REACH: 2.45,
  SPIKE_REACH: 1.68,
  SERVE_REACH: 1.75,
  BLOCK_REACH: 1.45,
};

export const TIMING = {
  RING_ACTIVATION_TIME: 1.38,
  PERFECT_TOLERANCE: 0.14,
  GOOD_TOLERANCE: 0.30,
  CROUCH_WINDOW_BONUS: 0.065,
};

export const TACTICS = {
  HIGH: 'high',         // 1: 邊線高球
  FLAT: 'flat',         // 2: 邊線平球
  QUICK: 'quick',       // 3: 中路快攻
  BACK_ROW: 'back_row', // 4: 後排扣球 (Pipe)
};

// Shank (接噴) Base Probability Matrix by Receive Technique & Incoming Shot Type/Speed
export const SHANK_RATES = {
  dive: {
    // Lowest shank risk overall, trades stamina + recovery time!
    low: 0.01,
    mid: 0.025,
    high: 0.055,
    float: 0.03,
  },
  underhand_center: {
    // Sweet-spot on horizontal bat -> even lower shank & higher on-target rate vs spikes/normal!
    low: 0.01,
    mid: 0.035,
    high: 0.08,
    float: 0.42,
  },
  underhand_side: {
    // Second lowest vs spikes/normal, second highest vs Float balls!
    low: 0.08,
    mid: 0.17,
    high: 0.27,
    float: 0.28,
  },
  overhand: {
    // Best vs Float balls! Highest shank vs heavy Spikes!
    low: 0.04,
    mid: 0.32,
    high: 0.64,
    float: 0.03,
  },
};

export const DIFFICULTY = {
  // === 1.0★ ~ 3.5★ Star Tiers Aligned to Nonlinear 3D Stat Curve (Lv.1 ~ Lv.8) ===
  star_1_0: {
    aiMoveSpeed: 4.95,
    aiServePower: 13.8,
    aiSpikePower: 12.6,
    aiBlockChance: 0.08,
    aiBlockReactDelay: 0.45,
    allowDoubleBlock: false,
    aiErrorMargin: 0.44,
    aiFloatChance: 0.16,
    aiDiveChance: 0.16,
    aiWristCutChance: 0.04,
    aiJumpServeChance: 0.05,
  },
  star_1_5: {
    aiMoveSpeed: 5.25,
    aiServePower: 14.8,
    aiSpikePower: 13.4,
    aiBlockChance: 0.28,
    aiBlockReactDelay: 0.38,
    allowDoubleBlock: false,
    aiErrorMargin: 0.36,
    aiFloatChance: 0.22,
    aiDiveChance: 0.28,
    aiWristCutChance: 0.10,
    aiJumpServeChance: 0.18,
  },
  star_2_0: {
    aiMoveSpeed: 5.45,
    aiServePower: 16.0,
    aiSpikePower: 14.4,
    aiBlockChance: 0.46,
    aiBlockReactDelay: 0.32,
    allowDoubleBlock: false,
    aiErrorMargin: 0.28,
    aiFloatChance: 0.28,
    aiDiveChance: 0.42,
    aiWristCutChance: 0.18,
    aiJumpServeChance: 0.35,
  },
  star_2_5: {
    aiMoveSpeed: 5.65,
    aiServePower: 17.2,
    aiSpikePower: 15.4,
    aiBlockChance: 0.62,
    aiBlockReactDelay: 0.24,
    allowDoubleBlock: false,
    aiErrorMargin: 0.20,
    aiFloatChance: 0.34,
    aiDiveChance: 0.56,
    aiWristCutChance: 0.30,
    aiJumpServeChance: 0.56,
  },
  star_3_0: {
    aiMoveSpeed: 5.85,
    aiServePower: 18.2,
    aiSpikePower: 16.2,
    aiBlockChance: 0.74,
    aiBlockReactDelay: 0.22,
    allowDoubleBlock: false,
    aiErrorMargin: 0.15,
    aiFloatChance: 0.36,
    aiDiveChance: 0.68,
    aiWristCutChance: 0.44,
    aiJumpServeChance: 0.72,
  },
  star_3_5: {
    aiMoveSpeed: 5.55,
    aiServePower: 17.5,
    aiSpikePower: 15.6,
    aiBlockChance: 0.74,
    aiBlockReactDelay: 0.18,
    allowDoubleBlock: true,
    aiErrorMargin: 0.12,
    aiFloatChance: 0.36,
    aiDiveChance: 0.66,
    aiWristCutChance: 0.46,
    aiJumpServeChance: 0.72,
  },
  star_4_0: {
    aiMoveSpeed: 5.75,
    aiServePower: 18.4,
    aiSpikePower: 16.4,
    aiBlockChance: 0.80,
    aiBlockReactDelay: 0.15,
    allowDoubleBlock: true,
    aiErrorMargin: 0.09,
    aiFloatChance: 0.38,
    aiDiveChance: 0.74,
    aiWristCutChance: 0.54,
    aiJumpServeChance: 0.80,
  },
  star_5_0: {
    aiMoveSpeed: 5.95,
    aiServePower: 19.6,
    aiSpikePower: 17.4,
    aiBlockChance: 0.88,
    aiBlockReactDelay: 0.11,
    allowDoubleBlock: true,
    aiErrorMargin: 0.06,
    aiFloatChance: 0.40,
    aiDiveChance: 0.84,
    aiWristCutChance: 0.66,
    aiJumpServeChance: 0.88,
  },
  star_6_0: {
    aiMoveSpeed: 6.15,
    aiServePower: 20.6,
    aiSpikePower: 18.2,
    aiBlockChance: 0.94,
    aiBlockReactDelay: 0.075,
    allowDoubleBlock: true,
    aiErrorMargin: 0.03,
    aiFloatChance: 0.42,
    aiDiveChance: 0.92,
    aiWristCutChance: 0.78,
    aiJumpServeChance: 0.94,
  },
  // Legacy aliases mapped cleanly onto star tiers
  casual: {
    aiMoveSpeed: 5.25,
    aiServePower: 14.8,
    aiSpikePower: 13.4,
    aiBlockChance: 0.28,
    aiBlockReactDelay: 0.38,
    allowDoubleBlock: false,
    aiErrorMargin: 0.36,
    aiFloatChance: 0.22,
    aiDiveChance: 0.28,
    aiWristCutChance: 0.10,
    aiJumpServeChance: 0.18,
  },
  normal: {
    aiMoveSpeed: 5.65,
    aiServePower: 17.2,
    aiSpikePower: 15.4,
    aiBlockChance: 0.62,
    aiBlockReactDelay: 0.24,
    allowDoubleBlock: false,
    aiErrorMargin: 0.20,
    aiFloatChance: 0.34,
    aiDiveChance: 0.56,
    aiWristCutChance: 0.30,
    aiJumpServeChance: 0.56,
  },
  pro: {
    aiMoveSpeed: 6.1,
    aiServePower: 19.2,
    aiSpikePower: 17.0,
    aiBlockChance: 0.86,
    aiBlockReactDelay: 0.16,
    allowDoubleBlock: true,
    aiErrorMargin: 0.10,
    aiFloatChance: 0.38,
    aiDiveChance: 0.78,
    aiWristCutChance: 0.56,
    aiJumpServeChance: 0.86,
  },
};
