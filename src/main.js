import { VolleyballGame } from './game/VolleyballGame.js';
import { VENUE_CATEGORIES, VENUE_REGISTRY } from './game/CourtBuilder.js';
import { FLOW_STATE } from './game/GameFlowManager.js';
import { drawHeroPortrait } from './game/AnimePortraitRenderer.js';
import {
  CHAPTER_1_STAGES,
  CHAPTER_2_STAGES,
  ALL_STORY_STAGES,
  MAX_DIFFICULTY_STARS,
  getChapterById,
  getStageById,
} from './game/StoryData.js';
import { AI_STAR_TIERS, FREE_MATCH_STAR_LIST, MAX_STAT_LEVEL } from './game/HeroStatsManager.js';
import {
  ANIME_EYE_COLORS,
  ANIME_HAIR_COLORS,
  HERO_FACE_STYLES,
  HERO_HAIR_STYLES,
  HERO_JERSEY_PRESETS,
  HERO_SKIN_TONES,
  characterModels,
} from './game/CharacterModelLibrary.js';

const container = document.getElementById('game-container');
const game = new VolleyballGame(container);

// === Flow Overlays ===
const titleScreen = document.getElementById('title-screen');
const tutorialOverlay = document.getElementById('tutorial-overlay');
const freeMatchOverlay = document.getElementById('free-match-overlay');
const storyHubOverlay = document.getElementById('story-hub-overlay');
const storyChapterOverlay = document.getElementById('story-chapter-overlay');
const characterStudioOverlay = document.getElementById('character-studio-overlay');
const venueShowcaseOverlay = document.getElementById('venue-showcase-overlay');
const storySelectOverlay = document.getElementById('story-select-overlay');
const storyPrepOverlay = document.getElementById('story-prep-overlay');
const prepStageKicker = document.getElementById('prep-stage-kicker');
const prepStageTitle = document.getElementById('prep-stage-title');
const prepStageSummary = document.getElementById('prep-stage-summary');
const prepFloorNote = document.getElementById('prep-floor-note');
const prepFloorChips = document.getElementById('prep-floor-chips');
const prepAceBox = document.getElementById('prep-ace-box');
const prepNoAceBox = document.getElementById('prep-no-ace-box');
const prepAceName = document.getElementById('prep-ace-name');
const prepAceLook = document.getElementById('prep-ace-look');
const prepAceStrengths = document.getElementById('prep-ace-strengths');
const prepAceWeaknesses = document.getElementById('prep-ace-weaknesses');
const prepAceTip = document.getElementById('prep-ace-tip');
const prepHeroLvLine = document.getElementById('prep-hero-lv-line');
const prepUpgradePtsBadge = document.getElementById('prep-upgrade-pts-badge');
const btnPrepBack = document.getElementById('btn-prep-back');
const btnPrepOpenUpgrade = document.getElementById('btn-prep-open-upgrade');
const btnPrepStartStage = document.getElementById('btn-prep-start-stage');
const prepStartSub = document.getElementById('prep-start-sub');
let pendingPrepStageId = null;
const pauseOverlay = document.getElementById('pause-overlay');
const resultOverlay = document.getElementById('result-overlay');
const resultPanel = document.getElementById('result-panel');

// === Clean 2-Mode Main Menu, Free Match (3 btns) & Story Hub (2 btns + Chapters) Navigation ===
const btnOpenFreeMatch = document.getElementById('btn-open-free-match');
const btnOpenTutorial = document.getElementById('btn-open-tutorial');
const btnTutorialBack = document.getElementById('btn-tutorial-back');
const tutDrillBtns = document.querySelectorAll('.tut-drill-btn');
const btnFreeMatchBack = document.getElementById('btn-free-match-back');
const btnFmCharStudio = document.getElementById('btn-fm-char-studio');
const btnFmVenueShowcase = document.getElementById('btn-fm-venue-showcase');
const btnStoryHubBack = document.getElementById('btn-story-hub-back');
const btnStoryHubChar = document.getElementById('btn-story-hub-char');
const btnStoryHubChapters = document.getElementById('btn-story-hub-chapters');
const btnChapterBack = document.getElementById('btn-chapter-back');
const btnEnterCh1 = document.getElementById('btn-enter-ch1');
const btnEnterCh2 = document.getElementById('btn-enter-ch2');
const btnStudioBack = document.getElementById('btn-studio-back');
const btnVenueBack = document.getElementById('btn-venue-back');
const btnVenueConfirm = document.getElementById('btn-venue-confirm');
const fmVenueSummary = document.getElementById('fm-venue-summary');
const fmVenueBtnSub = document.getElementById('fm-venue-btn-sub');
const fmCharPtsBadge = document.getElementById('fm-char-pts-badge');
const storyHubPtsBadge = document.getElementById('story-hub-pts-badge');
const storyHubProgressPill = document.getElementById('story-hub-progress-pill');
const storyHubTitleChip = document.getElementById('story-hub-title-chip');
const chapterSelectTitleChip = document.getElementById('chapter-select-title-chip');
const ch1ProgressPill = document.getElementById('ch1-progress-pill');
const ch2ProgressPill = document.getElementById('ch2-progress-pill');
const storySelectKicker = document.getElementById('story-select-kicker');
const storySelectTitle = document.getElementById('story-select-title');
const storySelectSub = document.getElementById('story-select-sub');
const storyNextChapterCard = document.getElementById('story-next-chapter-card');
const storyNextChIcon = document.getElementById('story-next-ch-icon');
const storyNextChKicker = document.getElementById('story-next-ch-kicker');
const storyNextChTitle = document.getElementById('story-next-ch-title');
const storyNextChDesc = document.getElementById('story-next-ch-desc');
const storyNextChPill = document.getElementById('story-next-ch-pill');
let activeStoryChapterId = 1;
const mainMenuVenuePill = document.getElementById('main-menu-venue-pill');
const vsVenueTitle = document.getElementById('vs-venue-title');

// === Story Mode UI Controls ===
const titleUnlockedBadge = document.getElementById('title-unlocked-badge');
const btnStoryMode = document.getElementById('btn-story-mode');
const btnStoryBack = document.getElementById('btn-story-back');
const storyStagesGrid = document.getElementById('story-stages-grid');
const storyProgressPill = document.getElementById('story-progress-pill');
const storySelectTitleChip = document.getElementById('story-select-title-chip');
const btnStoryUnlockAll = document.getElementById('btn-story-unlock-all');
const btnStoryResetProgress = document.getElementById('btn-story-reset-progress');
const btnStoryNext = document.getElementById('btn-story-next');
const btnResultStoryMenu = document.getElementById('btn-result-story-menu');
const btnOpenUpgradeTitle = document.getElementById('btn-open-upgrade-title');
const titleUpgradePtsBadge = document.getElementById('title-upgrade-pts-badge');
const btnOpenUpgradeStory = document.getElementById('btn-open-upgrade-story');
const storyUpgradePtsBadge = document.getElementById('story-upgrade-pts-badge');
const resultUpgradeCallout = document.getElementById('result-upgrade-callout');
const resUpgMsg = document.getElementById('res-upg-msg');
const btnResultOpenUpgrade = document.getElementById('btn-result-open-upgrade');
const upgradeModalOverlay = document.getElementById('upgrade-modal-overlay');
const upgradePortraitCanvas = document.getElementById('upgrade-portrait-canvas');
const upgradeAvailPtsEl = document.getElementById('upgrade-avail-pts');
const upgradeStatsListEl = document.getElementById('upgrade-stats-list');
const upgradePowerRatingEl = document.getElementById('upgrade-power-rating');
const btnUpgradeReset = document.getElementById('btn-upgrade-reset');
const btnUpgradeClose = document.getElementById('btn-upgrade-close');
let lastMatchSummary = null;
let lastUpgradedStatKey = null;
let hoveredUpgradeStatKey = null;
let selectedFreeMatchDiff = 'star_1_0';
let lastPausedAtMs = 0;

// === Title & Hero Customizer Controls ===
const heroMaleBtn = document.getElementById('hero-male');
const heroFemaleBtn = document.getElementById('hero-female');
const custHairStyleEl = document.getElementById('cust-hair-style');
const custHairColorEl = document.getElementById('cust-hair-color');
const custSkinToneEl = document.getElementById('cust-skin-tone');
const custFaceStyleEl = document.getElementById('cust-face-style');
const titlePortraitPreview = document.getElementById('title-portrait-preview');
const custEyeColorEl = document.getElementById('cust-eye-color');
const custJerseyEl = document.getElementById('cust-jersey-preset');
const custHeroNum = document.getElementById('cust-hero-num');
const btnNumDown = document.getElementById('btn-num-down');
const btnNumUp = document.getElementById('btn-num-up');

const tabBtnAppearance = document.getElementById('tab-btn-appearance');
const tabBtnStats = document.getElementById('tab-btn-stats');
const leftTabPtsBadge = document.getElementById('left-tab-pts-badge');
const charTabAppearance = document.getElementById('char-tab-appearance');
const charTabStats = document.getElementById('char-tab-stats');
const leftUpgradeAvailPtsEl = document.getElementById('left-upgrade-avail-pts');
const leftStatsModeLabelEl = document.getElementById('left-stats-mode-label');
const leftStatsCurveNoteEl = document.getElementById('left-stats-curve-note');
const leftUpgradePowerEl = document.getElementById('left-upgrade-power');
const leftUpgradeStatsListEl = document.getElementById('left-upgrade-stats-list');
const leftLiveEngineReadoutEl = document.getElementById('left-live-engine-readout');
const modalLiveEngineReadoutEl = document.getElementById('modal-live-engine-readout');
const btnLeftFreeMax = document.getElementById('btn-left-free-max');
const btnLeftUpgradeReset = document.getElementById('btn-left-upgrade-reset');

