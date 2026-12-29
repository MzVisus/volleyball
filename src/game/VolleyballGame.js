import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { COURT, PHYSICS, PLAYER, SHANK_RATES, TACTICS } from './constants.js';
import { AnimeColorGradeShader, createCelMaterial, addInvertedHullOutline } from './ToonShader.js';
import { audioManager } from './AudioEngine.js';
import { BallPhysics } from './BallPhysics.js';
import { CourtBuilder } from './CourtBuilder.js';
import { EnvironmentSystem } from './EnvironmentSystem.js';
import { FirstPersonRig } from './FirstPersonRig.js';
import { ReticleSystem } from './ReticleSystem.js';
import { PlayerController } from './PlayerController.js';
import { AIController } from './AIController.js';
import { CharacterMesh } from './CharacterMesh.js';
import { HERO_JERSEY_PRESETS } from './CharacterModelLibrary.js';
import { GameFlowManager, FLOW_STATE } from './GameFlowManager.js';
import { drawHeroPortrait, drawAnimeCutIn, EXPRESSION_META } from './AnimePortraitRenderer.js';
import { StoryDialogueUI } from './StoryDialogueUI.js';
import { StoryProgressStore, getStageById, getNextStageId, STORY_TITLES } from './StoryData.js';
import { HeroStatsManager, getStoryAIStatTier, computeReceiveStaminaCost } from './HeroStatsManager.js';
import { RetinalGlareOverlay } from './RetinalGlareOverlay.js';
import { GraphicsQuality } from './GraphicsQuality.js';

export class VolleyballGame {
  constructor(container) {
    this.container = container;

    // Renderer (logarithmicDepthBuffer: true eliminates distant mountain Z-fighting completely!)
    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // The scene renders into EffectComposer targets, so canvas MSAA only costs fill-rate
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: true,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    // Scene & Wide-Angle First-Person Camera (90° default FOV, near = 0.06 / far = 230 with logarithmicDepthBuffer!)
    this.scene = new THREE.Scene();
    this.baseFov = 90;
    this.fovPunch = 0;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, window.innerWidth / window.innerHeight, 0.06, 360);
    this.camera.updateProjectionMatrix();
    this.scene.add(this.camera);

