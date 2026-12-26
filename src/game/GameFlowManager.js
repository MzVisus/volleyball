/**
 * GameFlowManager — Complete Volleyball Match Flow State Machine, 15-Point Deuce Rules & MVP Stats
 *
 * States:
 *  - TITLE        : Orbiting stadium camera + live 3D customizable Hero warm-up showcase
 *  - PLAYING      : Active 3v3 15-point Match (or Free Practice) with live HUD & 3D LED scoreboard sync
 *  - PAUSED       : ESC Pause menu (Audio / Sensitivity / FOV / Venue / Resume / Restart / Main Menu)
 *  - MATCH_RESULT : Long Whistle -> smooth 3rd-person MVP Hero close-up (Victory Cheer or Frustrated Kneel)
 *                   + right-side anime match stats summary (Total Points, Spike Accuracy %, Perfect Hits, Aces)
 */

export const FLOW_STATE = {
  TITLE: 'TITLE',
  TUTORIAL: 'TUTORIAL',
  FREE_MATCH: 'FREE_MATCH',
  STORY_HUB: 'STORY_HUB',
  STORY_CHAPTERS: 'STORY_CHAPTERS',
  CHARACTER_STUDIO: 'CHARACTER_STUDIO',
  VENUE_SHOWCASE: 'VENUE_SHOWCASE',
  STORY_SELECT: 'STORY_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  MATCH_RESULT: 'MATCH_RESULT',
};

export const DIFFICULTY_META = {
  star_1_0: { id: 'star_1_0', label: '1.0★ 野場入門', badge: 'BASE LV.1' },
  star_1_5: { id: 'star_1_5', label: '1.5★ 野場進階', badge: 'BASE LV.1+4' },
  star_2_0: { id: 'star_2_0', label: '2.0★ 系隊新手', badge: 'BASE LV.2' },
  star_2_5: { id: 'star_2_5', label: '2.5★ 系隊校內', badge: 'BASE LV.3' },
  star_3_0: { id: 'star_3_0', label: '3.0★ 系際盃強校', badge: 'BASE LV.4' },
  star_3_5: { id: 'star_3_5', label: '3.5★ 第一章魔王', badge: 'BASE LV.5' },
  star_4_0: { id: 'star_4_0', label: '4.0★ 全國預賽', badge: 'BASE LV.7' },
  star_5_0: { id: 'star_5_0', label: '5.0★ 全國四強', badge: 'BASE LV.10' },
  star_6_0: { id: 'star_6_0', label: '6.0★ 傳說王者', badge: 'BASE LV.13' },
  casual: { id: 'casual', label: '1.0★ 野場', badge: 'ROOKIE' },
  normal: { id: 'normal', label: '2.0★ 系隊', badge: 'VARSITY' },
  pro: { id: 'pro', label: '3.5★ 魔王', badge: 'BOSS' },
};

export class GameFlowManager {
  constructor() {
    this.state = FLOW_STATE.TITLE;
    this.playMode = 'match'; // 'match' | 'practice' | 'story'
    this.targetScore = 15;
    this.winByTwo = true;
    this.difficulty = 'star_1_0';
    this.listeners = new Set();

    this.stats = this._createEmptyStats();
  }

  _createEmptyStats() {
    return {
      teamPoints: 0,
      oppPoints: 0,
      playerDirectPoints: 0,
      spikesAttempted: 0,
      spikesScored: 0,
      perfectHits: 0,
      serviceAces: 0,
      monsterBlocks: 0,
      ralliesPlayed: 0,
      maxRallyExchange: 0,
      wentToDeuce: false,
    };
  }

  onStateChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _transition(nextState, payload = {}) {
    const prevState = this.state;
    this.state = nextState;
    for (const fn of this.listeners) {
      fn(nextState, prevState, payload);
    }
  }

  toTitle() {
    this._transition(FLOW_STATE.TITLE, {});
  }

  toTutorial() {
    this._transition(FLOW_STATE.TUTORIAL, {});
  }

  toFreeMatch() {
    this._transition(FLOW_STATE.FREE_MATCH, {});
  }

  toStoryHub() {
    this._transition(FLOW_STATE.STORY_HUB, {});
  }

  toStoryChapters() {
    this._transition(FLOW_STATE.STORY_CHAPTERS, {});
  }

  toCharacterStudio() {
    this._transition(FLOW_STATE.CHARACTER_STUDIO, {});
  }

  toVenueShowcase() {
    this._transition(FLOW_STATE.VENUE_SHOWCASE, {});
  }

  toStorySelect() {
    this._transition(FLOW_STATE.STORY_SELECT, {});
  }