const diffCardsEl = document.getElementById('diff-cards');
const unlockedStarPillEl = document.getElementById('unlocked-star-pill');
const diffTierDetailEl = document.getElementById('diff-tier-detail');
const venueCatTabs = document.querySelectorAll('.venue-cat-tab');
const venueCatNote = document.getElementById('venue-cat-note');
const venuePillsContainer = document.getElementById('venue-pills');
const envLockBadge = document.getElementById('env-lock-badge');
const envIndoorLockMsg = document.getElementById('env-indoor-lock-msg');
const envSelectorsWrap = document.getElementById('env-selectors-wrap');
const envPhysicsHint = document.getElementById('env-physics-hint');
const weatherBtns = document.querySelectorAll('#weather-btns .env-btn');
const windBtns = document.querySelectorAll('#wind-btns .env-btn');
const todBtns = document.querySelectorAll('#tod-btns .env-btn');
const optPauseTod = document.getElementById('opt-pause-tod');
const optPauseWeather = document.getElementById('opt-pause-weather');
const optPauseWind = document.getElementById('opt-pause-wind');
const optTeamMode = document.getElementById('opt-team-mode');
const btnRerollTeam = document.getElementById('btn-reroll-team');
const optUseImported = document.getElementById('opt-use-imported');
const vrmStatusPill = document.getElementById('vrm-status-pill');
const fileVrmMale = document.getElementById('file-vrm-male');
const fileVrmFemale = document.getElementById('file-vrm-female');
const vrmErrorBanner = document.getElementById('vrm-error-banner');
const vrmErrorDetails = document.getElementById('vrm-error-details');
const btnDismissVrmErr = document.getElementById('btn-dismiss-vrm-err');
const errFileVrmMale = document.getElementById('err-file-vrm-male');
const errFileVrmFemale = document.getElementById('err-file-vrm-female');
const btnPlayMatch = document.getElementById('btn-play-match');
const btnPlayPractice = document.getElementById('btn-play-practice');
const btnToggleGuide = document.getElementById('btn-toggle-guide');
const controlsDrawer = document.getElementById('controls-drawer');

// === Pause Controls ===
const optSens = document.getElementById('opt-sens');
const optSensVal = document.getElementById('opt-sens-val');
const optFov = document.getElementById('opt-fov');
const optFovVal = document.getElementById('opt-fov-val');
const optSfx = document.getElementById('opt-sfx');
const optVolSfx = document.getElementById('opt-vol-sfx');
const optVolSfxVal = document.getElementById('opt-vol-sfx-val');
const optVolAmb = document.getElementById('opt-vol-amb');
const optVolAmbVal = document.getElementById('opt-vol-amb-val');
const optVolBgm = document.getElementById('opt-vol-bgm');
const optVolBgmVal = document.getElementById('opt-vol-bgm-val');
const optPauseVenue = document.getElementById('opt-pause-venue');
const optGraphics = document.getElementById('opt-graphics');
const btnResume = document.getElementById('btn-resume');
const btnRestart = document.getElementById('btn-restart');
const btnPauseTitle = document.getElementById('btn-pause-title');

// === Match Result / MVP Controls ===
const resKicker = document.getElementById('res-kicker');
const resHeadline = document.getElementById('res-headline');
const resSubline = document.getElementById('res-subline');
const resRank = document.getElementById('res-rank');
const resScorePlayer = document.getElementById('res-score-player');
const resScoreOpp = document.getElementById('res-score-opp');
const resDeuceTag = document.getElementById('res-deuce-tag');
const statTotalPts = document.getElementById('stat-total-pts');
const statDirectPts = document.getElementById('stat-direct-pts');
const statSpikeAcc = document.getElementById('stat-spike-acc');
const statSpikeDetail = document.getElementById('stat-spike-detail');
const statPerfectHits = document.getElementById('stat-perfect-hits');
const statAces = document.getElementById('stat-aces');
const statBlocksNote = document.getElementById('stat-blocks-note');
const btnRematch = document.getElementById('btn-rematch');
const btnResultTitle = document.getElementById('btn-result-title');

function blurActive() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

// ==================== 1. BUILD LIVE HERO CUSTOMIZER CONTROLS ====================
function toHexStr(c) {
  return typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c;
}

function buildCustomizerUI() {
  // Hair styles
  HERO_HAIR_STYLES.forEach((st) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cust-chip';
    b.dataset.value = st.id;
    b.textContent = st.label;
    b.addEventListener('click', () => game.setHeroProfile({ hairStyle: st.id }));
    custHairStyleEl.appendChild(b);
  });

  // Hair colors
  ANIME_HAIR_COLORS.forEach((hexNum) => {
    const hex = toHexStr(hexNum);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cust-swatch';
    b.dataset.value = hex;
    b.style.background = hex;
    b.title = hex;
    b.addEventListener('click', () => game.setHeroProfile({ hairColor: hex }));
    custHairColorEl.appendChild(b);
  });

  // Skin tones
  HERO_SKIN_TONES.forEach((tone) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cust-swatch';
    b.dataset.value = tone.hex;
    b.style.background = tone.hex;
    b.title = tone.label;
    b.addEventListener('click', () => game.setHeroProfile({ skinHex: tone.hex }));
    custSkinToneEl.appendChild(b);
  });

  // Face expressions
  HERO_FACE_STYLES.forEach((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cust-chip';
    b.dataset.value = f.id;
    b.textContent = f.label;
    b.addEventListener('click', () => game.setHeroProfile({ faceStyle: f.id }));
    custFaceStyleEl.appendChild(b);
  });

  // Eye colors
  ANIME_EYE_COLORS.forEach((hex) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cust-swatch';
    b.dataset.value = hex;
    b.style.background = hex;
    b.addEventListener('click', () => game.setHeroProfile({ eyeColor: hex }));
    custEyeColorEl.appendChild(b);
  });

  // Jersey outfits
  Object.values(HERO_JERSEY_PRESETS).forEach((jp) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jersey-chip';
    b.dataset.value = jp.id;
    b.innerHTML = `<span class="jersey-dot" style="background:linear-gradient(135deg,${jp.main} 55%,${jp.accent} 55%)"></span>${jp.label}`;
    b.addEventListener('click', () => game.setHeroProfile({ jerseyPreset: jp.id }));
    custJerseyEl.appendChild(b);
  });
}

function syncHeroUI(profile) {
  const p = profile || game.heroProfile;
  heroMaleBtn?.classList.toggle('active', p.gender === 'male');
  heroFemaleBtn?.classList.toggle('active', p.gender === 'female');

  custHairStyleEl?.querySelectorAll('.cust-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.value === p.hairStyle);
  });
  custHairColorEl?.querySelectorAll('.cust-swatch').forEach((el) => {
    el.classList.toggle('active', el.dataset.value.toLowerCase() === toHexStr(p.hairColor).toLowerCase());
  });
  custSkinToneEl?.querySelectorAll('.cust-swatch').forEach((el) => {
    el.classList.toggle('active', el.dataset.value.toLowerCase() === p.skinHex.toLowerCase());
  });
  custFaceStyleEl?.querySelectorAll('.cust-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.value === p.faceStyle);
  });
  custEyeColorEl?.querySelectorAll('.cust-swatch').forEach((el) => {
    el.classList.toggle('active', el.dataset.value.toLowerCase() === p.eyeColor.toLowerCase());
  });
  custJerseyEl?.querySelectorAll('.jersey-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.value === p.jerseyPreset);
  });
  if (custHeroNum && document.activeElement !== custHeroNum) {
    custHeroNum.value = String(p.number);
  }
  if (titlePortraitPreview) {
    drawHeroPortrait(titlePortraitPreview, p, p.faceStyle);
  }
}

buildCustomizerUI();
syncHeroUI(game.heroProfile);
game.onHeroChange = (profile) => syncHeroUI(profile);

heroMaleBtn?.addEventListener('click', () => game.setHeroProfile({ gender: 'male' }));
heroFemaleBtn?.addEventListener('click', () => game.setHeroProfile({ gender: 'female' }));

const setHeroNum = (n) => {
  const clamped = Math.max(1, Math.min(99, parseInt(n, 10) || 10));
  custHeroNum.value = String(clamped);
  game.setHeroProfile({ number: clamped });
};
custHeroNum?.addEventListener('change', () => setHeroNum(custHeroNum.value));
btnNumDown?.addEventListener('click', () => setHeroNum((game.heroProfile.number || 10) - 1));
btnNumUp?.addEventListener('click', () => setHeroNum((game.heroProfile.number || 10) + 1));

