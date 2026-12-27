import { drawStandingCharacter } from './AnimePortraitRenderer.js';
import { STORY_SPEAKERS } from './StoryData.js';

/**
 * StoryDialogueUI — Visual Novel Face-to-Face Standing Cutscene UI + Golden Event Banner + Sunset Epilogue Card
 *
 * Presentation Rules:
 * - Pure Narration (`narrator` / `referee`): ZERO character sprites, ZERO small avatars, ZERO emoji badges;
 *   only the clean semi-transparent bottom dialogue box + typewriter SFX.
 * - Character Dialogue: Left (Protagonist, facing right) vs Right (1–3 dialogue partners side-by-side, facing left)
 *   full-body / knee-up anime standing sprites. The active speaker stays highlighted while listeners dim.
 * - Stage 1.11 Hospital Ward Finale: Left shows Protagonist lying in hospital bed with white plaster cast on right leg;
 *   Right shows Juniors, Manager & Senior standing side-by-side by the bedside; final epilogue narration clears all sprites.
 */
export class StoryDialogueUI {
  constructor(audio) {
    this.audio = audio;

    // Dialogue & Visual Novel stage elements
    this.overlay = document.getElementById('story-dialogue-overlay');
    this.vnStage = document.getElementById('story-vn-stage');
    this.vnLeft = document.getElementById('story-vn-left');
    this.vnRight = document.getElementById('story-vn-right');
    this.box = document.getElementById('story-dialogue-box');
    this.speakerRole = document.getElementById('story-speaker-role');
    this.speakerName = document.getElementById('story-speaker-name');
    this.dialogueText = document.getElementById('story-dialogue-text');
    this.pageIndicator = document.getElementById('story-page-indicator');
    this.btnNext = document.getElementById('story-btn-next');
    this.btnSkip = document.getElementById('story-btn-skip');

    // Golden Event Banner elements
    this.eventBanner = document.getElementById('story-event-banner');
    this.eventKicker = document.getElementById('story-event-kicker');
    this.eventTitle = document.getElementById('story-event-title');
    this.eventSub = document.getElementById('story-event-sub');
    this.eventStats = document.getElementById('story-event-stats');

    // Epilogue & Hospital Ward Scene elements
    this.hospitalOverlay = document.getElementById('story-hospital-overlay');
    this.hospitalBlackoutText = document.getElementById('hospital-blackout-text');
    this.epilogueOverlay = document.getElementById('story-epilogue-overlay');
    this.epilogueTag = document.getElementById('epilogue-chapter-tag');
    this.epilogueTitle = document.getElementById('epilogue-title');
    this.epilogueMontage = document.getElementById('epilogue-montage');
    this.epilogueBody = document.getElementById('epilogue-body');
    this.epilogueBadge = document.getElementById('epilogue-unlock-badge');
    this.epilogueBtn = document.getElementById('epilogue-btn-continue');

    // Active playback state
    this.isActive = false;
    this._lines = [];
    this._index = 0;
    this._heroProfile = null;
    this._heroCallname = null;
    this._finishLabel = '繼續';
    this._kneeTape = false;
    this._hospitalMode = false;
    this._castSlots = new Map(); // speakerId -> { card, canvas, side, profile, lastExpr }
    this._lastSpeakerId = null;

    this._resolveScript = null;
    this._typingTimer = null;
    this._fullText = '';
    this._typedCount = 0;
    this._isTyping = false;
    this._eventTimeout = null;
    this._epilogueResolve = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.overlay?.addEventListener('click', (e) => {
      if (e.target && e.target.closest('#story-btn-skip')) return;
      if (e.target && e.target.closest('#story-btn-next')) return;
      this._handleAdvanceInput();
    });

    this.btnNext?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleAdvanceInput();
    });

    this.btnSkip?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._finishScript();
    });

    this.epilogueBtn?.addEventListener('click', () => {
      this._closeEpilogue();
    });

    window.addEventListener(
      'keydown',
      (e) => {
        if (this.epilogueOverlay && !this.epilogueOverlay.classList.contains('hidden')) {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            this._closeEpilogue();
          }
          return;
        }
        if (!this.isActive) return;
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          this._handleAdvanceInput();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (this.btnSkip && !this.btnSkip.classList.contains('hidden')) {
            this._finishScript();
          }
        }
      },
      true
    );
  }

  /**
   * Play a sequence of dialogue lines and resolve when the player finishes or skips them.
   */
  playScript(lines, heroProfile, options = {}) {
    if (!lines || lines.length === 0 || !this.overlay) {
      return Promise.resolve();
    }
    this._clearTyping();
    this.isActive = true;
    this._lines = lines;
    this._index = 0;
    this._heroProfile = heroProfile;
    this._heroCallname = options.heroCallname || null;
    this._finishLabel = options.finishLabel || '繼續';
    this._kneeTape = Boolean(options.kneeTape);
    this._hospitalMode = Boolean(options.hospitalMode);
    this._lastSpeakerId = null;

    if (this.btnSkip) {
      this.btnSkip.classList.toggle('hidden', options.allowSkip === false);
    }
    this.overlay.classList.toggle('dramatic-backdrop', Boolean(options.darkBackdrop));
    this.overlay.classList.toggle('hospital-backdrop', this._hospitalMode);
    this.vnStage?.classList.toggle('hospital-mode', this._hospitalMode);

    this._setupStandingCast(lines, options.rightCast || null);
    this.overlay.classList.remove('hidden');

    return new Promise((resolve) => {
      this._resolveScript = resolve;
      this._renderCurrentLine();
    });
  }

  /**
   * Build left (Protagonist) and right (1–3 dialogue partners side-by-side) standing character slots
   * for the current cutscene script.
   */
  _setupStandingCast(lines, explicitRightCast = null) {
    this._castSlots.clear();
    if (this.vnLeft) this.vnLeft.innerHTML = '';
    if (this.vnRight) {
      this.vnRight.innerHTML = '';
      this.vnRight.classList.remove('multi-cast', 'cast-3');
    }

    // Discover first expression for every character appearing in the script
    const firstExprBySpeaker = new Map();
    const discoveredRight = [];
    let hasCharacterLines = false;

    for (const line of lines) {
      const id = line?.speaker;
      if (!id) continue;
      const meta = STORY_SPEAKERS[id];
      if (!meta || meta.isNarrator) continue;
      hasCharacterLines = true;
      if (!firstExprBySpeaker.has(id)) {
        firstExprBySpeaker.set(id, line.expr || 'confident');
      }
      if (!meta.usePlayerHero && !discoveredRight.includes(id)) {
        discoveredRight.push(id);
      }
    }

    const rightIds = [];
    if (Array.isArray(explicitRightCast)) {
      for (const id of explicitRightCast) {
        const meta = STORY_SPEAKERS[id];
        if (meta && !meta.isNarrator && !meta.usePlayerHero && !rightIds.includes(id)) {
          rightIds.push(id);
        }
      }
    }
    for (const id of discoveredRight) {
      if (!rightIds.includes(id) && rightIds.length < 3) {
        rightIds.push(id);
      }
    }

    // Left slot: Protagonist (present whenever any character speaks in this scene)
    if ((hasCharacterLines || this._hospitalMode) && this.vnLeft && this._heroProfile) {
      const slot = this._createStandingCard('hero', this._heroProfile, 'left');
      this.vnLeft.appendChild(slot.card);
      this._castSlots.set('hero', slot);
      const initExpr = firstExprBySpeaker.get('hero') || (this._hospitalMode ? 'warm' : 'confident');
      this._drawSlot('hero', initExpr);
    }

    // Right slot: Partner(s) standing face-to-face (1 to 3 side-by-side)
    if (this.vnRight && rightIds.length > 0) {
      if (rightIds.length >= 2) this.vnRight.classList.add('multi-cast');
      if (rightIds.length >= 3) this.vnRight.classList.add('cast-3');
      for (const id of rightIds) {
        const meta = STORY_SPEAKERS[id];
        if (!meta?.profile) continue;
        const slot = this._createStandingCard(id, meta.profile, 'right');
        this.vnRight.appendChild(slot.card);
        this._castSlots.set(id, slot);
        const initExpr = firstExprBySpeaker.get(id) || (this._hospitalMode ? 'warm' : 'confident');
        this._drawSlot(id, initExpr);
      }
    }
  }

  _rebuildRightCast(rightIds = [], activeExpr = 'confident') {
    if (!this.vnRight) return;
    // Remove previous right-side slots from map & DOM while keeping left Hero intact
    for (const [id, slot] of Array.from(this._castSlots.entries())) {
      if (slot.side === 'right') {
        this._castSlots.delete(id);
      }
    }
    this.vnRight.innerHTML = '';
    this.vnRight.classList.toggle('multi-cast', rightIds.length >= 2);
    this.vnRight.classList.toggle('cast-3', rightIds.length >= 3);

    for (const id of rightIds) {
      const meta = STORY_SPEAKERS[id];
      if (!meta || meta.isNarrator || meta.usePlayerHero || !meta.profile) continue;
      const slot = this._createStandingCard(id, meta.profile, 'right');
      this.vnRight.appendChild(slot.card);
      this._castSlots.set(id, slot);
      this._drawSlot(id, activeExpr || 'warm');
    }
  }

  _createStandingCard(speakerId, profile, side) {
    const card = document.createElement('div');
    card.className = 'vn-char-card dimmed';
    card.dataset.speaker = speakerId;

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 520;
    card.appendChild(canvas);

    return {
      speakerId,
      card,
      canvas,
      side,
      profile,
      lastExpr: null,
    };
  }

  _drawSlot(speakerId, expr) {
    const slot = this._castSlots.get(speakerId);
    if (!slot || !slot.canvas || !slot.profile) return;
    if (slot.lastExpr === expr) return;
    slot.lastExpr = expr;

    drawStandingCharacter(slot.canvas, slot.profile, {
      expr: expr || 'confident',
      facing: slot.side === 'left' ? 'right' : 'left',
      roleId: speakerId,
      kneeTape: speakerId === 'hero' && this._kneeTape && !this._hospitalMode,
      hospitalBed: speakerId === 'hero' && this._hospitalMode,
    });
  }

  _renderCurrentLine() {
    const line = this._lines[this._index];
    if (!line) {
      this._finishScript();
      return;
    }

    const speakerId = line.speaker || 'narrator';
    const speakerMeta = STORY_SPEAKERS[speakerId] || STORY_SPEAKERS.narrator;
    const expr = line.expr || 'confident';
    const isNarrator = Boolean(speakerMeta.isNarrator);

    this.box?.style.setProperty('--story-accent', speakerMeta.accent || '#f97316');
    this.box?.classList.toggle('narrator-mode', isNarrator);

    if (this.speakerRole) {
      if (speakerId === 'narrator') {
        this.speakerRole.classList.add('hidden');
      } else {
        this.speakerRole.classList.remove('hidden');
        this.speakerRole.textContent = speakerMeta.roleTag || 'STORY';
      }
    }

    if (this.speakerName) {
      if (speakerMeta.usePlayerHero && this._heroProfile) {
        const baseName =
          this._heroCallname ||
          (this._heroProfile.gender === 'female' ? '主角（排球少女）' : '主角（排球猴）');
        this.speakerName.textContent = `${baseName} #${this._heroProfile.number || 10}`;
      } else {
        this.speakerName.textContent = speakerMeta.name;
      }
    }

    if (this.pageIndicator) {
      this.pageIndicator.textContent = `${this._index + 1} / ${this._lines.length}`;
    }

    // Visual Novel Stage:
    // - Pure Narration / Referee: hide ALL standing sprites (clean narration box only)
    // - Character Dialogue: show left/right facing sprites; highlight active speaker, dim listeners
    if (isNarrator) {
      this.vnStage?.classList.add('narration-only');
    } else {
      // Optional per-line dynamic right-side cast swap (e.g. 2.10 Stands Family <-> Across-Net Genius Ace!)
      if (Array.isArray(line.rightCast)) {
        this._rebuildRightCast(line.rightCast, expr);
      }

      this.vnStage?.classList.remove('narration-only');

      // Ensure active speaker slot exists (defensive guard if a speaker appears unexpectedly)
      if (!this._castSlots.has(speakerId)) {
        const profile = speakerMeta.usePlayerHero ? this._heroProfile : speakerMeta.profile;
        const container = speakerMeta.usePlayerHero ? this.vnLeft : this.vnRight;
        if (profile && container) {
          const slot = this._createStandingCard(speakerId, profile, speakerMeta.usePlayerHero ? 'left' : 'right');
          container.appendChild(slot.card);
          this._castSlots.set(speakerId, slot);
        }
      }

      // Redraw active speaker's expression immediately
      this._drawSlot(speakerId, expr);

      const speakerChanged = this._lastSpeakerId !== speakerId;
      for (const [id, slot] of this._castSlots.entries()) {
        const isSpeaking = id === speakerId;
        slot.card.classList.toggle('speaking', isSpeaking);
        slot.card.classList.toggle('dimmed', !isSpeaking);
        if (isSpeaking && speakerChanged) {
          slot.card.classList.remove('speaker-pop');
          void slot.card.offsetWidth;
          slot.card.classList.add('speaker-pop');
        }
      }
    }
    this._lastSpeakerId = speakerId;

    // Start Typewriter Effect
    this._fullText = line.text || '';
    this._typedCount = 0;
    this._isTyping = true;
    if (this.dialogueText) this.dialogueText.textContent = '';
    if (this.btnNext) this.btnNext.textContent = '繼續';

    const speakerPitch = isNarrator
      ? 0.85
      : speakerMeta.usePlayerHero
      ? 1.08
      : speakerId === 'junior' || speakerId === 'manager'
      ? 1.2
      : 0.94;

    this._clearTyping();
    this._typingTimer = setInterval(() => {
      this._typedCount++;
      if (this.dialogueText) {
        this.dialogueText.textContent = this._fullText.slice(0, this._typedCount);
      }
      const ch = this._fullText[this._typedCount - 1];
      if (ch && ch.trim() && this._typedCount % 2 === 1 && this.audio?.playTypewriterTick) {
        this.audio.playTypewriterTick(speakerPitch);
      }
      if (this._typedCount >= this._fullText.length) {
        this._completeCurrentLine();
      }
    }, 30);
  }

  _clearTyping() {
    if (this._typingTimer) {
      clearInterval(this._typingTimer);
      this._typingTimer = null;
    }
  }

  _completeCurrentLine() {
    this._clearTyping();
    this._isTyping = false;
    this._typedCount = this._fullText.length;
    if (this.dialogueText) this.dialogueText.textContent = this._fullText;
    if (this.btnNext) {
      this.btnNext.textContent = this._index >= this._lines.length - 1 ? this._finishLabel : '下一句';
    }
  }

  _handleAdvanceInput() {
    if (!this.isActive) return;
    if (this._isTyping) {
      this._completeCurrentLine();
      return;
    }
    this._index++;
    if (this._index >= this._lines.length) {
      this._finishScript();
    } else {
      this._renderCurrentLine();
    }
  }

  _finishScript() {
    this._clearTyping();
    this.isActive = false;
    this.overlay?.classList.add('hidden');
    this.overlay?.classList.remove('dramatic-backdrop', 'hospital-backdrop');
    this.vnStage?.classList.add('narration-only');
    this.vnStage?.classList.remove('hospital-mode');
    this._castSlots.clear();
    if (this.vnLeft) this.vnLeft.innerHTML = '';
    if (this.vnRight) this.vnRight.innerHTML = '';
    const cb = this._resolveScript;
    this._resolveScript = null;
    if (cb) cb();
  }

  hideAll() {
    this._clearTyping();
    this.isActive = false;
    this._resolveScript = null;
    this.overlay?.classList.add('hidden');
    this.overlay?.classList.remove('dramatic-backdrop', 'hospital-backdrop');
    this.vnStage?.classList.add('narration-only');
    this.vnStage?.classList.remove('hospital-mode');
    this._castSlots.clear();
    if (this.vnLeft) this.vnLeft.innerHTML = '';
    if (this.vnRight) this.vnRight.innerHTML = '';
    this.eventBanner?.classList.add('hidden');
    this.epilogueOverlay?.classList.add('hidden');
    this.hideHospitalScene();
    clearTimeout(this._eventTimeout);
  }

  /**
   * Story 1.11 Hospital Scene Step 1: Fade to black with ambulance siren & monitor beep text
   */
  showHospitalBlackout(caption = '……救護車鳴笛聲漸遠……醫院心電監測儀滴答作響……') {
    if (!this.hospitalOverlay) return;
    if (this.hospitalBlackoutText) this.hospitalBlackoutText.textContent = caption;
    this.hospitalOverlay.classList.remove('hidden', 'phase-ward', 'phase-sunset', 'vn-bed-rendered');
    void this.hospitalOverlay.offsetWidth;
    this.hospitalOverlay.classList.add('phase-blackout');
  }

  /**
   * Story 1.11 Hospital Scene Step 2: Brighten into White Hospital Ward with Sunset Window!
   * (`useVnBed = true` hides the legacy CSS rectangle so the illustrated VN hospital-bed protagonist takes center stage.)
   */
  showHospitalWard(withSunset = true, useVnBed = true) {
    if (!this.hospitalOverlay) return;
    this.hospitalOverlay.classList.remove('hidden', 'phase-blackout');
    this.hospitalOverlay.classList.add('phase-ward');
    if (withSunset) {
      this.hospitalOverlay.classList.add('phase-sunset');
    }
    this.hospitalOverlay.classList.toggle('vn-bed-rendered', Boolean(useVnBed));
  }

  hideHospitalScene() {
    if (!this.hospitalOverlay) return;
    this.hospitalOverlay.classList.add('hidden');
    this.hospitalOverlay.classList.remove('phase-blackout', 'phase-ward', 'phase-sunset', 'vn-bed-rendered');
  }

  /**
   * Show centered Golden Glowing Event Notification Banner (道具獲得 / 能力升級 / 稱號解鎖!)
   */
  showEventBanner(config = {}, durationMs = 2800) {
    if (!this.eventBanner) return Promise.resolve();
    clearTimeout(this._eventTimeout);

    if (this.eventKicker) this.eventKicker.textContent = config.kicker || 'STORY EVENT';
    if (this.eventTitle) this.eventTitle.textContent = config.title || '能力提升！';
    if (this.eventSub) this.eventSub.textContent = config.subtitle || '';
    if (this.eventStats) {
      this.eventStats.innerHTML = '';
      (config.stats || []).forEach((s) => {
        const span = document.createElement('span');
        span.className = 'story-event-chip';
        span.textContent = s;
        this.eventStats.appendChild(span);
      });
    }

    this.eventBanner.classList.remove('hidden', 'active');
    void this.eventBanner.offsetWidth;
    this.eventBanner.classList.add('active');

    if (this.audio?.playEventBanner) {
      this.audio.playEventBanner();
    }

    return new Promise((resolve) => {
      this._eventTimeout = setTimeout(() => {
        this.eventBanner?.classList.add('hidden');
        this.eventBanner?.classList.remove('active');
        resolve();
      }, durationMs);
    });
  }

  /**
   * Show Sunset Gymnasium Chapter 1 Epilogue Card with Memory Montage Strip!
   */
  showEpilogue({ chapterTag, title, narration, badgeText, memories = [] }) {
    if (!this.epilogueOverlay) return Promise.resolve();
    if (this.epilogueTag) this.epilogueTag.textContent = chapterTag || 'CHAPTER 1 FINALE';
    if (this.epilogueTitle) this.epilogueTitle.textContent = title || '《第一章：排球猴的一生》完';
    if (this.epilogueBody) this.epilogueBody.textContent = narration || '';
    if (this.epilogueBadge) {
      this.epilogueBadge.textContent = badgeText || '稱號解鎖：【永遠的猴哥】';
    }
    if (this.epilogueMontage) {
      this.epilogueMontage.innerHTML = '';
      this.epilogueMontage.classList.toggle('hidden', !memories || memories.length === 0);
      memories.forEach((m, idx) => {
        const card = document.createElement('div');
        card.className = 'epilogue-mem-card';
        card.style.animationDelay = `${idx * 0.14}s`;
        card.innerHTML = `
          <div class="mem-top"><span class="mem-icon">${m.icon}</span><span class="mem-code">${m.code}</span></div>
          <div class="mem-label">${m.label}</div>
          <div class="mem-note">${m.note}</div>
        `;
        this.epilogueMontage.appendChild(card);
      });
    }
    this.epilogueOverlay.classList.remove('hidden', 'open');
    void this.epilogueOverlay.offsetWidth;
    this.epilogueOverlay.classList.add('open');

    return new Promise((resolve) => {
      this._epilogueResolve = resolve;
    });
  }

  _closeEpilogue() {
    this.epilogueOverlay?.classList.add('hidden');
    this.epilogueOverlay?.classList.remove('open');
    const cb = this._epilogueResolve;
    this._epilogueResolve = null;
    if (cb) cb();
  }
}
