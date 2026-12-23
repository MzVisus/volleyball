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
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  MATCH_RESULT: 'MATCH_RESULT',
};

export const DIFFICULTY_META = {
  casual: { id: 'casual', label: '新手', badge: 'ROOKIE' },
  normal: { id: 'normal', label: '校隊', badge: 'VARSITY' },
  pro: { id: 'pro', label: '全國大賽', badge: 'NATIONALS' },
};

export class GameFlowManager {
  constructor() {
    this.state = FLOW_STATE.TITLE;
    this.playMode = 'match'; // 'match' | 'practice'
    this.targetScore = 15;
    this.difficulty = 'normal';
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
   * Official 15-Point Win-By-2 Rule with Deuce (14:14 -> overtime until 2-point lead!)
   */
  evaluateMatchScore(playerScore, oppScore) {
    const target = this.targetScore;
    const maxScore = Math.max(playerScore, oppScore);
    const diff = Math.abs(playerScore - oppScore);

    const playerWon = playerScore >= target && playerScore - oppScore >= 2;
    const oppWon = oppScore >= target && oppScore - playerScore >= 2;
    const winner = playerWon ? 'player' : oppWon ? 'opp' : null;

    const isDeuce = !winner && playerScore >= target - 1 && oppScore >= target - 1 && diff < 2;
    if (isDeuce) this.stats.wentToDeuce = true;

    const isMatchPoint =
      !winner &&
      ((playerScore >= target - 1 && playerScore > oppScore) ||
        (oppScore >= target - 1 && oppScore > playerScore));
    const matchPointTeam = !isMatchPoint ? null : playerScore > oppScore ? 'player' : 'opp';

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