  toPlaying(playMode = 'match') {
    this.playMode = playMode;
    this._transition(FLOW_STATE.PLAYING, { playMode });
  }

  toPaused() {
    if (this.state !== FLOW_STATE.PLAYING) return;
    this._transition(FLOW_STATE.PAUSED, { playMode: this.playMode });
  }

  resumePlaying() {
    if (this.state !== FLOW_STATE.PAUSED) return;
    this._transition(FLOW_STATE.PLAYING, { playMode: this.playMode, resumed: true });
  }

  toMatchResult(playerWon, playerScore, oppScore) {
    this.stats.teamPoints = playerScore;
    this.stats.oppPoints = oppScore;
    const summary = this.getMatchSummary(playerWon, playerScore, oppScore);
    this._transition(FLOW_STATE.MATCH_RESULT, summary);
    return summary;
  }

  resetStats() {
    this.stats = this._createEmptyStats();
  }

  recordSpikeAttempt() {
    this.stats.spikesAttempted++;
  }

  recordSpikeScore() {
    this.stats.spikesScored++;
  }

  recordPerfectHit() {
    this.stats.perfectHits++;
  }

  recordServiceAce() {
    this.stats.serviceAces++;
  }

  recordMonsterBlock() {
    this.stats.monsterBlocks++;
  }

  recordPlayerDirectPoint() {
    this.stats.playerDirectPoints++;
  }

  recordRallyEnd(rallyExchanges = 0) {
    this.stats.ralliesPlayed++;
    if (rallyExchanges > this.stats.maxRallyExchange) {
      this.stats.maxRallyExchange = rallyExchanges;
    }
  }

  /**
   * Match score evaluation — supports Official 15-Point Win-By-2 Deuce AND Story Fixed-Target Rules!
   */
  evaluateMatchScore(playerScore, oppScore) {
    const target = this.targetScore;
    const maxScore = Math.max(playerScore, oppScore);
    const diff = Math.abs(playerScore - oppScore);

    let playerWon;
    let oppWon;
    let isDeuce;
    if (this.winByTwo) {
      playerWon = playerScore >= target && playerScore - oppScore >= 2;
      oppWon = oppScore >= target && oppScore - playerScore >= 2;
      isDeuce = !playerWon && !oppWon && playerScore >= target - 1 && oppScore >= target - 1 && diff < 2;
    } else {
      playerWon = playerScore >= target;
      oppWon = oppScore >= target;
      isDeuce = false;
    }

    const winner = playerWon ? 'player' : oppWon ? 'opp' : null;
    if (isDeuce) this.stats.wentToDeuce = true;

    const isMatchPoint =
      !winner &&
      ((playerScore >= target - 1 && (playerScore > oppScore || !this.winByTwo)) ||
        (oppScore >= target - 1 && (oppScore > playerScore || !this.winByTwo)));
    const matchPointTeam = !isMatchPoint ? null : playerScore >= oppScore ? 'player' : 'opp';

    return {
      winner,
      playerWon,
      oppWon,
      isDeuce,
      isMatchPoint,
      matchPointTeam,
      maxScore,
    };
  }

  getMatchSummary(playerWon, playerScore, oppScore) {
    const s = this.stats;
    const spikeAccuracy =
      s.spikesAttempted > 0
        ? Math.min(100, Math.round((s.spikesScored / s.spikesAttempted) * 100))
        : 0;

    // Anime MVP Rating Calculation (S+ / S / A / B)
    let scoreIndex =
      (playerWon ? 45 : 15) +
      Math.min(30, s.playerDirectPoints * 3) +
      Math.min(20, s.perfectHits * 2.5) +
      Math.min(15, s.serviceAces * 5) +
      Math.min(10, s.monsterBlocks * 4) +
      spikeAccuracy * 0.15;

    let rank = 'B';
    if (scoreIndex >= 98 && playerWon) rank = 'S+';
    else if (scoreIndex >= 78) rank = 'S';
    else if (scoreIndex >= 55) rank = 'A';

    return {
      playerWon,
      playerScore,
      oppScore,
      totalPoints: playerScore,
      playerDirectPoints: s.playerDirectPoints,
      spikesAttempted: s.spikesAttempted,
      spikesScored: s.spikesScored,
      spikeAccuracy,
      perfectHits: s.perfectHits,
      serviceAces: s.serviceAces,
      monsterBlocks: s.monsterBlocks,
      maxRallyExchange: s.maxRallyExchange,
      wentToDeuce: s.wentToDeuce,
      rank,
      difficultyLabel: (DIFFICULTY_META[this.difficulty] || DIFFICULTY_META.normal).label,
    };
  }
}
