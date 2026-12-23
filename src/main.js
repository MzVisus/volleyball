import { VolleyballGame } from './game/VolleyballGame.js';

const container = document.getElementById('game-container');
const game = new VolleyballGame(container);

// Menu elements
const menuOverlay = document.getElementById('menu-overlay');
const menuResult = document.getElementById('menu-result');
const btnPlayMatch = document.getElementById('btn-play-match');
const btnPlayPractice = document.getElementById('btn-play-practice');
const btnResume = document.getElementById('btn-resume');
const btnRestart = document.getElementById('btn-restart');

const optSens = document.getElementById('opt-sens');
const optSensVal = document.getElementById('opt-sens-val');
const optFov = document.getElementById('opt-fov');
const optFovVal = document.getElementById('opt-fov-val');
const optDiff = document.getElementById('opt-diff');
const optSfx = document.getElementById('opt-sfx');
const optVolSfx = document.getElementById('opt-vol-sfx');
const optVolSfxVal = document.getElementById('opt-vol-sfx-val');
const optVolAmb = document.getElementById('opt-vol-amb');
const optVolAmbVal = document.getElementById('opt-vol-amb-val');
const optVolBgm = document.getElementById('opt-vol-bgm');
const optVolBgmVal = document.getElementById('opt-vol-bgm-val');
const heroMaleBtn = document.getElementById('hero-male');
const heroFemaleBtn = document.getElementById('hero-female');
const optTeamMode = document.getElementById('opt-team-mode');
const btnRerollTeam = document.getElementById('btn-reroll-team');

function syncHeroUI(gender) {
  if (heroMaleBtn) heroMaleBtn.classList.toggle('active', gender === 'male');
  if (heroFemaleBtn) heroFemaleBtn.classList.toggle('active', gender === 'female');
}

game.onHeroChange = (gender) => syncHeroUI(gender);

if (heroMaleBtn) {
  heroMaleBtn.addEventListener('click', () => {
    game.setHeroGender('male');
  });
}
if (heroFemaleBtn) {
  heroFemaleBtn.addEventListener('click', () => {
    game.setHeroGender('female');
  });
}
if (optTeamMode) {
  optTeamMode.addEventListener('change', () => {
    game.setTeamMode(optTeamMode.value);
  });
}
if (btnRerollTeam) {
  btnRerollTeam.addEventListener('click', () => {
    game.setTeamMode(optTeamMode ? optTeamMode.value : 'mixed');
  });
}

// 4-Venue Live Selector Buttons
const venuePills = document.querySelectorAll('.venue-pill');
venuePills.forEach((btn) => {
  btn.addEventListener('click', () => {
    const venueId = btn.dataset.venue;
    if (!venueId) return;
    venuePills.forEach((p) => p.classList.toggle('active', p === btn));
    game.setVenue(venueId);
  });
});

function hideMenu() {
  menuOverlay.classList.add('hidden');
  menuResult.classList.add('hidden');
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

function showPauseMenu() {
  menuOverlay.classList.remove('hidden');
  btnResume.classList.remove('hidden');
  btnRestart.classList.remove('hidden');
  btnPlayMatch.textContent = '切換至 3v3 正式比賽';
  btnPlayPractice.textContent = '切換至自由訓練場';
}

game.onPauseMenuRequest = () => {
  showPauseMenu();
};

game.onMatchOver = (playerWon, pScore, oScore) => {
  menuOverlay.classList.remove('hidden');
  btnResume.classList.add('hidden');
  btnRestart.classList.remove('hidden');
  menuResult.classList.remove('hidden');
  menuResult.className = `menu-result ${playerWon ? 'win' : 'lose'}`;
  menuResult.textContent = playerWon
    ? `🏆 比賽勝利！橘黑隊 ${pScore} : ${oScore} 擊敗藍白隊！`
    : `比賽結束 — 橘黑隊 ${pScore} : ${oScore} 藍白隊，再挑戰一次！`;
};

btnPlayMatch.addEventListener('click', () => {
  hideMenu();
  game.startMatch();
});

btnPlayPractice.addEventListener('click', () => {
  hideMenu();
  game.startPractice('spike');
});

btnResume.addEventListener('click', () => {
  hideMenu();
  game.resume();
});

btnRestart.addEventListener('click', () => {
  hideMenu();
  if (game.mode === 'practice') {
    game.startPractice(game.practiceDrill);
  } else {
    game.startMatch();
  }
});

// Drill selector buttons (clickable when menu unlocked, or F1-F4 in game)
document.querySelectorAll('.drill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    game.setPracticeDrill(btn.dataset.drill);
  });
});

// Settings
optSens.addEventListener('input', () => {
  const v = parseFloat(optSens.value);
  optSensVal.textContent = v.toFixed(1);
  game.setSensitivity(v);
});

optFov.addEventListener('input', () => {
  const fov = parseInt(optFov.value, 10);
  optFovVal.textContent = `${fov}°`;
  game.setFov(fov);
});

optDiff.addEventListener('change', () => {
  game.setDifficulty(optDiff.value);
});

optSfx.addEventListener('change', () => {
  game.setSfxEnabled(optSfx.checked);
});

optVolSfx.addEventListener('input', () => {
  const pct = parseInt(optVolSfx.value, 10);
  optVolSfxVal.textContent = `${pct}%`;
  game.setAudioVolume('sfx', pct / 100);
});

optVolAmb.addEventListener('input', () => {
  const pct = parseInt(optVolAmb.value, 10);
  optVolAmbVal.textContent = `${pct}%`;
  game.setAudioVolume('ambience', pct / 100);
});

optVolBgm.addEventListener('input', () => {
  const pct = parseInt(optVolBgm.value, 10);
  optVolBgmVal.textContent = `${pct}%`;
  game.setAudioVolume('bgm', pct / 100);
});