// ==================== 2. GAME FLOW STATE MACHINE UI BINDING ====================
function buildSixStarSvgHtml(rating = 1.0, maxStars = MAX_DIFFICULTY_STARS) {
  let html = '<span class="stage-stars-svg" aria-label="難度星級">';
  for (let i = 1; i <= maxStars; i++) {
    const diff = rating - (i - 1);
    let fillType = 'empty';
    if (diff >= 0.85) fillType = 'full';
    else if (diff >= 0.35) fillType = 'half';

    if (fillType === 'full') {
      html += `<svg class="star-ico is-full" viewBox="0 0 24 24"><path d="M12 2.2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.1l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
    } else if (fillType === 'half') {
      html += `<svg class="star-ico is-half" viewBox="0 0 24 24"><path class="star-bg" d="M12 2.2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.1l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/><path class="star-fg" d="M12 2.2l-2.9 6-6.6.9 4.8 4.6-1.2 6.5L12 17.1z"/></svg>`;
    } else {
      html += `<svg class="star-ico is-empty" viewBox="0 0 24 24"><path d="M12 2.2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.1l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
    }
  }
  html += `</span><span class="stage-star-num">${rating.toFixed(1)}★ / ${maxStars.toFixed(1)}★</span>`;
  return html;
}

function renderStorySelectUI() {
  const store = game.storyProgress;
  const ch1Cleared = store.getClearedCount(1);
  const ch2Cleared = store.getClearedCount(2);
  const totalCleared = store.getTotalClearedCount();
  const hasMonkeyTitle = store.hasTitle('eternal_monkey_bro');
  const hasBLeagueTitle = store.hasTitle('b_league_legend');
  const unlockedTitleLabels = [];
  if (hasMonkeyTitle) unlockedTitleLabels.push('🏆 永遠的猴哥');
  if (hasBLeagueTitle) unlockedTitleLabels.push('👑 乙組傳奇王牌');
  const titleChipText = unlockedTitleLabels.join(' ｜ ');
  const hasAnyTitle = unlockedTitleLabels.length > 0;

  if (titleUnlockedBadge) {
    titleUnlockedBadge.classList.toggle('hidden', !hasAnyTitle);
    if (hasAnyTitle) titleUnlockedBadge.textContent = titleChipText;
  }
  if (storyHubProgressPill) {
    storyHubProgressPill.textContent = `總進度：${totalCleared} / ${ALL_STORY_STAGES.length}（一章 ${ch1Cleared}/${CHAPTER_1_STAGES.length}・二章 ${ch2Cleared}/${CHAPTER_2_STAGES.length}）`;
  }
  if (ch1ProgressPill) {
    ch1ProgressPill.textContent = `通關進度：${ch1Cleared} / ${CHAPTER_1_STAGES.length}`;
  }
  if (ch2ProgressPill) {
    ch2ProgressPill.textContent = `通關進度：${ch2Cleared} / ${CHAPTER_2_STAGES.length}`;
  }
  [storySelectTitleChip, storyHubTitleChip, chapterSelectTitleChip].forEach((el) => {
    if (!el) return;
    el.classList.toggle('hidden', !hasAnyTitle);
    if (hasAnyTitle) el.textContent = titleChipText;
  });

  // Render active Chapter header & stages (Chapter 1: 1.1~1.11 OR Chapter 2: 2.1~2.10)
  const chapter = getChapterById(activeStoryChapterId);
  const chapterStages = chapter?.stages || CHAPTER_1_STAGES;
  const chapterActs = chapter?.acts || [];
  const activeCleared = store.getClearedCount(chapter.id);

  if (storySelectKicker) {
    storySelectKicker.textContent = `STORY MODE • ${chapter.code} • 6.0★ SCALE`;
  }
  if (storySelectTitle) {
    storySelectTitle.textContent = `【${chapter.title}】`;
  }
  if (storySelectSub) {
    storySelectSub.textContent = chapter.subtitle;
  }
  if (storyProgressPill) {
    storyProgressPill.textContent = `通關進度：${activeCleared} / ${chapterStages.length}`;
  }

  // Bottom next-chapter banner (Ch.1 -> clickable jump to Ch.2; Ch.2 -> locked Ch.3 preview)
  if (storyNextChapterCard && storyNextChPill) {
    if (chapter.id === 1) {
      storyNextChapterCard.classList.add('is-unlocked-link');
      if (storyNextChIcon) storyNextChIcon.textContent = '🔥';
      if (storyNextChKicker) storyNextChKicker.textContent = 'CHAPTER 02 • 2.5★ ～ 4.5★ UNLOCKED!';
      if (storyNextChTitle) storyNextChTitle.textContent = '第二章：熱血乙組！青春的起跳線（已開放）';
      if (storyNextChDesc) {
        storyNextChDesc.textContent =
          '高中乙組校隊 2.1 ～ 2.10 全 10 小節已開放！夢想、戀愛、家庭風暴與全國乙組冠軍戰等你挑戰！';
      }
      storyNextChPill.textContent = '▶ 前往第二章';
      storyNextChPill.disabled = false;
    } else {
      storyNextChapterCard.classList.remove('is-unlocked-link');
      if (storyNextChIcon) storyNextChIcon.textContent = '🔒';
      if (storyNextChKicker) storyNextChKicker.textContent = 'CHAPTER 03 • 4.5★ ～ 6.0★ COMING SOON';
      if (storyNextChTitle) storyNextChTitle.textContent = '第三章：甲組頂點與職業殿堂（敬請期待）';
      if (storyNextChDesc) {
        storyNextChDesc.textContent =
          '預留 4.5★ ～ 6.0★ 甲組聯賽與職業殿堂高強度篇章開發中 — 通關第二章解鎖「乙組傳奇王牌」稱號！';
      }
      storyNextChPill.textContent = '敬請期待';
      storyNextChPill.disabled = true;
    }
  }

  renderFreeMatchStarSelector();
  if (!storyStagesGrid) return;

  const stageById = new Map(chapterStages.map((s) => [s.id, s]));
  storyStagesGrid.innerHTML = '';

  chapterActs.forEach((act) => {
    const actSection = document.createElement('div');
    actSection.className = 'story-act-section';

    const actHeader = document.createElement('div');
    actHeader.className = 'story-act-header';
    actHeader.innerHTML = `
      <span class="story-act-title">${act.title}</span>
      <span class="story-act-range">${act.rangeLabel}</span>
    `;
    actSection.appendChild(actHeader);

    const cardsRow = document.createElement('div');
    cardsRow.className = `story-stages-grid cols-${act.stageIds.length}`;

    act.stageIds.forEach((sid) => {
      const stage = stageById.get(sid);
      if (!stage) return;
      const unlocked = store.isStageUnlocked(stage.id);
      const cleared = store.isStageCleared(stage.id);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `story-stage-card${unlocked ? '' : ' is-locked'}${cleared ? ' is-cleared' : ''}${stage.isChapterFinale ? ' is-finale' : ''}`;
      card.disabled = !unlocked;
      card.dataset.stageId = stage.id;

      const tagsHtml = (stage.ruleTags || [])
        .map((t) => `<span class="stage-rule-tag">${t}</span>`)
        .join('');
      const aceBadgeHtml = stage.featuredAce
        ? `<div class="stage-ace-badge">⭐ 注目王牌：${stage.featuredAce.emoji} ${stage.featuredAce.title}</div>`
        : '';

      card.innerHTML = `
        <div class="stage-card-top">
          <span class="stage-code-badge">STAGE ${stage.code}</span>
          <span class="stage-status-pill ${cleared ? 'cleared' : unlocked ? 'open' : 'locked'}">
            ${cleared ? '✔ 已通關' : unlocked ? '▶ 可挑戰' : '🔒 尚未解鎖'}
          </span>
        </div>
        <h3 class="stage-card-title">${stage.title}</h3>
        <div class="stage-diff-row">
          ${buildSixStarSvgHtml(stage.difficultyStars)}
        </div>
        <div class="stage-diff-tag-line">${stage.difficultyLabel}</div>
        ${aceBadgeHtml}
        <p class="stage-card-summary">${stage.summary}</p>
        <div class="stage-rule-tags">${tagsHtml}</div>
      `;

      if (unlocked) {
        card.addEventListener('click', () => {
          blurActive();
          openStoryPrepModal(stage);
        });
      }
      cardsRow.appendChild(card);
    });

    actSection.appendChild(cardsRow);
    storyStagesGrid.appendChild(actSection);
  });
}

function syncPrepHeroSummary() {
  const lv = game.heroStats.getSnapshot('story').levels;
  const avail = game.heroStats.getAvailablePoints('story');
  if (prepHeroLvLine) {
    prepHeroLvLine.textContent = `🔥 攻 Lv.${lv.attack} ｜ 🛡️ 防 Lv.${lv.defense} ｜ 🚀 跳 Lv.${lv.jump} ｜ ⚡ 體 Lv.${lv.stamina}`;
  }
  if (prepUpgradePtsBadge) {
    prepUpgradePtsBadge.textContent = `+${avail}`;
    prepUpgradePtsBadge.classList.toggle('hidden', avail <= 0);
  }
}

function openStoryPrepModal(stage) {
  if (!stage || !storyPrepOverlay) {
    if (stage) game.startStoryStage(stage.id);
    return;
  }
  pendingPrepStageId = stage.id;
  if (prepStageKicker) {
    prepStageKicker.textContent = `STAGE ${stage.code} • ${stage.difficultyStars.toFixed(1)}★ / 6.0★（${stage.difficultyLabel}）`;
  }
  if (prepStageTitle) prepStageTitle.textContent = stage.title;
  if (prepStageSummary) prepStageSummary.textContent = stage.summary;
  if (prepFloorNote) prepFloorNote.textContent = stage.floorNote || '';

  if (prepFloorChips) {
    const f = stage.aiStatFloors || { attack: 1, defense: 1, jump: 1, stamina: 1 };
    prepFloorChips.innerHTML = `
      <div class="prep-floor-chip">🔥 扣球 <span>Lv.${f.attack}+</span></div>
      <div class="prep-floor-chip">🛡️ 接防 <span>Lv.${f.defense}+</span></div>
      <div class="prep-floor-chip">🚀 跳躍 <span>Lv.${f.jump}+</span></div>
      <div class="prep-floor-chip">⚡ 體力 <span>Lv.${f.stamina}+</span></div>
    `;
  }

  const ace = stage.featuredAce;
  if (ace) {
    prepAceBox?.classList.remove('hidden');
    prepNoAceBox?.classList.add('hidden');
    if (prepAceName) prepAceName.textContent = `${ace.emoji} ${ace.title}`;
    if (prepAceLook) prepAceLook.textContent = `外觀特徵：${ace.appearanceDesc}`;
    if (prepAceStrengths) {
      prepAceStrengths.innerHTML = (ace.strengths || [])
        .map((s) => `<div class="prep-trait-pill">${s}</div>`)
        .join('');
    }
    if (prepAceWeaknesses) {
      prepAceWeaknesses.innerHTML = (ace.weaknesses || [])
        .map((w) => `<div class="prep-trait-pill">${w}</div>`)
        .join('');
    }
    if (prepAceTip) prepAceTip.textContent = `💡 賽前配點建議：${ace.prepTip}`;
  } else {
    prepAceBox?.classList.add('hidden');
    prepNoAceBox?.classList.remove('hidden');
  }

  if (prepStartSub) {
    prepStartSub.textContent = `STAGE ${stage.code}・${(stage.ruleTags || []).join('｜')}`;
  }
  syncPrepHeroSummary();
  storyPrepOverlay.classList.remove('hidden');
}

function closeStoryPrepModal() {
  pendingPrepStageId = null;
  storyPrepOverlay?.classList.add('hidden');
}

btnPrepBack?.addEventListener('click', () => {
  blurActive();
  closeStoryPrepModal();
});
storyPrepOverlay?.addEventListener('click', (e) => {
  if (e.target === storyPrepOverlay) closeStoryPrepModal();
});
btnPrepOpenUpgrade?.addEventListener('click', () => {
  blurActive();
  openUpgradeModal();
});
btnPrepStartStage?.addEventListener('click', () => {
  blurActive();
  const sid = pendingPrepStageId;
  closeStoryPrepModal();
  if (sid) game.startStoryStage(sid);
});

renderStorySelectUI();
game.onStoryProgressChange = () => {
  renderStorySelectUI();
  renderFreeMatchStarSelector();
};

function applyFlowUI(state, payload = {}) {
  titleScreen?.classList.toggle('hidden', state !== FLOW_STATE.TITLE);
  tutorialOverlay?.classList.toggle('hidden', state !== FLOW_STATE.TUTORIAL);
  freeMatchOverlay?.classList.toggle('hidden', state !== FLOW_STATE.FREE_MATCH);
  storyHubOverlay?.classList.toggle('hidden', state !== FLOW_STATE.STORY_HUB);
  storyChapterOverlay?.classList.toggle('hidden', state !== FLOW_STATE.STORY_CHAPTERS);
  characterStudioOverlay?.classList.toggle('hidden', state !== FLOW_STATE.CHARACTER_STUDIO);
  venueShowcaseOverlay?.classList.toggle('hidden', state !== FLOW_STATE.VENUE_SHOWCASE);
  storySelectOverlay?.classList.toggle('hidden', state !== FLOW_STATE.STORY_SELECT);
  pauseOverlay?.classList.toggle('hidden', state !== FLOW_STATE.PAUSED);

  if (state === FLOW_STATE.PAUSED) {
    lastPausedAtMs = performance.now();
    if (btnPauseTitle) {
      if (game.mode === 'story' && game.storyStage) {
        const chNum = game.storyStage.chapterId || 1;
        btnPauseTitle.textContent = `← 返回第${chNum === 2 ? '二' : '一'}章選關`;
      } else if (game.mode === 'practice') {
        btnPauseTitle.textContent = '← 返回新手教學';
      } else {
        btnPauseTitle.textContent = '← 返回自由對戰';
      }
    }
  }

  // Sync context-aware back button label inside 360° Character Studio & 360° Venue Showcase
  const backLabel =
    game.menuReturnState === FLOW_STATE.FREE_MATCH
      ? '← 返回自由對戰'
      : game.menuReturnState === FLOW_STATE.STORY_HUB
      ? '← 返回劇情模式'
      : '← 返回主選單';
  if (btnStudioBack) btnStudioBack.textContent = backLabel;
  if (btnVenueBack) btnVenueBack.textContent = backLabel;

  if (
    state === FLOW_STATE.TITLE ||
    state === FLOW_STATE.FREE_MATCH ||
    state === FLOW_STATE.STORY_HUB ||
    state === FLOW_STATE.STORY_CHAPTERS ||
    state === FLOW_STATE.CHARACTER_STUDIO ||
    state === FLOW_STATE.VENUE_SHOWCASE ||
    state === FLOW_STATE.STORY_SELECT
  ) {
    renderStorySelectUI();
    renderFreeMatchStarSelector();
    renderHeroUpgradeUI();
    syncVenueSelection(selectedVenueId);
  }

  if (state === FLOW_STATE.MATCH_RESULT) {
    lastMatchSummary = payload;
    renderMatchResult(payload);
    resultOverlay.classList.remove('hidden');
    requestAnimationFrame(() => resultPanel.classList.add('open'));
  } else {
    resultPanel.classList.remove('open');
    resultOverlay.classList.add('hidden');
  }
}

function renderMatchResult(summary) {
  const isStory = Boolean(summary.isStory);
  const won = isStory ? Boolean(summary.storyCleared) : Boolean(summary.playerWon);
  resultPanel.classList.toggle('is-defeat', !won);

  if (isStory) {
    resKicker.textContent = `STORY MODE • STAGE ${summary.stageCode} ${summary.stageTitle}`;
    if (summary.unlockedTitle) {
      if (summary.playerWon) {
        resHeadline.textContent = 'CHAMPION!!';
        resSubline.textContent = `全國乙組總冠軍（${summary.playerScore} : ${summary.oppScore}）！解鎖稱號【${summary.unlockedTitle}】`;
      } else {
        resHeadline.textContent = 'MISSION CLEAR!!';
        resSubline.textContent = `比賽雖遺憾落敗（${summary.playerScore} : ${summary.oppScore}），但任務【完成比賽】達成！解鎖稱號【${summary.unlockedTitle}】`;
      }
    } else if (summary.skillUnlocked) {
      resHeadline.textContent = 'SKILL MASTERED!!';
      resSubline.textContent = `特訓完成！永久獲得【${summary.skillUnlocked}】— 下一小節已解鎖！`;
    } else if (summary.scriptedProgression) {
      resHeadline.textContent = 'STORY NEXT ▶';
      resSubline.textContent = `雖敗猶榮（${summary.playerScore} : ${summary.oppScore}）— 劇情已推進，下一小節解鎖！`;
    } else if (won) {
      resHeadline.textContent = 'STAGE CLEAR!!';
      resSubline.textContent = `成功通關 ${summary.stageCode}（${summary.playerScore} : ${summary.oppScore}）— 下一小節已解鎖！`;
    } else if (summary.goalMissed) {
      resHeadline.textContent = 'GOAL MISSED...';
      resSubline.textContent = `球隊雖獲勝，但個人直接得分僅 ${summary.personalPoints}/${summary.personalScoreGoal} 分，請再挑戰一次！`;
    } else {
      resHeadline.textContent = 'TRY AGAIN...';
      resSubline.textContent = `比分 ${summary.playerScore} : ${summary.oppScore} — 調整節奏再來挑戰本小節！`;
    }
  } else {
    resKicker.textContent = `MATCH RESULT • ${summary.difficultyLabel || '校隊'}級 15分制`;
    resHeadline.textContent = won ? 'VICTORY!!' : 'DEFEAT...';
    resSubline.textContent = won
      ? `橘黑隊以 ${summary.playerScore} : ${summary.oppScore} 漂亮拿下勝利！`
      : `惜敗給藍白隊（${summary.playerScore} : ${summary.oppScore}）— 下一場討回來！`;
  }

  // Toggle Story-specific Result Buttons
  if (btnStoryNext) {
    const hasNext = isStory && won && Boolean(summary.nextStageId);
    btnStoryNext.classList.toggle('hidden', !hasNext);
    if (hasNext) {
      btnStoryNext.textContent = `▶ 進入下一小節 ${summary.nextStageId.replace('-', '.')}`;
    }
  }
  if (btnResultStoryMenu) {
    btnResultStoryMenu.classList.toggle('hidden', !isStory);
  }
  if (btnRematch) {
    btnRematch.textContent = isStory ? '↻ 重新挑戰本小節（RETRY STAGE）' : '🔥 再來一局（REMATCH）';
  }

  // Post-Stage TRAINING UPGRADE Notification Banner
  if (resultUpgradeCallout && resUpgMsg) {
    const earned = summary.earnedStatPoints || 0;
    const avail = game.heroStats.getAvailablePoints();
    const showUpgradeCallout = earned > 0 || (isStory && won && avail > 0);
    resultUpgradeCallout.classList.toggle('hidden', !showUpgradeCallout);
    if (earned > 0) {
      resUpgMsg.textContent = `破關獎勵獲得 +${earned} 點能力點數！（目前剩餘 ${avail} 點可強化）`;
    } else if (avail > 0) {
      resUpgMsg.textContent = `尚有 ${avail} 點能力點數尚未分配，立即強化主角四維！`;
    }
  }

  resRank.textContent = summary.rank || 'A';

  resScorePlayer.textContent = String(summary.playerScore ?? 0);
  resScoreOpp.textContent = String(summary.oppScore ?? 0);
  resDeuceTag.classList.toggle('hidden', !summary.wentToDeuce);

  statTotalPts.textContent = String(summary.totalPoints ?? 0);
  statDirectPts.textContent = `主角直接建功 ${summary.playerDirectPoints ?? 0} 分`;
  statSpikeAcc.textContent = `${summary.spikeAccuracy ?? 0}%`;
  statSpikeDetail.textContent = `${summary.spikesScored ?? 0} 得分 / ${summary.spikesAttempted ?? 0} 次進攻`;
  statPerfectHits.textContent = String(summary.perfectHits ?? 0);
  statAces.textContent = String(summary.serviceAces ?? 0);
  statBlocksNote.textContent = `雙手攔網封殺 ${summary.monsterBlocks ?? 0} 次`;
}

game.flow.onStateChange((nextState, _prev, payload) => {
  applyFlowUI(nextState, payload);
});

// ==================== 3. FREE MATCH STORY-GATED DIFFICULTY (1.0★ ~ 6.0★), LEFT TABS & VENUES ====================

function setActiveCharTab(tabName) {
  const isStats = tabName === 'stats';
  tabBtnAppearance?.classList.toggle('active', !isStats);
  tabBtnStats?.classList.toggle('active', isStats);
  tabBtnAppearance?.setAttribute('aria-selected', String(!isStats));
  tabBtnStats?.setAttribute('aria-selected', String(isStats));
  charTabAppearance?.classList.toggle('hidden', isStats);
  charTabStats?.classList.toggle('hidden', !isStats);
  if (isStats) {
    renderHeroUpgradeUI();
  }
}

tabBtnAppearance?.addEventListener('click', () => setActiveCharTab('appearance'));
tabBtnStats?.addEventListener('click', () => setActiveCharTab('stats'));

function renderFreeMatchStarSelector() {
  const maxUnlockedStar =
    typeof game.getHighestClearedStar === 'function'
      ? game.getHighestClearedStar()
      : typeof game.storyProgress?.getHighestClearedStar === 'function'
      ? game.storyProgress.getHighestClearedStar()
      : 1.0;
  if (unlockedStarPillEl) {
    unlockedStarPillEl.textContent = `已解鎖 ≤ ${maxUnlockedStar.toFixed(1)}★`;
  }

  // Clamp currently selected Free Match difficulty if it exceeds Story unlocked star!
  const currentTier = AI_STAR_TIERS[selectedFreeMatchDiff] || AI_STAR_TIERS.star_1_0;
  if (currentTier.stars > maxUnlockedStar + 1e-6) {
    const highestAllowed =
      [...FREE_MATCH_STAR_LIST].reverse().find((t) => t.stars <= maxUnlockedStar + 1e-6) ||
      AI_STAR_TIERS.star_1_0;
    selectedFreeMatchDiff = highestAllowed.id;
    game.setDifficulty(selectedFreeMatchDiff);
  }

  const activeTier = AI_STAR_TIERS[selectedFreeMatchDiff] || AI_STAR_TIERS.star_1_0;
  if (diffTierDetailEl) {
    diffTierDetailEl.classList.remove('is-lock-warn');
    diffTierDetailEl.textContent = `${activeTier.label}：${activeTier.desc}`;
  }

  if (!diffCardsEl) return;
  diffCardsEl.innerHTML = '';

  FREE_MATCH_STAR_LIST.forEach((tier) => {
    const locked = tier.stars > maxUnlockedStar + 1e-6;
    const isActive = !locked && tier.id === selectedFreeMatchDiff;
    const shortTitle = tier.label.replace(/^[0-9.]+★\s*/, '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.diff = tier.id;
    btn.className = [
      'diff-btn',
      isActive ? 'active' : '',
      locked ? 'is-locked' : '',
      tier.stars >= 3.5 && tier.stars < 5.0 ? 'is-boss-tier' : '',
      tier.stars >= 5.0 ? 'is-legend-tier' : '',
    ]
      .filter(Boolean)
      .join(' ');
    btn.title = locked
      ? `🔒 尚未解鎖！需先在劇情模式通關對應星級（≥ ${tier.stars.toFixed(1)}★）解鎖`
      : `${tier.label}｜${tier.desc}`;
    btn.innerHTML = `
      <b>${locked ? '🔒 ' : ''}${tier.shortLabel}</b>
      <small>${locked ? '劇情解鎖' : shortTitle}</small>
    `;

    btn.addEventListener('click', () => {
      if (locked) {
        btn.classList.remove('lock-shake');
        void btn.offsetWidth;
        btn.classList.add('lock-shake');
        if (diffTierDetailEl) {
          diffTierDetailEl.classList.add('is-lock-warn');
          diffTierDetailEl.textContent = `🔒 尚未解鎖 ${tier.shortLabel}！需先在劇情模式通關對應星級解鎖`;
        }
        return;
      }
      selectedFreeMatchDiff = tier.id;
      game.setDifficulty(tier.id);
      renderFreeMatchStarSelector();
    });

    diffCardsEl.appendChild(btn);
  });
}

game.setDifficulty(selectedFreeMatchDiff);
renderFreeMatchStarSelector();

let activeVenueCat = 'indoor';
let selectedVenueId = 'anime_gym';
let selectedWeather = 'partly_sunny';
let selectedWind = 'none';
let selectedTod = 'auto';

function renderVenuePillsForCategory(catId) {
  activeVenueCat = catId;
  const cat = VENUE_CATEGORIES.find((c) => c.id === catId) || VENUE_CATEGORIES[0];
  venueCatTabs.forEach((t) => t.classList.toggle('active', t.dataset.cat === cat.id));
  if (venueCatNote) {
    venueCatNote.textContent = `${cat.emoji} ${cat.label}：${cat.desc}`;
  }
  if (!venuePillsContainer) return;
  venuePillsContainer.innerHTML = '';
  cat.venueIds.forEach((vid) => {
    const meta = VENUE_REGISTRY[vid];
    if (!meta) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `venue-pill${vid === selectedVenueId ? ' active' : ''}`;
    btn.dataset.venue = vid;
    btn.innerHTML = `
      <span class="venue-emoji">${meta.emoji}</span>
      <span class="venue-text"><b>${meta.name}</b><small>${meta.subtitle}</small></span>
    `;
    btn.addEventListener('click', () => {
      syncVenueSelection(vid);
      game.setVenue(vid);
    });
    venuePillsContainer.appendChild(btn);
  });
}

function syncEnvironmentControlsUI() {
  const meta = VENUE_REGISTRY[selectedVenueId] || VENUE_REGISTRY.anime_gym;
  const isIndoor = meta.category === 'indoor';
  const isSemi = meta.category === 'semi_indoor';

  const hasWindowSun = Boolean(meta.hasClerestoryWindows);
  const hasLampGlare = Boolean(meta.hasDirectLampGlare);
  if (envLockBadge) {
    envLockBadge.textContent = isIndoor
      ? meta.id === 'anime_gym'
        ? '🏆 無窗零眩光館'
        : meta.id === 'campus_gym_sunset_dim'
        ? '🌇 黃昏老舊微暗暖燈'
        : meta.id === 'campus_gym_night_glare'
        ? '🌙 夜晚強光吃燈光'
        : meta.id === 'campus_practice_gym'
        ? '🏫 白天斜陽＋頂燈眩光'
        : '🏠 室內固定照明'
      : isSemi
      ? '⛱️ 遮雨乾地・可調風速'
      : '🌤️ 開放天氣 & 風速';
  }
  envIndoorLockMsg?.classList.toggle('hidden', !isIndoor);
  if (envIndoorLockMsg && isIndoor) {
    if (meta.id === 'anime_gym') {
      envIndoorLockMsg.textContent = '🏆 全國大賽體育館：全室內無窗・自然均衡照明（完全無眩光干擾，不隨機變動）';
    } else if (meta.id === 'campus_practice_gym') {
      envIndoorLockMsg.textContent = '🏫 白天學校體育館（固定設定）：高窗斜陽＋水銀頂燈，抬頭看球對準頂燈（<25°星芒／<12°致盲光暈＋瞳孔恢復）';
    } else if (meta.id === 'campus_gym_night_glare') {
      envIndoorLockMsg.textContent = '🌙 夜晚強光學校體育館（固定設定）：星空暗窗＋高瓦數強光，抬頭直視頂燈或高球過燈時觸發最強「吃燈光」致盲眩光！';
    } else if (meta.id === 'campus_gym_sunset_dim') {
      envIndoorLockMsg.textContent = '🌇 黃昏微暗暖燈學校體育館（固定設定）：傍晚餘暉＋老舊偏黃鎢絲燈，放學後懷舊練球氛圍（無刺眼頂燈眩光）';
    } else {
      envIndoorLockMsg.textContent = '🔒 室內場不受天氣與風速影響，保持該場館固定光影氛圍';
    }
  }
  envSelectorsWrap?.classList.toggle('hidden', isIndoor);

  todBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.tod === selectedTod);
    b.disabled = isIndoor;
  });
  weatherBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.weather === selectedWeather);
    b.disabled = isIndoor;
  });
  windBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.wind === selectedWind);
    b.disabled = isIndoor;
  });

  if (optPauseTod) {
    optPauseTod.value = selectedTod;
    optPauseTod.disabled = isIndoor;
  }
  if (optPauseWeather) {
    optPauseWeather.value = selectedWeather;
    optPauseWeather.disabled = isIndoor;
  }
  if (optPauseWind) {
    optPauseWind.value = selectedWind;
    optPauseWind.disabled = isIndoor;
  }

  if (envPhysicsHint && !isIndoor) {
    if (isSemi) {
      envPhysicsHint.textContent =
        '⛱️ 風雨球場：天氣僅呈現背景視覺（場地保持乾燥），風速真實吹偏球路！';
    } else if (selectedWeather === 'rain' || selectedWeather === 'snow') {
      envPhysicsHint.textContent =
        meta.id === 'wild_meadow'
          ? '💧 濕滑軟草地：反彈加快＋打水漂滑行＋急停微滑步（草地彈跳 -15%）'
          : '💧 室外濕滑場地：落地反彈加快（打水漂感）、彈跳略降＋急停微滑步！';
    } else if (meta.id === 'wild_meadow') {
      envPhysicsHint.textContent = '🌿 荒郊草坪：草地較軟（彈跳高度比木地板低 15%），無觀眾僅有飛鳥';
    } else if (meta.id === 'alpine_clouds') {
      envPhysicsHint.textContent = '⛰️ 高山雲海：高海拔開闊氣流與雲霧，無觀眾僅有飛鳥';
    } else {
      envPhysicsHint.textContent = '🌤️ 室外場：慢速高吊／飄球受風吹偏最明顯，場邊絲帶提示風向！';
    }
  }
}

function syncVenueSelection(venueId) {
  const meta = VENUE_REGISTRY[venueId] || VENUE_REGISTRY.anime_gym;
  selectedVenueId = meta.id;
  renderVenuePillsForCategory(meta.category);
  if (optPauseVenue) optPauseVenue.value = meta.id;
  if (fmVenueSummary) fmVenueSummary.textContent = `目前場地：${meta.emoji} ${meta.name}・${meta.subtitle}`;
  if (fmVenueBtnSub) fmVenueBtnSub.textContent = `目前：${meta.emoji} ${meta.name}（點擊 360° 預覽切換）`;
  if (mainMenuVenuePill) mainMenuVenuePill.textContent = `目前選定場地：${meta.emoji} ${meta.name}`;
  if (vsVenueTitle) vsVenueTitle.textContent = `${meta.emoji} ${meta.name}`;
  syncEnvironmentControlsUI();
}

venueCatTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const catId = tab.dataset.cat;
    if (!catId) return;
    renderVenuePillsForCategory(catId);
    // Auto-select first venue in this category if currently selected venue is in another category
    const cat = VENUE_CATEGORIES.find((c) => c.id === catId);
    if (cat && !cat.venueIds.includes(selectedVenueId) && cat.venueIds[0]) {
      syncVenueSelection(cat.venueIds[0]);
      game.setVenue(cat.venueIds[0]);
    }
  });
});

todBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedTod = btn.dataset.tod || 'auto';
    game.setTimeOfDay(selectedTod);
    syncEnvironmentControlsUI();
  });
});

weatherBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedWeather = btn.dataset.weather || 'partly_sunny';
    game.setWeather(selectedWeather);
    syncEnvironmentControlsUI();
  });
});

windBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedWind = btn.dataset.wind || 'none';
    game.setWindLevel(selectedWind);
    syncEnvironmentControlsUI();
  });
});

optPauseVenue?.addEventListener('change', () => {
  syncVenueSelection(optPauseVenue.value);
  game.setVenue(optPauseVenue.value);
});

optPauseTod?.addEventListener('change', () => {
  selectedTod = optPauseTod.value;
  game.setTimeOfDay(selectedTod);
  syncEnvironmentControlsUI();
});

optPauseWeather?.addEventListener('change', () => {
  selectedWeather = optPauseWeather.value;
  game.setWeather(selectedWeather);
  syncEnvironmentControlsUI();
});

optPauseWind?.addEventListener('change', () => {
  selectedWind = optPauseWind.value;
  game.setWindLevel(selectedWind);
  syncEnvironmentControlsUI();
});

// Initialize grouped 9-venue selector & locked indoor weather state on load
syncVenueSelection('anime_gym');

optTeamMode?.addEventListener('change', () => {
  game.setTeamMode(optTeamMode.value);
});

btnRerollTeam?.addEventListener('click', () => {
  game.setTeamMode(optTeamMode ? optTeamMode.value : 'mixed');
});

// Official @pixiv/three-vrm Status & Loud Red Error Reporting (ZERO silent puppet fallbacks!)
function syncImportedModelStatus(status) {
  const st = status || characterModels.getStatus();
  if (optUseImported) optUseImported.checked = true;
  if (vrmStatusPill) {
    const loadedList = [];
    if (st.hasMale) loadedList.push('男 VRM');
    if (st.hasFemale) loadedList.push('女 VRM');
    if (loadedList.length === 2) {
      vrmStatusPill.textContent = `✅ 已載入 ${loadedList.join(' + ')}`;
      vrmStatusPill.classList.add('loaded');
    } else if (loadedList.length === 1) {
      vrmStatusPill.textContent = `⚠️ 僅載入 ${loadedList[0]}`;
      vrmStatusPill.classList.remove('loaded');
    } else {
      vrmStatusPill.textContent = '❌ 尚未載入 .vrm';
      vrmStatusPill.classList.remove('loaded');
    }
  }

  // Show loud red on-screen error panel whenever any VRM fails to load!
  if (vrmErrorBanner && vrmErrorDetails && st.loaded) {
    const errs = [];
    if (!st.hasMale) {
      errs.push(`[男主角模型] ${st.sourceNames?.male || './models/male.vrm'}\n  原因: ${st.errors?.male || '找不到檔案'}`);
    }
    if (!st.hasFemale) {
      errs.push(`[女主角模型] ${st.sourceNames?.female || './models/female.vrm'}\n  原因: ${st.errors?.female || '找不到檔案'}`);
    }
    if (errs.length > 0) {
      vrmErrorDetails.textContent =
        errs.join('\n\n') +
        '\n\n💡 解法：在 VRoid Studio 開啟 .vroid 專案 → 點右上角「匯出 → 匯出為 VRM」，存成 male.vrm 與 female.vrm 放入 public/models/，或直接點下方紅色按鈕選取 .vrm 檔！';
      vrmErrorBanner.classList.remove('hidden');
    } else {
      vrmErrorBanner.classList.add('hidden');
    }
  }
}

characterModels.onReady((st) => syncImportedModelStatus(st));
characterModels.onChange((st) => syncImportedModelStatus(st));
syncImportedModelStatus();

btnDismissVrmErr?.addEventListener('click', () => {
  vrmErrorBanner?.classList.add('hidden');
});

optUseImported?.addEventListener('change', () => {
  characterModels.setUseImportedModels(optUseImported.checked);
});

async function handleVrmFilePick(gender, inputEl) {
  const f = inputEl?.files?.[0];
  if (!f) return;
  if (vrmStatusPill) vrmStatusPill.textContent = `載入${gender === 'female' ? '女' : '男'} VRM 中...`;
  await characterModels.loadLocalModelFile(gender, f);
  inputEl.value = '';
}

fileVrmMale?.addEventListener('change', () => handleVrmFilePick('male', fileVrmMale));
fileVrmFemale?.addEventListener('change', () => handleVrmFilePick('female', fileVrmFemale));
errFileVrmMale?.addEventListener('change', () => handleVrmFilePick('male', errFileVrmMale));
errFileVrmFemale?.addEventListener('change', () => handleVrmFilePick('female', errFileVrmFemale));

btnToggleGuide?.addEventListener('click', () => {
  controlsDrawer?.classList.toggle('hidden');
});

btnStoryMode?.addEventListener('click', () => {
  blurActive();
  game.openStoryHub();
});

btnOpenFreeMatch?.addEventListener('click', () => {
  blurActive();
  game.openFreeMatch();
});

btnOpenTutorial?.addEventListener('click', () => {
  blurActive();
  game.openTutorial();
});

btnTutorialBack?.addEventListener('click', () => {
  blurActive();
  game.returnToTitle();
});

tutDrillBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    blurActive();
    game.startPractice(btn.dataset.tutDrill || 'spike');
  });
});

btnFreeMatchBack?.addEventListener('click', () => {
  blurActive();
  game.returnToTitle();
});

btnFmCharStudio?.addEventListener('click', () => {
  blurActive();
  game.openCharacterStudio(FLOW_STATE.FREE_MATCH);
});

btnFmVenueShowcase?.addEventListener('click', () => {
  blurActive();
  game.openVenueShowcase(FLOW_STATE.FREE_MATCH);
});

btnStoryHubBack?.addEventListener('click', () => {
  blurActive();
  game.returnToTitle();
});

btnStoryHubChar?.addEventListener('click', () => {
  blurActive();
  game.openCharacterStudio(FLOW_STATE.STORY_HUB);
});

btnStoryHubChapters?.addEventListener('click', () => {
  blurActive();
  game.openStoryChapters();
});

btnChapterBack?.addEventListener('click', () => {
  blurActive();
  game.openStoryHub();
});

btnEnterCh1?.addEventListener('click', () => {
  blurActive();
  activeStoryChapterId = 1;
  game.openStorySelect();
});

btnEnterCh2?.addEventListener('click', () => {
  blurActive();
  activeStoryChapterId = 2;
  game.openStorySelect();
});

storyNextChPill?.addEventListener('click', () => {
  if (activeStoryChapterId === 1) {
    blurActive();
    activeStoryChapterId = 2;
    renderStorySelectUI();
  }
});

btnStudioBack?.addEventListener('click', () => {
  blurActive();
  game.returnFromSubScreen();
});

btnVenueBack?.addEventListener('click', () => {
  blurActive();
  game.returnFromSubScreen();
});

btnVenueConfirm?.addEventListener('click', () => {
  blurActive();
  game.confirmVenueFromShowcase();
});

btnStoryBack?.addEventListener('click', () => {
  blurActive();
  game.openStoryChapters();
});

btnStoryUnlockAll?.addEventListener('click', () => {
  const chapter = getChapterById(activeStoryChapterId);
  const targetStages = chapter?.stages || ALL_STORY_STAGES;
  game.storyProgress.unlockChapterStages(chapter.id);
  const awarded = game.heroStats.awardStagesBatch(targetStages.map((s) => s.id));
  renderStorySelectUI();
  renderFreeMatchStarSelector();
  renderHeroUpgradeUI();
  game.storyUI.showEventBanner(
    {
      kicker: 'QA TEST HELPER',
      title: `🔓 已解鎖${chapter.title}全部小節`,
      subtitle:
        awarded > 0
          ? `同時補發本章全部獎勵能力點數 +${awarded} 點（目前可用 ${game.heroStats.getAvailablePoints('story')} 點）！`
          : '本章全部小節與獎勵點數皆已解鎖！',
      stats:
        chapter.id === 2
          ? ['階段一 2.1~2.2', '階段二 2.3~2.5', '階段三 2.6~2.8', '階段四 2.9~2.10']
          : ['階段一 1.1~1.3', '階段二 1.4~1.6', '階段三 1.7~1.8', '階段四 1.9~1.11'],
    },
    2200
  );
});

btnStoryResetProgress?.addEventListener('click', () => {
  game.storyProgress.resetProgress();
  game.heroStats.resetAllProgress();
  renderStorySelectUI();
  renderFreeMatchStarSelector();
  renderHeroUpgradeUI();
});

// ==================== 3.5. PROTAGONIST 4-ATTRIBUTE LV.15 ALLOCATION UI (LEFT TAB + MODAL) ====================
const UPGRADE_STAT_META = [
  {
    key: 'attack',
    icon: '🔥',
    title: '攻擊',
    en: 'ATTACK',
    desc: '提升扣球／發球初速（18.0→26.0 m/s）與切球馬格努斯旋轉幅度',
  },
  {
    key: 'defense',
    icon: '🛡️',
    title: '防守',
    en: 'DEFENSE',
    desc: '降低接球噴飛／過網失誤率（低防 Lv.1~4 易失誤）、擴大接球光圈並提升移速',
  },
  {
    key: 'jump',
    icon: '🚀',
    title: '跳躍',
    en: 'JUMP',
    desc: '提升起跳垂直初速與最高打點高度（1.95m→2.75m）',
  },
  {
    key: 'stamina',
    icon: '⚡',
    title: '體力',
    en: 'STAMINA',
    desc: '大幅提高最大體力上限（80→200）並降低跑跳／魚躍體力消耗（最高 -40%）',
  },
];

function formatCurrentStatReadout(key, eff, compact = false) {
  if (key === 'attack') {
    const s = eff.attack;
    return compact
      ? `球速 <b>${s.baseSpeedKmh.toFixed(0)} km/h</b>（${s.baseSpeedMs.toFixed(1)}m/s）｜ 旋轉 <b>${(s.spinMult * 100).toFixed(0)}%</b>`
      : `基礎球速 <b>${s.baseSpeedKmh.toFixed(1)} km/h</b>（${s.baseSpeedMs.toFixed(1)} m/s）｜ 切球旋轉極限 <b>${(s.spinMult * 100).toFixed(0)}%</b>`;
  }
  if (key === 'defense') {
    const s = eff.defense;
    const winSign = s.receiveWindowBonusPct >= 0 ? '+' : '';
    return compact
      ? `跑速 <b>${s.walkSpeedMs.toFixed(1)}</b>/衝 <b>${s.sprintSpeedMs.toFixed(1)}</b> ｜ 容錯 <b>${winSign}${s.receiveWindowBonusPct.toFixed(0)}%</b>`
      : `跑速 <b>${s.walkSpeedMs.toFixed(1)} m/s</b>（衝刺 <b>${s.sprintSpeedMs.toFixed(1)}</b>）｜ 光圈容錯 <b>${winSign}${s.receiveWindowBonusPct.toFixed(0)}%</b> ｜ 接扣減耗 <b>-${s.receiveStaminaSavePct.toFixed(0)}%</b>`;
  }
  if (key === 'jump') {
    const s = eff.jump;
    return compact
      ? `摸高 <b>${s.maxReachHeightM.toFixed(2)} m</b>（離地 +${(s.verticalLeapM * 100).toFixed(0)}cm）`
      : `最高摸高 <b>${s.maxReachHeightM.toFixed(2)} m</b>（垂直起跳 <b>+${(s.verticalLeapM * 100).toFixed(0)} cm</b>・初速 <b>${s.jumpVelBase.toFixed(2)} m/s</b>）`;
  }
  const s = eff.stamina;
  return compact
    ? `上限 <b>${s.maxStamina}</b> ｜ 省力 <b>-${s.costReductionPct.toFixed(0)}%</b>`
    : `最大體力 <b>${s.maxStamina}</b> ｜ 跑跳／魚躍消耗 <b>-${s.costReductionPct.toFixed(1)}%</b>`;
}

function syncUpgradeBadges() {
  const storyAvail = game.heroStats.getAvailablePoints('story');
  const studioProfile = game.getStudioStatProfile();
  const studioAvail = game.heroStats.getAvailablePoints(studioProfile);
  [titleUpgradePtsBadge, storyUpgradePtsBadge, storyHubPtsBadge, prepUpgradePtsBadge].forEach((badge) => {
    if (!badge) return;
    badge.textContent = `+${storyAvail}`;
    badge.classList.toggle('hidden', storyAvail <= 0);
  });
  syncPrepHeroSummary();
  if (fmCharPtsBadge) {
    fmCharPtsBadge.textContent = '滿點';
    fmCharPtsBadge.classList.remove('hidden');
  }
  if (leftTabPtsBadge) {
    leftTabPtsBadge.textContent = studioProfile === 'free' ? '滿點' : `+${studioAvail}`;
    leftTabPtsBadge.classList.toggle('hidden', studioProfile !== 'free' && studioAvail <= 0);
  }
}

function renderStatRowsInto(containerEl, snap, compact = false, profile = 'story') {
  if (!containerEl) return;
  containerEl.innerHTML = '';

  const minLv = snap.minEditableLevel ?? 2;

  UPGRADE_STAT_META.forEach((meta) => {
    const lv = snap.levels[meta.key];
    const isMax = lv >= MAX_STAT_LEVEL;
    const isMin = lv <= minLv;
    const canUpgrade = (profile === 'free' || snap.availablePoints > 0) && !isMax;
    const canDowngrade = !isMin;
    const preview = game.heroStats.getNextLevelPreview(meta.key, profile);
    const isHovering = hoveredUpgradeStatKey === meta.key && !isMax;

    const row = document.createElement('div');
    row.className = `upgrade-stat-row${isHovering ? ' is-hovering' : ''}`;
    row.dataset.statKey = meta.key;

    let blocksHtml = '';
    for (let i = 1; i <= MAX_STAT_LEVEL; i++) {
      const lit = i <= lv;
      const isPreviewBlock = isHovering && i === lv + 1;
      const isJustUpgraded = lastUpgradedStatKey === meta.key && i === lv;
      const cls = [
        'energy-block',
        lit ? 'is-lit' : '',
        isPreviewBlock ? 'is-preview' : '',
        isJustUpgraded ? 'just-upgraded' : '',
      ]
        .filter(Boolean)
        .join(' ');
      blocksHtml += `<div class="${cls}" title="Lv.${i}"></div>`;
    }

    const metricsHtml = `<span>${formatCurrentStatReadout(meta.key, snap.effective, compact)}</span><span class="upg-marginal-tag">${isMax ? 'MAX' : `+${preview.curveDeltaPct.toFixed(1)}%`}</span>`;

    row.innerHTML = `
      <div class="upg-row-top">
        <div class="upg-row-title">
          <span>${meta.icon} ${meta.title}</span>
          <span class="upg-row-sub">${meta.en}</span>
        </div>
        <span class="upg-lv-badge${isMax ? ' is-max' : ''}">${isMax ? `Lv.${MAX_STAT_LEVEL} MAX` : `Lv.${lv} / ${MAX_STAT_LEVEL}`}</span>
      </div>
      <div class="upg-bar-and-btn">
        <button type="button" class="upgrade-minus-btn" data-stat-dec="${meta.key}" title="${canDowngrade ? '減少 1 格並退回 1 點' : `已達最低 Lv.${minLv}`}" ${canDowngrade ? '' : 'disabled'}>−</button>
        <div class="energy-blocks-track">${blocksHtml}</div>
        <div class="upg-action-btns">
          ${compact ? `<button type="button" class="upgrade-demo-btn" data-demo-stat="${meta.key}" title="預覽${meta.title}帥氣動作演示">▶</button>` : ''}
          <span class="upgrade-plus-wrap" title="${isMax ? `已達上限 Lv.${MAX_STAT_LEVEL}` : canUpgrade ? '消耗 1 點強化並播放演示動作' : '可用點數不足（通關劇情關卡獲得）'}">
            <button type="button" class="upgrade-plus-btn" data-stat="${meta.key}" ${canUpgrade ? '' : 'disabled'}>＋</button>
          </span>
        </div>
      </div>
      <div class="upg-row-metrics">${metricsHtml}</div>
    `;

    const minusBtn = row.querySelector('.upgrade-minus-btn');
    const plusWrap = row.querySelector('.upgrade-plus-wrap');
    const plusBtn = row.querySelector('.upgrade-plus-btn');
    const demoBtn = row.querySelector('.upgrade-demo-btn');
    const metricsEl = row.querySelector('.upg-row-metrics');
    const blocks = row.querySelectorAll('.energy-block');

    if (minusBtn && canDowngrade) {
      minusBtn.addEventListener('click', () => {
        const res = game.downgradeHeroStat(meta.key, profile);
        if (res.ok) {
          lastUpgradedStatKey = null;
          renderHeroUpgradeUI();
        }
      });
    }

    if (demoBtn) {
      demoBtn.addEventListener('click', () => {
        game.triggerStudioStatDemo(meta.key);
      });
    }

    if (plusWrap && !isMax) {
      const setPreviewVisual = (active) => {
        row.classList.toggle('is-hovering', active);
        const nextBlock = blocks[lv];
        if (nextBlock) nextBlock.classList.toggle('is-preview', active);
        if (metricsEl) {
          metricsEl.classList.toggle('is-preview-mode', active);
          metricsEl.innerHTML = active
            ? `<span>✨ ${preview.headline}</span><span class="upg-marginal-tag is-diminishing">邊際 +${preview.curveDeltaPct.toFixed(1)}%</span>`
            : metricsHtml;
        }
      };

      plusWrap.addEventListener('mouseenter', () => {
        hoveredUpgradeStatKey = meta.key;
        setPreviewVisual(true);
      });
      plusWrap.addEventListener('mouseleave', () => {
        if (hoveredUpgradeStatKey === meta.key) hoveredUpgradeStatKey = null;
        setPreviewVisual(false);
      });
    }

    if (plusBtn && !isMax) {
      plusBtn.addEventListener('click', () => {
        const res = game.upgradeHeroStat(meta.key, profile);
        if (res.ok) {
          lastUpgradedStatKey = meta.key;
          hoveredUpgradeStatKey = res.newLevel >= MAX_STAT_LEVEL ? null : meta.key;
          renderHeroUpgradeUI();
        }
      });
    }

    if (hoveredUpgradeStatKey === meta.key && !isMax) {
      row.classList.add('is-hovering');
      if (blocks[lv]) blocks[lv].classList.add('is-preview');
      if (metricsEl) {
        metricsEl.classList.add('is-preview-mode');
        metricsEl.innerHTML = `<span>✨ ${preview.headline}</span><span class="upg-marginal-tag is-diminishing">邊際 +${preview.curveDeltaPct.toFixed(1)}%</span>`;
      }
    }

    containerEl.appendChild(row);
  });
}

function renderHeroUpgradeUI() {
  syncUpgradeBadges();
  const storySnap = game.heroStats.getSnapshot('story');
  const studioProfile = game.getStudioStatProfile();
  const studioSnap = game.heroStats.getSnapshot(studioProfile);

  if (upgradePortraitCanvas) {
    drawHeroPortrait(upgradePortraitCanvas, game.heroProfile, game.heroProfile.faceStyle || 'confident');
  }
  if (upgradeAvailPtsEl) {
    upgradeAvailPtsEl.textContent = String(storySnap.availablePoints);
  }
  if (upgradePowerRatingEl) {
    upgradePowerRatingEl.textContent = `綜合戰力：${storySnap.powerRating}`;
  }
  if (btnUpgradeReset) {
    btnUpgradeReset.disabled = storySnap.spentPoints <= 0;
  }

  // Left Character Studio Panel adapts automatically to Story Mode vs Free Match (Full Points)!
  if (leftStatsModeLabelEl) {
    leftStatsModeLabelEl.textContent =
      studioProfile === 'free' ? '自由對戰點數（可全滿）' : '劇情剩餘可用點數';
  }
  if (leftStatsCurveNoteEl) {
    leftStatsCurveNoteEl.innerHTML =
      studioProfile === 'free'
        ? '🔥 <b>自由對戰滿點模式</b>：四維皆可自由 <b>− / ＋</b> 調至 Lv.15！點 <b>＋</b> 或 <b>▶</b> 立即觀賞演示動作。'
        : '⚡ <b>劇情養成模式</b>（<code>((Lv-1)/14)^0.55</code>）：可隨時 <b>− / ＋</b> 調整已獲得點數，通關小節持續變強！';
  }
  if (leftUpgradeAvailPtsEl) {
    leftUpgradeAvailPtsEl.textContent = String(studioSnap.availablePoints);
  }
  if (leftUpgradePowerEl) {
    leftUpgradePowerEl.textContent = `綜合戰力：${studioSnap.powerRating}`;
  }
  if (btnLeftFreeMax) {
    btnLeftFreeMax.classList.toggle('hidden', studioProfile !== 'free');
  }
  if (btnLeftUpgradeReset) {
    btnLeftUpgradeReset.disabled = studioSnap.spentPoints <= 0;
  }

  renderStatRowsInto(leftUpgradeStatsListEl, studioSnap, true, studioProfile);
  renderStatRowsInto(upgradeStatsListEl, storySnap, false, 'story');

  // Update Live Engine Physics Verification Readout directly from live PlayerController + HeroStats!
  const formatLiveReadout = (r) =>
    `⚙️ 引擎即時數值｜跑速: <b>${r.walkSpeedMs.toFixed(1)} m/s</b> (衝刺 <b>${r.sprintSpeedMs.toFixed(1)}</b>) ｜ 摸高: <b>${r.reachHeightM.toFixed(2)} m</b> ｜ 球速: <b>${(r.spikeSpeedMs * 3.6).toFixed(0)} km/h</b> (${r.spikeSpeedMs.toFixed(1)} m/s) ｜ 體力上限: <b>${r.maxStamina}</b> (-${r.staminaSavePct.toFixed(0)}%耗)`;
  if (leftLiveEngineReadoutEl) {
    leftLiveEngineReadoutEl.innerHTML = formatLiveReadout(game.getLiveEnginePhysicsReadout(studioProfile));
  }
  if (modalLiveEngineReadoutEl) {
    modalLiveEngineReadoutEl.innerHTML = formatLiveReadout(game.getLiveEnginePhysicsReadout('story'));
  }
}

function openUpgradeModal() {
  hoveredUpgradeStatKey = null;
  lastUpgradedStatKey = null;
  renderHeroUpgradeUI();
  upgradeModalOverlay?.classList.remove('hidden');
}

function closeUpgradeModal() {
  hoveredUpgradeStatKey = null;
  lastUpgradedStatKey = null;
  upgradeModalOverlay?.classList.add('hidden');
}

btnOpenUpgradeTitle?.addEventListener('click', () => {
  blurActive();
  setActiveCharTab('stats');
});
btnOpenUpgradeStory?.addEventListener('click', () => {
  blurActive();
  openUpgradeModal();
});
btnResultOpenUpgrade?.addEventListener('click', () => {
  blurActive();
  openUpgradeModal();
});
btnUpgradeClose?.addEventListener('click', () => {
  blurActive();
  closeUpgradeModal();
});
btnUpgradeReset?.addEventListener('click', () => {
  blurActive();
  if (game.resetHeroStatPoints('story')) {
    lastUpgradedStatKey = null;
    hoveredUpgradeStatKey = null;
    renderHeroUpgradeUI();
  }
});
btnLeftUpgradeReset?.addEventListener('click', () => {
  blurActive();
  if (game.resetHeroStatPoints(game.getStudioStatProfile())) {
    lastUpgradedStatKey = null;
    hoveredUpgradeStatKey = null;
    renderHeroUpgradeUI();
  }
});
btnLeftFreeMax?.addEventListener('click', () => {
  blurActive();
  if (game.maxAllFreeHeroStats()) {
    lastUpgradedStatKey = null;
    hoveredUpgradeStatKey = null;
    renderHeroUpgradeUI();
  }
});
upgradeModalOverlay?.addEventListener('click', (e) => {
  if (e.target === upgradeModalOverlay) closeUpgradeModal();
});

game.heroStats.onChange(() => {
  renderHeroUpgradeUI();
});
renderHeroUpgradeUI();

btnPlayMatch?.addEventListener('click', () => {
  blurActive();
  game.startMatch();
});

btnPlayPractice?.addEventListener('click', () => {
  blurActive();
  game.startPractice('spike');
});

// ==================== 4. PAUSE & RESULT BUTTONS ====================
btnResume?.addEventListener('click', () => {
  blurActive();
  game.resume();
});

btnRestart?.addEventListener('click', () => {
  blurActive();
  if (game.mode === 'practice') {
    game.startPractice(game.practiceDrill);
  } else if (game.mode === 'story' && game.storyStage) {
    game.startStoryStage(game.storyStage.id);
  } else {
    game.startMatch();
  }
});

function exitCurrentMatchToPreviousScreen() {
  if (game.mode === 'story' && game.storyStage) {
    activeStoryChapterId = game.storyStage.chapterId || 1;
    game.openStorySelect();
  } else if (game.mode === 'practice') {
    game.openTutorial();
  } else {
    game.openFreeMatch();
  }
}

btnPauseTitle?.addEventListener('click', () => {
  blurActive();
  exitCurrentMatchToPreviousScreen();
});

// Unified step-back ESC navigation: always returns to the immediate previous screen
// (and from Story Mode Pause / Result straight back to that chapter's Stage Select!).
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || e.defaultPrevented) return;
  if (game.storyUI?.isActive) return;
  if (game.storyUI?.epilogueOverlay && !game.storyUI.epilogueOverlay.classList.contains('hidden')) return;

  // 1. Close topmost floating modal first (Stat Upgrade -> Pre-Match Scouting)
  if (upgradeModalOverlay && !upgradeModalOverlay.classList.contains('hidden')) {
    e.preventDefault();
    closeUpgradeModal();
    return;
  }
  if (storyPrepOverlay && !storyPrepOverlay.classList.contains('hidden')) {
    e.preventDefault();
    closeStoryPrepModal();
    return;
  }

  const st = game.flow.state;

  // 2. From PAUSED: guard ~260ms so the ESC that unlocked Pointer Lock doesn't double-fire!
  if (st === FLOW_STATE.PAUSED) {
    if (performance.now() - lastPausedAtMs < 260) return;
    e.preventDefault();
    blurActive();
    exitCurrentMatchToPreviousScreen();
    return;
  }

  // 3. From MATCH_RESULT: return to that chapter's Stage Select (Story) or previous mode hub
  if (st === FLOW_STATE.MATCH_RESULT) {
    e.preventDefault();
    blurActive();
    if (lastMatchSummary?.isStory) {
      if (lastMatchSummary.stageId) {
        const stObj = getStageById(lastMatchSummary.stageId);
        if (stObj?.chapterId) activeStoryChapterId = stObj.chapterId;
      }
      game.openStorySelect();
    } else if (game.mode === 'practice') {
      game.openTutorial();
    } else {
      game.openFreeMatch();
    }
    return;
  }

  // 4. Menu hierarchy step-back (never jumps straight to Title unless already 1 level below Title)
  if (st === FLOW_STATE.STORY_SELECT) {
    e.preventDefault();
    blurActive();
    game.openStoryChapters();
  } else if (st === FLOW_STATE.STORY_CHAPTERS) {
    e.preventDefault();
    blurActive();
    game.openStoryHub();
  } else if (st === FLOW_STATE.CHARACTER_STUDIO || st === FLOW_STATE.VENUE_SHOWCASE) {
    e.preventDefault();
    blurActive();
    game.returnFromSubScreen();
  } else if (st === FLOW_STATE.STORY_HUB || st === FLOW_STATE.FREE_MATCH || st === FLOW_STATE.TUTORIAL) {
    e.preventDefault();
    blurActive();
    game.returnToTitle();
  }
});

btnStoryNext?.addEventListener('click', () => {
  blurActive();
  if (lastMatchSummary?.nextStageId) {
    const nextStage = getStageById(lastMatchSummary.nextStageId);
    if (nextStage) {
      activeStoryChapterId = nextStage.chapterId || 1;
      game.openStorySelect();
      openStoryPrepModal(nextStage);
    } else {
      game.startStoryStage(lastMatchSummary.nextStageId);
    }
  }
});

btnResultStoryMenu?.addEventListener('click', () => {
  blurActive();
  if (lastMatchSummary?.stageId) {
    const st = getStageById(lastMatchSummary.stageId);
    if (st?.chapterId) activeStoryChapterId = st.chapterId;
  }
  game.openStorySelect();
});

btnRematch?.addEventListener('click', () => {
  blurActive();
  if (lastMatchSummary?.isStory && lastMatchSummary.stageId) {
    game.startStoryStage(lastMatchSummary.stageId);
  } else {
    game.startMatch();
  }
});

btnResultTitle?.addEventListener('click', () => {
  blurActive();
  game.returnToTitle();
});

// Drill selector buttons (Practice mode)
document.querySelectorAll('.drill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    game.setPracticeDrill(btn.dataset.drill);
  });
});

// ==================== 5. PAUSE SETTINGS SLIDERS ====================
optSens?.addEventListener('input', () => {
  const v = parseFloat(optSens.value);
  optSensVal.textContent = v.toFixed(1);
  game.setSensitivity(v);
});

optFov?.addEventListener('input', () => {
  const fov = parseInt(optFov.value, 10);
  optFovVal.textContent = `${fov}°`;
  game.setFov(fov);
});

const GRAPHICS_TIER_LABEL = { high: '高', medium: '中', low: '低' };
function syncGraphicsUI(gfx) {
  if (!optGraphics) return;
  optGraphics.value = gfx.mode;
  optGraphics.options[0].textContent =
    gfx.mode === 'auto' ? `自動（目前：${GRAPHICS_TIER_LABEL[gfx.tier]}）` : '自動（卡頓時降低）';
}
game.onGraphicsChange = syncGraphicsUI;
syncGraphicsUI(game.graphics);
optGraphics?.addEventListener('change', () => {
  game.setGraphicsMode(optGraphics.value);
});

optSfx?.addEventListener('change', () => {
  game.setSfxEnabled(optSfx.checked);
});

optVolSfx?.addEventListener('input', () => {
  const pct = parseInt(optVolSfx.value, 10);
  optVolSfxVal.textContent = `${pct}%`;
  game.setAudioVolume('sfx', pct / 100);
});

optVolAmb?.addEventListener('input', () => {
  const pct = parseInt(optVolAmb.value, 10);
  optVolAmbVal.textContent = `${pct}%`;
  game.setAudioVolume('ambience', pct / 100);
});

optVolBgm?.addEventListener('input', () => {
  const pct = parseInt(optVolBgm.value, 10);
  optVolBgmVal.textContent = `${pct}%`;
  game.setAudioVolume('bgm', pct / 100);
});
