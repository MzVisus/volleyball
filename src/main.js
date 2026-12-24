import { VolleyballGame } from './game/VolleyballGame.js';
import { FLOW_STATE } from './game/GameFlowManager.js';
import { drawHeroPortrait } from './game/AnimePortraitRenderer.js';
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
const pauseOverlay = document.getElementById('pause-overlay');
const resultOverlay = document.getElementById('result-overlay');
const resultPanel = document.getElementById('result-panel');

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

const diffBtns = document.querySelectorAll('.diff-btn');
const venuePills = document.querySelectorAll('.venue-pill');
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
function applyFlowUI(state, payload = {}) {
  titleScreen.classList.toggle('hidden', state !== FLOW_STATE.TITLE);
  pauseOverlay.classList.toggle('hidden', state !== FLOW_STATE.PAUSED);

  if (state === FLOW_STATE.MATCH_RESULT) {
    renderMatchResult(payload);
    resultOverlay.classList.remove('hidden');
    requestAnimationFrame(() => resultPanel.classList.add('open'));
  } else {
    resultPanel.classList.remove('open');
    resultOverlay.classList.add('hidden');
  }
}

function renderMatchResult(summary) {
  const won = !!summary.playerWon;
  resultPanel.classList.toggle('is-defeat', !won);
  resKicker.textContent = `MATCH RESULT • ${summary.difficultyLabel || '校隊'}級 15分制`;
  resHeadline.textContent = won ? 'VICTORY!!' : 'DEFEAT...';
  resSubline.textContent = won
    ? `橘黑隊以 ${summary.playerScore} : ${summary.oppScore} 漂亮拿下勝利！`
    : `惜敗給藍白隊（${summary.playerScore} : ${summary.oppScore}）— 下一場討回來！`;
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

// ==================== 3. DIFFICULTY, VENUE, TEAM & START BUTTONS ====================
diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const diff = btn.dataset.diff;
    diffBtns.forEach((b) => b.classList.toggle('active', b === btn));
    game.setDifficulty(diff);
  });
});

function syncVenueSelection(venueId) {
  venuePills.forEach((p) => p.classList.toggle('active', p.dataset.venue === venueId));
  if (optPauseVenue) optPauseVenue.value = venueId;
}

venuePills.forEach((btn) => {
  btn.addEventListener('click', () => {
    const venueId = btn.dataset.venue;
    if (!venueId) return;
    syncVenueSelection(venueId);
    game.setVenue(venueId);
  });
});

optPauseVenue?.addEventListener('change', () => {
  syncVenueSelection(optPauseVenue.value);
  game.setVenue(optPauseVenue.value);
});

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
  } else {
    game.startMatch();
  }
});

btnPauseTitle?.addEventListener('click', () => {
  blurActive();
  game.returnToTitle();
});

btnRematch?.addEventListener('click', () => {
  blurActive();
  game.startMatch();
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