    // Anime Post-Processing Pipeline: Render -> Restrained Highlight Bloom (only true lights/sun) -> Color Grade -> Output
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.22, // Restrained bloom strength (0.20..0.35) so white balls/lines/snow/clouds never blow out!
      0.36, // Compact halo radius
      0.93  // High threshold (0.85..0.95) so only true bright lamps & sun bloom!
    );
    this.composer.addPass(this.bloomPass);
    this.colorGradePass = new ShaderPass(AnimeColorGradeShader);
    this.composer.addPass(this.colorGradePass);
    this.composer.addPass(new OutputPass());

    // Owns pixel ratio, bloom resolution & shadow cost (sizes the renderer and composer too)
    this.graphics = new GraphicsQuality({
      renderer: this.renderer,
      composer: this.composer,
      bloomPass: this.bloomPass,
      scene: this.scene,
      onChange: (gfx) => {
        this.retinalGlare?.setMaxPixelRatio(gfx.pixelRatio);
        this.onGraphicsChange?.(gfx);
      },
    });
    this.onGraphicsChange = null;

    // Subsystems (Global Singleton AudioManager!)
    this.audio = audioManager;
    this.court = new CourtBuilder(this.scene);
    this.env = new EnvironmentSystem(this.scene);
    this.ball = new BallPhysics(this.scene, this.audio);
    this.reticle = new ReticleSystem();
    this.rig = new FirstPersonRig(this.camera);
    this.player = new PlayerController(this.camera, this.renderer.domElement, this.audio, this.reticle);
    this.ai = new AIController(this.scene, this.ball, this.audio);
    this._syncVenueEnvironment(true);

    this.aimBeacon = this._createAimBeacon();

    this.sparks = [];
    this.floorDebris = [];
    this._initSparks();
    this._initMangaSpeedLines();

    // Game Flow State Machine & Hero Customization Profile
    this.flow = new GameFlowManager();
    this.storyProgress = new StoryProgressStore();
    this.storyUI = new StoryDialogueUI(this.audio);
    this.storyStage = null;
    this.storyCutsceneActive = false;
    this.timeScale = 1.0;
    this.storyState = this._createEmptyStoryState();
    this.onStoryProgressChange = null;
    this._savedFreeplayVenue = 'anime_gym';

    this.mode = 'menu';
    this.practiceDrill = 'spike';
    this.phase = 'IDLE';
    this.paused = false;
    this.heroGender = 'male'; // Locked Hero gender ('male' | 'female')
    this._heroTouchedHair = false;
    this._heroTouchedSkin = false;
    this.heroProfile = {
      gender: 'male',
      skinHex: '#eed0bc',
      hairStyle: 'spiky',
      hairColor: '#181c2a',
      faceStyle: 'confident',
      eyeColor: '#b45309',
      jerseyPreset: 'crimson_gold',
      number: 10,
    };
    this.teamMode = 'mixed'; // AI Team Generator gender mode ('mixed' | 'male' | 'female')
    this.onHeroChange = null;
    this.lastHumanHitRole = null;
    this.showcaseWarmupBoostTimer = 0;
    this.portraitMood = null;
    this.portraitMoodTimer = 0;
    this._cutinTimeout = null;

    // 3D Live Hero Showcase (Title Screen Warm-Up & End-of-Match MVP Close-Up!)
    // Keeps 100% original VRoid Hair & Skin until user explicitly picks custom tints in Title UI!
    this.heroShowcase = new CharacterMesh(this.scene, {
      name: 'ACE #10',
      number: this.heroProfile.number,
      team: 'player',
      gender: this.heroProfile.gender,
      faceStyle: this.heroProfile.faceStyle,
      customPalette: HERO_JERSEY_PRESETS[this.heroProfile.jerseyPreset],
      customHairTint: null,
      customSkinTint: null,
      heightScale: 1.0,
      hideTag: true,
    });
    this.heroShowcase.root.position.set(0, 0, 1.5);
    this.showcaseBall = this._createShowcaseBall();
    this.studioVfx = this._createStudioVfx();
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.rig.root.visible = false; // Hidden during TITLE & MATCH_RESULT 3rd-person showcase
    this.ai?.setAllHidden?.(); // Title Screen Spotlight: ONLY the Protagonist stands center-court!

    // === 360° Character Studio & 360° Venue Showcase Orbit Camera States ===
    this.studioOrbit = {
      yaw: 0.16,
      pitch: 0.08,
      dist: 3.15,
      targetDist: 3.15,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };
    this.venueOrbit = {
      yaw: 0.65,
      pitch: 0.36,
      dist: 16.5,
      targetDist: 16.5,
      autoOrbit: true,
      idleResumeTimer: 0,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };
    this.studioDemo = null; // { type: 'attack'|'defense'|'jump'|'stamina', t, duration, level, peakJumpH, swung, landed, prevExpr }
    this.menuReturnState = FLOW_STATE.TITLE;
    this._bindShowcaseOrbitControls();

    this.mvpCameraState = {
      active: false,
      t: 0,
      won: true,
      startPos: new THREE.Vector3(),
      startLook: new THREE.Vector3(),
      heroPos: new THREE.Vector3(0, 0, 3.6),
      sparkTimer: 0,
    };

    this.playerScore = 0;
    this.oppScore = 0;
    this.playerSets = 0;
    this.oppSets = 0;
    this.targetScore = 15;
    this.servingTeam = 'player';
    this.activeTeamSide = 'player';
    this.teamTouches = 0;
    this.rallyCount = 0; // Counts back-and-forth possession exchanges across the net (Rally >= 3 triggers Climax BGM!)
    this.climaxNotified = false;
    this.playerTouchCooldown = 0;
    this.blockTouchCooldown = 0;
    this.tactic = TACTICS.HIGH;
    this.mineTimer = 0;
    this.phaseTimer = 0;
    this.elapsed = 0;

    // Protagonist 3D Attribute Allocation System (Story earned levels vs Free Match unlimited sandbox!)
    this.heroStats = new HeroStatsManager();
    this.player.applyHeroStats(this.getActiveHeroStats());
    this.heroStats.onChange(() => {
      this.player.applyHeroStats(this.getActiveHeroStats());
    });

    // Charged Serve Toss State
    this.isChargingToss = false;
    this.tossCharge = 0;
    this.lastTossCharge = 0.4;
    this.lastTossWasLeftClick = true; // +10 km/h faster-than-spike serve bonus applies ONLY to Left-Click toss!

    // 75ms Impact Hitstop Wrist-Flick State (轉手腕變線!) + 0.04s Perfect Spike Freeze Hitstop!
    this.wristPending = null; // { timer, accumDx, accumDy, timing, spin, contactPos }
    this.hitstopTimer = 0;

    // HUD Element References
    this.hud = {
      root: document.getElementById('hud'),
      scorePlayer: document.getElementById('score-player'),
      scoreOpp: document.getElementById('score-opp'),
      setsPlayer: document.getElementById('sets-player'),
      setsOpp: document.getElementById('sets-opp'),
      deuceBadge: document.getElementById('deuce-badge'),
      modeBadge: document.getElementById('mode-badge'),
      rallyStatus: document.getElementById('rally-status'),
      touchDots: [
        document.getElementById('td-1'),
        document.getElementById('td-2'),
        document.getElementById('td-3'),
      ],
      tactic1: document.getElementById('tactic-1'),
      tactic2: document.getElementById('tactic-2'),
      tactic3: document.getElementById('tactic-3'),
      tactic4: document.getElementById('tactic-4'),
      tactic5: document.getElementById('tactic-5'),
      pillStance: document.getElementById('pill-stance'),
      pillAction: document.getElementById('pill-action'),
      staminaBlock: document.querySelector('.portrait-stamina-block'),
      staminaBar: document.querySelector('.stamina-bar'),
      staminaFill: document.getElementById('stamina-fill'),
      staminaPct: document.getElementById('stamina-pct'),
      blockPrompt: document.getElementById('block-prompt'),
      tossChargeWrap: document.getElementById('toss-charge-wrap'),
      tossChargeFill: document.getElementById('toss-charge-fill'),
      tossChargeLabel: document.getElementById('toss-charge-label'),
      practiceBar: document.getElementById('practice-bar'),
      toast: document.getElementById('callout-toast'),
      banner: document.getElementById('center-banner'),
      bannerKicker: document.getElementById('banner-kicker'),
      bannerMain: document.getElementById('banner-main'),
      bannerSub: document.getElementById('banner-sub'),
      hitGrade: document.getElementById('hit-grade'),
      gradeText: document.getElementById('grade-text'),
      gradeDetail: document.getElementById('grade-detail'),
      mangaLines: document.getElementById('manga-speed-lines'),
      mangaSvg: document.getElementById('manga-speed-svg'),
      portraitBox: document.getElementById('hero-portrait-box'),
      portraitCanvas: document.getElementById('hero-portrait-canvas'),
      portraitNum: document.getElementById('portrait-num'),
      portraitName: document.getElementById('portrait-name'),
      portraitMood: document.getElementById('portrait-mood'),
      cutinRoot: document.getElementById('anime-cutin'),
      cutinCanvas: document.getElementById('cutin-canvas'),
      cutinKicker: document.getElementById('cutin-kicker'),
      cutinShout: document.getElementById('cutin-shout'),
      cutinSub: document.getElementById('cutin-sub'),
      portraitTitleBadge: document.getElementById('portrait-title-badge'),
      storyObjectiveBar: document.getElementById('story-objective-bar'),
      storyObjectiveText: document.getElementById('story-objective-text'),
      storyBuffBadge: document.getElementById('story-buff-badge'),
      kneeStatusWrap: document.getElementById('knee-status-wrap'),
      kneeFill: document.getElementById('knee-status-fill'),
      kneePct: document.getElementById('knee-status-pct'),
      kneePainVignette: document.getElementById('knee-pain-vignette'),
      envStatusPill: document.getElementById('env-status-pill'),
      lightingDim: document.getElementById('lighting-dim-vignette'),
    };
    this.retinalGlare = new RetinalGlareOverlay(document.getElementById('retinal-glare-canvas'));
    this.retinalGlare.setMaxPixelRatio(this.graphics.pixelRatio);
    this._updateEnvHud();
    this._renderHeroPortrait();

    this.toastTimer = 0;
    this.bannerTimer = 0;
    this.gradeTimer = 0;
    this._baseTimingWindowScale = 1.0;
    this._lastExhaustedState = false;

    this.onPauseMenuRequest = null;
    this.onMatchOver = null;

    this._wireCallbacks();
    window.addEventListener('resize', () => this._onResize());

    this._lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _createShowcaseBall() {
    const mat = createCelMaterial({
      color: 0xfacc15,
      bands: 3,
      shadowTint: 0x1d4ed8,
      rimStrength: 0.45,
      specStrength: 0.2,
    });
    const r = PHYSICS.BALL_RADIUS;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), mat);
    ball.castShadow = true;
    addInvertedHullOutline(ball, { color: 0x090d16, thickness: 0.008, distanceScale: 0 });
    ball.position.set(0.32, r + 0.018, 1.88);
    this.scene.add(ball);
    return ball;
  }

  _createStudioVfx() {
    // 1. Warm Anime Studio Spotlight (active ONLY inside 360° Character Studio!)
    const spotlight = new THREE.PointLight(0xfff5e0, 0, 8.5, 1.6);
    spotlight.position.set(0.9, 2.75, 3.35);
    this.scene.add(spotlight);

    // 2. Golden Wind-Slash Crescent Arc (Attack Demo Animation!)
    const slashGeo = new THREE.RingGeometry(0.45, 0.88, 28, 1, -0.35, Math.PI * 0.92);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const slashArc = new THREE.Mesh(slashGeo, slashMat);
    slashArc.visible = false;
    this.scene.add(slashArc);

    // 3. Expanding Aura Ring & Rising Energy Pillar (Stamina & Defense Demo Animations!)
    const auraGroup = new THREE.Group();
    const auraRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.68, 36), auraRingMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;

    const auraPillarMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 2.0, 24, 1, true), auraPillarMat);
    auraPillar.position.y = 1.02;

    auraGroup.add(auraRing, auraPillar);
    auraGroup.position.set(0, 0, 1.5);
    auraGroup.visible = false;
    this.scene.add(auraGroup);

    return { spotlight, slashArc, slashMat, auraGroup, auraRing, auraRingMat, auraPillar, auraPillarMat };
  }

  _bindShowcaseOrbitControls() {
    const isInteractiveUiTarget = (target) =>
      target instanceof Element &&
      Boolean(
        target.closest(
          '.anime-side-panel, .studio-panel, .studio-topbar, .venue-panel, .venue-topbar, .free-match-card, .story-hub-card, .story-chapter-shell, .tutorial-shell, .main-menu-stack, .main-menu-footer, #pause-overlay, #result-overlay, #story-select-overlay, #story-dialogue-overlay, #story-epilogue-overlay, #upgrade-modal-overlay, #vrm-error-banner, button, input, select, label'
        )
      );

    window.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.mode !== 'menu') return;
      if (isInteractiveUiTarget(e.target)) return;
      const st = this.flow.state;
      if (st === FLOW_STATE.CHARACTER_STUDIO) {
        this.studioOrbit.dragging = true;
        this.studioOrbit.lastX = e.clientX;
        this.studioOrbit.lastY = e.clientY;
        document.body.classList.add('is-orbit-dragging');
      } else if (st === FLOW_STATE.VENUE_SHOWCASE) {
        this.venueOrbit.dragging = true;
        this.venueOrbit.lastX = e.clientX;
        this.venueOrbit.lastY = e.clientY;
        this.venueOrbit.idleResumeTimer = 2.8;
        document.body.classList.add('is-orbit-dragging');
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.studioOrbit.dragging) {
        const dx = e.clientX - this.studioOrbit.lastX;
        const dy = e.clientY - this.studioOrbit.lastY;
        this.studioOrbit.lastX = e.clientX;
        this.studioOrbit.lastY = e.clientY;
        this.studioOrbit.yaw -= dx * 0.0095;
        this.studioOrbit.pitch = THREE.MathUtils.clamp(this.studioOrbit.pitch + dy * 0.0045, -0.22, 0.58);
      } else if (this.venueOrbit.dragging) {
        const dx = e.clientX - this.venueOrbit.lastX;
        const dy = e.clientY - this.venueOrbit.lastY;
        this.venueOrbit.lastX = e.clientX;
        this.venueOrbit.lastY = e.clientY;
        this.venueOrbit.yaw -= dx * 0.0075;
        this.venueOrbit.pitch = THREE.MathUtils.clamp(this.venueOrbit.pitch + dy * 0.0055, 0.08, 1.15);
        this.venueOrbit.idleResumeTimer = 2.8;
      }
    });

    const endDrag = () => {
      if (this.studioOrbit.dragging || this.venueOrbit.dragging) {
        this.studioOrbit.dragging = false;
        this.venueOrbit.dragging = false;
        document.body.classList.remove('is-orbit-dragging');
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', endDrag);

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'menu') return;
        if (isInteractiveUiTarget(e.target)) return;
        const st = this.flow.state;
        if (st === FLOW_STATE.CHARACTER_STUDIO) {
          e.preventDefault();
          this.studioOrbit.targetDist = THREE.MathUtils.clamp(
            this.studioOrbit.targetDist + Math.sign(e.deltaY) * 0.28,
            1.42,
            4.55
          );
        } else if (st === FLOW_STATE.VENUE_SHOWCASE) {
          e.preventDefault();
          this.venueOrbit.targetDist = THREE.MathUtils.clamp(
            this.venueOrbit.targetDist + Math.sign(e.deltaY) * 1.45,
            6.5,
            28.5
          );
          this.venueOrbit.idleResumeTimer = 2.2;
        }
      },
      { passive: false }
    );
  }

  _createAimBeacon() {
    const group = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outer.rotation.x = -Math.PI / 2;

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.35, 1.4, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beam.position.y = 0.7;

    group.add(outer, beam);
    group.position.set(0, 0.025, -5.5);
    group.visible = false;
    this.scene.add(group);
    return group;
  }

  _initSparks() {
    // 1. Sharp 4-Point Anime Starburst Sparks!
    const starGeo = new THREE.OctahedronGeometry(0.062, 0);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(starGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.42, isStar: i % 2 === 0 });
    }

    // 2. Hardwood Floor Splinter / Debris Shards for Nail-the-Floor (釘地板) impacts!
    const shardGeo = new THREE.BoxGeometry(0.14, 0.036, 0.052);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x0b0f19 : i % 2 === 0 ? 0xf59e0b : 0xffedd5,
        transparent: true,
        opacity: 0,
      });
      const m = new THREE.Mesh(shardGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.floorDebris.push({
        mesh: m,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65,
      });
    }
  }

  // Generate crisp alternating Black-and-White Manga Speed-Line Spikes around screen edges!
  _initMangaSpeedLines() {
    const svg = this.hud?.mangaSvg || document.getElementById('manga-speed-svg');
    if (!svg) return;
    const ns = 'http://www.w3.org/2000/svg';
    const cx = 800;
    const cy = 450;
    const outerR = 1120;
    const spikeCount = 68;

    while (svg.firstChild) svg.removeChild(svg.firstChild);

    for (let i = 0; i < spikeCount; i++) {
      const ang = (i / spikeCount) * Math.PI * 2 + (i % 3) * 0.012;
      const isBlack = i % 2 === 0;
      const innerR = (isBlack ? 470 : 510) + ((i * 53) % 155);
      const halfSpread = isBlack ? 0.022 : 0.015;

      const xTip = cx + Math.cos(ang) * innerR;
      const yTip = cy + Math.sin(ang) * innerR;
      const xA = cx + Math.cos(ang - halfSpread) * outerR;
      const yA = cy + Math.sin(ang - halfSpread) * outerR;
      const xB = cx + Math.cos(ang + halfSpread) * outerR;
      const yB = cy + Math.sin(ang + halfSpread) * outerR;

      const poly = document.createElementNS(ns, 'polygon');
      poly.setAttribute(
        'points',
        `${xTip.toFixed(1)},${yTip.toFixed(1)} ${xA.toFixed(1)},${yA.toFixed(1)} ${xB.toFixed(1)},${yB.toFixed(1)}`
      );
      poly.setAttribute('fill', isBlack ? 'rgba(8, 11, 18, 0.92)' : 'rgba(255, 255, 255, 0.88)');
      svg.appendChild(poly);
    }
  }

  _triggerMangaSpeedLines() {
    const el = this.hud.mangaLines;
    if (!el) return;
    el.classList.remove('hidden', 'active');
    // Force reflow so rapid consecutive flashes replay cleanly for full 0.25s!
    void el.offsetWidth;
    el.classList.add('active');
    clearTimeout(this._mangaLineTimeout);
    this._mangaLineTimeout = setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('active');
    }, 260);
  }

  _spawnSparks(pos, colorHex = 0xfacc15, count = 16) {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.life <= 0) {
        s.mesh.position.copy(pos);
        s.mesh.material.color.setHex(colorHex);
        s.mesh.material.opacity = 1;
        s.mesh.visible = true;
        s.vel.set(
          (Math.random() - 0.5) * 7.2,
          (Math.random() - 0.05) * 6.8,
          (Math.random() - 0.5) * 7.2
        );
        s.maxLife = 0.34 + Math.random() * 0.26;
        s.life = s.maxLife;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  _spawnFloorSlamDebris(pos, count = 20) {
    let spawned = 0;
    for (const d of this.floorDebris) {
      if (d.life <= 0) {
        const ang = Math.random() * Math.PI * 2;
        const horiz = 2.6 + Math.random() * 5.6;
        d.mesh.position.set(pos.x + (Math.random() - 0.5) * 0.25, 0.08, pos.z + (Math.random() - 0.5) * 0.25);
        d.vel.set(Math.cos(ang) * horiz, 3.8 + Math.random() * 5.2, Math.sin(ang) * horiz);
        d.rotVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
        d.mesh.material.opacity = 1;
        d.mesh.visible = true;
        d.maxLife = 0.52 + Math.random() * 0.34;
        d.life = d.maxLife;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  _wireCallbacks() {
    this.player.onLeftClick = () => this._handleLeftClick();
    this.player.onLeftRelease = () => this._handleLeftRelease();
    this.player.onRightClick = () => this._handleRightClick();
    this.player.onShortTossKey = () => this._executeShortFloatToss();
    this.player.onOverhandReceive = () => this._handleOverhandReceive();
    this.player.onDiveKey = () => this._handleDiveKey();
    this.player.onWheelTip = (dir) => this._handleWheelTip(dir);
    this.player.onMouseMoveRaw = (dx, dy) => {
      if (this.wristPending) {
        this.wristPending.accumDx += dx;
        this.wristPending.accumDy += dy;
      }
    };
    this.player.onBlockTrigger = (success, reason) => {
      if (success) {
        this._setStatus('雙手起跳攔網（滯空強化）！滑鼠左右微調雙手位置');
      } else if (reason === 'offense') {
        this._showToast('目前為我方進攻回合，攔網僅限「防守方」使用！', '#f59e0b');
      } else if (reason === 'far') {
        this._showToast('請靠近球網（3米線內）再按 E 起跳攔網！', '#38bdf8');
      }
    };
    this.player.onApproachJump = (ratio) => {
      const bonusPct = Math.round(ratio * 20);
      this.rig.triggerExertion(0.65 + ratio * 0.35);
      this._showGrade('助跑起跳', `球速 +${bonusPct}%`, '#facc15');
    };
    this.player.onJumpTriggered = (isBlock) => {
      if (this.mode === 'story' && this.storyStage?.kneeMechanics?.enabled && !this.storyCutsceneActive) {
        this._consumeKneeDurability(this.storyStage.kneeMechanics.jumpCost || 6, isBlock ? '起跳攔網' : '起跳');
      }
    };
    this.player.onDiveTriggered = () => {
      if (this.mode === 'story' && this.storyStage?.kneeMechanics?.enabled && !this.storyCutsceneActive) {
        this._consumeKneeDurability(this.storyStage.kneeMechanics.diveCost || 9, '魚躍救球');
      }
    };
    this.player.onHardStopTriggered = () => {
      const stopCost = this.storyStage?.kneeMechanics?.stopCost || 0;
      if (this.mode === 'story' && this.storyStage?.kneeMechanics?.enabled && stopCost > 0 && !this.storyCutsceneActive) {
        this._consumeKneeDurability(stopCost, '急停變向');
      }
    };
    this.player.onKnockdown = (dur) => {
      this.audio.playCrowdGasp();
      this.triggerPortraitMood('sweat', 2.4);
      this._showToast(`💥 球速太快被震倒在地！起身緩衝 ${dur.toFixed(1)}s（按 C 低重心可穩穩撐住）`, '#fb7185');
    };
    this.player.onTacticKey = (k) => this._handleTacticKey(k);
    this.player.onDrillKey = (drill, heroGenderShortcut) => {
      if (this.mode === 'practice') {
        this.setPracticeDrill(drill);
      } else if (heroGenderShortcut) {
        // In Match mode, F1 = Male Hero / F2 = Female Hero!
        this.setHeroGender(heroGenderShortcut);
      }
    };
    this.player.onHeroSwitchKey = (gender) => this.setHeroGender(gender);
    this.player.onLockChange = (locked) => {
      if (this.storyCutsceneActive) return;
      if (!locked && this.flow.state === FLOW_STATE.PLAYING && this.phase !== 'MATCH_OVER' && this.phase !== 'STORY_CLIMAX') {
        this.paused = true;
        this.player.isGameActive = false;
        this.flow.toPaused();
        if (this.onPauseMenuRequest) this.onPauseMenuRequest();
      } else if (locked && this.flow.state === FLOW_STATE.PAUSED) {
        this.paused = false;
        this.player.isGameActive = this.mode !== 'menu' && this.phase !== 'MATCH_OVER';
        this.flow.resumePlaying();
      } else if (locked) {
        this.paused = false;
        this.player.isGameActive = this.mode !== 'menu' && this.phase !== 'MATCH_OVER';
      }
    };
    this.player.onLockError = () => {
      if (this.storyCutsceneActive) return;
      if (this.flow.state === FLOW_STATE.PLAYING && !this.paused && this.phase !== 'MATCH_OVER') {
        this._showToast('請再點一下畫面以鎖定滑鼠視角（按鍵已可直接操作）', '#38bdf8');
      }
    };
    this.player.onPauseEscape = () => {
      if (this.storyCutsceneActive) return;
      if (this.flow.state === FLOW_STATE.PLAYING && !this.paused && this.phase !== 'MATCH_OVER') {
        this.paused = true;
        this.player.isGameActive = false;
        this.flow.toPaused();
        if (this.onPauseMenuRequest) this.onPauseMenuRequest();
      }
    };

    this.ball.onNetHit = (hitPos) => {
      this.court.triggerNetWobble(hitPos);
      if (this.phase === 'RALLY') this.audio.playCrowdGasp();
    };
    this.ball.onFloorHit = (impactPos) => this._handleBallFloorHit(impactPos);
    // Speed-scaled floor-slam camera vibration & explosive floor sparks!
    this.ball.onFloorBounce = (impactPos, impactSpeed, isSpikeSlam, isFirstBounce) => {
      if (this.mode === 'menu' || impactSpeed < 3.2) return;
      const dist = impactPos.distanceTo(this.player.pos);
      const distAtten = THREE.MathUtils.clamp(1.22 - dist * 0.032, 0.55, 1.22);
      const spdFactor = THREE.MathUtils.clamp((impactSpeed - 3.5) / 13.5, 0.12, 1.85);
      const slamMult = isSpikeSlam ? 1.45 : isFirstBounce ? 1.0 : 0.65;
      const amp = (0.018 + spdFactor * 0.068) * slamMult * distAtten;
      const dur = 0.10 + spdFactor * 0.10 + (isSpikeSlam ? 0.07 : 0);
      const pitchKick = isSpikeSlam ? -(0.025 + spdFactor * 0.03) * distAtten : 0;
      this.player.triggerShake(amp, dur, pitchKick);
      if (isSpikeSlam || spdFactor > 0.85) {
        this.fovPunch = Math.max(this.fovPunch, (1.2 + spdFactor * 1.6) * distAtten);
        this._spawnSparks(impactPos, isSpikeSlam ? 0xff6b00 : 0x38bdf8, isSpikeSlam ? 26 : 12);
        this._spawnSparks(impactPos, 0xffffff, isSpikeSlam ? 12 : 4);
        this._spawnFloorSlamDebris(impactPos, isSpikeSlam ? 22 : 8);
      }
    };

    this.ai.onAITouch = (team, role, label) => {
      this.lastHumanHitRole = null;
      if (role === 'block') {
        this.activeTeamSide = team;
        this.teamTouches = 0;
        this._updateTouchDots();
        this._spawnSparks(this.ball.pos, team === 'player' ? 0xfacc15 : 0xf43f5e, 16);
        if (team === 'player') {
          const sOpt = this.ai.setter?.mesh?.options || {};
          this.triggerAnimeCutIn(
            {
              gender: sOpt.gender || 'male',
              hairColor: sOpt.hairColor || 0x181c2a,
              eyeColor: sOpt.eyeColor || '#0284c7',
              skinHex: sOpt.skinHex || '#eed0bc',
            },
            'fierce',
            `隊友攔網 #${sOpt.number || 2}`,
            'SHUT DOWN!!',
            label || '阿翔銅牆鐵壁攔網！✋',
            '#38bdf8'
          );
          this.triggerPortraitMood('fierce', 1.8);
        }
      } else if (role === 'setter_overnet') {
        this._registerTouch(team, 'setter');
        this._showToast('⚠️ 舉球用力過猛直接過網！快回防準備攔網／接球！', '#fb7185');
        this.triggerPortraitMood('sweat', 1.8);
      } else {
        this._registerTouch(team, role);
        if (team === 'player' && role === 'spike') {
          this._spawnSparks(this.ball.pos, 0xff6b00, 18);
          this._spawnSparks(this.ball.pos, 0xfacc15, 10);
          this.triggerPortraitMood('fierce', 1.6);
        }
      }
      this._setStatus(label);
    };
  }

  _createEmptyStoryState() {
    return {
      spikePowerMult: 1.0,
      cutSpinMult: 1.0,
      midEventTriggered: false,
      personalPoints: 0,
      personalGoalNotified: false,
      spinPerfectCount: 0,
      kneeDurability: 100,
      kneeMax: 100,
      kneeWarned: false,
      kneeBreathTimer: 0,
      climaxTriggered: false,
      climaxState: null,
      buffLabel: '',
      isDebuff: false,
    };
  }

  _resetStoryRuntime() {
    this.storyStage = null;
    this.storyCutsceneActive = false;
    this.timeScale = 1.0;
    this.storyState = this._createEmptyStoryState();
    this.storyUI?.hideAll();
    this.court?.clearOfficialsOverlay();
    if (this._savedStoryTimeOfDay !== undefined && this._savedStoryTimeOfDay !== null) {
      this.env?.setTimeOfDay(this._savedStoryTimeOfDay);
      this._savedStoryTimeOfDay = null;
    }
    if (this._savedStoryWeather !== undefined && this._savedStoryWeather !== null) {
      this.env?.setWeather(this._savedStoryWeather);
      this._savedStoryWeather = null;
    }
    this.player.speedMult = 1.0;
    this.player.storyJumpMult = 1.0;
    this.player.staminaRegenMult = 1.0;
    this._baseTimingWindowScale = 1.0;
    this.reticle.setTimingWindowScale(1.0);
    this.ai.setCustomDifficulty(null);
    this.ai.setSetterAccuracyProfile(null);
    this.flow.targetScore = 15;
    this.flow.winByTwo = true;
    this.targetScore = 15;
    if (this.colorGradePass?.uniforms) {
      this.colorGradePass.uniforms.uSunsetBoost.value = 0.0;
      this.colorGradePass.uniforms.uDesaturate.value = 0.0;
    }
    if (this.hud.storyObjectiveBar) this.hud.storyObjectiveBar.classList.add('hidden');
    if (this.hud.storyBuffBadge) this.hud.storyBuffBadge.classList.add('hidden');
    if (this.hud.kneeStatusWrap) this.hud.kneeStatusWrap.classList.add('hidden');
    if (this.hud.kneePainVignette) {
      this.hud.kneePainVignette.classList.add('hidden');
      this.hud.kneePainVignette.style.opacity = '0';
    }
  }

  openStorySelect() {
    this._resetStoryRuntime();
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.ai?.setAllHidden?.(); // Title Screen Spotlight: Hide all teammates & opponents, show ONLY Hero!
    this.heroShowcase.root.visible = true;
    this.showcaseBall.visible = true;
    this.flow.toStorySelect();
  }

  async startStoryStage(stageId) {
    const stage = getStageById(stageId);
    if (!stage) return;

    this._resetStoryRuntime();
    this.audio.init();
    this.audio.startAmbience();
    this.audio.startBGM();
    this.retinalGlare?.clear();
    this.audio.setMatchPoint(false);
    this.flow.resetStats();

    this.storyStage = stage;
    this.mode = 'story';
    this.paused = false;
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.mvpCameraState.active = false;
    this.heroShowcase.root.visible = false;
    this.showcaseBall.visible = false;
    this.ball.mesh.visible = true;
    this.ball.shadowMesh.visible = true;
    this.rig.root.visible = true;

    // Configure Venue, Story Time-of-Day, Match Officials (預賽主副審 / 準決賽與決賽主副審＋司線員＋三席裁判) & Sunset Mood
    if (stage.venue && this.court.venueId !== stage.venue) {
      this.court.setVenue(stage.venue);
    }
    this.court.setOfficialsOverlay(stage.officials || null);
    this._syncVenueEnvironment(true);
    if (stage.timeOfDay) {
      this._savedStoryTimeOfDay = this.env.timeOfDay;
      this.env.setTimeOfDay(stage.timeOfDay);
    }
    if (stage.weather) {
      this._savedStoryWeather = this.env.weather;
      this.env.setWeather(stage.weather);
    }
    this._rollMatchEnvironment(true);
    if (this.colorGradePass?.uniforms) {
      this.colorGradePass.uniforms.uSunsetBoost.value = stage.sunsetBoost || 0.0;
      this.colorGradePass.uniforms.uDesaturate.value = 0.0;
    }

    // Configure Stage Rules & Custom AI
    this.targetScore = stage.targetScore || 15;
    this.flow.targetScore = this.targetScore;
    this.flow.winByTwo = stage.winByTwo !== false;
    this.playerScore = stage.startScore?.player ?? 0;
    this.oppScore = stage.startScore?.opp ?? 0;
    this.servingTeam = stage.servingTeam || 'player';
    this.lastHumanHitRole = null;

    this.ai.regenerateTeamRoster(this.teamMode);
    this.ai.setAllVisible();
    this.ai.setCustomDifficulty(stage.aiConfig, getStoryAIStatTier(stage.id));
    this.ai.applyStoryAceAndFloors(stage);
    this.ai.setSetterAccuracyProfile(this._getStorySetterProfile(stage));
    this.player.applyHeroStats(this.getActiveHeroStats());
    this.player.stamina = this.player.maxStamina;

    // Apply Initial Buffs / Debuffs & Permanent Chapter Passives (1.6 Cut-Spin, 2.3 Girlfriend Cheer, 2.7 Rainy Resolve)
    if (stage.initialBuffs) {
      const mergedBuff = { ...stage.initialBuffs };
      if (this.storyProgress.hasSkill('cut_spin_mastery') && (stage.chapterId === 2 || stage.actId >= 3)) {
        mergedBuff.cutSpinMult = Math.max(mergedBuff.cutSpinMult || 1.0, 1.15);
      }
      if (this.storyProgress.hasSkill('girlfriend_cheer_buff') && stage.chapterId === 2) {
        mergedBuff.staminaRegenMult = Math.max(mergedBuff.staminaRegenMult || 1.0, 1.22);
        mergedBuff.perfectWindowMult = Math.max(mergedBuff.perfectWindowMult || 1.0, 1.12);
      }
      if (this.storyProgress.hasSkill('rainy_night_resolve') && stage.chapterId === 2) {
        mergedBuff.speedMult = Math.max(mergedBuff.speedMult || 1.0, 1.06);
        mergedBuff.spikePowerMult = Math.max(mergedBuff.spikePowerMult || 1.0, 1.07);
        mergedBuff.jumpMult = Math.max(mergedBuff.jumpMult || 1.0, 1.05);
        mergedBuff.cutSpinMult = Math.max(mergedBuff.cutSpinMult || 1.0, 1.08);
      }
      this._applyStoryBuffs(mergedBuff);
    }
    if (stage.kneeMechanics?.enabled) {
      this.storyState.kneeMax = stage.kneeMechanics.maxDurability || 100;
      this.storyState.kneeDurability = stage.kneeMechanics.initialDurability ?? this.storyState.kneeMax;
    }

    // Prepare HUD
    this.hud.root.classList.remove('hidden');
    this.hud.practiceBar.classList.add('hidden');
    this.hud.modeBadge.textContent = stage.spinDrillGoal
      ? `劇情 ${stage.code} • 切球特訓`
      : stage.isChapterFinale
      ? `劇情 ${stage.code} • 最終決賽`
      : `劇情 ${stage.code} • ${stage.targetScore}分制`;
    this._updateScoreUI();
    this._updateStoryHUD();
    this._setupNextRally();
    this.flow.toPlaying('story');

    // Run Pre-Match Story Cutscene Dialogue!
    this.storyCutsceneActive = true;
    this.player.isGameActive = false;
    this.player.unlockPointer();
    await this.storyUI.playScript(stage.introDialogue, this.heroProfile, {
      finishLabel: '進入賽場',
      heroCallname: stage.heroCallname,
      kneeTape: Boolean(stage.kneeMechanics?.enabled),
    });

    // Guard in case user navigated away during cutscene
    if (this.mode !== 'story' || this.storyStage?.id !== stage.id) return;

    // Stage 1.2 Pre-Match Awakening: Senior hands over 《系隊祖傳考古題》 right before the match!
    if (stage.preMatchUpgradeBuffs) {
      this._applyStoryBuffs(stage.preMatchUpgradeBuffs);
      this.storyState.midEventTriggered = true;
      this._spawnSparks(this.player.pos.clone().add(new THREE.Vector3(0, 1.5, -1.2)), 0xfacc15, 28);
      this.triggerPortraitMood('fierce', 3.0);
    }

    if (stage.introEventBanner) {
      await this.storyUI.showEventBanner(stage.introEventBanner, 2600);
      if (this.mode !== 'story' || this.storyStage?.id !== stage.id) return;
    }

    this.storyCutsceneActive = false;
    this.player.isGameActive = true;
    if (stage.spinDrillGoal) {
      this._setupNextRally();
    }
    this.player.lockPointer();
  }

  _getStorySetterProfile(stage) {
    if (!stage) {
      return { tier: 'official', horizErr: 0.35, heightErr: 0.30, overNetProb: 0.015, disableOverNet: false };
    }
    const id = stage.id;
    // High School Wild Court (1.1 ~ 1.2): ±1.5m horiz, ±0.8m height, 25% over-net error!
    if (id === '1-1' || id === '1-2') {
      return { tier: 'wild', horizErr: 1.5, heightErr: 0.8, overNetProb: 0.25, disableOverNet: false };
    }
    // Early University Dept Team (1.3 ~ 1.5): ±0.8m horiz, ±0.5m height, 10% over-net error!
    if (id === '1-3' || id === '1-4' || id === '1-5') {
      return { tier: 'early_uni', horizErr: 0.8, heightErr: 0.5, overNetProb: 0.10, disableOverNet: false };
    }
    // Inter-Dept Cup Official (1.6 ~ 1.11): ±0.35m horiz, ±0.30m height, <2% over-net error (0% in 1.6 drill)!
    return {
      tier: 'official',
      horizErr: 0.35,
      heightErr: 0.30,
      overNetProb: stage.spinDrillGoal ? 0.0 : 0.015,
      disableOverNet: Boolean(stage.spinDrillGoal),
    };
  }

  _applyStoryBuffs(buff) {
    if (!buff) return;
    this.player.speedMult = buff.speedMult ?? 1.0;
    this.player.storyJumpMult = buff.jumpMult ?? 1.0;
    this.player.staminaRegenMult = buff.staminaRegenMult ?? 1.0;
    this.storyState.spikePowerMult = buff.spikePowerMult ?? 1.0;
    this.storyState.cutSpinMult = buff.cutSpinMult ?? 1.0;
    this._baseTimingWindowScale = buff.perfectWindowMult ?? 1.0;
    this.reticle.setTimingWindowScale(this._baseTimingWindowScale * this.player.getFatigueMetrics().timingWindowMult);
    this.storyState.buffLabel = buff.label || '';
    this.storyState.isDebuff = Boolean(buff.isDebuff);
    this._updateStoryHUD();
  }

  _updateStoryHUD() {
    const isStory = this.mode === 'story' && this.storyStage;
    if (!isStory) {
      if (this.hud.storyObjectiveBar) this.hud.storyObjectiveBar.classList.add('hidden');
      if (this.hud.storyBuffBadge) this.hud.storyBuffBadge.classList.add('hidden');
      if (this.hud.kneeStatusWrap) this.hud.kneeStatusWrap.classList.add('hidden');
      return;
    }

    const stage = this.storyStage;

    // 1. Buff / Status Badge
    if (this.hud.storyBuffBadge) {
      if (this.storyState.buffLabel) {
        this.hud.storyBuffBadge.classList.remove('hidden');
        this.hud.storyBuffBadge.textContent = this.storyState.buffLabel;
        this.hud.storyBuffBadge.classList.toggle('is-debuff', this.storyState.isDebuff);
        this.hud.storyBuffBadge.classList.toggle(
          'is-awakened',
          !this.storyState.isDebuff && (stage.id === '1-2' || this.storyState.cutSpinMult > 1.05)
        );
      } else {
        this.hud.storyBuffBadge.classList.add('hidden');
      }
    }

    // 2. Mission Objective Bar across all special stages
    if (this.hud.storyObjectiveBar && this.hud.storyObjectiveText) {
      if (stage.spinDrillGoal) {
        const done = this.storyState.spinPerfectCount >= stage.spinDrillGoal;
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.toggle('goal-complete', done);
        this.hud.storyObjectiveText.textContent = `🌀 特訓目標：側旋／上旋 Perfect 切球 ${this.storyState.spinPerfectCount} / ${stage.spinDrillGoal}（失敗無懲罰・無限次嘗試）`;
      } else if (stage.personalScoreGoal) {
        const done = this.storyState.personalPoints >= stage.personalScoreGoal;
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.toggle('goal-complete', done);
        this.hud.storyObjectiveText.textContent = done
          ? `✅ 個人得分 ${this.storyState.personalPoints} / ${stage.personalScoreGoal} 達成！帶領球隊拿下 ${stage.targetScore} 分！`
          : `🎯 任務目標：個人直接得分 ${this.storyState.personalPoints} / ${stage.personalScoreGoal} ｜ 帶領球隊贏得 ${stage.targetScore} 分`;
      } else if (stage.id === '1-1') {
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.remove('goal-complete');
        this.hud.storyObjectiveText.textContent = `🌅 高中野場入門：先打滿 ${stage.targetScore} 分即過關（AI 極慢速・不會攔網）`;
      } else if (stage.id === '1-2') {
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.toggle('goal-complete', true);
        this.hud.storyObjectiveText.textContent = `📘 考古題覺醒中！擊敗學長拿滿 ${stage.targetScore} 分獲勝！`;
      } else if (stage.scriptedLossMode === 'prelim_elimination') {
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.remove('goal-complete');
        this.hud.storyObjectiveText.textContent = `⚔️ 大二首度正式系際盃預賽（劇情推進戰・盡情體驗高強度對決）`;
      } else if (stage.scriptedLossMode === 'rival_wall') {
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.remove('goal-complete');
        this.hud.storyObjectiveText.textContent = `⚔️ 大三總決賽：宿敵黑川初登場！（劇情激戰至決勝分）`;
      } else if (stage.id === '1-10') {
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.remove('goal-complete');
        this.hud.storyObjectiveText.textContent = `🔥 宿敵復仇戰：善用切球變線避開黑川攔網，15 分制擊敗宿敵！`;
      } else if (stage.missionLabel) {
        this.hud.storyObjectiveBar.classList.remove('hidden');
        this.hud.storyObjectiveBar.classList.remove('goal-complete');
        this.hud.storyObjectiveText.textContent = `🎯 關卡任務：${stage.missionLabel}`;
      } else {
        this.hud.storyObjectiveBar.classList.add('hidden');
      }
    }

    // 3. Act 4 (1.9 / 1.10 / 1.11) Right Knee Durability Status Bar
    if (this.hud.kneeStatusWrap) {
      const showKnee = Boolean(stage.kneeMechanics?.enabled);
      this.hud.kneeStatusWrap.classList.toggle('hidden', !showKnee);
      if (showKnee) {
        const pct = Math.max(0, Math.min(100, Math.round((this.storyState.kneeDurability / this.storyState.kneeMax) * 100)));
        if (this.hud.kneeFill) this.hud.kneeFill.style.width = `${pct}%`;
        if (this.hud.kneePct) this.hud.kneePct.textContent = `${pct}%`;
        this.hud.kneeStatusWrap.classList.toggle('knee-warn', pct <= 50 && pct > 25);
        this.hud.kneeStatusWrap.classList.toggle('knee-critical', pct <= 25);
      }
    }
  }

  _consumeKneeDurability(cost, actionLabel = '') {
    if (this.mode !== 'story' || !this.storyStage?.kneeMechanics?.enabled || this.storyState.climaxTriggered) return;
    const km = this.storyStage.kneeMechanics;
    const floorMin = km.canBreak ? 0 : 18; // Non-fatal stages (1.9 / 1.10) never break the knee!
    this.storyState.kneeDurability = Math.max(floorMin, this.storyState.kneeDurability - cost);
    this._updateStoryHUD();

    const pct = (this.storyState.kneeDurability / this.storyState.kneeMax) * 100;
    if (km.canBreak && pct <= (km.warnThreshold || 45) && !this.storyState.kneeWarned) {
      this.storyState.kneeWarned = true;
      this.triggerPortraitMood('pain', 2.8);
      this.audio.playBreathingGasp(0.85);
      this._showToast('⚠️ 右膝舊傷傳來劇烈抽痛！耐久度已跌破警戒線…', '#ef4444');
    } else if (km.canBreak && pct <= 25) {
      this.triggerPortraitMood('pain', 1.8);
      this.audio.playBreathingGasp(1.0);
    }

    // Trigger Mid-Match Collapse & Hospital Climax in 1.11 as soon as knee durability hits 0!
    if (km.canBreak && this.storyState.kneeDurability <= 0 && actionLabel) {
      this._triggerChapterFinaleClimax();
    }
  }

  async _handleStage16DrillCleared() {
    if (this.storyState.climaxTriggered || !this.storyStage) return;
    this.storyState.climaxTriggered = true;
    this.storyCutsceneActive = true;
    this.phase = 'MATCH_OVER';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.audio.playEndMatchWhistle();
    this.court.triggerCrowdCheer(1.6);
    this._enterMvpCamera(true);

    // Persist permanent cut_spin_mastery skill, award Story Training Points, & unlock 1.7!
    this.storyProgress.markStageCleared(this.storyStage.id);
    const earnedStatPoints = this.heroStats.awardStageClear(this.storyStage.id);
    if (this.onStoryProgressChange) this.onStoryProgressChange();

    await new Promise((r) => setTimeout(r, 650));
    if (this.mode !== 'story' || this.storyStage?.id !== '1-6') return;

    if (this.storyStage.victoryDialogue) {
      await this.storyUI.playScript(this.storyStage.victoryDialogue, this.heroProfile, {
        heroCallname: this.storyStage.heroCallname,
      });
    }
    if (this.mode !== 'story' || this.storyStage?.id !== '1-6') return;

    if (this.storyStage.victoryEventBanner) {
      await this.storyUI.showEventBanner(this.storyStage.victoryEventBanner, 2800);
    }
    if (this.mode !== 'story' || this.storyStage?.id !== '1-6') return;

    this.storyCutsceneActive = false;
    const summary = this.flow.toMatchResult(true, this.storyState.spinPerfectCount, 0);
    summary.isStory = true;
    summary.stageId = this.storyStage.id;
    summary.stageCode = this.storyStage.code;
    summary.stageTitle = this.storyStage.title;
    summary.storyCleared = true;
    summary.skillUnlocked = '切球旋轉弧度 +15%・球速永久 +15%';
    summary.nextStageId = getNextStageId(this.storyStage.id);
    summary.earnedStatPoints = earnedStatPoints;
    summary.availableStatPoints = this.heroStats.getAvailablePoints();
    if (this.onMatchOver) this.onMatchOver(summary);
  }

  async _handleScriptedLossStage() {
    if (this.storyState.climaxTriggered || !this.storyStage) return;
    const stage = this.storyStage;
    this.storyState.climaxTriggered = true;
    this.storyCutsceneActive = true;
    this.phase = 'MATCH_OVER';
    this.player.isGameActive = false;
    this.player.unlockPointer();

    // Ensure canonical dramatic final scoreline on scoreboard for scripted story beats!
    if (stage.scriptedLossMode === 'rival_wall') {
      this.playerScore = Math.min(13, Math.max(this.playerScore, 13));
      this.oppScore = 15;
      this.triggerAnimeCutIn(
        { gender: 'male', hairColor: '#181c2a', eyeColor: '#ef4444', skinHex: '#fde0c8', jerseyPreset: 'navy_cyan' },
        'fierce',
        '宿敵王牌・黑川 #4',
        'SHUT DOWN!!',
        '這道高牆，你今年還過不去！✋',
        '#ef4444'
      );
    } else if (stage.scriptedLossMode === 'prelim_elimination') {
      if (this.oppScore < 15) this.oppScore = 15;
      if (this.playerScore > 12) this.playerScore = 8;
    }
    this._updateScoreUI();

    this.audio.playEndMatchWhistle();
    this._enterMvpCamera(false);

    // Scripted progression battles ALWAYS clear, award Training Points, & unlock the next stage (zero softlock!)
    this.storyProgress.markStageCleared(stage.id);
    const earnedStatPoints = this.heroStats.awardStageClear(stage.id);
    if (this.onStoryProgressChange) this.onStoryProgressChange();

    await new Promise((r) => setTimeout(r, 800));
    if (this.mode !== 'story' || this.storyStage?.id !== stage.id) return;

    if (stage.scriptedOutcomeDialogue) {
      await this.storyUI.playScript(stage.scriptedOutcomeDialogue, this.heroProfile, {
        heroCallname: stage.heroCallname,
        kneeTape: Boolean(stage.kneeMechanics?.enabled),
      });
    }
    if (this.mode !== 'story' || this.storyStage?.id !== stage.id) return;

    this.storyCutsceneActive = false;
    const summary = this.flow.toMatchResult(false, this.playerScore, this.oppScore);
    summary.isStory = true;
    summary.stageId = stage.id;
    summary.stageCode = stage.code;
    summary.stageTitle = stage.title;
    summary.storyCleared = true;
    summary.scriptedProgression = true;
    summary.nextStageId = getNextStageId(stage.id);
    summary.earnedStatPoints = earnedStatPoints;
    summary.availableStatPoints = this.heroStats.getAvailablePoints();
    if (this.onMatchOver) this.onMatchOver(summary);
  }

  /**
   * Story 1.11 Mid-Match Collapse & White Hospital Ward Finale:
   * Slow-mo airborne spike -> Crisp Knee Snap SFX -> Instant B&W Freeze + Kneeling Collapse ->
   * Darkhorse scores & Referee stops play -> Medics/Teammates rush in ->
   * Fade-to-Black + Ambulance Siren & ECG Monitor Beeps -> White Hospital Ward (Right-Leg Cast + Sunset Window) ->
   * Juniors & Manager Wake-Up Dialogue -> Memory Montage & Epilogue -> Unlock 「永遠的猴哥」!
   */
  async _triggerChapterFinaleClimax() {
    if (this.storyState.climaxTriggered || !this.storyStage) return;
    const stage = this.storyStage;
    const stageId = stage.id;
    this.storyState.climaxTriggered = true;
    this.storyCutsceneActive = true;
    this.phase = 'STORY_CLIMAX';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.wristPending = null;
    this.storyState.kneeDurability = 0;
    this._updateStoryHUD();
    this.hud.root.classList.add('hidden');
    if (this.hud.kneePainVignette) {
      this.hud.kneePainVignette.classList.add('hidden');
      this.hud.kneePainVignette.style.opacity = '0';
    }

    // Dark-horse opponent capitalizes on the injury collapse!
    this.oppScore = Math.max(this.oppScore + 1, this.playerScore + 1);
    this._updateScoreUI();

    const hx = THREE.MathUtils.clamp(this.player.pos.x, -2.8, 2.8);
    const hz = THREE.MathUtils.clamp(this.player.pos.z, 1.8, 5.2);
    const heroPos = new THREE.Vector3(hx, 0, hz);

    // Phase 1: Dramatic Slow-Motion Mid-Air Snap (0.85s)
    this.timeScale = 0.12;
    this._triggerMangaSpeedLines();
    this.audio.duckBGM(3.5, 0.08);
    this.storyState.climaxState = {
      phase: 'slowmo',
      t: 0,
      heroPos,
      startCamPos: this.camera.position.clone(),
      startLook: this.camera.position.clone().add(this.player.getForwardDirection().multiplyScalar(4.0)),
    };

    await new Promise((r) => setTimeout(r, 850));
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    // Phase 2: Crisp Knee Rupture Snap + Instant Black-and-White Freeze Frame + Single-Knee Collapse!
    this.timeScale = 0.0;
    this.audio.playKneeSnap();
    if (this.colorGradePass?.uniforms) {
      this.colorGradePass.uniforms.uDesaturate.value = 1.0;
    }

    this.rig.root.visible = false;
    this.aimBeacon.visible = false;
    this.ball.updateStrikePointIndicator(false);
    this.heroShowcase.root.visible = true;
    this.heroShowcase.root.position.copy(heroPos);
    this.heroShowcase.setExpression('sweat');
    this.heroShowcase.pose = 'kneel_injury';
    this.heroShowcase.poseTimer = 999;

    this.storyState.climaxState = {
      phase: 'freeze',
      t: 0,
      heroPos,
      startCamPos: this.camera.position.clone(),
      startLook: heroPos.clone().add(new THREE.Vector3(0, 0.9, 0)),
    };

    await new Promise((r) => setTimeout(r, 1500));
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    // Phase 3: Referee Stops Play & Teammates/Medics Rush Onto Court!
    this.storyState.climaxState.phase = 'rush';
    this.timeScale = 1.0;
    this.audio.playWhistle(true);

    await this.storyUI.playScript(stage.collapseDialogue, this.heroProfile, {
      allowSkip: false,
      heroCallname: stage.heroCallname,
      kneeTape: true,
    });
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    // Phase 4: Fade to Black + Ambulance Siren & Hospital Monitor Beeps!
    this.retinalGlare?.clear();
    this.audio.setMatchPoint(false);
    this.audio.setBgmPhase('intro');
    this.audio.stopBGM();
    this.storyUI.showHospitalBlackout('……救護車鳴笛聲漸遠……醫院心電監測儀滴答作響……');
    this.audio.playAmbulanceAndHospitalBeep();

    await new Promise((r) => setTimeout(r, 2700));
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    // Phase 5: Brighten into White Hospital Ward (Left: Hero in bed w/ right-leg cast; Right: Juniors + Manager + Senior side-by-side)
    this.storyUI.showHospitalWard(true, true);
    await new Promise((r) => setTimeout(r, 700));
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    await this.storyUI.playScript(stage.hospitalDialogue, this.heroProfile, {
      allowSkip: false,
      heroCallname: stage.heroCallname,
      hospitalMode: true,
      rightCast: ['junior', 'manager', 'senior'],
      finishLabel: '迎向終章',
    });
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    // Phase 6: Sunset Ward Epilogue Narration & Memory Montage + Unlock 「永遠的猴哥」!
    this.storyProgress.markStageCleared(stageId);
    const earnedStatPoints = this.heroStats.awardStageClear(stageId);
    this._renderHeroPortrait();
    if (this.onStoryProgressChange) this.onStoryProgressChange();

    const ep = stage.epilogue;
    const titleName = STORY_TITLES.eternal_monkey_bro.name;
    await this.storyUI.showEpilogue({
      chapterTag: ep.chapterTag,
      title: ep.title,
      narration: ep.narration,
      memories: ep.memories || [],
      badgeText: `🏆 稱號解鎖：【${titleName}】`,
    });
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    await this.storyUI.showEventBanner(
      {
        kicker: 'TITLE UNLOCKED • 第一章全破紀念',
        title: `🏆 解鎖稱號【${titleName}】`,
        subtitle: '比賽雖因傷遺憾落敗，但任務【完成比賽】圓滿達成！',
        stats: ['✅ 第一章：排球猴的一生 完', '🔒 第二章（4.0★~6.0★）敬請期待'],
      },
      2900
    );
    if (this.mode !== 'story' || this.storyStage?.id !== stageId) return;

    // Show Story Match Result: Match Defeat (injury), Mission 【完成比賽】 Cleared!
    this.storyUI.hideHospitalScene();
    this.phase = 'MATCH_OVER';
    this.storyCutsceneActive = false;
    this.storyState.climaxState = null;
    if (this.colorGradePass?.uniforms) {
      this.colorGradePass.uniforms.uDesaturate.value = 0.0;
      this.colorGradePass.uniforms.uSunsetBoost.value = 0.95;
    }
    const summary = this.flow.toMatchResult(false, this.playerScore, this.oppScore);
    summary.isStory = true;
    summary.stageId = stage.id;
    summary.stageCode = stage.code;
    summary.stageTitle = stage.title;
    summary.storyCleared = true;
    summary.nextStageId = null;
    summary.unlockedTitle = titleName;
    summary.earnedStatPoints = earnedStatPoints;
    summary.availableStatPoints = this.heroStats.getAvailablePoints();
    if (this.onMatchOver) this.onMatchOver(summary);
  }

  async _handleStoryMatchFinished(playerWon, _scoreEval) {
    const stage = this.storyStage;
    if (!stage) return;

    // Stage 1.3 special win condition: must win 15 pts AND score >= 3 personal direct points!
    const personalGoal = stage.personalScoreGoal || 0;
    const metPersonalGoal = !personalGoal || this.storyState.personalPoints >= personalGoal;
    const stageCleared = playerWon && metPersonalGoal;

    this.storyCutsceneActive = true;
    let lines;
    let earnedStatPoints = 0;
    if (stageCleared) {
      this.storyProgress.markStageCleared(stage.id);
      earnedStatPoints = this.heroStats.awardStageClear(stage.id);
      if (this.onStoryProgressChange) this.onStoryProgressChange();
      lines = stage.victoryDialogue || [];
    } else if (playerWon && !metPersonalGoal) {
      lines = stage.defeatGoalMissedDialogue || stage.defeatDialogue || [];
    } else {
      lines = stage.defeatDialogue || [];
    }

    await new Promise((r) => setTimeout(r, 700));
    if (this.phase !== 'MATCH_OVER' || this.mode !== 'story') return;

    // Chapter 2 Finale (2.10) Championship Golden Spike Overlap Cut-In!
    if (stageCleared && stage.id === '2-10') {
      this.triggerAnimeCutIn(
        this.heroProfile,
        'fierce',
        'NATIONAL B-LEAGUE CHAMPION!!',
        'GOLDEN SPIKE!!',
        '那一跳——與國中電視裡的金色重扣完美重疊！！',
        '#facc15'
      );
      this.court.triggerCrowdCheer(2.2, true);
      await new Promise((r) => setTimeout(r, 1300));
      if (this.phase !== 'MATCH_OVER' || this.mode !== 'story') return;
    }

    if (lines.length > 0) {
      await this.storyUI.playScript(lines, this.heroProfile, {
        heroCallname: stage.heroCallname,
        kneeTape: Boolean(stage.kneeMechanics?.enabled),
        rightCast:
          stageCleared && stage.id === '2-10' ? ['father', 'mother', 'girlfriend'] : null,
        finishLabel: stageCleared && stage.id === '2-10' ? '迎向青春終章' : '繼續',
      });
    }
    if (this.phase !== 'MATCH_OVER' || this.mode !== 'story') return;

    // Chapter 2 Finale Epilogue Memory Montage & Unlock 「乙組傳奇王牌」 Title!
    let unlockedTitleName = null;
    if (stageCleared && stage.id === '2-10' && stage.epilogue) {
      const ep = stage.epilogue;
      unlockedTitleName = STORY_TITLES.b_league_legend.name;
      this._renderHeroPortrait();
      await this.storyUI.showEpilogue({
        chapterTag: ep.chapterTag,
        title: ep.title,
        narration: ep.narration,
        memories: ep.memories || [],
        badgeText: `👑 稱號解鎖：【${unlockedTitleName}】`,
      });
      if (this.phase !== 'MATCH_OVER' || this.mode !== 'story') return;

      await this.storyUI.showEventBanner(
        {
          kicker: 'TITLE UNLOCKED • 第二章全破紀念',
          title: `👑 解鎖稱號【${unlockedTitleName}】`,
          subtitle: '全國乙組冠軍制霸！夢想、家人的理解與身旁的妳，共同躍出最耀眼的高度！',
          stats: ['✅ 第二章：熱血乙組！青春的起跳線 完', '🔒 第三章（4.5★~6.0★）敬請期待'],
        },
        3000
      );
      if (this.phase !== 'MATCH_OVER' || this.mode !== 'story') return;
    }

    this.storyCutsceneActive = false;
    const summary = this.flow.toMatchResult(stageCleared, this.playerScore, this.oppScore);
    summary.isStory = true;
    summary.stageId = stage.id;
    summary.stageCode = stage.code;
    summary.stageTitle = stage.title;
    summary.storyCleared = stageCleared;
    summary.goalMissed = playerWon && !metPersonalGoal;
    summary.personalPoints = this.storyState.personalPoints;
    summary.personalScoreGoal = personalGoal;
    summary.nextStageId = stageCleared ? getNextStageId(stage.id) : null;
    summary.unlockedTitle = unlockedTitleName;
    summary.earnedStatPoints = earnedStatPoints;
    summary.availableStatPoints = this.heroStats.getAvailablePoints();
    if (this.onMatchOver) this.onMatchOver(summary);
  }

  // === Public API for Menus & GameFlowManager ===
  /**
   * Returns player's unified 4-Attribute cultivated stats (Lv.1 ~ Lv.15, Attack / Defense / Jump / Stamina)
   * used consistently across both Story Mode & Free Match (free Reset Points lets players test builds anytime!).
   */
  getHighestClearedStar() {
    if (typeof this.storyProgress?.getHighestClearedStar === 'function') {
      return this.storyProgress.getHighestClearedStar();
    }
    const cleared = this.storyProgress?.data?.clearedStages;
    if (!Array.isArray(cleared) || cleared.length === 0) return 1.0;
    let best = 1.0;
    for (const sid of cleared) {
      const st = getStageById(sid);
      if (st && typeof st.difficultyStars === 'number' && st.difficultyStars > best) {
        best = st.difficultyStars;
      }
    }
    return best;
  }

  openTutorial() {
    this._resetStoryRuntime();
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.ai?.setAllHidden?.();
    this.heroShowcase.root.visible = true;
    this.showcaseBall.visible = true;
    this.flow.toTutorial();
  }

  openFreeMatch() {
    this._resetStoryRuntime();
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.ai?.setAllHidden?.();
    this.heroShowcase.root.visible = true;
    this.showcaseBall.visible = true;
    this.flow.toFreeMatch();
  }

  openStoryHub() {
    this._resetStoryRuntime();
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.ai?.setAllHidden?.();
    this.heroShowcase.root.visible = true;
    this.showcaseBall.visible = true;
    this.flow.toStoryHub();
  }

  openStoryChapters() {
    this._resetStoryRuntime();
    this.studioDemo = null;
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.ai?.setAllHidden?.();
    this.heroShowcase.root.visible = true;
    this.showcaseBall.visible = true;
    this.flow.toStoryChapters();
  }

  openCharacterStudio(returnState = FLOW_STATE.FREE_MATCH) {
    this.menuReturnState = returnState || FLOW_STATE.TITLE;
    this._resetStoryRuntime();
    this.studioDemo = null;
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.ai?.setAllHidden?.();
    this.heroShowcase.root.visible = true;
    this.heroShowcase.root.position.set(0, 0, 1.5);
    this.heroShowcase.setExpression(this.heroProfile.faceStyle || 'confident');
    this.showcaseBall.visible = true;
    this.studioOrbit.yaw = 0.16;
    this.studioOrbit.pitch = 0.08;
    this.studioOrbit.dist = 3.15;
    this.studioOrbit.targetDist = 3.15;
    // Immediately synchronize PlayerController physics to the studio's active profile (Story vs Free Match)!
    this.player.applyHeroStats(this.heroStats.getEffectiveStats(this.getStudioStatProfile()));
    this.flow.toCharacterStudio();
  }

  openVenueShowcase(returnState = FLOW_STATE.FREE_MATCH) {
    this.menuReturnState = returnState || FLOW_STATE.FREE_MATCH;
    this._resetStoryRuntime();
    this.studioDemo = null;
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.ai?.setAllHidden?.();
    this.heroShowcase.root.visible = false;
    this.showcaseBall.visible = false;
    this.venueOrbit.yaw = 0.65;
    this.venueOrbit.pitch = 0.36;
    this.venueOrbit.dist = 16.5;
    this.venueOrbit.targetDist = 16.5;
    this.venueOrbit.idleResumeTimer = 0;
    this.flow.toVenueShowcase();
  }

  returnFromSubScreen() {
    if (this.menuReturnState === FLOW_STATE.FREE_MATCH) {
      this.openFreeMatch();
    } else if (this.menuReturnState === FLOW_STATE.STORY_HUB) {
      this.openStoryHub();
    } else {
      this.returnToTitle();
    }
  }

  confirmVenueFromShowcase() {
    this._savedFreeplayVenue = this.court.venueId;
    this.returnFromSubScreen();
  }

  triggerStudioStatDemo(statKey, levelOverride = null) {
    if (this.mode !== 'menu' || this.flow.state !== FLOW_STATE.CHARACTER_STUDIO) return;
    const lv = levelOverride ?? this.heroStats.getLevel(statKey, this.getStudioStatProfile());
    const heroOrigin = new THREE.Vector3(0, 0, 1.5);
    const prevExpr = this.heroProfile.faceStyle || 'confident';

    if (statKey === 'attack') {
      this.studioDemo = { type: 'attack', t: 0, duration: 1.08, level: lv, swung: false, prevExpr };
      this.heroShowcase.triggerPose('spike_charge', 0.32);
      this.heroShowcase.setExpression('fierce');
      this._spawnSparks(new THREE.Vector3(0.25, 1.55, 1.55), 0xfacc15, 10);
    } else if (statKey === 'defense') {
      this.studioDemo = { type: 'defense', t: 0, duration: 1.15, level: lv, prevExpr };
      this.heroShowcase.triggerPose('bump', 0.92);
      this.heroShowcase.setExpression('cool');
      this._spawnSparks(new THREE.Vector3(0, 0.25, 1.65), 0x38bdf8, 12);
    } else if (statKey === 'jump') {
      const jumpCurve = (Math.max(1, Math.min(15, lv)) - 1) / 14;
      const peakJumpH = 0.48 + Math.pow(jumpCurve, 0.55) * 0.72; // 0.48m (Lv.1) -> 1.20m (Lv.15)!
      this.studioDemo = { type: 'jump', t: 0, duration: 1.26, level: lv, peakJumpH, landed: false, prevExpr };
      this.heroShowcase.triggerPose('bump', 0.22);
      this.heroShowcase.setExpression('fierce');
      this._spawnSparks(new THREE.Vector3(0, 0.08, 1.5), 0xf97316, 10);
    } else if (statKey === 'stamina') {
      this.studioDemo = { type: 'stamina', t: 0, duration: 1.28, level: lv, prevExpr };
      this.heroShowcase.triggerPose('stamina_pump', 1.15);
      this.heroShowcase.setExpression('confident');
      this._spawnSparks(new THREE.Vector3(0, 1.05, 1.55), 0x34d399, 18);
      this._spawnSparks(new THREE.Vector3(0, 0.35, 1.55), 0x5eead4, 12);
    }
    this.showcaseBall.visible = false;
  }

  getStudioStatProfile() {
    return this.menuReturnState === FLOW_STATE.FREE_MATCH ? 'free' : 'story';
  }

  getActiveHeroStats() {
    // Story mode uses Story earned build; Free Match & Practice use Free Match full-points build!
    const profile = this.mode === 'story' ? 'story' : this.mode === 'menu' ? this.getStudioStatProfile() : 'free';
    return this.heroStats.getEffectiveStats(profile);
  }

  /**
   * Forces immediate sync of PlayerController physics to the requested profile ('story' | 'free')
   * and returns the live physical numbers currently active in the engine!
   */
  getLiveEnginePhysicsReadout(profile = null) {
    const p = profile || (this.mode === 'story' ? 'story' : this.getStudioStatProfile());
    const eff = this.heroStats.getEffectiveStats(p);
    this.player.applyHeroStats(eff);
    return {
      profile: p,
      walkSpeedMs: this.player.walkCruiseSpeed,
      sprintSpeedMs: this.player.sprintSpeed,
      reachHeightM: this.player.liveReachHeightM,
      jumpVelBase: this.player.jumpVelBase,
      spikeSpeedMs: eff.attack.baseSpeedMs,
      spinMult: eff.attack.spinMult,
      maxStamina: this.player.maxStamina,
      staminaSavePct: eff.stamina.costReductionPct,
      receiveWindowMult: eff.defense.receiveWindowMult,
    };
  }

  upgradeHeroStat(statKey, profile = 'story') {
    const res = this.heroStats.upgradeStat(statKey, profile);
    if (res.ok) {
      this.player.applyHeroStats(this.heroStats.getEffectiveStats(profile));
      this.audio.playUpgradeChime(res.newLevel);
      this.triggerStudioStatDemo(statKey, res.newLevel);
    }
    return res;
  }

  downgradeHeroStat(statKey, profile = 'story') {
    const res = this.heroStats.downgradeStat(statKey, profile);
    if (res.ok) {
      this.player.applyHeroStats(this.heroStats.getEffectiveStats(profile));
      this.audio.playResetChime();
    }
    return res;
  }

  maxAllFreeHeroStats() {
    const changed = this.heroStats.maxAllFreeStats();
    if (changed) {
      this.player.applyHeroStats(this.heroStats.getEffectiveStats('free'));
      this.audio.playUpgradeChime(15);
      this.triggerStudioStatDemo('stamina', 15);
    }
    return changed;
  }

  resetHeroStatPoints(profile = 'story') {
    const ok = this.heroStats.resetPoints(profile);
    if (ok) {
      this.player.applyHeroStats(this.heroStats.getEffectiveStats(profile));
      this.audio.playResetChime();
    }
    return ok;
  }

  startMatch() {
    this._resetStoryRuntime();
    if (this._savedFreeplayVenue && this.court.venueId !== this._savedFreeplayVenue) {
      this.court.setVenue(this._savedFreeplayVenue);
      this._syncVenueEnvironment(false);
    }
    const envSummary = this._rollMatchEnvironment(false);
    this.audio.init();
    this.audio.startAmbience();
    this.audio.startBGM();
    this.retinalGlare?.clear();
    this.audio.setMatchPoint(false);
    this.flow.resetStats();
    this.mode = 'match';
    this.paused = false;
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.mvpCameraState.active = false;
    this.heroShowcase.root.visible = false;
    this.showcaseBall.visible = false;
    this.ball.mesh.visible = true;
    this.ball.shadowMesh.visible = true;
    this.rig.root.visible = true;
    this.player.isGameActive = true;
    this.playerScore = 0;
    this.oppScore = 0;
    this.servingTeam = 'player';
    this.lastHumanHitRole = null;
    this.ai.regenerateTeamRoster(this.teamMode);
    this.ai.clearStoryFeaturedAce();
    // Roll fresh Base Floor + Random Bonus Points AI 4-stat builds for this match's star tier!
    this.ai.setDifficulty(this.flow.difficulty || 'star_1_0');
    this.ai.setAllVisible();
    this.ai.setSetterAccuracyProfile({
      tier: 'official',
      horizErr: 0.35,
      heightErr: 0.30,
      overNetProb: 0.015,
      disableOverNet: false,
    });
    this.player.applyHeroStats(this.getActiveHeroStats());
    this.player.stamina = this.player.maxStamina;
    this.hud.root.classList.remove('hidden');
    this.hud.practiceBar.classList.add('hidden');
    this.hud.modeBadge.textContent = '15分制';
    this._updateScoreUI();
    this._setupNextRally();
    if (envSummary?.lightingId === 'bright_glare') {
      this._showToast('✨ 本場燈光：過亮眩光模式！抬頭看高球請小心刺眼反光！', '#fef08a');
    } else if (envSummary?.lightingId === 'dim_old') {
      this._showToast('🕯️ 本場燈光：昏暗老舊模式！注意陰影中的來球輪廓！', '#94a3b8');
    }
    this.flow.toPlaying('match');
    this.player.lockPointer();
  }

  startPractice(drill = 'spike') {
    this._resetStoryRuntime();
    this._rollMatchEnvironment(false);
    this.audio.init();
    this.audio.startAmbience();
    this.audio.startBGM();
    this.retinalGlare?.clear();
    this.audio.setMatchPoint(false);
    this.mode = 'practice';
    this.paused = false;
    this.mvpCameraState.active = false;
    this.heroShowcase.root.visible = false;
    this.showcaseBall.visible = false;
    this.ball.mesh.visible = true;
    this.ball.shadowMesh.visible = true;
    this.rig.root.visible = true;
    this.player.isGameActive = true;
    this.playerScore = 0;
    this.oppScore = 0;
    this.lastHumanHitRole = null;
    this.player.applyHeroStats(this.getActiveHeroStats());
    this.player.stamina = this.player.maxStamina;
    this.ai.setSetterAccuracyProfile({
      tier: 'official',
      horizErr: 0.22,
      heightErr: 0.18,
      overNetProb: 0.0,
      disableOverNet: true,
    });
    this.hud.root.classList.remove('hidden');
    this.hud.practiceBar.classList.remove('hidden');
    this.hud.modeBadge.textContent = '訓練場';
    this.setPracticeDrill(drill);
    this.flow.toPlaying('practice');
    this.player.lockPointer();
  }

  returnToTitle() {
    this._resetStoryRuntime();
    if (this._savedFreeplayVenue && this.court.venueId !== this._savedFreeplayVenue) {
      this.court.setVenue(this._savedFreeplayVenue);
    }
    this._syncVenueEnvironment(true);
    this.paused = false;
    this.mode = 'menu';
    this.phase = 'IDLE';
    this.player.isGameActive = false;
    this.player.unlockPointer();
    this.mvpCameraState.active = false;
    this.hud.root.classList.add('hidden');
    this.hud.banner.classList.add('hidden');
    this.hud.toast.classList.add('hidden');
    this.hud.hitGrade.classList.add('hidden');
    if (this.hud.cutinRoot) this.hud.cutinRoot.classList.add('hidden');
    this.rig.root.visible = false;
    this.ball.mesh.visible = false;
    this.ball.shadowMesh.visible = false;
    this.studioDemo = null;
    if (this.studioVfx) {
      this.studioVfx.spotlight.intensity = 0;
      this.studioVfx.slashArc.visible = false;
      this.studioVfx.auraGroup.visible = false;
    }
    this.ai?.setAllHidden?.(); // Title Screen Spotlight: Hide all teammates & opponents, show ONLY Hero!
    this.heroShowcase.root.visible = true;
    this.heroShowcase.root.position.set(0, 0, 1.5);
    this.heroShowcase.setExpression(this.heroProfile.faceStyle || 'confident');
    this.portraitMood = null;
    this.portraitMoodTimer = 0;
    this._renderHeroPortrait();
    this.showcaseBall.visible = true;
    this.retinalGlare?.clear();
    this.audio.setMatchPoint(false);
    this.audio.setBgmPhase('intro');
    this.flow.toTitle();
  }

  setPracticeDrill(drill) {
    this.practiceDrill = drill;
    document.querySelectorAll('.drill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.drill === drill);
    });
    this.ai.resetAll();
    this.ai.setVisibilityForDrill(drill);
    this._setupPracticeRound();
  }

  resume() {
    this.paused = false;
    this.player.isGameActive = this.mode !== 'menu' && this.phase !== 'MATCH_OVER';
    this.flow.resumePlaying();
    this.player.lockPointer();
  }

  setSensitivity(val) {
    this.player.sensitivity = val;
  }

  setFov(fov) {
    this.baseFov = THREE.MathUtils.clamp(fov, 72, 112);
    this.camera.fov = this.baseFov + this.fovPunch;
    this.camera.updateProjectionMatrix();
  }

  setDifficulty(diff) {
    this.flow.difficulty = diff;
    this.ai.setDifficulty(diff);
  }

  setHeroProfile(partial = {}) {
    const prevGender = this.heroProfile.gender;
    const next = { ...this.heroProfile, ...partial };
    const genderChanged = Boolean(partial.gender && partial.gender !== prevGender);

    // Track whether the user explicitly chose a custom Hair or Skin tint
    if (genderChanged) {
      this._heroTouchedHair = Object.prototype.hasOwnProperty.call(partial, 'hairColor');
      this._heroTouchedSkin = Object.prototype.hasOwnProperty.call(partial, 'skinHex');
    } else {
      if (Object.prototype.hasOwnProperty.call(partial, 'hairColor')) this._heroTouchedHair = true;
      if (Object.prototype.hasOwnProperty.call(partial, 'skinHex')) this._heroTouchedSkin = true;
    }

    // Auto-adapt default portrait hair style & skin when toggling Male <-> Female unless explicitly specified
    if (genderChanged && !partial.hairStyle) {
      next.hairStyle = partial.gender === 'female' ? 'long' : 'spiky';
    }
    if (genderChanged && !partial.skinHex) {
      if (next.skinHex === '#eed0bc' || next.skinHex === '#fff0ea') {
        next.skinHex = partial.gender === 'female' ? '#fff0ea' : '#eed0bc';
      }
    }
    this.heroProfile = next;
    this.heroGender = next.gender === 'female' ? 'female' : 'male';

    const pal = HERO_JERSEY_PRESETS[next.jerseyPreset] || HERO_JERSEY_PRESETS.orange_black;
    const customHairTint = this._heroTouchedHair ? next.hairColor : null;
    const customSkinTint = this._heroTouchedSkin ? next.skinHex : null;
    const keys = Object.keys(partial);
    const onlyExpressionChanged = keys.length === 1 && keys[0] === 'faceStyle';
    const needsFullModelReload = genderChanged || Object.prototype.hasOwnProperty.call(partial, 'number');

    if (onlyExpressionChanged && this.heroShowcase) {
      // Instant live VRM expressionManager blendshape swap (zero reload!)
      this.heroShowcase.setExpression(next.faceStyle);
    } else if (!needsFullModelReload && this.heroShowcase) {
      // Instant live VRM material tint update for Hair / Skin / Team Jersey (zero 15MB VRM reload!)
      this.heroShowcase.updateLiveColors({
        customPalette: pal,
        customHairTint,
        customSkinTint,
      });
      if (Object.prototype.hasOwnProperty.call(partial, 'faceStyle')) {
        this.heroShowcase.setExpression(next.faceStyle);
      }
    } else {
      this.heroShowcase.rebuildAppearance({
        name: `ACE #${next.number}`,
        number: next.number,
        team: 'player',
        gender: this.heroGender,
        faceStyle: next.faceStyle,
        customPalette: pal,
        customHairTint,
        customSkinTint,
        heightScale: 1.0,
        hideTag: true,
      });
      this.showcaseWarmupBoostTimer = 1.4;
    }

    // Sync customized skin tone, jersey sleeve colors & gender onto VRM First-Person Arms!
    this.rig.setHeroAppearance({
      gender: this.heroGender,
      jerseyMain: pal.main,
      jerseyAccent: pal.accent,
      customSkinTint,
    });

    this._renderHeroPortrait();
    if (this.onHeroChange) this.onHeroChange(this.heroProfile);
  }

  _renderHeroPortrait(overrideExpr = null) {
    const expr = overrideExpr || this.portraitMood || this.heroProfile.faceStyle || 'confident';
    const meta = EXPRESSION_META[expr] || EXPRESSION_META.confident;
    if (this.hud?.portraitCanvas) {
      drawHeroPortrait(this.hud.portraitCanvas, this.heroProfile, expr);
    }
    if (this.hud?.portraitNum) {
      this.hud.portraitNum.textContent = `#${this.heroProfile.number || 10}`;
    }
    if (this.hud?.portraitName) {
      this.hud.portraitName.textContent = this.heroProfile.gender === 'female' ? 'ACE 女主角' : 'ACE 男主角';
    }
    if (this.hud?.portraitTitleBadge) {
      const hasBLeague = this.storyProgress?.hasTitle('b_league_legend');
      const hasMonkey = this.storyProgress?.hasTitle('eternal_monkey_bro');
      const hasTitle = Boolean(hasBLeague || hasMonkey);
      this.hud.portraitTitleBadge.classList.toggle('hidden', !hasTitle);
      if (hasTitle) {
        this.hud.portraitTitleBadge.textContent = hasBLeague ? '👑 乙組傳奇王牌' : '🏆 永遠的猴哥';
      }
    }
    if (this.hud?.portraitMood) {
      this.hud.portraitMood.textContent = `${meta.icon} ${meta.label}`;
      this.hud.portraitMood.style.color = meta.accent;
    }
    if (this.hud?.portraitBox) {
      this.hud.portraitBox.classList.remove('mood-fierce', 'mood-sweat');
      if (expr === 'fierce') {
        void this.hud.portraitBox.offsetWidth;
        this.hud.portraitBox.classList.add('mood-fierce');
      } else if (expr === 'sweat') {
        void this.hud.portraitBox.offsetWidth;
        this.hud.portraitBox.classList.add('mood-sweat');
      }
    }
  }

  triggerPortraitMood(expr, duration = 2.0) {
    this.portraitMood = expr;
    this.portraitMoodTimer = duration;
    this._renderHeroPortrait(expr);
  }

  triggerAnimeCutIn(profile, expr, kicker, shout, sub, accent = '#f97316') {
    const el = this.hud?.cutinRoot;
    if (!el || this.mode === 'menu') return;
    if (this.hud.cutinCanvas) {
      drawAnimeCutIn(this.hud.cutinCanvas, profile || this.heroProfile, expr || 'fierce');
    }
    if (this.hud.cutinKicker) this.hud.cutinKicker.textContent = kicker;
    if (this.hud.cutinShout) this.hud.cutinShout.textContent = shout;
    if (this.hud.cutinSub) this.hud.cutinSub.textContent = sub;
    el.style.setProperty('--cutin-accent', accent);
    el.classList.remove('hidden', 'active');
    void el.offsetWidth;
    el.classList.add('active');
    clearTimeout(this._cutinTimeout);
    this._cutinTimeout = setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('active');
    }, 1260);
  }

  setHeroGender(gender = 'male') {
    const g = gender === 'female' ? 'female' : 'male';
    this.setHeroProfile({ gender: g });
    if (this.mode !== 'menu') {
      this._showToast(
        g === 'female'
          ? '👧 主角已切換為「女主角」（第一人稱雙手已同步）'
          : '👦 主角已切換為「男主角」（第一人稱雙手已同步）',
        '#f97316'
      );
    }
  }

  setTeamMode(mode = 'mixed') {
    this.teamMode = mode;
    this.ai.regenerateTeamRoster(mode);
  }

  setVenue(venueId = 'anime_gym') {
    this._savedFreeplayVenue = venueId;
    this.court.setVenue(venueId);
    this._syncVenueEnvironment(true);
    this._updateScoreUI();
    if (this.mode !== 'menu' && this.court.venue?.displayName) {
      this._showToast(`🏟️ 已切換比賽場地：${this.court.venue.displayName}`, '#38bdf8');
    }
  }

  setWeather(weatherId = 'sunny') {
    this.env.setWeather(weatherId);
    this._applyPhysicsEnvironment();
    this._updateEnvHud();
  }

  setWindLevel(windId = 'none') {
    this.env.setWindLevel(windId);
    this._applyPhysicsEnvironment();
    this._updateEnvHud();
  }

  setTimeOfDay(todId = 'auto') {
    this.env.setTimeOfDay(todId);
    this._applyPhysicsEnvironment();
    this._updateEnvHud();
  }

  getVenueMeta() {
    return this.court.venueMeta;
  }

  _syncVenueEnvironment(resetNormalLighting = false) {
    if (!this.env || !this.court.venue) return;
    this.retinalGlare?.clear();
    this.env.bindVenue(this.court.venue, this.court.venueMeta);
    this.graphics.applyToScene();
    if (resetNormalLighting) {
      this.env.rollMatchConditions(true);
    }
    this._applyPhysicsEnvironment();
    this._updateEnvHud();
  }

  _rollMatchEnvironment(forceNormalLighting = false) {
    if (!this.env) return null;
    const summary = this.env.rollMatchConditions(forceNormalLighting);
    this._applyPhysicsEnvironment();
    this._updateEnvHud();
    return summary;
  }

  _applyPhysicsEnvironment() {
    if (!this.env) return;
    const phys = this.env.getPhysicsEnv();
    this.ball.setEnvironmentPhysics(phys);
    this.player.wetSlipFactor = phys.isWet ? 1.0 : 0.0;
    const post = this.env.getPostProcessingSettings();
    this.renderer.toneMappingExposure = post.exposure;
    this.bloomPass.strength = post.bloomStrength;
    this.bloomPass.threshold = post.bloomThreshold;
  }

  _updateEnvHud() {
    if (!this.hud || !this.env) return;
    const summary = this.env.getStatusSummary();
    if (this.hud.envStatusPill) {
      this.hud.envStatusPill.textContent = summary.text;
      this.hud.envStatusPill.classList.toggle('is-glare', summary.lightingId === 'bright_glare');
      this.hud.envStatusPill.classList.toggle('is-dim', summary.lightingId === 'dim_old');
    }
  }

  _updateLightingOverlays(dt = 0.016) {
    if (!this.hud || !this.env) return;
    const post = this.env.getPostProcessingSettings();
    if (this.hud.lightingDim) {
      const showDim = this.mode !== 'menu' && post.dimVignette > 0.01;
      this.hud.lightingDim.classList.toggle('hidden', !showDim);
      this.hud.lightingDim.style.opacity = showDim ? String(post.dimVignette) : '0';
    }
    if (this.retinalGlare) {
      this.retinalGlare.updateAndRender(dt, {
        active: this.mode !== 'menu' && !this.paused && !this.storyCutsceneActive && !this.mvpCameraState.active,
        camera: this.camera,
        venue: this.court.venue,
        venueMeta: this.court.venueMeta,
        ballPos: this.ball.pos,
        ballActive: this.ball.active && !this.ball.heldBy,
      });
    }
  }

  setGraphicsMode(mode) {
    this.graphics.setMode(mode);
  }

  setSfxEnabled(val) {
    this.audio.setEnabled(val);
  }

  setAudioVolume(channel, val) {
    this.audio.setVolume(channel, val);
  }

  // === Rally & Drill Setup ===
  _setupNextRally() {
    this.ai.resetAll();
    this.teamTouches = 0;
    this.rallyCount = 0;
    this.climaxNotified = false;
    this.mineTimer = 0;
    this.wristPending = null;
    this._updateTouchDots();
    this.audio.setRallyCount(0);
    this.audio.setBgmPhase('intro');

    // Stage 1.6 Spin-Cut Training Drill: feed direct clean high sets for effortless, zero-penalty practice!
    if (this.mode === 'story' && this.storyStage?.spinDrillGoal) {
      const startX = this.tactic === TACTICS.BACK_ROW ? -0.5 : -4.05;
      const startZ = this.tactic === TACTICS.BACK_ROW ? 5.6 : 4.2;
      this.player.setPose(startX, startZ, -0.06, 0.14);
      this.phase = 'RALLY';
      this.activeTeamSide = 'player';
      this.teamTouches = 1;
      this.ball.resetTo(1.2, 2.2, 1.35, 'ally');
      this._setStatus('切球特訓：起跳偏移準心／甩鼠，抓金色 Perfect 切出側旋或上旋！');
      setTimeout(() => {
        if (this.mode === 'story' && this.storyStage?.spinDrillGoal && this.phase === 'RALLY' && !this.storyCutsceneActive) {
          this.ai.feedPracticeSet(this.tactic, this.player.pos);
        }
      }, 680);
      return;
    }

    if (this.servingTeam === 'player') {
      this.phase = 'PLAYER_SERVE_HOLD';
      this.activeTeamSide = 'player';
      this.isChargingToss = false;
      this.tossCharge = 0;
      this.player.setPose(1.6, COURT.HALF_LENGTH + 1.55, 0, 0.08);
      this.ball.resetTo(1.6, 1.35, COURT.HALF_LENGTH + 1.1, 'player');
      this._setStatus('你的發球 (可後退蓄力)');
      this.ai.updateMatchExpressions(this.playerScore, this.oppScore, 'player_serve');
      this.audio.playWhistle(false);
      this.court.triggerOfficialSignal('serve_auth', 'player');
    } else {
      this.phase = 'OPP_SERVE_WAIT';
      this.activeTeamSide = 'opp';
      this.phaseTimer = 1.35;
      this.player.setPose(-1.6, 5.8, 0, 0.08);
      this.ball.resetTo(0, 1.4, -COURT.HALF_LENGTH - 0.5, 'opp');
      this._setStatus('對手發球');
      this.ai.updateMatchExpressions(this.playerScore, this.oppScore, 'opp_serve');
      this.audio.playWhistle(false);
      this.court.triggerOfficialSignal('serve_auth', 'opp');
    }
  }

  _setupPracticeRound() {
    this.ai.resetAll();
    this.teamTouches = 0;
    this.wristPending = null;
    this._updateTouchDots();

    if (this.practiceDrill === 'spike') {
      const startX = this.tactic === TACTICS.BACK_ROW ? -0.5 : -4.15;
      const startZ = this.tactic === TACTICS.BACK_ROW ? 5.6 : 4.2;
      this.player.setPose(startX, startZ, -0.06, 0.14);
      this.phase = 'RALLY';
      this.activeTeamSide = 'player';
      this.teamTouches = 1;
      this.ball.resetTo(1.2, 2.2, 1.35, 'ally');
      this._setStatus('扣球訓練 (1高/2平/3快/4後排)');
      setTimeout(() => {
        if (this.mode === 'practice' && this.practiceDrill === 'spike' && this.phase === 'RALLY') {
          this.ai.feedPracticeSet(this.tactic, this.player.pos);
        }
      }, 700);
    } else if (this.practiceDrill === 'receive') {
      this.player.setPose(0, 5.9, 0, 0.08);
      this.phase = 'OPP_SERVE_WAIT';
      this.activeTeamSide = 'opp';
      this.phaseTimer = 0.9;
      this.ball.resetTo(0, 1.5, -COURT.HALF_LENGTH - 0.4, 'opp');
      this._setStatus('接球訓練');
    } else if (this.practiceDrill === 'block') {
      this.player.setPose(0, 0.95, 0, 0.22);
      this.phase = 'RALLY';
      this.activeTeamSide = 'opp';
      this.teamTouches = 1;
      this.ball.resetTo(-1.4, 2.3, -1.4, 'opp');
      this._setStatus('攔網訓練 (按 E)');
      setTimeout(() => {
        if (this.mode === 'practice' && this.practiceDrill === 'block' && this.phase === 'RALLY') {
          this.ai.feedPracticeBlockSpike(this.player.pos);
        }
      }, 700);
    } else if (this.practiceDrill === 'serve') {
      this.phase = 'PLAYER_SERVE_HOLD';
      this.activeTeamSide = 'player';
      this.isChargingToss = false;
      this.tossCharge = 0;
      this.player.setPose(0.5, COURT.HALF_LENGTH + 1.55, 0, 0.08);
      this.ball.resetTo(0.5, 1.35, COURT.HALF_LENGTH + 1.1, 'player');
      this._setStatus('發球訓練 (可後退至底線後方)');
    }
  }

  // === Tactical Callouts: 1 High / 2 Flat / 3 Quick / 4 Back-Row (後排) / 5 Mine! ===
  _handleTacticKey(num) {
    this.audio.playTacticBeep(num);
    if (num === 1) {
      this.tactic = TACTICS.HIGH;
      this._setActiveTacticUI(1);
      this._showToast('1 邊線高球', '#38bdf8');
      this.ai.acknowledgeTacticCall();
      this.ai.setter.mesh.showCallout('邊線高球⬆', 1.2, 'rgba(56, 189, 248, 0.95)');
    } else if (num === 2) {
      this.tactic = TACTICS.FLAT;
      this._setActiveTacticUI(2);
      this._showToast('2 邊線平球', '#2dd4bf');
      this.ai.acknowledgeTacticCall();
      this.ai.setter.mesh.showCallout('邊線平球➡', 1.2, 'rgba(45, 212, 191, 0.96)');
    } else if (num === 3) {
      this.tactic = TACTICS.QUICK;
      this._setActiveTacticUI(3);
      this._showToast('3 中路快攻', '#facc15');
      this.ai.acknowledgeTacticCall();
      this.ai.setter.mesh.showCallout('中路快攻⚡', 1.2, 'rgba(250, 204, 21, 0.95)');
      this.triggerPortraitMood('fierce', 1.8);
      this.triggerAnimeCutIn(
        this.heroProfile,
        'fierce',
        `ACE #${this.heroProfile.number} • TACTIC CALL`,
        'QUICK ATTACK!!',
        '給我閃電快攻！！⚡',
        '#facc15'
      );
    } else if (num === 4) {
      this.tactic = TACTICS.BACK_ROW;
      this._setActiveTacticUI(4);
      this._showToast('4 後排扣球 (Pipe)', '#c084fc');
      this.ai.acknowledgeTacticCall();
      this.ai.setter.mesh.showCallout('後排 Pipe🚀', 1.2, 'rgba(168, 85, 247, 0.96)');
    } else if (num === 5) {
      this.mineTimer = 3.5;
      this.hud.tactic5.classList.add('active');
      this._showToast('5 我來！隊友閃開', '#34d399');
      this.ai.libero.mesh.showCallout('讓給你！', 1.3, 'rgba(52, 211, 153, 0.95)');
      this.triggerPortraitMood('fierce', 2.2);
      this.triggerAnimeCutIn(
        this.heroProfile,
        'fierce',
        `ACE #${this.heroProfile.number}`,
        'MINE!! 我來！！',
        '這球交給我來！！🔥',
        '#34d399'
      );
    }
  }

  _setActiveTacticUI(activeIdx) {
    this.hud.tactic1.classList.toggle('active', activeIdx === 1);
    this.hud.tactic2.classList.toggle('active', activeIdx === 2);
    this.hud.tactic3.classList.toggle('active', activeIdx === 3);
    this.hud.tactic4.classList.toggle('active', activeIdx === 4);
  }

  // === LEFT CLICK: Serve Charge -> Power Serve / Air Spike (+ 75ms Wrist-Flick Window!) ===
  _handleLeftClick() {
    if (this.paused || this.phase === 'POINT_PAUSE' || this.phase === 'MATCH_OVER' || this.wristPending) return;

    if (this.phase === 'PLAYER_SERVE_HOLD') {
      this.isChargingToss = true;
      this.tossCharge = 0.2;
      this._setStatus('固定高拋蓄力距離（放開拋出・右鍵/R矮拋跳飄）');
      return;
    }

    if (this.phase === 'PLAYER_SERVE_TOSS') {
      this._executePlayerServe('power');
      return;
    }

    if (this.phase === 'RALLY' && this.playerTouchCooldown <= 0 && this.ball.active && !this.ball.floorBounced) {
      const handPos = this.player.getHandWorldPosition();
      const dist = handPos.distanceTo(this.ball.pos);

      if (!this.player.isGrounded && !this.player.isBlocking) {
        if (dist > PLAYER.SPIKE_REACH) {
          this.rig.triggerSpike(0, this.reticle.stickX, this.reticle.stickY, 'spike');
          this._showGrade('MISS', '距離打點太遠，參考右側「打點高度條」與 3D 光環！', '#94a3b8');
          return;
        }
        // Start dramatic 75ms Impact Hitstop Wrist-Snap Window!
        const preFlick = this.player.getRecentMouseFlick(95);
        this.wristPending = {
          timer: 0.075,
          accumDx: preFlick.dx * 0.7,
          accumDy: preFlick.dy * 0.7,
          timing: this.reticle.evaluateTiming(false),
          spin: this.reticle.getSpinProfile('spike'),
          contactPos: this.ball.pos.clone(),
        };
        this.ball.triggerImpactWave(0xfacc15, new THREE.Vector3(0, 0, -1));
      } else if (this.player.isGrounded) {
        // Ground Left-Click Hold -> Semi-Circle Receive Platform Brace (移動減速 + 半圓擺動)!
        this.player.isHoldingReceive = true;
        this._setStatus('按住左鍵半圓擺動接球（移動減速）— 對準甜蜜點放開接球！');
      }
    }
  }

  _handleLeftRelease() {
    if (this.paused) return;

    // 1. Release Left Click from Semi-Circle Receive Hold -> Execute Underhand Receive!
    if (this.player.isHoldingReceive) {
      this.player.isHoldingReceive = false;
      if (this.phase === 'RALLY' && this.ball.active && !this.ball.floorBounced && this.playerTouchCooldown <= 0) {
        this._executePlayerReceive('underhand');
      }
      return;
    }

    // 2. Release Left Click -> Fixed-Height Far Forward Toss (高度固定、按住調遠！)
    if (!this.isChargingToss || this.phase !== 'PLAYER_SERVE_HOLD') return;

    const c = THREE.MathUtils.clamp(this.tossCharge, 0.15, 1.0);
    this.isChargingToss = false;
    this.lastTossCharge = c;
    this.lastTossWasLeftClick = true;
    this.tossCharge = 0;

    this.phase = 'PLAYER_SERVE_TOSS';
    this.rig.triggerToss();
    this.reticle.resetStick();

    const tossData = this._computeServeTossVector(c, false);
    this.ball.pos.copy(tossData.startPos);
    this.ball.launch(tossData.vel, new THREE.Vector3(), 0xfacc15, 'normal');
    this.audio.playTossRelease(0.85);
    this._setStatus('固定高遠拋！助跑起跳 → 左鍵跳發 / 右鍵飄球');
  }

  // Dedicated Short Low Float Toss (右鍵 or R while holding ball to serve — 矮拋跳飄球!)
  _executeShortFloatToss() {
    if (this.paused || this.phase !== 'PLAYER_SERVE_HOLD') return;
    this.isChargingToss = false;
    this.tossCharge = 0;
    this.lastTossCharge = 0.25;
    this.lastTossWasLeftClick = false;

    this.phase = 'PLAYER_SERVE_TOSS';
    this.rig.triggerToss();
    this.reticle.resetStick();

    const tossData = this._computeServeTossVector(0, true);
    this.ball.pos.copy(tossData.startPos);
    this.ball.launch(tossData.vel, new THREE.Vector3(), 0xc084fc, 'normal');
    this.audio.playTossRelease(0.25);
    this._setStatus('矮拋跳飄（繼承移動慣性）！快按右鍵（可輕跳）打出跳飄發球！');
  }

  // Compute exact serve toss start & velocity (~1m further back than before!)
  _computeServeTossVector(chargeRatio, isShortFloat = false) {
    const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    const startPos = this.rig.getServeHandBallPosition(new THREE.Vector3(), PHYSICS.BALL_RADIUS);
    if (startPos.lengthSq() < 0.01) {
      startPos.copy(this.camera.position).addScaledVector(fwd, 0.48);
      startPos.y = this.player.pos.y + 1.38;
    }

    if (isShortFloat) {
      // Right-Click / R Float Toss inherits player's real movement velocity (慣性拋球)
      // Raised +0.5 ball higher (~4.00m apex) directly to the optimal Jump-Float strike point!
      const tossVy = 6.00;
      const baseFwd = 0.45;
      const inertiaScale = 0.92;
      return {
        startPos,
        vel: new THREE.Vector3(
          fwd.x * baseFwd + this.player.vel.x * inertiaScale,
          tossVy,
          fwd.z * baseFwd + this.player.vel.z * inertiaScale
        ),
      };
    }

    // Standard Jump-Serve Toss: fixed high height, ~1m closer back!
    const tossVy = 7.35;
    const tossFwd = 1.55 + THREE.MathUtils.clamp(chargeRatio, 0, 1) * 1.95;
    return {
      startPos,
      vel: new THREE.Vector3(fwd.x * tossFwd, tossVy, fwd.z * tossFwd),
    };
  }

  _getCurrentMoveSpeedRatio() {
    if (!this.player.isGrounded) {
      return this.player.jumpApproachRatio;
    }
    const horizSpd = Math.hypot(this.player.vel.x, this.player.vel.z);
    return THREE.MathUtils.clamp(horizSpd / Math.max(4.0, this.player.sprintSpeed || PLAYER.SPRINT_SPEED), 0, 1);
  }

  // Exact physics simulation solver ensuring serves clear the 2.43m net cleanly & stay in-bounds!
  // For power serves (`allowTopspinDive = true`), adds downward topspin dive instead of slashing ball speed!
  _ensureServeNetClearance(startPos, vel, omega, minNetY, maxInBoundsZ = -8.4, allowTopspinDive = false) {
    const dtSim = 0.02;
    const mag = new THREE.Vector3();
    const horizFwd = new THREE.Vector3(vel.x, 0, vel.z);
    if (horizFwd.lengthSq() > 0.001) horizFwd.normalize();
    const localRight = new THREE.Vector3().crossVectors(horizFwd, new THREE.Vector3(0, 1, 0)).normalize();

    for (let iter = 0; iter < 12; iter++) {
      const p = startPos.clone();
      const v = vel.clone();
      const w = omega.clone();
      let yAtNet = -1;
      let landZ = p.z;
      for (let t = 0; t < 2.6; t += dtSim) {
        v.y += PHYSICS.GRAVITY * dtSim;
        const spd = v.length();
        if (spd > 0.01) v.multiplyScalar(1 - Math.min(0.4, PHYSICS.AIR_DRAG * spd * dtSim));
        if (w.lengthSq() > 0.001) {
          BallPhysics.applySpinAerodynamics(v, w, t, dtSim, mag);
        }
        const prevZ = p.z;
        p.addScaledVector(v, dtSim);
        if (prevZ > 0 && p.z <= 0) {
          yAtNet = p.y;
        }
        if (p.y <= PHYSICS.BALL_RADIUS) {
          landZ = p.z;
          break;
        }
      }

      const clearedNet = yAtNet >= minNetY;
      const staysIn = landZ >= maxInBoundsZ;
      if (clearedNet && staysIn) break;

      if (!clearedNet) {
        vel.y += 0.48;
      }
      if (!staysIn) {
        if (allowTopspinDive && omega.length() < 46) {
          // Snap extra topspin dive so 120–130 km/h jump serves dive steeply inside the baseline WITHOUT losing speed!
          omega.addScaledVector(localRight, -4.5);
          vel.y += 0.12;
        } else {
          vel.z *= allowTopspinDive ? 0.975 : 0.945;
          vel.x *= allowTopspinDive ? 0.975 : 0.945;
        }
      }
    }
  }

  // Keep Float ball launch speed cleanly inside real [60 km/h, 80 km/h] (16.67–22.22 m/s at 1 m/s = 3.6 km/h) while preserving net clearance!
  _clampFloatVelocity(vel, minSpd = 16.67, maxSpd = 22.22) {
    const spd = vel.length();
    if (spd > maxSpd) {
      // Preserve vel.y so net clearance stays intact, trim horizontal speed cleanly to hit exact maxSpd (80 km/h)!
      const maxHorizSq = Math.max(4.0, maxSpd * maxSpd - vel.y * vel.y);
      const curHoriz = Math.hypot(vel.x, vel.z);
      const targetHoriz = Math.sqrt(maxHorizSq);
      if (curHoriz > 0.01 && curHoriz > targetHoriz) {
        const s = targetHoriz / curHoriz;
        vel.x *= s;
        vel.z *= s;
      } else {
        vel.multiplyScalar(maxSpd / spd);
      }
    } else if (spd > 0.01 && spd < minSpd) {
      const minHorizSq = Math.max(4.0, minSpd * minSpd - vel.y * vel.y);
      const curHoriz = Math.hypot(vel.x, vel.z);
      const targetHoriz = Math.sqrt(minHorizSq);
      if (curHoriz > 0.01) {
        const s = targetHoriz / curHoriz;
        vel.x *= s;
        vel.z *= s;
      }
    }
  }

  // Resolve the 75ms Wrist-Flick Hitstop Spike!
  _resolveWristSnapSpike(pending) {
    const { accumDx, accumDy, timing, spin } = pending;

    // Detect intentional Left/Right/Down Wrist Flick (轉手腕變線!)
    const wristThreshold = 26 / Math.max(0.5, this.player.sensitivity);
    let wristDir = 0; // -1 left cut, +1 right cut
    let wristDown = false;
    let wristLabel = '';

    if (accumDx < -wristThreshold) {
      wristDir = -1;
      wristLabel = '↺ 左轉手腕變線！';
    } else if (accumDx > wristThreshold) {
      wristDir = 1;
      wristLabel = '↻ 右轉手腕變線！';
    } else if (accumDy > wristThreshold * 1.15) {
      wristDown = true;
      wristLabel = '⬇ 壓腕急墜釘地板！';
    }

    const isPerfectSpike = timing.grade === 'perfect';
    // Upper-half cut (stickY > 0) or downward wrist snap adds +15° extra downward wrist flexion!
    const spikeHitOffsetY = wristDown
      ? 1.0
      : Math.max(this.reticle.stickY, spin.topSpin > 24 ? (spin.topSpin - 24) / 20 : 0);
    // Floater Trigger: flat-palm center hit (hitOffset.magnitude < 0.15) with NO intentional wrist-flick spin!
    const hitOffsetMag = Math.hypot(this.reticle.stickX, this.reticle.stickY);
    const isZeroSpinCenterFloater =
      spin.type === 'float' ||
      (wristDir === 0 && !wristDown && hitOffsetMag < 0.15);
    if (isZeroSpinCenterFloater) {
      this.rig.triggerFloater();
    } else {
      this.rig.triggerSpike(wristDir, this.reticle.stickX, spikeHitOffsetY, 'spike');
    }
    if (wristLabel) {
      this.reticle.flashWrist(wristLabel);
    }

    // Macro aim + Wrist-Flick sudden directional cut (±2.35m snap around blockers!)
    const wristShiftX = wristDir * 2.35;
    const aimX = THREE.MathUtils.clamp(
      this.reticle.stickX * 3.5 + wristShiftX,
      -COURT.HALF_WIDTH + 0.3,
      COURT.HALF_WIDTH - 0.3
    );
    // Vertical Rectangle Aiming: Top (+stickY) = Deep Backcourt (深遠球), Bottom (-stickY) = Steep Short Downward (下打)!
    const aimZ = THREE.MathUtils.clamp(
      -5.2 - this.reticle.stickY * 3.35 + (wristDown ? 1.5 : 0),
      -COURT.HALF_LENGTH + 0.4,
      -1.65
    );

    const errX = timing.grade === 'perfect' ? 0 : (Math.random() - 0.5) * (timing.grade === 'good' ? 0.5 : 1.6);
    const errZ = timing.grade === 'early' ? -1.35 : timing.grade === 'late' ? 1.35 : 0;

    const targetPt = new THREE.Vector3(aimX + errX, 0.16, aimZ + errZ);
    const horizDist = Math.hypot(targetPt.x - this.ball.pos.x, targetPt.z - this.ball.pos.z);

    // Swapped realistic Spike speed (~90-108 km/h peak, below top Jump Serve's 120-130 km/h!)
    const isBackRowSpike = this.ball.pos.z > 2.6;
    const approachSpeedBoost = 1.0 + this.player.jumpApproachRatio * 0.22;
    const storyPowerMult = this.mode === 'story' ? this.storyState.spikePowerMult : 1.0;
    const cutSpinMult = this.mode === 'story' ? this.storyState.cutSpinMult : 1.0;
    const fatigue = this.player.getFatigueMetrics();
    const atkStat = this.getActiveHeroStats().attack;

    const rawSideSpin = spin.sideSpin + wristDir * 22;
    const rawTopSpin = spin.topSpin + (wristDown ? 22 : 0);
    const isCutShot = Math.abs(rawSideSpin) >= 10 || rawTopSpin >= 14 || wristDir !== 0 || wristDown;
    const cutSpeedBonus = isCutShot && cutSpinMult > 1.0 ? cutSpinMult : 1.0;

    // Direct Live Attack Stat Binding (Lv.2 = 51 km/h -> Lv.15 = 117+ km/h with +2 km/h bonus per level!)
    const baseSpikeSpeed = atkStat.baseSpeedMs * (isBackRowSpike ? 1.04 : 1.0);
    const desiredSpeed = THREE.MathUtils.clamp(
      baseSpikeSpeed *
        timing.multiplier *
        spin.speedBonus *
        approachSpeedBoost *
        storyPowerMult *
        cutSpeedBonus *
        fatigue.spikePowerMult,
      10.0,
      38.5
    );
    // Min flightTime 0.15s so Lv.15 32+ m/s cannon spikes never hit an artificial clamp!
    const flightTime = THREE.MathUtils.clamp(
      horizDist / desiredSpeed,
      isBackRowSpike ? 0.19 : 0.15,
      isBackRowSpike ? 1.08 : 0.96
    );
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, targetPt, flightTime);
    if (isBackRowSpike) {
      vel.y = Math.max(vel.y, 2.15);
    }

    const horizFwd = new THREE.Vector3(vel.x, 0, vel.z).normalize();
    const localRight = new THREE.Vector3().crossVectors(horizFwd, new THREE.Vector3(0, 1, 0)).normalize();
    const spinBoost = timing.grade === 'perfect' ? 1.38 : timing.grade === 'good' ? 1.05 : 0.6;

    const totalSideSpin = rawSideSpin * cutSpinMult * atkStat.spinMult;
    const totalTopSpin = rawTopSpin * cutSpinMult * atkStat.spinMult;

    // Pre-aim opposite to dramatic side-curve & lift slightly for steep late-breaking topspin drop so lasers land IN!
    vel.addScaledVector(localRight, -totalSideSpin * 0.125);
    vel.y += Math.max(0, totalTopSpin * 0.068);

    const omega = isZeroSpinCenterFloater
      ? new THREE.Vector3(0, 0, 0)
      : new THREE.Vector3(0, -totalSideSpin * spinBoost, 0).addScaledVector(
          localRight,
          -totalTopSpin * spinBoost
        );

    if (isZeroSpinCenterFloater) {
      // Keep zero-spin center-hit floater fast, flat & net-clearing inside real 60–80 km/h (16.67–22.22 m/s)!
      this._ensureServeNetClearance(this.ball.pos, vel, omega, COURT.NET_HEIGHT + 0.22, -8.35, false);
      this._clampFloatVelocity(vel, 16.67, 22.22);
    }

    const trailColor = isZeroSpinCenterFloater
      ? 0xbae6fd
      : isPerfectSpike
      ? 0xff5200
      : wristDir !== 0
      ? 0xfacc15
      : wristDown
      ? 0xf43f5e
      : spin.colorHex;

    this.playerTouchCooldown = 0.45;
    this.lastHumanHitRole = 'spike';
    if (this.mode === 'match' || this.mode === 'story') this.flow.recordSpikeAttempt();
    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'spike';
    this._registerTouch('player', 'spike');
    const isMonsterCannon = !isZeroSpinCenterFloater && (isPerfectSpike || vel.length() >= 22.0);
    this.ball.launch(
      vel,
      omega,
      trailColor,
      isZeroSpinCenterFloater ? 'float' : 'spike',
      isMonsterCannon
    );

    // Stage 1.6 Spin-Cut Technique Drill Tracker (3 Perfect side-spin or topspin cuts!)
    if (this.mode === 'story' && this.storyStage?.spinDrillGoal && !this.storyState.climaxTriggered) {
      if (isPerfectSpike && isCutShot) {
        this.storyState.spinPerfectCount++;
        this._updateStoryHUD();
        this._spawnSparks(this.ball.pos, 0xc084fc, 22);
        this._showToast(
          `🌀 完美切球成功！（${this.storyState.spinPerfectCount} / ${this.storyStage.spinDrillGoal}）`,
          '#facc15'
        );
        if (this.storyState.spinPerfectCount >= this.storyStage.spinDrillGoal) {
          this._handleStage16DrillCleared();
          return;
        }
      } else {
        this._showToast('差一點！請等光圈變金色 Perfect 時切向球體側邊／下緣或甩鼠轉腕！', '#38bdf8');
      }
    }

    // Act 4 Right Knee Wear on Spike & Chapter Finale (1.11) Mid-Match Collapse Trigger!
    if (this.mode === 'story' && this.storyStage?.kneeMechanics?.enabled && !this.storyState.climaxTriggered) {
      const km = this.storyStage.kneeMechanics;
      const inMidMatchCollapseZone =
        this.playerScore >= (km.midMatchTriggerPlayer || 7) || this.oppScore >= (km.midMatchTriggerOpp || 8);
      this._consumeKneeDurability(km.spikeCost || 5, '扣殺');
      if (km.canBreak && inMidMatchCollapseZone && !this.storyState.climaxTriggered) {
        this._triggerChapterFinaleClimax();
        return;
      }
    }

    // 0.04s Anime Impact Hitstop + 0.25s Manga Speed Lines + Perfect Metallic Chime + BGM Audio Ducking + Crowd Cheer!
    if (isPerfectSpike) {
      this.hitstopTimer = 0.04;
      this.audio.playPerfectFlash();
      this.audio.duckBGM(0.30, 0.20);
      this.court.triggerCrowdCheer(1.1);
      this._triggerMangaSpeedLines();
      this._spawnSparks(this.ball.pos, isZeroSpinCenterFloater ? 0xbae6fd : 0xff5200, 18);
      this._spawnSparks(this.ball.pos, 0xffffff, 10);
      this.triggerPortraitMood('fierce', 2.4);
      this.triggerAnimeCutIn(
        this.heroProfile,
        'fierce',
        `ACE #${this.heroProfile.number}`,
        isZeroSpinCenterFloater ? 'KNUCKLE FLOATER!!' : 'PERFECT SPIKE!!',
        isZeroSpinCenterFloater ? '無旋轉卡門渦流飄球！！🌀' : wristLabel || '全力一擊釘地板！！🔥',
        isZeroSpinCenterFloater ? '#38bdf8' : '#f97316'
      );
    }

    const approachTag = this.player.jumpApproachRatio > 0.45 ? ' +助跑' : '';
    const finalSpinInfo = {
      ...spin,
      label: isZeroSpinCenterFloater
        ? `🌀 無旋轉飄球${approachTag}`
        : `${wristLabel || spin.label}${approachTag}`,
      colorHex: trailColor,
    };
    const spikeSfxType = isZeroSpinCenterFloater
      ? 'float'
      : spin.armZone === 'sweet' || wristDir !== 0
      ? 'spike_sweet'
      : 'spike';
    this._feedbackHit(spikeSfxType, timing.grade, finalSpinInfo, vel.length(), vel);

    if (this.mode === 'practice' && this.practiceDrill === 'spike') {
      this.playerScore++;
      this._updateScoreUI();
    }
  }

  // === Serve Executor: 'power' (Left-Click) | 'float' (Right-Click) | 'tip' (Wheel) ===
  _executePlayerServe(shotKind) {
    const handPos = this.player.getHandWorldPosition();
    const dist = handPos.distanceTo(this.ball.pos);
    if (dist > PLAYER.SERVE_REACH) {
      this._showGrade('沒打到', '距離球太遠', '#94a3b8');
      return;
    }

    // Auto-switch to Floater flat-paddle punch when executing Float Serve OR center zero-spin hit (hitOffset < 0.15)!
    const isCenterZeroSpinFloat =
      shotKind === 'power' &&
      !this.lastTossWasLeftClick &&
      Math.hypot(this.reticle.stickX, this.reticle.stickY) < 0.15;
    const effectiveShotKind = isCenterZeroSpinFloat ? 'float' : shotKind;

    if (effectiveShotKind === 'float') {
      this.rig.triggerFloater();
    } else {
      this.rig.triggerSpike(0, this.reticle.stickX, Math.max(this.reticle.stickY, 0.35), 'spike');
    }
    const timing = this.reticle.evaluateTiming(false);
    const spin = this.reticle.getSpinProfile('serve');
    const isJumpServe = !this.player.isGrounded;
    // Left-Click toss charge bonus up to +18% (now unclipped by flightTime floor!)
    const chargeBonus = 1.0 + this.lastTossCharge * 0.18;
    // Movement / approach speed adds ball speed to ALL serves (same concept as spiking!)
    const moveRatio = this._getCurrentMoveSpeedRatio();
    const moveSpeedBoost = 1.0 + moveRatio * 0.22;
    const moveTag = moveRatio > 0.4 ? ' +助跑' : '';

    const aimXFromLook = this.player.pos.x - Math.sin(this.player.yaw) * 13.5;
    const targetX = THREE.MathUtils.clamp(
      aimXFromLook + this.reticle.stickX * 3.2,
      -COURT.HALF_WIDTH + 0.35,
      COURT.HALF_WIDTH - 0.35
    );
    let targetZ = THREE.MathUtils.clamp(
      -5.6 - this.reticle.stickY * 2.9,
      -COURT.HALF_LENGTH + 0.45,
      -2.2
    );

    let flightTime;
    let omega = new THREE.Vector3();
    let trailHex = spin.colorHex;
    let ballShotType = 'spike';
    let label = spin.label;

    if (effectiveShotKind === 'float') {
      // Real SI 60–80 km/h Float Serve range (16.67–22.22 m/s at true 1 m/s = 3.6 km/h!)
      const floatTimingMult = timing.grade === 'perfect' ? 1.06 : timing.grade === 'good' ? 1.0 : 0.93;
      const floatMoveBoost = 1.0 + moveRatio * 0.11;
      const baseFloatSpd = isJumpServe ? 18.8 : 17.4;
      const horizDist = Math.hypot(targetX - this.ball.pos.x, targetZ - this.ball.pos.z);
      const desiredFloatSpd = THREE.MathUtils.clamp(
        baseFloatSpd * floatTimingMult * floatMoveBoost,
        16.67,
        21.8
      );
      flightTime = THREE.MathUtils.clamp(horizDist / desiredFloatSpd, 0.58, 1.15);
      trailHex = 0xc084fc;
      ballShotType = 'float';
      label = `🌀 飄球發球${moveTag}`;
    } else if (effectiveShotKind === 'tip' || effectiveShotKind === 'tip_up' || effectiveShotKind === 'tip_down') {
      const isDownRoll = effectiveShotKind === 'tip_down';
      targetZ = isDownRoll
        ? THREE.MathUtils.clamp(-2.25 - this.reticle.stickY * 0.9, -4.2, -1.55)
        : THREE.MathUtils.clamp(-4.6 - this.reticle.stickY * 1.4, -7.8, -2.5);
      flightTime = isDownRoll ? 1.24 : 1.92;
      trailHex = isDownRoll ? 0xf59e0b : 0x34d399;
      ballShotType = 'tip';
      const horizDir = new THREE.Vector3(targetX - this.ball.pos.x, 0, targetZ - this.ball.pos.z).normalize();
      const localRight = new THREE.Vector3().crossVectors(horizDir, new THREE.Vector3(0, 1, 0)).normalize();
      // Down-roll: sharp topspin short drop | Up-roll: lofty backspin lob!
      omega = localRight.clone().multiplyScalar(isDownRoll ? -24 : 12);
      label = isDownRoll ? '⬇ 往下搓短發球' : '⬆ 往上搓高吊發球';
    } else {
      // Live Attack Stat Jump-Serve Rocket Speed (Lv.2 = 17.0 m/s -> Lv.15 = 28.0+ m/s directly bound!)
      const atkStat = this.getActiveHeroStats().attack;
      const leftTossSpeedMult = this.lastTossWasLeftClick ? 1.12 : 0.92;
      const baseServeSpeed = atkStat.baseSpeedMs * (isJumpServe ? 1.03 : 0.90);
      const horizDist = Math.hypot(targetX - this.ball.pos.x, targetZ - this.ball.pos.z);
      const storyServeMult = this.mode === 'story' ? THREE.MathUtils.clamp(this.storyState.spikePowerMult, 0.9, 1.15) : 1.0;
      const desiredServeSpeed = THREE.MathUtils.clamp(
        baseServeSpeed * timing.multiplier * chargeBonus * leftTossSpeedMult * moveSpeedBoost * storyServeMult,
        10.0,
        38.5
      );
      flightTime = THREE.MathUtils.clamp(horizDist / desiredServeSpeed, 0.30, 1.38);
      const horizDir = new THREE.Vector3(targetX - this.ball.pos.x, 0, targetZ - this.ball.pos.z).normalize();
      const localRight = new THREE.Vector3().crossVectors(horizDir, new THREE.Vector3(0, 1, 0)).normalize();
      const spinBoost = (timing.grade === 'perfect' ? 1.32 : 1.04) * chargeBonus * atkStat.spinMult;
      const baseTopSpin = Math.max(isJumpServe ? 20 : 12, spin.topSpin);
      omega = new THREE.Vector3(0, -spin.sideSpin * spinBoost, 0).addScaledVector(
        localRight,
        -baseTopSpin * spinBoost
      );
      if (this.lastTossWasLeftClick) {
        const chgTag = this.lastTossCharge >= 0.45 ? ` 蓄力${Math.round(this.lastTossCharge * 100)}%` : '';
        label = `${isJumpServe ? '⚡ 左鍵跳發超速' : '⚡ 左鍵強發'}${chgTag}${moveTag}`;
      } else {
        label = `${spin.label}${moveTag}`;
      }
    }

    const scatterX = timing.grade === 'perfect' ? 0 : (Math.random() - 0.5) * (timing.grade === 'good' ? 0.55 : 1.65);
    const targetPt = new THREE.Vector3(targetX + scatterX, 0.25, targetZ);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, targetPt, flightTime);
    if (effectiveShotKind === 'power') {
      const horizDir = new THREE.Vector3(vel.x, 0, vel.z).normalize();
      const localRight = new THREE.Vector3().crossVectors(horizDir, new THREE.Vector3(0, 1, 0)).normalize();
      vel.addScaledVector(localRight, -spin.sideSpin * 0.12);
      vel.y += Math.max(0.65, (isJumpServe ? 22 : 14) * 0.11);
      if (timing.grade === 'perfect' || timing.grade === 'good') {
        this._ensureServeNetClearance(this.ball.pos, vel, omega, COURT.NET_HEIGHT + 0.20, -8.55, true);
      }
    } else if (effectiveShotKind === 'tip' || effectiveShotKind === 'tip_up' || effectiveShotKind === 'tip_down') {
      this._ensureServeNetClearance(
        this.ball.pos,
        vel,
        omega,
        COURT.NET_HEIGHT + (effectiveShotKind === 'tip_down' ? 0.16 : 0.45),
        -8.3,
        effectiveShotKind === 'tip_down'
      );
    } else if (effectiveShotKind === 'float') {
      // Exact net-clearance solver for Float Serves + real SI 60–80 km/h (16.67–22.22 m/s) band!
      const desiredNetY =
        timing.grade === 'perfect'
          ? COURT.NET_HEIGHT + 0.34
          : timing.grade === 'good'
          ? COURT.NET_HEIGHT + 0.28
          : COURT.NET_HEIGHT + 0.14;
      this._ensureServeNetClearance(this.ball.pos, vel, omega, desiredNetY, -8.35, false);
      this._clampFloatVelocity(vel, 16.67, 22.22);
    }

    const isPerfectPowerServe = effectiveShotKind === 'power' && timing.grade === 'perfect' && isJumpServe;
    this.phase = 'RALLY';
    this.activeTeamSide = 'player';
    this.teamTouches = 3;
    this.playerTouchCooldown = 0.45;
    this.lastHumanHitRole = 'serve';
    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'serve';
    this.ball.launch(vel, omega, isPerfectPowerServe ? 0xff5200 : trailHex, ballShotType, isPerfectPowerServe);
    this.audio.setBgmPhase('rally');
    if (timing.grade === 'perfect') {
      this.audio.playPerfectFlash();
      this.rig.triggerExertion(1.0);
    }
    if (isPerfectPowerServe) {
      this.hitstopTimer = 0.04;
      this.audio.duckBGM(0.30, 0.20);
      this._triggerMangaSpeedLines();
    }
    if (effectiveShotKind === 'float') {
      const traitTag =
        this.ball.floatTrait === 'rise'
          ? ' ⬆上飄'
          : this.ball.floatTrait === 'drop'
          ? ' ⬇急墜'
          : ' ⇄蛇行';
      label += traitTag;
    }

    const serveSfx =
      effectiveShotKind === 'float'
        ? 'float'
        : effectiveShotKind === 'tip' || effectiveShotKind === 'tip_up' || effectiveShotKind === 'tip_down'
        ? 'tip'
        : this.lastTossWasLeftClick && isJumpServe
        ? 'spike_sweet'
        : 'serve';
    this._feedbackHit(serveSfx, timing.grade, { ...spin, label, colorHex: trailHex }, vel.length(), vel);
    this._setStatus(label);
  }

  // === RIGHT CLICK: Float Serve / Air Float Attack (Offense) OR Underhand Receive / Dive Save (Ground) ===
  _handleRightClick() {
    if (this.paused || this.phase === 'POINT_PAUSE' || this.phase === 'MATCH_OVER') return;

    // 0. Right-Click while holding ball to serve -> Short Low Float Toss (矮拋跳飄)!
    if (this.phase === 'PLAYER_SERVE_HOLD') {
      this._executeShortFloatToss();
      return;
    }

    // 1. Float Serve during Serve Toss!
    if (this.phase === 'PLAYER_SERVE_TOSS') {
      this._executePlayerServe('float');
      return;
    }

    if (this.phase !== 'RALLY' || !this.ball.active || this.ball.floorBounced) return;

    // 2. Airborne Offense -> Float Attack (空中飄球: +10 km/h faster + approach speed bonus!)
    if (!this.player.isGrounded && !this.player.isBlocking) {
      if (this.playerTouchCooldown > 0) return;
      const handPos = this.player.getHandWorldPosition();
      if (handPos.distanceTo(this.ball.pos) > PLAYER.SPIKE_REACH) {
        this._showGrade('沒打到', '距離打點太遠', '#94a3b8');
        return;
      }

      this.rig.triggerFloater();
      const timing = this.reticle.evaluateTiming(false);
      const moveRatio = this._getCurrentMoveSpeedRatio();
      const moveSpeedBoost = 1.0 + moveRatio * 0.22;
      const moveTag = moveRatio > 0.4 ? ' +助跑' : '';

      const aimX = THREE.MathUtils.clamp(this.reticle.stickX * 4.0, -COURT.HALF_WIDTH + 0.4, COURT.HALF_WIDTH - 0.4);
      const aimZ = THREE.MathUtils.clamp(-5.6 - this.reticle.stickY * 2.6, -COURT.HALF_LENGTH + 0.45, -2.5);
      const targetPt = new THREE.Vector3(aimX, 0.25, aimZ);
      const horizDist = Math.hypot(targetPt.x - this.ball.pos.x, targetPt.z - this.ball.pos.z);
      const floatTimingMult = timing.grade === 'perfect' ? 1.06 : timing.grade === 'good' ? 1.0 : 0.93;
      const floatMoveBoost = 1.0 + moveRatio * 0.11;
      const desiredFloatSpd = THREE.MathUtils.clamp(18.2 * floatTimingMult * floatMoveBoost, 16.67, 21.8);
      const flightTime = THREE.MathUtils.clamp(horizDist / desiredFloatSpd, 0.34, 0.85);
      const vel = BallPhysics.computeArcVelocity(this.ball.pos, targetPt, flightTime);
      this._ensureServeNetClearance(this.ball.pos, vel, new THREE.Vector3(), COURT.NET_HEIGHT + 0.24, -8.35, false);
      this._clampFloatVelocity(vel, 16.67, 22.22);

      this.playerTouchCooldown = 0.45;
      this.lastHumanHitRole = 'spike';
      if (this.mode === 'match' || this.mode === 'story') this.flow.recordSpikeAttempt();
      this.ball.lastTouchTeam = 'player';
      this.ball.lastTouchRole = 'spike';
      this._registerTouch('player', 'spike');
      this.ball.launch(vel, new THREE.Vector3(0, 0, 0), 0xc084fc, 'float');
      const floatTraitTag =
        this.ball.floatTrait === 'rise'
          ? ' ⬆上飄'
          : this.ball.floatTrait === 'drop'
          ? ' ⬇急墜'
          : ' ⇄蛇行';
      this._feedbackHit(
        'float',
        timing.grade,
        { label: `🌀 空中飄球${floatTraitTag}${moveTag}`, sideSpin: 0, topSpin: 0, colorHex: 0xc084fc },
        vel.length(),
        vel
      );
      if (this.mode === 'practice' && this.practiceDrill === 'spike') {
        this.playerScore++;
        this._updateScoreUI();
      }
      return;
    }

    // 3. Ground Right-Click -> Shift + Right-Click triggers Dive Save, otherwise Underhand Receive!
    if (!this.player.isGrounded || this.playerTouchCooldown > 0) return;
    if (this.player.keys.has('ShiftLeft') || this.player.keys.has('ShiftRight')) {
      this._handleDiveKey();
      return;
    }
    this._executePlayerReceive('underhand');
  }

  // === DEDICATED FORWARD DIVE (F / V or Shift + Right-Click) ===
  _handleDiveKey() {
    if (this.paused || this.phase !== 'RALLY') return;
    if (!this.player.isGrounded) return;

    const dived = this.player.triggerForwardDive();
    if (!dived) {
      if (this.player.stamina < 12) {
        this._showGrade('體力不足', '無法魚躍救球', '#ef4444');
      }
      return;
    }

    // Immediate catch check if ball is already right in front of us on dive start
    this._checkActiveDiveCatch();
  }

  // Active scoop check while lunging forward in Dive!
  _checkActiveDiveCatch() {
    if (
      !this.player.diveCatchActive ||
      this.phase !== 'RALLY' ||
      !this.ball.active ||
      this.ball.floorBounced ||
      this.playerTouchCooldown > 0
    ) {
      return;
    }
    const defStat = this.getActiveHeroStats().defense;
    const horizDist = Math.hypot(this.ball.pos.x - this.player.pos.x, this.ball.pos.z - this.player.pos.z);
    if (horizDist <= PLAYER.DIVE_REACH + defStat.diveReachBonusM && this.ball.pos.y <= 1.95) {
      this.player.diveCatchActive = false;
      this._executePlayerReceive('dive');
    }
  }

  // === KEY Q: Forehead-Triangle Overhand Set (2nd touch -> Sets high to Ally AI Attacker!) OR Overhand Receive (1st touch vs Floater!) ===
  _handleOverhandReceive() {
    if (this.paused || this.phase !== 'RALLY' || !this.ball.active || this.ball.floorBounced) return;
    if (this.playerTouchCooldown > 0) return;

    // 2nd Touch Setting Role (二傳位置): Q key launches a clean high attack set to our AI Wing Attacker (#5 小宇)!
    const isSecondTouchSet =
      this.activeTeamSide === 'player' &&
      this.teamTouches === 1 &&
      this.ai.libero?.mesh?.root?.visible &&
      this.mode !== 'practice';

    if (isSecondTouchSet) {
      this._executePlayerOverhandSet();
      return;
    }

    if (!this.player.isGrounded) return;
    this._executePlayerReceive('overhand');
  }

  // === KEY Q (2nd Touch): Player Forehead-Triangle Overhand Set to Ally AI Spiker ===
  _executePlayerOverhandSet() {
    const horizDist = Math.hypot(this.ball.pos.x - this.player.pos.x, this.ball.pos.z - this.player.pos.z);
    const ballY = this.ball.pos.y;
    const maxReach = PLAYER.OVERHAND_REACH + 0.65;
    if (horizDist > maxReach || ballY > 3.25 || ballY < 0.75) {
      this.rig.triggerSet();
      this._showGrade('沒舉到', '距離球太遠，靠近球再按 Q 舉球', '#94a3b8');
      return;
    }

    // Trigger forehead-triangle Overhand Set pose & deduct dynamic receive/set stamina!
    this.rig.triggerSet();
    const timing = this.reticle.evaluateTiming(false);
    const setStamina = this._applyDynamicReceiveStamina(timing.grade === 'perfect', this.ball.vel.length());
    const fatigue = this.player.getFatigueMetrics();
    const setTarget = this.ai.getAllyAttackerSetTarget();

    // Subtle fatigue / timing scatter so high stamina + good timing gives pinpoint sets!
    const errScale = (timing.grade === 'perfect' ? 0.15 : timing.grade === 'good' ? 0.42 : 0.78) + fatigue.fatigueFactor * 0.45;
    setTarget.x = THREE.MathUtils.clamp(setTarget.x + (Math.random() - 0.5) * 0.55 * errScale, -3.95, 3.95);
    setTarget.z = THREE.MathUtils.clamp(setTarget.z + (Math.random() - 0.5) * 0.35 * errScale, 0.45, 1.35);
    setTarget.y = THREE.MathUtils.clamp(setTarget.y + (Math.random() - 0.5) * 0.25 * errScale, 3.05, 3.65);

    const flightTime = timing.grade === 'perfect' ? 1.52 : 1.62;
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, setTarget, flightTime);

    this.playerTouchCooldown = 0.48;
    this.lastHumanHitRole = 'set';
    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'setter';
    this._registerTouch('player', 'setter');
    this.ball.launch(vel, new THREE.Vector3(0, 0, 0), 0x38bdf8, 'normal');
    this.ai.notifyPlayerSetToAlly(setTarget);

    this.audio.playHit('set', timing.grade === 'perfect' ? 'perfect' : 'good', 0);
    this._spawnSparks(this.ball.pos, 0x38bdf8, 12);
    this._showGrade('🙌 高手舉球！', '穩定托高給隊友進攻！', '#38bdf8');
    this._setStatus('漂亮 Q 鍵高手舉球！隊友助跑拉弓準備扣殺！🔥');
  }

  // === MOUSE WHEEL: Wheel Up (dir < 0) = 往上搓球 (High Lob Tip) | Wheel Down (dir > 0) = 往下搓球 (Sharp Tight-Net Downward Roll!) ===
  _handleWheelTip(dir = -1) {
    if (this.paused || this.phase === 'POINT_PAUSE' || this.phase === 'MATCH_OVER') return;

    const isDownRoll = dir > 0; // Wheel Down = 往下搓球 | Wheel Up = 往上搓球

    if (this.phase === 'PLAYER_SERVE_TOSS') {
      this._executePlayerServe(isDownRoll ? 'tip_down' : 'tip_up');
      return;
    }

    if (this.phase !== 'RALLY' || !this.ball.active || this.ball.floorBounced || this.playerTouchCooldown > 0) return;
    if (this.player.isBlocking) return;

    const handPos = this.player.getHandWorldPosition();
    if (handPos.distanceTo(this.ball.pos) > PLAYER.SERVE_REACH) return;

    const aimX = THREE.MathUtils.clamp(this.reticle.stickX * 3.8, -COURT.HALF_WIDTH + 0.45, COURT.HALF_WIDTH - 0.45);
    let aimZ, flightTime, trailHex, spinVal, title, detail, statusText;

    if (isDownRoll) {
      // 往下搓球：快速壓腕下搓，貼網急墜進前排三米線空檔（帶強烈正旋下墜！）
      this.rig.triggerSpike(0, this.reticle.stickX, 0.75, 'spike');
      aimZ = THREE.MathUtils.clamp(-2.05 - this.reticle.stickY * 1.15, -4.2, -1.25);
      flightTime = 0.86;
      trailHex = 0xf59e0b;
      spinVal = -28; // Strong topspin for tight downward drop!
      title = '⬇ 往下搓球！';
      detail = '貼網急墜短搓・偷襲網前空檔';
      statusText = '漂亮往下搓球！貼網急墜網前！';
    } else {
      // 往上搓球：輕巧上挑高搓，高弧度越過攔網手掌落向中後場空檔（帶微幅後旋緩衝！）
      this.rig.triggerSet();
      aimZ = THREE.MathUtils.clamp(-4.6 - this.reticle.stickY * 2.1, -8.1, -2.2);
      flightTime = 1.56;
      trailHex = 0x34d399;
      spinVal = 14; // Soft backspin lob!
      title = '⬆ 往上搓球！';
      detail = '高挑越過攔網・輕柔落向空檔';
      statusText = '漂亮往上搓球高挑越過攔網！';
    }

    const targetPt = new THREE.Vector3(aimX, 0.25, aimZ);
    const vel = BallPhysics.computeArcVelocity(this.ball.pos, targetPt, flightTime);
    const horizDir = new THREE.Vector3(vel.x, 0, vel.z).normalize();
    const localRight = new THREE.Vector3().crossVectors(horizDir, new THREE.Vector3(0, 1, 0)).normalize();
    const omega = localRight.clone().multiplyScalar(spinVal);

    // Ensure clean net clearance (higher loft for Up-Roll, razor-tight skim for Down-Roll!)
    if (isDownRoll) {
      vel.y += 0.45;
      this._ensureServeNetClearance(this.ball.pos, vel, omega, COURT.NET_HEIGHT + 0.14, -7.8, true);
    } else {
      vel.y += 0.65;
      this._ensureServeNetClearance(this.ball.pos, vel, omega, COURT.NET_HEIGHT + 0.72, -8.35, false);
    }

    this.playerTouchCooldown = 0.45;
    this.lastHumanHitRole = 'tip';
    if (this.mode === 'match' || this.mode === 'story') this.flow.recordSpikeAttempt();
    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'tip';
    this._registerTouch('player', 'tip');
    this.ball.launch(vel, omega, trailHex, 'tip');
    this.audio.playHit('tip', 'perfect', Math.abs(spinVal));
    this._spawnSparks(this.ball.pos, trailHex, 12);
    this._showGrade(title, detail, isDownRoll ? '#f59e0b' : '#34d399');
    this._setStatus(statusText);

    if (this.mode === 'practice' && this.practiceDrill === 'spike') {
      this.playerScore++;
      this._updateScoreUI();
    }
  }

  // === Unified Receive Logic: Tight Underhand Reach + Above-Shoulder Body-Hit Shank + Stamina Penalty ===
  _executePlayerReceive(kind) {
    const playerFeet = this.player.pos;
    const horizDist = Math.hypot(this.ball.pos.x - playerFeet.x, this.ball.pos.z - playerFeet.z);
    const ballY = this.ball.pos.y;
    const eyeY = this.player.pos.y + this.player.currentEyeY;
    const shoulderY = eyeY - PLAYER.SHOULDER_OFFSET_FROM_EYE;

    if (kind === 'underhand') this.rig.triggerBump();
    if (kind === 'overhand') this.rig.triggerSet();

    // 1. UNDERHAND HEIGHT & BODY / FOOT HIT RULES:
    // - Above shoulder (eyeY - 0.10): hits body -> SHANK + stamina drain; else MISS!
    // - Below feet (y < 0.34m while standing): hits feet -> treated as BODY HIT SHANK + stamina drain; else MISS!
    if (kind === 'underhand') {
      if (ballY > shoulderY) {
        if (horizDist <= PLAYER.BODY_HIT_RADIUS && ballY <= eyeY + 0.38) {
          this._triggerBodyHitShank('高於肩膀打中身體');
        } else {
          this._showGrade('沒接到', '球高於肩膀，請按 Q 高手', '#94a3b8');
        }
        return;
      }
      if (ballY < PLAYER.FOOT_HIT_HEIGHT && !this.player.isCrouching) {
        if (horizDist <= PLAYER.BODY_HIT_RADIUS * 0.92) {
          this._triggerBodyHitShank('打到腳視為打中身體');
        } else {
          this._showGrade('沒接到', '球太低，請按 F 魚躍或 C 低重心', '#94a3b8');
        }
        return;
      }
    }

    const defStat = this.getActiveHeroStats().defense;
    const lockAcc = this.reticle.receiveLockAccuracy;
    const pciBonus = lockAcc * PLAYER.RECEIVE_LATERAL_REACH;
    const crouchBonus = this.player.isCrouching && kind === 'underhand' ? PLAYER.RECEIVE_CROUCH_BONUS : 0;
    const effectiveReach =
      kind === 'dive'
        ? PLAYER.DIVE_REACH + 0.25 + defStat.diveReachBonusM
        : kind === 'overhand'
        ? PLAYER.OVERHAND_REACH + pciBonus * 0.5
        : PLAYER.RECEIVE_BASE_REACH + crouchBonus + pciBonus;

    const maxY = kind === 'overhand' ? 2.85 : shoulderY + 0.05;
    if (horizDist > effectiveReach || ballY > maxY) {
      this._showGrade('沒接到', '超出接球範圍', '#94a3b8');
      return;
    }

    const timing = this.reticle.evaluateTiming(this.player.isCrouching);
    const fatigue = this.player.getFatigueMetrics();
    const incomingType = this.ball.shotType; // 'float' | 'spike' | 'normal' | 'tip'
    const incomingVel = this.ball.vel.clone();
    const incomingSpeed = incomingVel.length();
    // Dynamic ball-speed & shot-type receive stamina (Dive already paid -18 on launch!)
    let receiveStaminaResult = null;
    if (kind !== 'dive') {
      receiveStaminaResult = this._applyDynamicReceiveStamina(timing.grade === 'perfect', incomingSpeed);
    }
    const speedFactor = THREE.MathUtils.clamp((incomingSpeed - 6.8) / 9.5, 0.18, 1.85);
    const speedTier = incomingSpeed > 13.4 ? 'high' : incomingSpeed > 10.2 ? 'mid' : 'low';
    const zone = this.reticle.receiveZone; // 'center' | 'left' | 'right' | 'miss'

    // === Compute Exact Shank Probability from Matrix + Low-Stamina Fatigue Penalty! ===
    let rateKey = 'underhand_center';
    if (kind === 'dive') {
      rateKey = 'dive';
    } else if (kind === 'overhand') {
      rateKey = 'overhand';
    } else {
      rateKey = zone === 'center' ? 'underhand_center' : 'underhand_side';
    }

    const row = SHANK_RATES[rateKey];
    let shankProb = incomingType === 'float' ? row.float : row[speedTier];

    // Modifiers: Timing, Low Stance, LOW-DEFENSE HIGH-ERROR MECHANISM (Lv.1~4 high shank / Lv.10~15 rock-solid!), Miss zone & Fatigue!
    if (timing.grade === 'perfect') shankProb *= 0.55;
    else if (timing.grade === 'early' || timing.grade === 'late') shankProb *= 1.55;
    if (zone === 'miss' && kind !== 'dive') shankProb += 0.2;
    if (this.player.isCrouching && kind === 'underhand') shankProb *= 0.72;
    // Apply 4-stat Defense error delta (+34% at Lv.1 -> -24% at Lv.15, stronger vs heavy spikes!)
    const spikeWeight = incomingType === 'spike' || speedTier === 'high' ? 1.15 : 0.85;
    shankProb += defStat.errorRateDelta * spikeWeight;
    shankProb += fatigue.shankPenalty;
    shankProb = THREE.MathUtils.clamp(shankProb, 0.015, 0.92);

    const didShank = Math.random() < shankProb;
    this.playerTouchCooldown = 0.45;

    if (didShank) {
      this.ai.recordFirstTouchQuality('poor');
      // Low Defense (Lv.1~Lv.4) can either shank wild out-of-bounds OR pop an Over-Net Overpass (一傳過網送分!)
      const isOverNetOverpass =
        kind !== 'dive' &&
        Math.random() < defStat.overpassProb;

      let wildVel;
      if (isOverNetOverpass) {
        const overpassDest = new THREE.Vector3(
          THREE.MathUtils.clamp(this.ball.pos.x + (Math.random() - 0.5) * 3.2, -3.5, 3.5),
          0.35,
          -(1.7 + Math.random() * 2.2)
        );
        wildVel = BallPhysics.computeArcVelocity(this.ball.pos, overpassDest, 1.42);
        wildVel.y = Math.max(wildVel.y, 5.2);
      } else {
        // Out-of-bounds / high wild shank!
        const wildX = (Math.random() < 0.5 ? -1 : 1) * (3.2 + Math.random() * 2.6);
        const wildZ = 1.6 + Math.random() * 2.4;
        wildVel = new THREE.Vector3(wildX, 7.4 + Math.random() * 2.0, wildZ);
      }

      this.ball.lastTouchTeam = 'player';
      this.ball.lastTouchRole = 'shank';
      this._registerTouch('player', 'receive');
      this.ball.launch(wildVel, new THREE.Vector3(6, 8, 4), 0xfb923c, 'normal');
      this.audio.playHit('shank', 'weak', 0);
      // Speed-scaled vibration + Newtonian recoil pushback + recovery/knockdown on shank!
      this.player.applyRecoil(incomingVel, 2.0 + speedFactor * 2.8, true);
      this.player.triggerShake(
        0.065 + speedFactor * 0.055,
        0.18 + speedFactor * 0.07,
        0.045 + speedFactor * 0.035
      );
      this.rig.triggerRecoilJolt(0.75 + speedFactor * 0.55);
      this.fovPunch = Math.max(this.fovPunch, 1.3 + speedFactor * 1.1);

      let reason = defStat.level <= 4 ? `防守 Lv.${defStat.level} 偏低接噴` : '接點偏移';
      if (isOverNetOverpass) {
        reason = `防守 Lv.${defStat.level} 一傳不到位直接過網送分！`;
      } else if (kind === 'underhand' && incomingType === 'float') {
        reason = '低手接飄球易噴 (改Q)';
      } else if (kind === 'overhand' && (incomingType === 'spike' || speedTier === 'high')) {
        reason = '高手接重扣易噴 (改低手)';
      } else if (kind === 'underhand' && zone !== 'center') {
        reason = '打到側邊接噴';
      }

      this._showGrade(isOverNetOverpass ? '一傳過網！' : '接飛噴球！', reason, '#fb7185');
      this._setStatus(isOverNetOverpass ? '糟糕！一傳直接飛過網送分機！' : '接噴！');
      return;
    }

    // === CLEAN RECEIVE! Record 1st-touch reception quality so AI Setter varies set precision naturally! ===
    let finalGrade = timing.grade;
    if (kind === 'dive' || (kind === 'overhand' && incomingType === 'float')) {
      finalGrade = 'perfect';
    } else if (timing.grade === 'good' && zone === 'center') {
      finalGrade = 'perfect';
    }
    this.ai.recordFirstTouchQuality(finalGrade === 'perfect' ? 'perfect' : finalGrade === 'good' ? 'good' : 'poor');

    const nextTouchCount = this.activeTeamSide === 'player' ? this.teamTouches + 1 : 1;
    let targetPos;
    let flightTime;

    // Tapered receive platform power: hitting closer to narrow front tip = stronger pop power!
    const powerFactor = kind === 'underhand' ? this.reticle.receivePowerFactor : 1.0;

    if (
      nextTouchCount >= 3 ||
      (this.mode === 'practice' && this.practiceDrill === 'receive' && !this.ai.setter.mesh.root.visible)
    ) {
      targetPos = new THREE.Vector3(
        THREE.MathUtils.clamp(this.reticle.stickX * 3.8, -3.8, 3.8),
        0.5,
        THREE.MathUtils.clamp(-5.2 - (powerFactor - 1.0) * 5.5, -8.4, -3.5)
      );
      flightTime = 1.68 / Math.max(0.85, powerFactor);
    } else {
      const sweetBonus = zone === 'center' ? 0.45 : 1.0;
      const scatter =
        (finalGrade === 'perfect' ? 0.08 : finalGrade === 'good' ? 0.36 : 1.15) * sweetBonus;
      // Front tip (powerFactor > 1.15) pops higher/stronger forward; center sweet-spot hits setter directly!
      const extraForwardZ = powerFactor > 1.12 ? -(powerFactor - 1.0) * 1.6 : 0;
      targetPos = new THREE.Vector3(
        1.15 + this.reticle.stickX * 0.25 + (Math.random() - 0.5) * scatter,
        2.35 + (powerFactor - 1.0) * 1.4,
        THREE.MathUtils.clamp(1.42 + extraForwardZ + (Math.random() - 0.5) * scatter, 0.55, 2.8)
      );
      flightTime = (kind === 'dive' ? 1.68 : finalGrade === 'perfect' ? 1.46 : 1.35) * Math.max(0.92, powerFactor);
    }

    const vel = BallPhysics.computeArcVelocity(this.ball.pos, targetPos, flightTime);
    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = kind;
    this.ai.lastAllyTouchId = 'player';
    this._registerTouch('player', kind);
    const recvColor =
      kind === 'dive'
        ? 0x34d399
        : kind === 'overhand'
        ? 0xc084fc
        : finalGrade === 'perfect'
        ? 0xfacc15
        : 0x38bdf8;
    this.ball.launch(vel, new THREE.Vector3(0, 0, 0), recvColor, 'normal');

    // Vivid receive VFX burst so receive arc is immediately unmistakable!
    this._spawnSparks(this.ball.pos, recvColor, kind === 'dive' ? 22 : 16);

    const title =
      kind === 'dive'
        ? '魚躍救起'
        : kind === 'overhand'
        ? '高手穩接'
        : zone === 'center'
        ? '甜蜜點到位'
        : '側邊接起';

    const staminaTag =
      receiveStaminaResult && receiveStaminaResult.deducted > 8.0
        ? `（重球 -${receiveStaminaResult.deducted.toFixed(1)} 體力）`
        : receiveStaminaResult && timing.grade === 'perfect' && receiveStaminaResult.rawCost >= 5.0
        ? `（完美卸力 -40%）`
        : '';

    const detail =
      (kind === 'dive'
        ? '扣體力・起身中'
        : kind === 'overhand' && incomingType === 'float'
        ? '完美抗飄球'
        : nextTouchCount >= 3
        ? '墊過網'
        : '到位給舉球') + staminaTag;

    this.audio.playHit(
      kind === 'overhand' ? 'set' : 'receive',
      finalGrade === 'perfect' ? 'perfect' : 'good',
      0
    );
    if (kind === 'dive') {
      this.audio.playCrowdGasp();
      this.player.triggerShake(0.06 + speedFactor * 0.04, 0.16, 0.03);
      this.rig.triggerRecoilJolt(0.6 + speedFactor * 0.4);
    } else {
      // Speed-scaled tactile vibration & Newtonian recoil knockback + recovery/knockdown (C/Ctrl Low Stance prevents knockdown!)
      this.player.applyRecoil(incomingVel, 1.45 + speedFactor * 3.1, true);
      this.player.triggerShake(
        0.028 + speedFactor * 0.058,
        0.11 + speedFactor * 0.08,
        0.022 + speedFactor * 0.038
      );
      this.rig.triggerRecoilJolt(0.35 + speedFactor * 0.7);
      this.fovPunch = Math.max(this.fovPunch, 0.6 + speedFactor * 1.15);
    }
    if (finalGrade === 'perfect' || kind === 'dive') {
      this._spawnSparks(this.ball.pos, kind === 'dive' ? 0x34d399 : 0xfacc15, 14);
      if (finalGrade === 'perfect') this.audio.playPerfectFlash();
    }

    this._showGrade(title, detail, kind === 'dive' ? '#34d399' : '#facc15');
    this._setStatus(title);

    if (this.mode === 'practice' && this.practiceDrill === 'receive') {
      this.playerScore++;
      this._updateScoreUI();
    }
  }

  /**
   * Computes and deducts dynamic receive stamina based on incoming Ball Speed & Shot Type
   * (Spike/Serve 6~14 pts | Floater 5~7 pts | Free Ball 2~3 pts), applying Perfect Timing (-40%)
   * and Defense Stat (up to -30% at Lv.15) mitigation.
   * When actual deducted stamina > 8 pts, triggers orange-red stamina bar wave flash, arm vibration & gasp SFX!
   */
  _applyDynamicReceiveStamina(isPerfectTiming, incomingSpeed) {
    const defStat = this.getActiveHeroStats().defense;
    const isFloater = Boolean(this.ball.isFloater || this.ball.shotType === 'float');
    const isServe = this.ball.lastTouchRole === 'serve';
    const isSpike = this.ball.shotType === 'spike' || this.ball.lastTouchRole === 'spike';

    const calc = computeReceiveStaminaCost({
      ballSpeed: incomingSpeed,
      isSpike,
      isServe,
      isFloater,
      floaterLateralMag: this.ball.lastLateralSway || 0.5,
      isPerfectTiming,
      defenseLevel: defStat.level,
    });

    const deducted = this.player.consumeStamina(calc.finalCost, { skipStaminaCostMult: true });

    if (deducted > 8.0) {
      this._triggerHeavyStaminaImpactFeedback(deducted);
    }

    return { ...calc, deducted };
  }

  _triggerHeavyStaminaImpactFeedback(deducted) {
    // 1. Orange-red shockwave flash on the bottom-left Stamina Bar & Portrait Box!
    const els = [this.hud.staminaBar, this.hud.staminaFill, this.hud.portraitBox].filter(Boolean);
    els.forEach((el) => {
      el.classList.remove('stamina-heavy-hit');
      void el.offsetWidth;
      el.classList.add('stamina-heavy-hit');
    });
    if (this._heavyStaminaTimer) clearTimeout(this._heavyStaminaTimer);
    this._heavyStaminaTimer = setTimeout(() => {
      els.forEach((el) => el.classList.remove('stamina-heavy-hit'));
    }, 580);

    // 2. Crisp forearm shudder vibration + subtle gasp sound ("這一球很重！")
    const intensity = THREE.MathUtils.clamp((deducted - 8.0) / 6.0, 0.25, 1.0);
    this.rig.triggerRecoilJolt(0.65 + intensity * 0.55);
    this.player.triggerShake(0.035 + intensity * 0.032, 0.16, 0.02 + intensity * 0.02);
    this.audio.playBreathingGasp(0.55 + intensity * 0.4);
  }

  _triggerBodyHitShank(label = '打中身體') {
    const incomingVel = this.ball.vel.clone();
    const speedFactor = THREE.MathUtils.clamp((incomingVel.length() - 6.8) / 9.5, 0.35, 1.85);
    this.playerTouchCooldown = 0.55;
    this.player.stamina = Math.max(0, this.player.stamina - PLAYER.BODY_SHANK_STAMINA_COST);
    // High-pop body shank so Setter can still chase & high-ball correct!
    const wildX = (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 2.0);
    const wildVel = new THREE.Vector3(wildX, 7.4 + Math.random() * 1.8, 1.5 + Math.random() * 2.0);

    this.ball.lastTouchTeam = 'player';
    this.ball.lastTouchRole = 'shank';
    this._registerTouch('player', 'receive');
    this.ball.launch(wildVel, new THREE.Vector3(6, 7, 5), 0xf43f5e, 'normal');
    this.audio.playHit('shank', 'weak', 0);
    this.player.applyRecoil(incomingVel, 2.4 + speedFactor * 2.8, true);
    this.player.triggerShake(0.085 + speedFactor * 0.05, 0.22, 0.06 + speedFactor * 0.035);
    this.rig.triggerRecoilJolt(0.95 + speedFactor * 0.45);
    this.fovPunch = Math.max(this.fovPunch, 2.2);
    this._showGrade('接噴！-體力', `${label} (改按Q高手)`, '#fb7185');
    this._setStatus('高球打身接噴');
  }

  // Passive upper-body collision if opponent's high shot smacks right into player's chest/head!
  _checkUpperBodyHit() {
    if (
      this.phase !== 'RALLY' ||
      !this.ball.active ||
      this.ball.floorBounced ||
      this.playerTouchCooldown > 0 ||
      this.player.isBlocking ||
      this.ball.vel.z < 2.2 ||
      this.activeTeamSide !== 'opp'
    ) {
      return;
    }
    const eyeY = this.player.pos.y + this.player.currentEyeY;
    const shoulderY = eyeY - PLAYER.SHOULDER_OFFSET_FROM_EYE;
    const horizDist = Math.hypot(this.ball.pos.x - this.player.pos.x, this.ball.pos.z - this.player.pos.z);

    // Passive body & foot collision if opponent's ball smacks directly into upper body OR feet!
    if (horizDist <= 0.46) {
      if (this.ball.pos.y > shoulderY && this.ball.pos.y <= eyeY + 0.24) {
        this._triggerBodyHitShank('高球直接打中身體');
      } else if (
        this.ball.pos.y < PLAYER.FOOT_HIT_HEIGHT &&
        !this.player.isCrouching &&
        !this.player.isDiving
      ) {
        this._triggerBodyHitShank('低球打中腳部');
      }
    }
  }

  // === Continuous Check for Player Two-Hand Block (Key E, Defensive-Only) ===
  _checkPlayerBlock() {
    if (
      !this.player.isBlocking ||
      !this.player.canBlock ||
      this.phase !== 'RALLY' ||
      !this.ball.active ||
      this.ball.floorBounced ||
      this.blockTouchCooldown > 0
    ) {
      return;
    }

    if (this.ball.vel.z < 0.4) return;

    const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
    const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    const blockPos = new THREE.Vector3(
      this.player.pos.x,
      this.player.pos.y + 2.28,
      this.player.pos.z
    )
      .addScaledVector(fwd, 0.5)
      .addScaledVector(right, this.player.blockShift * 0.85);

    const dx = Math.abs(this.ball.pos.x - blockPos.x);
    const signedDy = this.ball.pos.y - blockPos.y;
    const dz = Math.abs(this.ball.pos.z - blockPos.z);

    if (dx < 0.76 && signedDy >= -0.78 && signedDy <= 0.70 && dz < 0.68) {
      const incomingVel = this.ball.vel.clone();
      const speedFactor = THREE.MathUtils.clamp((incomingVel.length() - 7.0) / 9.5, 0.35, 1.9);

      this.blockTouchCooldown = 0.55;
      const res = BallPhysics.computeBlockDeflection(this.ball.pos, blockPos, incomingVel, 'player');
      // Blend player's manual lateral block-hand aim into clean blocks
      if (res.isCleanStuff) {
        res.vel.x += this.player.blockShift * 2.0;
      }

      this.lastHumanHitRole = 'block';
      this.ball.lastTouchTeam = 'player';
      this.ball.lastTouchRole = res.role;
      this.activeTeamSide = 'player';
      this.teamTouches = 0;
      this._updateTouchDots();

      this.ball.launch(res.vel, res.omega, res.colorHex, 'normal');
      this.audio.playHit('block', res.audioQuality, 0);
      if (res.isCleanStuff) {
        this.audio.playCheer(true, true);
        this.audio.playPerfectFlash();
        this.audio.duckBGM(0.28, 0.22);
        this.court.triggerCrowdCheer(1.3);
        this.hitstopTimer = 0.04;
        this._triggerMangaSpeedLines();
        this.triggerPortraitMood('fierce', 2.4);
        this.triggerAnimeCutIn(
          this.heroProfile,
          'fierce',
          `ACE #${this.heroProfile.number}`,
          'MONSTER BLOCK!!',
          '銅牆鐵壁封殺！！✋',
          '#facc15'
        );
      } else if (res.kind === 'head' || res.kind === 'outside_hand') {
        this.audio.playCrowdGasp();
        this.triggerPortraitMood('sweat', 1.8);
      }
      this._spawnSparks(this.ball.pos, res.colorHex, res.isCleanStuff ? 22 : 14);
      // Heavy speed-scaled block impact vibration + airborne recoil off the net!
      const impactScale = res.kind === 'fingertip' ? 0.55 : res.kind === 'head' ? 1.15 : 1.0;
      this.player.applyRecoil(incomingVel, (1.85 + speedFactor * 2.85) * impactScale, true);
      this.player.triggerShake(
        (0.07 + speedFactor * 0.068) * impactScale,
        0.18 + speedFactor * 0.09,
        (0.05 + speedFactor * 0.045) * impactScale
      );
      this.rig.triggerRecoilJolt((0.8 + speedFactor * 0.65) * impactScale);
      this.fovPunch = Math.max(this.fovPunch, (1.8 + speedFactor * 1.4) * impactScale);

      const gradeTitle = res.isCleanStuff
        ? 'MONSTER BLOCK!!'
        : res.kind === 'head'
        ? '打中頭彈高！！'
        : res.kind === 'fingertip'
        ? '擦到手指後彈！'
        : res.kind === 'outside_hand'
        ? '打到外側手！'
        : '攔網彈飛四周！';
      const gradeColor = res.isCleanStuff
        ? '#facc15'
        : res.kind === 'head'
        ? '#fb923c'
        : res.kind === 'outside_hand'
        ? '#c084fc'
        : '#38bdf8';
      this._showGrade(gradeTitle, res.status, gradeColor);
      this._setStatus(res.status);

      if (this.mode === 'practice' && this.practiceDrill === 'block') {
        this.playerScore++;
        this._updateScoreUI();
      }
    }
  }

  _feedbackHit(type, grade, spin, speedMs, launchVel = null) {
    // True SI physics unit conversion (1 m/s = 3.6 km/h — ZERO artificial 1.45x multiplier!)
    const kmh = Math.round(speedMs * 3.6);
    const q = grade === 'perfect' ? 'perfect' : grade === 'good' ? 'good' : 'weak';
    const spinMag = Math.hypot(spin.sideSpin || 0, spin.topSpin || 0);
    this.audio.playHit(type, q, spinMag);

    const hitSpeedFactor = THREE.MathUtils.clamp((speedMs - 9.5) / 10.5, 0.2, 1.8);

    // Newtonian equal-and-opposite strike recoil (stronger on faster cannon spikes & jump serves!)
    if (launchVel) {
      const recoilDir = new THREE.Vector3(-launchVel.x, 0, -launchVel.z);
      this.player.applyRecoil(recoilDir, 0.85 + hitSpeedFactor * 1.65);
      this.rig.triggerRecoilJolt(0.32 + hitSpeedFactor * 0.62);
    }

    if (grade === 'perfect') {
      if (this.mode === 'match' || this.mode === 'story') this.flow.recordPerfectHit();
      this._spawnSparks(this.ball.pos, spin.colorHex || 0xfacc15, 20);
      this.player.triggerShake(
        0.065 + hitSpeedFactor * 0.045,
        0.15 + hitSpeedFactor * 0.06,
        0.04 + hitSpeedFactor * 0.03
      );
      this.fovPunch = Math.max(this.fovPunch, 1.5 + hitSpeedFactor * 1.2);
    } else if (grade === 'good') {
      this._spawnSparks(this.ball.pos, 0x38bdf8, 10);
      this.player.triggerShake(
        0.03 + hitSpeedFactor * 0.025,
        0.09 + hitSpeedFactor * 0.04,
        0.02 + hitSpeedFactor * 0.015
      );
      this.fovPunch = Math.max(this.fovPunch, 0.65 + hitSpeedFactor * 0.6);
    } else if (launchVel) {
      this.player.triggerShake(0.02 + hitSpeedFactor * 0.015, 0.08, 0.01);
    }

    const title =
      grade === 'perfect'
        ? 'PERFECT'
        : grade === 'good'
        ? 'GOOD'
        : grade === 'early'
        ? 'EARLY'
        : 'LATE';

    const color =
      grade === 'perfect' ? '#facc15' : grade === 'good' ? '#34d399' : '#fb923c';

    this._showGrade(title, `${spin.label} ${kmh}km/h`, color);
  }

  _registerTouch(team, role) {
    if (role === 'serve') {
      this.activeTeamSide = team;
      this.teamTouches = 3;
      this.audio.setBgmPhase('rally');
    } else if (this.activeTeamSide !== team) {
      this.activeTeamSide = team;
      this.teamTouches = 1;
      // Possession crossed the net -> increment Rally Exchange Count!
      this.rallyCount++;
      this.audio.setRallyCount(this.rallyCount);
      if (this.rallyCount >= 3 && !this.climaxNotified && (this.mode === 'match' || this.mode === 'story')) {
        this.climaxNotified = true;
        this._showToast(`🔥 激烈拉鋸 ${this.rallyCount} 回合！熱血副歌全開！`, '#facc15');
      }
    } else {
      this.teamTouches += 1;
    }
    this._updateTouchDots();

    if ((this.mode === 'match' || this.mode === 'story') && this.teamTouches > 3 && role !== 'block') {
      const winner = team === 'player' ? 'opp' : 'player';
      this._awardPoint(winner, team === 'player' ? '四次擊球犯規' : '對手四次擊球犯規！', 'four_hits');
    }
  }

  _handleBallFloorHit(impactPos) {
    if (this.phase === 'PLAYER_SERVE_TOSS') {
      this.phase = 'PLAYER_SERVE_HOLD';
      this.ball.resetTo(this.player.pos.x, 1.35, this.player.pos.z - 0.45, 'player');
      this._showToast('未揮擊發球，請重新按住左鍵蓄力拋球！', '#f59e0b');
      return;
    }

    if (this.phase !== 'RALLY') return;

    const inBounds =
      Math.abs(impactPos.x) <= COURT.HALF_WIDTH + 0.12 &&
      Math.abs(impactPos.z) <= COURT.HALF_LENGTH + 0.12;
    const landedOnPlayerSide = impactPos.z >= 0;

    if (this.mode === 'practice') {
      const role = this.ball.lastTouchRole;
      const isBlockOut = role === 'block_out' || role === 'block_touch' || role === 'block';
      const msg = !inBounds
        ? role === 'serve'
          ? '發球出界'
          : isBlockOut
          ? '觸手出界'
          : '出界 (OUT)'
        : landedOnPlayerSide
        ? '落在我方場地 — 再來一球！'
        : '漂亮界內得分 (IN)！🔥';
      this._showToast(msg, !inBounds ? '#f59e0b' : landedOnPlayerSide ? '#fb7185' : '#34d399');
      const practiceSig = !inBounds ? (isBlockOut ? 'touch_out' : 'out') : 'in';
      const practiceWinner = !inBounds
        ? this.ball.lastTouchTeam === 'player'
          ? 'opp'
          : 'player'
        : landedOnPlayerSide
        ? 'opp'
        : 'player';
      this.court.triggerOfficialSignal(practiceSig, practiceWinner, {
        landingSide: landedOnPlayerSide ? 'player' : 'opp',
      });
      this.phase = 'POINT_PAUSE';
      this.phaseTimer = 1.45;
      return;
    }

    let winner;
    let reason;
    let pointKind = 'point';

    if (!inBounds) {
      winner = this.ball.lastTouchTeam === 'player' ? 'opp' : 'player';
      const role = this.ball.lastTouchRole;
      const isBlockOut =
        role === 'block_out' ||
        role === 'block_touch' ||
        role === 'block';
      if (role === 'serve') {
        pointKind = 'serve_out';
        reason = this.ball.lastTouchTeam === 'player' ? '我方發球出界' : '對手發球出界';
      } else if (isBlockOut) {
        pointKind = 'block_out';
        reason = this.ball.lastTouchTeam === 'player' ? '我方觸手出界' : '對手觸手出界';
      } else {
        pointKind = 'out';
        reason = this.ball.lastTouchTeam === 'player' ? '我方擊球出界' : '對手擊球出界';
      }
    } else if (landedOnPlayerSide) {
      winner = 'opp';
      const role = this.ball.lastTouchRole;
      if (this.ball.lastTouchTeam === 'opp' && role === 'block') {
        pointKind = 'opp_block';
        reason = '對手攔網封殺';
      } else {
        reason = this.ball.lastTouchTeam === 'player' ? '球未過網 / 落在我方場內' : '對手得分！';
      }
    } else {
      winner = 'player';
      const role = this.ball.lastTouchRole;
      if (this.ball.lastTouchTeam === 'player' && role === 'serve' && this.rallyCount === 0) {
        pointKind = 'ace';
        reason = '發球直接得分！！⚡';
      } else if (this.ball.lastTouchTeam === 'player' && role === 'block') {
        pointKind = 'block';
        reason = '雙手攔網封殺得分！！✋';
      } else {
        reason =
          role === 'spike'
            ? '漂亮切球／轉腕扣殺得分！🔥'
            : role === 'tip'
            ? '巧妙滾輪吊球得分！🪶'
            : '界內得分！';
      }
    }

    this._awardPoint(winner, reason, pointKind);
  }

  _awardPoint(winner, reason, pointKind = 'point') {
    if (this.phase === 'POINT_PAUSE' || this.phase === 'MATCH_OVER') return;

    // Whistle / Point Scored Stamina Recovery (+25 before next serve!)
    this.player.recoverStamina(PLAYER.STAMINA_POINT_RECOVERY);

    this.flow.recordRallyEnd(this.rallyCount);
    const touchRole = this.ball.lastTouchRole;
    const wasPlayerHumanScorer =
      winner === 'player' &&
      this.ball.lastTouchTeam === 'player' &&
      this.lastHumanHitRole !== null;

    if (winner === 'player') {
      this.playerScore++;
      this.servingTeam = 'player';
      this.ai.updateMatchExpressions(this.playerScore, this.oppScore, 'player_scored');

      // Track detailed MVP Match Stats (ONLY on genuine player-scored plays, NEVER opponent serve/block outs!)
      if (wasPlayerHumanScorer) {
        this.flow.recordPlayerDirectPoint();
        if (pointKind === 'ace') {
          this.flow.recordServiceAce();
        } else if (pointKind === 'block') {
          this.flow.recordMonsterBlock();
        } else if (touchRole === 'spike' || touchRole === 'tip') {
          this.flow.recordSpikeScore();
        }
      }

      // Story 1.3 Personal Direct Score Objective Tracker (spike / tip / ace / block / forced opp dig error!)
      if (this.mode === 'story' && this.storyStage?.personalScoreGoal) {
        const playerForcedScore =
          wasPlayerHumanScorer ||
          (this.lastHumanHitRole !== null && (touchRole === 'dig_error' || pointKind === 'block_out'));
        if (playerForcedScore) {
          this.storyState.personalPoints++;
          this._updateStoryHUD();
          if (
            this.storyState.personalPoints >= this.storyStage.personalScoreGoal &&
            !this.storyState.personalGoalNotified
          ) {
            this.storyState.personalGoalNotified = true;
            if (this.storyStage.goalReachedBanner) {
              this.storyUI.showEventBanner(this.storyStage.goalReachedBanner, 2500);
            }
          }
        }
      }

      const big = pointKind === 'block' || pointKind === 'ace' || this.playerScore >= this.targetScore - 1;
      const triggerWave = pointKind === 'block' || pointKind === 'ace';
      this.audio.playWhistle(false);
      this.audio.playCheer(true, big);
      this.court.triggerCrowdCheer(big ? 1.55 : 1.05, triggerWave);

      if (pointKind === 'serve_out') {
        this._showBanner('發球出界', reason, '#f97316', '橘黑隊得分');
        this.triggerPortraitMood('confident', 1.8);
      } else if (pointKind === 'block_out') {
        this._showBanner('觸手出界', reason, '#f97316', '橘黑隊得分');
        this.triggerPortraitMood('confident', 1.8);
      } else if (pointKind === 'out') {
        this._showBanner('出界 (OUT)', reason, '#f97316', '橘黑隊得分');
        this.triggerPortraitMood('confident', 1.8);
      } else if (pointKind === 'ace') {
        this._showBanner('SERVICE ACE!', '發球直接得分！！⚡', '#facc15', 'ACE POINT');
        this.triggerPortraitMood('fierce', 2.4);
        this.triggerAnimeCutIn(
          this.heroProfile,
          'fierce',
          `ACE #${this.heroProfile.number}`,
          'SERVICE ACE!!',
          '無人能擋發球得分！！⚡',
          '#facc15'
        );
      } else if (pointKind === 'block') {
        this._showBanner('MONSTER BLOCK!', '銅牆鐵壁・攔網封殺！！✋', '#fb923c', 'SHUT DOWN');
        this.triggerPortraitMood('fierce', 2.4);
      } else {
        this._showBanner('POINT!', reason || '橘黑隊得分！🔥', '#f97316', '橘黑隊得分');
        this.triggerPortraitMood('confident', 2.0);
      }
    } else {
      this.oppScore++;
      this.servingTeam = 'opp';
      this.ai.updateMatchExpressions(this.playerScore, this.oppScore, 'opp_scored');
      this.audio.playWhistle(false);
      this.audio.playCheer(false, false);
      this.court.triggerCrowdCheer(0.65);
      this.triggerPortraitMood('sweat', 2.2);

      if (pointKind === 'serve_out') {
        this._showBanner('發球出界', reason, '#38bdf8', '藍白隊得分');
      } else if (pointKind === 'block_out') {
        this._showBanner('觸手出界', reason, '#38bdf8', '藍白隊得分');
      } else if (pointKind === 'out') {
        this._showBanner('出界 (OUT)', reason, '#38bdf8', '藍白隊得分');
      } else if (pointKind === 'opp_block') {
        this._showBanner('BLOCKED!', '對手攔網封殺', '#38bdf8', '藍白隊得分');
      } else {
        this._showBanner('POINT LOST', reason || '藍白隊得分', '#38bdf8', '藍白隊得分');
      }
    }

    // Stage 1.6 Spin-Cut Drill: Zero penalty on misses or floor hits — immediately prepare next set!
    if (this.mode === 'story' && this.storyStage?.spinDrillGoal) {
      this.phase = 'POINT_PAUSE';
      this.phaseTimer = 1.1;
      return;
    }

    const scoreEval = this.flow.evaluateMatchScore(this.playerScore, this.oppScore);
    const isCompetitive = this.mode === 'match' || this.mode === 'story';
    this.audio.setMatchPoint(isCompetitive && (scoreEval.isMatchPoint || scoreEval.isDeuce));

    if (scoreEval.playerWon) this.playerSets++;
    if (scoreEval.oppWon) this.oppSets++;
    this._updateScoreUI(scoreEval);

    // Stage 1.5 Scripted Prelim Elimination: triggers as soon as opponent reaches match point (14) or match ends!
    if (this.mode === 'story' && this.storyStage?.scriptedLossMode === 'prelim_elimination') {
      if (this.oppScore >= 14 || scoreEval.winner) {
        this._handleScriptedLossStage();
        return;
      }
    }

    // Stage 1.8 Scripted Rival Wall Defeat: triggers on 13:15 rival win OR if player pushes to 14 (Rival net stuff-block climax)!
    if (this.mode === 'story' && this.storyStage?.scriptedLossMode === 'rival_wall') {
      if (this.oppScore >= 15 || this.playerScore >= 14 || scoreEval.winner) {
        this._handleScriptedLossStage();
        return;
      }
    }

    // Stage 1.11 Mid-Match Guarantee: if score reaches mid-match threshold (e.g. 7:8 or either side hits 8) before spike collapse, trigger collapse!
    if (this.mode === 'story' && this.storyStage?.isChapterFinale && !this.storyState.climaxTriggered) {
      const km = this.storyStage.kneeMechanics || {};
      if (
        (this.playerScore >= (km.midMatchTriggerPlayer || 7) && this.oppScore >= (km.midMatchTriggerOpp || 8)) ||
        this.playerScore >= 8 ||
        this.oppScore >= 9
      ) {
        this._triggerChapterFinaleClimax();
        return;
      }
    }

    if (scoreEval.isDeuce && !scoreEval.winner) {
      this.audio.playCheer(true, true);
      this.court.triggerCrowdCheer(1.5, true);
      if (this.mode === 'story' && this.storyStage?.id === '2-10') {
        this._showToast('🔥 14:14 DEUCE!! 看台上的爸媽與小悠正全力吶喊——跳出致勝一擊！！', '#facc15');
      } else {
        this._showToast('🔥 DEUCE 延長賽！必須領先 2 分才能拿下勝利！', '#facc15');
      }
    } else if (scoreEval.isMatchPoint && !scoreEval.winner) {
      this.court.triggerCrowdCheer(1.35, true);
      this._showToast(
        scoreEval.matchPointTeam === 'player'
          ? '⚡ MATCH POINT！再拿 1 分就贏得比賽！'
          : '⚠️ 對手賽末點！守住這一球！',
        scoreEval.matchPointTeam === 'player' ? '#facc15' : '#fb7185'
      );
    }

    // === Official FIVB Main Referee & Line Judge Hand/Flag Signals! ===
    // - block_out        -> Main Ref: Team Point -> Touch-Out Brush | Line Judge: Raise Flag + Other Palm Taps Flag!
    // - out / serve_out  -> Main Ref: Team Point -> Both Forearms Up | Line Judge: Flag STRAIGHT UP!
    // - four_hits        -> Main Ref: Team Point -> Raise 4 Fingers  | Line Judge: Idle
    // - point/ace/block  -> Main Ref: Team Point -> Point 45° Down   | Line Judge: Flag POINT 45° DOWN (INSIDE)!
    const officialSigType =
      pointKind === 'block_out'
        ? 'touch_out'
        : pointKind === 'out' || pointKind === 'serve_out'
        ? 'out'
        : pointKind === 'four_hits'
        ? 'four_hits'
        : 'in';
    const ballLandingSide = this.ball.pos.z >= 0 ? 'player' : 'opp';
    this.court.triggerOfficialSignal(officialSigType, winner, { landingSide: ballLandingSide });

    if (scoreEval.winner) {
      // Story 1.11 Guarantee: if match would conclude before the fated knee climax fired, trigger it right now!
      if (this.mode === 'story' && this.storyStage?.kneeMechanics?.canBreak && !this.storyState.climaxTriggered) {
        this._triggerChapterFinaleClimax();
        return;
      }

      this.phase = 'MATCH_OVER';
      this.player.isGameActive = false;
      this.player.unlockPointer();
      this.audio.playEndMatchWhistle();
      // Main & Second Referees cross forearms across chest for End of Match!
      this.court.triggerOfficialSignal('match_end', winner);
      this.court.triggerCrowdCheer(scoreEval.playerWon ? 1.9 : 1.0, scoreEval.playerWon);
      this._enterMvpCamera(scoreEval.playerWon);

      if (this.mode === 'story') {
        this._handleStoryMatchFinished(scoreEval.playerWon, scoreEval);
      } else {
        setTimeout(() => {
          if (this.phase !== 'MATCH_OVER') return;
          const summary = this.flow.toMatchResult(scoreEval.playerWon, this.playerScore, this.oppScore);
          if (this.onMatchOver) this.onMatchOver(summary);
        }, 850);
      }
    } else {
      this.phase = 'POINT_PAUSE';
      this.phaseTimer = 2.05;
    }
  }

  _enterMvpCamera(playerWon) {
    // Place customized 3D Hero cleanly on player's side of the court for the dramatic 3rd-person MVP close-up!
    const hx = THREE.MathUtils.clamp(this.player.pos.x, -2.8, 2.8);
    const hz = THREE.MathUtils.clamp(this.player.pos.z, 2.4, 6.2);
    this.mvpCameraState.active = true;
    this.mvpCameraState.t = 0;
    this.mvpCameraState.won = playerWon;
    this.mvpCameraState.sparkTimer = 0;
    this.mvpCameraState.startPos.copy(this.camera.position);

    const curDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.mvpCameraState.startLook.copy(this.camera.position).addScaledVector(curDir, 4.0);
    this.mvpCameraState.heroPos.set(hx, 0, hz);

    this.heroShowcase.root.visible = true;
    this.heroShowcase.root.position.set(hx, 0, hz);
    this.heroShowcase.setExpression(playerWon ? 'fierce' : 'sweat');
    this.heroShowcase.pose = playerWon ? 'victory' : 'defeat';
    this.heroShowcase.poseTimer = 999;
    this.showcaseBall.visible = false;
    this.rig.root.visible = false;
    this.aimBeacon.visible = false;
    this.ball.updateStrikePointIndicator(false);
    this.hud.root.classList.add('hidden');
  }

  _computeReticleContext() {
    let mode = 'idle';
    let timingActive = false;
    let timeToOptimal = 999;
    let predictedStrikePos = null;

    const ball = this.ball;
    const handPos = this.player.getHandWorldPosition();

    if (this.player.isBlocking) {
      mode = 'block';
    } else if (this.phase === 'PLAYER_SERVE_TOSS' && ball.active) {
      mode = 'serve';
      // For Right-Click Jump-Float toss, lock optimal strike ring directly at the ~3.81m peak hitting spot (+0.5 ball)!
      const optY = !this.lastTossWasLeftClick
        ? 3.81
        : this.player.pos.y + (this.player.isGrounded ? 2.15 : 2.85);
      const arrival = ball.predictArrivalAtHeight(optY, true);
      if (arrival) {
        timingActive = true;
        timeToOptimal = arrival.time;
        predictedStrikePos = arrival.pos;
      } else if (ball.vel.y < 0 && ball.pos.y < optY) {
        timingActive = true;
        timeToOptimal = (ball.pos.y - optY) / Math.abs(ball.vel.y - 0.1);
      }
    } else if (this.phase === 'RALLY' && ball.active && !ball.floorBounced) {
      const land = ball.predictedLanding;
      const comingToPlayerHalf = land.valid && land.pos.z > 0.05;

      if (comingToPlayerHalf) {
        const isSpikeBall =
          (this.activeTeamSide === 'player' && this.teamTouches === 2) ||
          (!this.player.isGrounded && !this.player.isBlocking && ball.pos.y > 1.95);

        if (isSpikeBall) {
          mode = 'spike';
          // High, athletic optimal spike point well above the 2.65m net!
          const strikeY = this.tactic === TACTICS.QUICK ? 3.18 : 3.42;
          const arrival = ball.predictArrivalAtHeight(strikeY, true);
          if (arrival) {
            timingActive = true;
            timeToOptimal = arrival.time;
            predictedStrikePos = arrival.pos;
          } else if (ball.pos.y <= strikeY && ball.pos.y > 2.15) {
            timingActive = true;
            timeToOptimal = (ball.pos.y - strikeY) / 4.8;
            predictedStrikePos = ball.pos.clone();
          }
        } else if (this.activeTeamSide === 'opp' || this.teamTouches === 0 || this.teamTouches === 2) {
          mode = 'receive';
          const recvY = this.player.isCrouching ? 0.95 : 1.15;
          const arrival = ball.predictArrivalAtHeight(recvY, true);
          if (arrival) {
            timingActive = true;
            timeToOptimal = arrival.time;
          } else if (ball.pos.y < recvY && ball.pos.y > 0.15) {
            timingActive = true;
            timeToOptimal = -0.15;
          }
        }
      }
    }

    // Show glowing 3D Strike-Point Torus right at the optimal hitting point!
    this.ball.updateStrikePointIndicator(
      (mode === 'spike' || mode === 'serve') && predictedStrikePos !== null,
      predictedStrikePos
    );

    return {
      camera: this.camera,
      ballPos: ball.pos,
      ballActive: ball.active && !ball.heldBy,
      ballShotType: ball.shotType,
      ballSpeed: ball.vel.length(),
      playerPos: this.player.pos,
      playerHandY: handPos.y,
      isCrouching: this.player.isCrouching,
      isAirborne: !this.player.isGrounded,
      isBlocking: this.player.isBlocking,
      isHoldingReceive: this.player.isHoldingReceive,
      blockShift: this.player.blockShift,
      mode,
      timeToOptimal,
      timingActive,
    };
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const frameMs = now - this._lastTime;
    const rawDt = Math.min(0.05, frameMs / 1000);
    this._lastTime = now;

    if (!this.paused) {
      // Guarantee First-Person VRM Arms stay visible in all Playing states (and hidden in Title / MVP / Climax!)
      const inClimax3p = Boolean(this.storyState?.climaxState && this.storyState.climaxState.phase !== 'slowmo');
      this.rig.root.visible = this.mode !== 'menu' && !this.mvpCameraState.active && !inClimax3p;
      const dt = rawDt * this.timeScale;
      this.elapsed += rawDt;
      this._update(dt, rawDt);
    }

    this.graphics.beginFrame(frameMs, !this.paused);
    this.composer.render();
  }

  _update(dt, rawDt = dt) {
    // === STORY 1.4 FATED CLIMAX CAMERA & SUNSET MEMORY ORCHESTRATION ===
    if (this.storyState?.climaxState) {
      const cs = this.storyState.climaxState;
      cs.t += rawDt;

      if (cs.phase === 'slowmo') {
        // Dramatic slow-motion ball & player trajectory right on the final all-out spike!
        this.ball.step(dt);
        this.player._syncCamera(rawDt);
        this.court.update(dt);
        this._updateSparks(dt);
        return;
      }

      if (cs.phase === 'freeze' || cs.phase === 'rush' || cs.phase === 'sunset') {
        const ease = 1 - Math.pow(1 - Math.min(1, cs.t / 1.1), 3);
        const orbitA = cs.phase === 'sunset' ? Math.sin(cs.t * 0.28) * 0.32 : 0.22;
        const dist = cs.phase === 'sunset' ? 3.55 : 2.55;
        const targetCam = new THREE.Vector3(
          cs.heroPos.x + Math.sin(orbitA) * dist,
          cs.phase === 'sunset' ? 1.55 : 1.05,
          cs.heroPos.z + Math.cos(orbitA) * dist
        );
        const targetLook = new THREE.Vector3(cs.heroPos.x, cs.phase === 'sunset' ? 1.02 : 0.72, cs.heroPos.z);

        this.camera.position.lerp(targetCam, Math.min(1, rawDt * (cs.phase === 'freeze' ? 4.5 : 2.2) + ease * 0.04));
        this.camera.lookAt(targetLook);

        const faceYaw = Math.atan2(targetCam.x - cs.heroPos.x, targetCam.z - cs.heroPos.z);
        this.heroShowcase.pose = 'kneel_injury';
        this.heroShowcase.poseTimer = 999;
        this.heroShowcase.update(cs.phase === 'freeze' ? rawDt * 0.15 : rawDt, cs.heroPos, faceYaw, 0, false, this.elapsed);

        if (cs.phase === 'rush' || cs.phase === 'sunset') {
          this.ai.rushAlliesToHero(cs.heroPos, rawDt, this.elapsed);
        }

        if (cs.phase === 'sunset' && this.colorGradePass?.uniforms) {
          this.colorGradePass.uniforms.uDesaturate.value = THREE.MathUtils.lerp(
            this.colorGradePass.uniforms.uDesaturate.value,
            0.08,
            Math.min(1, rawDt * 1.4)
          );
          this.colorGradePass.uniforms.uSunsetBoost.value = THREE.MathUtils.lerp(
            this.colorGradePass.uniforms.uSunsetBoost.value,
            1.15,
            Math.min(1, rawDt * 1.3)
          );
        }

        this.court.update(cs.phase === 'freeze' ? 0 : rawDt * 0.5);
        this._updateSparks(rawDt);
        return;
      }
    }

    if (this.playerTouchCooldown > 0) this.playerTouchCooldown = Math.max(0, this.playerTouchCooldown - dt);
    if (this.blockTouchCooldown > 0) this.blockTouchCooldown = Math.max(0, this.blockTouchCooldown - dt);
    if (this.mineTimer > 0) {
      this.mineTimer = Math.max(0, this.mineTimer - dt);
      if (this.mineTimer === 0) this.hud.tactic5.classList.remove('active');
    }

    // 0.04s Perfect Impact Hitstop (ball & AI freeze dramatically while camera shakes & sparks burst!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.player._syncCamera(dt);
      this._updateSparks(dt);
      return;
    }

    // 65ms Impact Hitstop for Last-Millisecond Wrist Flick (Camera STILL syncs smoothly so it NEVER freezes!)
    if (this.wristPending) {
      this.wristPending.timer -= dt;
      this.player._syncCamera(dt);
      if (this.wristPending.timer <= 0) {
        const pending = this.wristPending;
        this.wristPending = null;
        this._resolveWristSnapSpike(pending);
      } else {
        this._updateSparks(dt);
        return;
      }
    }

    // === FLOW STATE: MATCH_RESULT -> Smooth 3rd-Person MVP Hero Close-Up Camera! ===
    if (this.mvpCameraState.active) {
      const mvp = this.mvpCameraState;
      mvp.t += dt;
      const ease = 1 - Math.pow(1 - Math.min(1, mvp.t / 1.15), 3);
      const orbitAngle = Math.sin(Math.max(0, mvp.t - 0.5) * 0.45) * 0.28;
      const dist = mvp.won ? 2.85 : 2.65;

      // Offset camera & look target slightly right so Hero sits crisply on left-center next to the right-side Result Panel!
      const targetCamPos = new THREE.Vector3(
        mvp.heroPos.x + Math.sin(orbitAngle) * dist + 0.52,
        mvp.won ? 1.48 : 1.02,
        mvp.heroPos.z + Math.cos(orbitAngle) * dist
      );
      const targetLook = new THREE.Vector3(
        mvp.heroPos.x + 0.58,
        mvp.won ? 1.24 : 0.78,
        mvp.heroPos.z
      );

      this.camera.position.lerpVectors(mvp.startPos, targetCamPos, ease);
      const curLook = new THREE.Vector3().lerpVectors(mvp.startLook, targetLook, ease);
      this.camera.lookAt(curLook);

      // Face Hero toward the dramatic camera angle!
      const faceYaw = Math.atan2(targetCamPos.x - mvp.heroPos.x, targetCamPos.z - mvp.heroPos.z);
      this.heroShowcase.pose = mvp.won ? 'victory' : 'defeat';
      this.heroShowcase.poseTimer = 999;
      this.heroShowcase.update(dt, mvp.heroPos, faceYaw, 0, false, this.elapsed);

      if (mvp.won) {
        mvp.sparkTimer -= dt;
        if (mvp.sparkTimer <= 0) {
          mvp.sparkTimer = 0.42;
          this._spawnSparks(
            new THREE.Vector3(mvp.heroPos.x + (Math.random() - 0.5) * 1.4, 1.85, mvp.heroPos.z),
            Math.random() > 0.4 ? 0xfacc15 : 0xf97316,
            10
          );
        }
      }

      this.env.update(dt, this.camera, this.ball.active && !this.ball.heldBy ? this.ball.pos : null);
      this._updateLightingOverlays(dt);
      this.court.update(dt, this.env.getPhysicsEnv());
      this._updateSparks(dt);
      return;
    }

    // === FLOW STATES: TITLE / FREE_MATCH / CHARACTER_STUDIO (360° + STAT DEMOS) / VENUE_SHOWCASE (360°) ===
    if (this.mode === 'menu') {
      const st = this.flow.state;
      this.ai?.setAllHidden?.();

      // Default hide studio VFX unless active inside CHARACTER_STUDIO
      if (this.studioVfx) {
        this.studioVfx.spotlight.intensity = st === FLOW_STATE.CHARACTER_STUDIO ? 2.4 : 0;
        if (st !== FLOW_STATE.CHARACTER_STUDIO) {
          this.studioVfx.slashArc.visible = false;
          this.studioVfx.auraGroup.visible = false;
        }
      }

      if (st === FLOW_STATE.VENUE_SHOWCASE) {
        // Pure 360° Cinematic & Free-Orbit Stadium Showcase (Hero & AI completely hidden!)
        this.heroShowcase.root.visible = false;
        this.showcaseBall.visible = false;
        if (!this.venueOrbit.dragging) {
          if (this.venueOrbit.idleResumeTimer > 0) {
            this.venueOrbit.idleResumeTimer = Math.max(0, this.venueOrbit.idleResumeTimer - dt);
          } else if (this.venueOrbit.autoOrbit) {
            this.venueOrbit.yaw += dt * 0.16;
          }
        }
        this.venueOrbit.dist = THREE.MathUtils.lerp(this.venueOrbit.dist, this.venueOrbit.targetDist, Math.min(1, dt * 8));
        const r = this.venueOrbit.dist;
        const cosP = Math.cos(this.venueOrbit.pitch);
        const camX = Math.sin(this.venueOrbit.yaw) * r * cosP;
        const camZ = Math.cos(this.venueOrbit.yaw) * r * cosP;
        const camY = Math.max(1.15, 1.85 + Math.sin(this.venueOrbit.pitch) * r);
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(0, 1.75, 0);
        this.env.update(dt, this.camera, null);
        this._updateLightingOverlays(dt);
        this.court.update(dt, this.env.getPhysicsEnv());
        return;
      }

      if (st === FLOW_STATE.CHARACTER_STUDIO) {
        // 360° Character Studio: Spotlighted Hero center-court, drag to rotate 360°, wheel to zoom face!
        const heroPos = new THREE.Vector3(0, 0, 1.5);
        this.studioOrbit.dist = THREE.MathUtils.lerp(this.studioOrbit.dist, this.studioOrbit.targetDist, Math.min(1, dt * 10));
        const zoomFaceBlend = THREE.MathUtils.clamp((2.25 - this.studioOrbit.dist) / 0.85, 0, 1);
        const lookY = THREE.MathUtils.lerp(1.06, 1.48, zoomFaceBlend);
        const r = this.studioOrbit.dist;
        const cosP = Math.cos(this.studioOrbit.pitch);
        // Offset camera slightly right so Hero sits cleanly centered in the open right-of-panel stage!
        const camX = Math.sin(this.studioOrbit.yaw) * r * cosP;
        const camZ = heroPos.z + Math.cos(this.studioOrbit.yaw) * r * cosP;
        const camY = Math.max(0.55, lookY + 0.14 + Math.sin(this.studioOrbit.pitch) * r * 0.85);
        this.camera.position.set(camX, camY, camZ);
        // Shift lookAt slightly left in camera-right space so Hero stands nicely in the visible right 2/3 viewport!
        const rightX = Math.cos(this.studioOrbit.yaw);
        const rightZ = -Math.sin(this.studioOrbit.yaw);
        const frameShift = -0.34 * (r / 3.15);
        this.camera.lookAt(heroPos.x + rightX * frameShift, lookY, heroPos.z + rightZ * frameShift);

        if (this.studioVfx) {
          this.studioVfx.spotlight.position.set(camX * 0.65, 2.75, heroPos.z + (camZ - heroPos.z) * 0.65);
        }

        // Drive Stat Upgrade Demo Animation (Attack / Defense / Jump / Stamina) or calm Title Hero idle!
        let isAirborneDemo = false;
        this.heroShowcase.root.visible = true;
        if (this.studioDemo) {
          const d = this.studioDemo;
          d.t += dt;
          const p = THREE.MathUtils.clamp(d.t / d.duration, 0, 1);

          if (d.type === 'attack') {
            if (!d.swung && d.t >= 0.28) {
              d.swung = true;
              this.heroShowcase.triggerPose('spike_swing', 0.64, 0, 0.25);
              this._spawnSparks(new THREE.Vector3(0.28, 1.72, 1.78), 0xfacc15, 22);
              this._spawnSparks(new THREE.Vector3(0.22, 1.55, 1.85), 0xff6b00, 14);
            }
            if (this.studioVfx) {
              const slashP = THREE.MathUtils.clamp((d.t - 0.28) / 0.36, 0, 1);
              const showSlash = d.swung && slashP < 1;
              this.studioVfx.slashArc.visible = showSlash;
              if (showSlash) {
                this.studioVfx.slashArc.position.set(0.26, 1.66 - slashP * 0.42, 1.74 + slashP * 0.28);
                this.studioVfx.slashArc.rotation.set(-0.35 + slashP * 1.15, 0.35, -0.8 - slashP * 1.65);
                const sc = 0.72 + slashP * 0.65;
                this.studioVfx.slashArc.scale.set(sc, sc, sc);
                this.studioVfx.slashMat.opacity = Math.sin(slashP * Math.PI) * 0.92;
              }
              this.studioVfx.auraGroup.visible = false;
            }
          } else if (d.type === 'defense') {
            if (this.studioVfx) {
              this.studioVfx.slashArc.visible = false;
              const ringP = THREE.MathUtils.clamp(d.t / 0.72, 0, 1);
              this.studioVfx.auraGroup.visible = ringP < 1;
              if (ringP < 1) {
                this.studioVfx.auraRingMat.color.setHex(0x38bdf8);
                this.studioVfx.auraPillarMat.color.setHex(0x0ea5e9);
                const s = 0.7 + ringP * 1.45;
                this.studioVfx.auraRing.scale.set(s, s, 1);
                this.studioVfx.auraRingMat.opacity = (1 - ringP) * 0.78;
                this.studioVfx.auraPillarMat.opacity = 0;
              }
            }
          } else if (d.type === 'jump') {
            if (d.t >= 0.20 && d.t <= 1.02) {
              const u = (d.t - 0.20) / 0.82;
              heroPos.y = 4 * d.peakJumpH * u * (1 - u);
              isAirborneDemo = heroPos.y > 0.04;
              if (isAirborneDemo && this.heroShowcase.pose !== 'spike_charge') {
                this.heroShowcase.triggerPose('spike_charge', 0.82);
              }
            } else if (d.t > 1.02 && !d.landed) {
              d.landed = true;
              this._spawnSparks(new THREE.Vector3(0, 0.06, 1.5), 0xfacc15, 16);
              this.heroShowcase.triggerPose('bump', 0.20);
            }
            if (this.studioVfx) {
              this.studioVfx.slashArc.visible = false;
              const ringP = THREE.MathUtils.clamp((d.t - 0.18) / 0.55, 0, 1);
              this.studioVfx.auraGroup.visible = d.t >= 0.18 && ringP < 1;
              if (this.studioVfx.auraGroup.visible) {
                this.studioVfx.auraRingMat.color.setHex(0xf97316);
                const s = 0.65 + ringP * 1.5;
                this.studioVfx.auraRing.scale.set(s, s, 1);
                this.studioVfx.auraRingMat.opacity = (1 - ringP) * 0.72;
                this.studioVfx.auraPillarMat.opacity = 0;
              }
            }
          } else if (d.type === 'stamina') {
            if (this.studioVfx) {
              this.studioVfx.slashArc.visible = false;
              this.studioVfx.auraGroup.visible = true;
              const pulse = Math.sin(p * Math.PI);
              this.studioVfx.auraRingMat.color.setHex(0x34d399);
              this.studioVfx.auraPillarMat.color.setHex(0x2dd4bf);
              const rs = 0.75 + p * 1.75;
              this.studioVfx.auraRing.scale.set(rs, rs, 1);
              this.studioVfx.auraRingMat.opacity = pulse * 0.88;
              this.studioVfx.auraPillar.scale.set(0.92 + pulse * 0.22, 0.85 + pulse * 0.3, 0.92 + pulse * 0.22);
              this.studioVfx.auraPillar.rotation.y += dt * 2.4;
              this.studioVfx.auraPillarMat.opacity = pulse * 0.26;
            }
          }

          if (d.t >= d.duration) {
            this.heroShowcase.setExpression(d.prevExpr || this.heroProfile.faceStyle || 'confident');
            this.studioDemo = null;
            if (this.studioVfx) {
              this.studioVfx.slashArc.visible = false;
              this.studioVfx.auraGroup.visible = false;
            }
          }
        } else {
          this.heroShowcase.pose = 'title_hero';
          this.heroShowcase.poseTimer = 999;
        }

        // Hero faces +Z steadily inside 360° Studio so dragging orbits cleanly around front, sides, back & jersey #!
        this.heroShowcase.update(dt, heroPos, 0, 0, isAirborneDemo, this.elapsed, null);
        const showBall = !this.studioDemo;
        this.showcaseBall.visible = showBall;
        if (showBall) {
          this.heroShowcase.getBallCradleWorldPos(this.showcaseBall.position, 0);
          this.showcaseBall.rotation.y += dt * 0.45;
        }

        this._updateSparks(dt);
        this.env.update(dt, this.camera, null);
        this._updateLightingOverlays(dt);
        this.court.update(dt, this.env.getPhysicsEnv());
        return;
      }

      // Default TITLE / FREE_MATCH / STORY_SELECT: Wide sunlit stadium + Hero spotlight center-court!
      const heroPos = new THREE.Vector3(0, 0, 1.5);
      const orbitA = Math.sin(this.elapsed * 0.24) * 0.65;
      const camX = Math.sin(orbitA) * 3.85;
      const camZ = heroPos.z + Math.cos(orbitA) * 3.85;
      const camY = 1.58 + Math.sin(this.elapsed * 0.42) * 0.12;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(0, 1.15, heroPos.z);

      if (this.showcaseWarmupBoostTimer > 0) {
        this.showcaseWarmupBoostTimer = Math.max(0, this.showcaseWarmupBoostTimer - dt);
      }
      // Strictly use TITLE_STAR ('title_hero') upright pose — NEVER ground defense crouch!
      this.heroShowcase.root.visible = true;
      this.heroShowcase.pose = 'title_hero';
      this.heroShowcase.poseTimer = 999;
      const heroFaceYaw = Math.atan2(camX - heroPos.x, camZ - heroPos.z) * 0.55;
      this.heroShowcase.update(dt, heroPos, heroFaceYaw, 0, false, this.elapsed, this.camera.position);

      // Hug the showcase volleyball snugly inside the Hero's right forearm & waist (ZERO floating!)
      this.showcaseBall.visible = true;
      this.heroShowcase.getBallCradleWorldPos(this.showcaseBall.position, heroFaceYaw);
      this.showcaseBall.rotation.y += dt * 0.45;

      this.env.update(dt, this.camera, null);
      this._updateLightingOverlays(dt);
      this.court.update(dt, this.env.getPhysicsEnv());
      return;
    }

    // During Story Cutscene Dialogues (pre-match / mid-match), keep court ambient visuals gently alive without advancing rally!
    if (this.storyCutsceneActive && !this.mvpCameraState.active) {
      this.env.update(rawDt, this.camera);
      this.court.update(rawDt, this.env.getPhysicsEnv());
      this._updateSparks(rawDt);
      return;
    }

    this.player.canBlock =
      this.phase === 'RALLY' &&
      (this.activeTeamSide === 'opp' || (this.mode === 'practice' && this.practiceDrill === 'block'));

    const showBlockPrompt = this.player.canBlock && this.player.pos.z <= 3.2 && !this.player.isBlocking;
    this.hud.blockPrompt.classList.toggle('hidden', !showBlockPrompt);

    // Story 1.11 Right Knee Pain Vignette & Tense Breathing (ONLY when canBreak is true!)
    if (this.mode === 'story' && this.storyStage?.kneeMechanics?.canBreak && this.hud.kneePainVignette) {
      const kneePct = this.storyState.kneeDurability / Math.max(1, this.storyState.kneeMax);
      const nearEnd = Math.max(this.playerScore, this.oppScore) >= 13;
      const painFactor = Math.max(kneePct < 0.55 ? (0.55 - kneePct) / 0.55 : 0, nearEnd ? 0.42 : 0);
      if (painFactor > 0.04) {
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * (3.2 + painFactor * 3.8));
        this.hud.kneePainVignette.classList.remove('hidden');
        this.hud.kneePainVignette.style.opacity = (painFactor * pulse * 0.82).toFixed(3);
        this.storyState.kneeBreathTimer -= rawDt;
        if (this.storyState.kneeBreathTimer <= 0) {
          this.storyState.kneeBreathTimer = Math.max(2.6, 5.4 - painFactor * 2.4);
          this.audio.playBreathingGasp(0.45 + painFactor * 0.65);
        }
      } else {
        this.hud.kneePainVignette.classList.add('hidden');
        this.hud.kneePainVignette.style.opacity = '0';
      }
    }

    if (this.phase === 'OPP_SERVE_WAIT') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'RALLY';
        this.ai.performOpponentServe(this.player.pos);
      }
    } else if (this.phase === 'POINT_PAUSE') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (this.mode === 'practice') this._setupPracticeRound();
        else this._setupNextRally();
      }
    }

    if (this.phase === 'PLAYER_SERVE_HOLD') {
      if (this.isChargingToss) {
        this.tossCharge = Math.min(1.0, this.tossCharge + dt * 1.05);
      }
      // Ball position is locked physically onto the tossing palm right after rig.update()!
    } else {
      this.isChargingToss = false;
      this.tossCharge = 0;
    }

    if (this.phase === 'PLAYER_SERVE_HOLD' && this.isChargingToss) {
      this.hud.tossChargeWrap.classList.remove('hidden');
      const pct = Math.round(this.tossCharge * 100);
      this.hud.tossChargeFill.style.width = `${pct}%`;
      this.hud.tossChargeLabel.textContent =
        this.tossCharge > 0.7
          ? `超遠前拋 (${pct}%)`
          : this.tossCharge > 0.35
          ? `遠距前拋 (${pct}%)`
          : `標準前拋 (${pct}%)`;
    } else {
      this.hud.tossChargeWrap.classList.add('hidden');
    }

    // Official Volleyball Foot-Fault Rule: server CANNOT step across baseline while grounded before hitting!
    // (Jumping from behind the baseline lets momentum carry you into the court in mid-air!)
    const restrictBehind =
      this.phase === 'PLAYER_SERVE_HOLD' ||
      (this.phase === 'PLAYER_SERVE_TOSS' && this.player.isGrounded);
    this.player.update(dt, restrictBehind);

    // Dynamically tighten Perfect Timing Window as Stamina drops below 40%!
    const fatigue = this.player.getFatigueMetrics();
    this.reticle.setTimingWindowScale(this._baseTimingWindowScale * fatigue.timingWindowMult);

    this.ball.step(dt);
    this._checkPlayerBlock();
    this._checkUpperBodyHit();
    this._checkActiveDiveCatch();

    this.ai.update(
      dt,
      {
        rallyActive: this.phase === 'RALLY',
        playerPos: this.player.pos,
        playerIsGrounded: this.player.isGrounded,
        teamTouches: this.teamTouches,
        activeTeamSide: this.activeTeamSide,
        tactic: this.tactic,
        mineTimer: this.mineTimer,
        practiceDrill: this.mode === 'practice' ? this.practiceDrill : null,
      },
      this.elapsed
    );

    const reticleCtx = this._computeReticleContext();
    // Apply Defense Stat receive timing-ring tolerance bonus (up to +35%!) during Receive windows!
    const defWindowBonus =
      reticleCtx.mode === 'receive' ? this.getActiveHeroStats().defense.receiveWindowMult : 1.0;
    this.reticle.setTimingWindowScale(
      this._baseTimingWindowScale * fatigue.timingWindowMult * defWindowBonus
    );
    this.reticle.update(dt, reticleCtx);

    // If player is holding Left-Click Semi-Circle Receive right on target as the ball physically arrives,
    // allow automatic crisp cushion-pass right at optimal contact!
    if (
      this.player.isHoldingReceive &&
      this.phase === 'RALLY' &&
      this.ball.active &&
      !this.ball.floorBounced &&
      this.playerTouchCooldown <= 0 &&
      reticleCtx.timingActive &&
      Math.abs(reticleCtx.timeToOptimal) < 0.05 &&
      this.reticle.receiveZone !== 'miss'
    ) {
      const horizDist = Math.hypot(this.ball.pos.x - this.player.pos.x, this.ball.pos.z - this.player.pos.z);
      if (horizDist <= PLAYER.RECEIVE_BASE_REACH + PLAYER.RECEIVE_LATERAL_REACH && this.ball.pos.y <= 1.85) {
        this.player.isHoldingReceive = false;
        this._executePlayerReceive('underhand');
      }
    }

    if (
      this.ball.active &&
      !this.ball.heldBy &&
      !this.ball.floorBounced &&
      (this.phase === 'RALLY' || this.phase === 'PLAYER_SERVE_TOSS')
    ) {
      this.player.softFollowBall(this.ball.pos, dt, 1.9);
    }

    // 1) In PLAYER_SERVE_HOLD: Show LIVE 3D Parabolic Trajectory of the TOSSED BALL ITSELF!
    if (this.phase === 'PLAYER_SERVE_HOLD') {
      const previewCharge = this.isChargingToss ? this.tossCharge : 0.25;
      const tossData = this._computeServeTossVector(previewCharge, false);
      const previewRes = this.ball.updateTossPreviewArc(
        true,
        tossData.startPos,
        tossData.vel,
        this.isChargingToss ? 0xfacc15 : 0x38bdf8
      );
      if (previewRes) {
        this.aimBeacon.visible = true;
        this.aimBeacon.position.copy(previewRes.landPos);
        const pulse = 1 + Math.sin(this.elapsed * 9) * 0.1;
        this.aimBeacon.scale.set(pulse, 1, pulse);
        // Also place 3D golden halo right at the toss's peak hitting spot!
        this.ball.updateStrikePointIndicator(true, previewRes.apexPos);
      }
    } else {
      this.ball.updateTossPreviewArc(false);
      // 2) In Spike / Serve Toss: show target aim beacon on opponent court
      if (reticleCtx.mode === 'spike' || this.phase === 'PLAYER_SERVE_TOSS') {
        const serveAimX = this.player.pos.x - Math.sin(this.player.yaw) * 13.5 + this.reticle.stickX * 3.2;
        const aimX = THREE.MathUtils.clamp(
          this.phase === 'PLAYER_SERVE_TOSS' ? serveAimX : this.reticle.stickX * 3.5,
          -COURT.HALF_WIDTH + 0.35,
          COURT.HALF_WIDTH - 0.35
        );
        const aimZ = THREE.MathUtils.clamp(
          (this.phase === 'PLAYER_SERVE_TOSS' ? -5.6 : -5.2) - this.reticle.stickY * 3.1,
          -COURT.HALF_LENGTH + 0.4,
          -1.65
        );
        this.aimBeacon.visible = true;
        this.aimBeacon.position.set(aimX, 0.025, aimZ);
        const pulse = 1 + Math.sin(this.elapsed * 9) * 0.1;
        this.aimBeacon.scale.set(pulse, 1, pulse);
      } else {
        this.aimBeacon.visible = false;
      }
    }

    const moveSpeedRatio = THREE.MathUtils.clamp(
      Math.hypot(this.player.vel.x, this.player.vel.z) / Math.max(4.0, this.player.sprintSpeed || PLAYER.SPRINT_SPEED),
      0,
      1
    );
    const lookSway = this.player.consumeLookSwayDelta();
    const cosY = Math.cos(this.player.yaw);
    const sinY = Math.sin(this.player.yaw);
    // Project world velocity onto camera-local Right (X) & Forward (Z) axes for natural hand inertia!
    const localVelX = this.player.vel.x * cosY - this.player.vel.z * sinY;
    const localVelZ = -this.player.vel.x * sinY - this.player.vel.z * cosY;

    const shiftHeld =
      this.player.keys.has('ShiftLeft') || this.player.keys.has('ShiftRight');

    this.rig.update(dt, {
      isCrouching: this.player.isCrouching,
      isAirborne: !this.player.isGrounded,
      isBlocking: this.player.isBlocking,
      isDiving: this.player.isDiving,
      isHoldingServe: this.phase === 'PLAYER_SERVE_HOLD',
      isServeTossPhase: this.phase === 'PLAYER_SERVE_TOSS',
      isHoldingReceive: this.player.isHoldingReceive,
      isRightMouseDown: this.player.mouseButtons.right,
      isSprinting: this.player.isSprinting || shiftHeld,
      tossCharge: this.tossCharge,
      lateralReach: this.reticle.lateralReach,
      blockShift: this.player.blockShift,
      moveSpeedRatio,
      localVelX,
      localVelZ,
      lookDeltaX: lookSway.dx,
      lookDeltaY: lookSway.dy,
      fatigueFactor: fatigue.fatigueFactor,
      isExhausted: fatigue.isExhausted,
      time: this.elapsed,
    });

    // Physically lock held serve ball directly ON TOP of the tossing hand AFTER rig transforms update (zero lag!)
    if (this.phase === 'PLAYER_SERVE_HOLD') {
      this.rig.getServeHandBallPosition(this.ball.pos, PHYSICS.BALL_RADIUS);
      this.ball.mesh.position.copy(this.ball.pos);
      this.ball.shadowMesh.position.set(this.ball.pos.x, 0.012, this.ball.pos.z);
    }

    this.env.update(dt, this.camera, this.ball.active && !this.ball.heldBy ? this.ball.pos : null);
    this._updateLightingOverlays(dt);
    this.court.update(dt, this.env.getPhysicsEnv(), {
      pos: this.ball.pos,
      vel: this.ball.vel,
      active: this.ball.active && !this.ball.heldBy,
    });
    this._updateSparks(dt);
    this._updateHUD(dt);

    // Smoothly recover impact FOV micro-punch back to user's base FOV
    if (this.fovPunch > 0.01) {
      this.fovPunch = THREE.MathUtils.lerp(this.fovPunch, 0, Math.min(1, dt * 14));
      if (this.fovPunch < 0.02) this.fovPunch = 0;
      this.camera.fov = this.baseFov + this.fovPunch;
      this.camera.updateProjectionMatrix();
    }
  }

  _updateSparks(dt) {
    for (const s of this.sparks) {
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
        } else {
          s.vel.y -= 7.5 * dt;
          s.mesh.position.addScaledVector(s.vel, dt);
          const frac = s.life / s.maxLife;
          s.mesh.material.opacity = frac;
          if (s.isStar) {
            // Elongated manga starburst flash!
            s.mesh.scale.set(0.45 + frac * 0.65, 1.1 + frac * 2.1, 0.45 + frac * 0.65);
            s.mesh.rotation.y += dt * 9;
          } else {
            s.mesh.scale.setScalar(0.5 + frac * 0.95);
          }
        }
      }
    }

    for (const d of this.floorDebris) {
      if (d.life > 0) {
        d.life -= dt;
        if (d.life <= 0) {
          d.mesh.visible = false;
        } else {
          d.vel.y -= 13.5 * dt;
          d.mesh.position.addScaledVector(d.vel, dt);
          if (d.mesh.position.y < 0.03) {
            d.mesh.position.y = 0.03;
            d.vel.y = Math.abs(d.vel.y) * 0.42;
            d.vel.x *= 0.72;
            d.vel.z *= 0.72;
          }
          d.mesh.rotation.x += d.rotVel.x * dt;
          d.mesh.rotation.y += d.rotVel.y * dt;
          d.mesh.rotation.z += d.rotVel.z * dt;
          const frac = d.life / d.maxLife;
          d.mesh.material.opacity = Math.min(1, frac * 1.4);
        }
      }
    }
  }

  _updateHUD(dt) {
    const p = this.player;
    if (p.isKnockedDown) {
      this.hud.pillStance.textContent = `被震倒起身 ${p.knockdownTimer.toFixed(1)}s`;
      this.hud.pillStance.className = 'status-pill state-dive';
    } else if (p.isDiving) {
      this.hud.pillStance.textContent = '魚躍中';
      this.hud.pillStance.className = 'status-pill state-dive';
    } else if (p.diveRecoveryTimer > 0) {
      this.hud.pillStance.textContent = `起身中 ${p.diveRecoveryTimer.toFixed(1)}s`;
      this.hud.pillStance.className = 'status-pill state-sprint';
    } else if (p.recoilRecoveryTimer > 0) {
      this.hud.pillStance.textContent = `受擊緩衝 ${p.recoilRecoveryTimer.toFixed(1)}s`;
      this.hud.pillStance.className = 'status-pill state-sprint';
    } else if (p.landingRecoveryTimer > 0) {
      this.hud.pillStance.textContent = `落地緩衝 ${p.landingRecoveryTimer.toFixed(1)}s`;
      this.hud.pillStance.className = 'status-pill state-crouch';
    } else if (p.isBlocking) {
      this.hud.pillStance.textContent = '攔網中 ✋';
      this.hud.pillStance.className = 'status-pill state-block';
    } else if (!p.isGrounded) {
      this.hud.pillStance.textContent = p.canBlock ? '空中 (E攔網)' : '空中起跳';
      this.hud.pillStance.className = 'status-pill state-air';
    } else if (p.isHoldingReceive) {
      this.hud.pillStance.textContent = '半圓接球(減速)';
      this.hud.pillStance.className = 'status-pill state-crouch';
    } else if (p.isCrouching) {
      this.hud.pillStance.textContent = '低重心';
      this.hud.pillStance.className = 'status-pill state-crouch';
    } else if (p.isSprinting) {
      this.hud.pillStance.textContent = '助跑衝刺';
      this.hud.pillStance.className = 'status-pill state-sprint';
    } else {
      this.hud.pillStance.textContent = p.canBlock ? '防守回合' : '進攻回合';
      this.hud.pillStance.className = 'status-pill';
    }

    const modeMap = {
      idle: '場上待機',
      serve: '發球中',
      spike: '扣球窗口',
      receive: '接球窗口',
      block: '攔網封線',
    };
    this.hud.pillAction.textContent = modeMap[this.reticle.timingMode] || '待機';

    // === Dynamic Stamina Bar (Cyan-Green -> Yellow <35% -> Flashing Red <15% + Panting Sweat Mood!) ===
    const fatigue = p.getFatigueMetrics();
    const pctInt = Math.round(fatigue.staminaPct);
    const staminaStateClass = fatigue.isExhausted
      ? 'stamina-critical'
      : fatigue.isWarn
      ? 'stamina-warn'
      : 'stamina-ok';

    // Dynamically grow physical HUD Stamina Bar width as maxStamina scales from 80 -> 220!
    const maxStam = Math.round(p.maxStamina || 80);
    if (this.hud.staminaBlock) {
      const barPx = Math.round(THREE.MathUtils.clamp(124 + ((maxStam - 80) / 140) * 104, 118, 228));
      this.hud.staminaBlock.style.minWidth = `${barPx}px`;
    }
    if (this.hud.staminaFill) {
      this.hud.staminaFill.style.width = `${pctInt}%`;
      this.hud.staminaFill.classList.remove('stamina-ok', 'stamina-warn', 'stamina-critical');
      this.hud.staminaFill.classList.add(staminaStateClass);
    }
    if (this.hud.staminaPct) {
      const curStam = Math.round(p.stamina);
      this.hud.staminaPct.textContent = fatigue.isExhausted
        ? `${curStam}/${maxStam} 喘氣`
        : `${curStam}/${maxStam}`;
      this.hud.staminaPct.className = staminaStateClass;
    }
    if (this.hud.portraitBox) {
      this.hud.portraitBox.classList.toggle('stamina-exhausted', fatigue.isExhausted);
    }

    if (fatigue.isExhausted && !this._lastExhaustedState) {
      this._lastExhaustedState = true;
      if (this.portraitMood !== 'pain') {
        this._renderHeroPortrait('sweat');
        if (this.hud.portraitMood) {
          this.hud.portraitMood.textContent = '😮‍💨 喘氣流汗';
          this.hud.portraitMood.style.color = '#f87171';
        }
      }
    } else if (!fatigue.isExhausted && this._lastExhaustedState) {
      this._lastExhaustedState = false;
      this._renderHeroPortrait();
    } else if (fatigue.isExhausted && this.portraitMoodTimer <= 0 && this.portraitMood !== 'pain') {
      if (this.hud.portraitMood && this.hud.portraitMood.textContent !== '😮‍💨 喘氣流汗') {
        this._renderHeroPortrait('sweat');
        this.hud.portraitMood.textContent = '😮‍💨 喘氣流汗';
        this.hud.portraitMood.style.color = '#f87171';
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.hud.toast.classList.add('hidden');
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.hud.banner.classList.add('hidden');
    }
    if (this.gradeTimer > 0) {
      this.gradeTimer -= dt;
      if (this.gradeTimer <= 0) this.hud.hitGrade.classList.add('hidden');
    }
    if (this.portraitMoodTimer > 0) {
      this.portraitMoodTimer -= dt;
      if (this.portraitMoodTimer <= 0) {
        this.portraitMood = null;
        this._renderHeroPortrait();
      }
    }
  }

  _updateScoreUI(scoreEval = null) {
    const evalRes = scoreEval || this.flow.evaluateMatchScore(this.playerScore, this.oppScore);
    this.hud.scorePlayer.textContent = String(this.playerScore);
    this.hud.scoreOpp.textContent = String(this.oppScore);
    if (this.hud.setsPlayer) this.hud.setsPlayer.textContent = String(this.playerSets);
    if (this.hud.setsOpp) this.hud.setsOpp.textContent = String(this.oppSets);
    if (this.hud.deuceBadge) {
      const isComp = this.mode === 'match' || this.mode === 'story';
      const showDeuce = isComp && evalRes.isDeuce;
      const showMP = isComp && !evalRes.isDeuce && evalRes.isMatchPoint;
      this.hud.deuceBadge.classList.toggle('hidden', !showDeuce && !showMP);
      if (showDeuce) {
        this.hud.deuceBadge.textContent = '🔥 DEUCE 延長賽';
        this.hud.deuceBadge.className = 'deuce-pill is-deuce';
      } else if (showMP) {
        this.hud.deuceBadge.textContent = '⚡ MATCH POINT';
        this.hud.deuceBadge.className = 'deuce-pill is-mp';
      }
    }

    const boardLabel =
      this.mode === 'practice'
        ? 'PRACTICE DRILL'
        : this.mode === 'story' && this.storyStage
        ? `STORY ${this.storyStage.code}`
        : evalRes.isDeuce
        ? '🔥 DEUCE OVERTIME'
        : evalRes.isMatchPoint
        ? '⚡ MATCH POINT'
        : 'NATIONALS 15PT';

    this.court.updateScoreboard3D(
      this.playerScore,
      this.oppScore,
      boardLabel,
      this.playerSets,
      this.oppSets
    );
  }

  _updateTouchDots() {
    this.hud.touchDots.forEach((dot, i) => {
      const lit = this.activeTeamSide === 'player' && i < this.teamTouches;
      dot.classList.toggle('lit-blue', lit);
      const oppLit = this.activeTeamSide === 'opp' && i < this.teamTouches;
      dot.classList.toggle('lit-red', oppLit);
    });
  }

  _setStatus(text) {
    this.hud.rallyStatus.textContent = text;
  }

  _showToast(text, borderColor = '#38bdf8') {
    this.hud.toast.textContent = text;
    this.hud.toast.style.borderColor = borderColor;
    this.hud.toast.classList.remove('hidden');
    this.toastTimer = 2.6;
  }

  _showBanner(main, sub, color = '#38bdf8', kicker = 'ACE POINT 3D') {
    if (this.hud.bannerKicker) {
      this.hud.bannerKicker.textContent = kicker;
    }
    this.hud.bannerMain.textContent = main;
    this.hud.bannerMain.style.color = color;
    this.hud.bannerSub.textContent = sub;
    this.hud.banner.style.setProperty('--banner-accent', color);
    this.hud.banner.classList.remove('hidden', 'pop');
    void this.hud.banner.offsetWidth;
    this.hud.banner.classList.add('pop');
    this.bannerTimer = 1.95;
  }

  _showGrade(title, detail, color = '#facc15') {
    this.hud.gradeText.textContent = title;
    this.hud.gradeText.style.color = color;
    this.hud.gradeDetail.textContent = detail;
    this.hud.hitGrade.classList.remove('hidden');
    this.gradeTimer = 1.45;
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.graphics.apply();
    this.retinalGlare?.resize();
  }
}
