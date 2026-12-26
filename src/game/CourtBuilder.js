import { AnimeVolleyballGym } from './venues/AnimeVolleyballGym.js';
import { CampusPracticeGym } from './venues/CampusPracticeGym.js';
import { WarehouseCourt } from './venues/WarehouseCourt.js';
import { PrivateClubGym } from './venues/PrivateClubGym.js';
import { WindRainCourt } from './venues/WindRainCourt.js';
import { CampusNightCourt } from './venues/CampusNightCourt.js';
import { SunsetBeachCourt } from './venues/SunsetBeachCourt.js';
import { SchoolRooftopCourt } from './venues/SchoolRooftopCourt.js';
import { AlpineCloudCourt } from './venues/AlpineCloudCourt.js';
import { WildMeadowCourt } from './venues/WildMeadowCourt.js';
import { SpringSakuraCourt } from './venues/SpringSakuraCourt.js';
import { AutumnMapleCourt } from './venues/AutumnMapleCourt.js';
import { UnderBridgeCourt } from './venues/UnderBridgeCourt.js';
import { RoyalCastleCourt } from './venues/RoyalCastleCourt.js';
import { createMatchOfficialsSystem } from './venues/VenueCommon.js';

/**
 * Modular 9-Venue Manager (CourtBuilder)
 * Categorized cleanly into:
 *   - 'indoor'      (3): No weather/wind, random artificial lighting & glare enabled
 *   - 'semi_indoor' (1): Roof blocks rain/snow (court stays dry), wind affects ball, artificial lighting enabled
 *   - 'outdoor'     (5): Full weather (wetness) & wind physics
 */

export const VENUE_CATEGORIES = [
  {
    id: 'indoor',
    label: '室內場',
    en: 'INDOOR',
    desc: '無風雨干擾・啟用隨機燈光',
    emoji: '🏠',
    venueIds: [
      'anime_gym',
      'campus_practice_gym',
      'campus_gym_night_glare',
      'campus_gym_dim',
      'campus_gym_day_clean',
      'campus_gym_night_clean',
      'royal_castle',
      'warehouse_court',
      'private_club_gym',
    ],
  },
  {
    id: 'semi_indoor',
    label: '半室內場',
    en: 'SEMI-INDOOR',
    desc: '屋頂遮雨乾燥・受風速影響',
    emoji: '⛱️',
    venueIds: ['wind_rain_court', 'under_bridge'],
  },
  {
    id: 'outdoor',
    label: '室外場',
    en: 'OUTDOOR',
    desc: '完整套用天氣濕度與風速',
    emoji: '🌤️',
    venueIds: ['spring_sakura', 'autumn_maple', 'night_campus', 'sunset_beach', 'sky_rooftop', 'alpine_clouds', 'wild_meadow'],
  },
];

export const VENUE_REGISTRY = {
  // === 【室內場 Indoor】 ===
  anime_gym: {
    id: 'anime_gym',
    name: '全國大賽體育館',
    subtitle: '全室內無窗・零眩光專業大賽場館',
    emoji: '🏆',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: false,
    allowRandomGlare: false,
    isNightVenue: false,
    surfaceType: 'taraflex',
    surfaceBounceMult: 1.0,
    factory: (scene) => new AnimeVolleyballGym(scene),
  },
  royal_castle: {
    id: 'royal_castle',
    name: '歐式古堡大廳排球場',
    subtitle: '石砌拱廊彩窗・雕像掛毯與火把吊燈',
    emoji: '🏰',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: true,
    allowRandomGlare: true,
    isNightVenue: false,
    surfaceType: 'hardwood',
    surfaceBounceMult: 1.0,
    factory: (scene) => new RoyalCastleCourt(scene),
  },
  campus_practice_gym: {
    id: 'campus_practice_gym',
    name: '學校體育館（日・陽光＋燈炫）',
    subtitle: '白天高窗斜射陽光＋頂燈刺眼眩光',
    emoji: '🏫',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: true,
    hasDirectLampGlare: true,
    allowRandomGlare: false,
    isNightVenue: false,
    surfaceType: 'hardwood',
    surfaceBounceMult: 1.0,
    factory: (scene) =>
      new CampusPracticeGym(scene, {
        id: 'campus_practice_gym',
        displayName: '學校體育館（日・陽光＋燈炫）',
        isNight: false,
        enableWindowGlare: true,
        enableLampGlare: true,
      }),
  },
  campus_gym_night_glare: {
    id: 'campus_gym_night_glare',
    name: '夜晚學校體育館（有眩光）',
    subtitle: '夜晚暗窗・抬頭直視頂燈刺眼眩光',
    emoji: '🌙',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: true,
    allowRandomGlare: false,
    isNightVenue: true,
    surfaceType: 'hardwood',
    surfaceBounceMult: 1.0,
    factory: (scene) =>
      new CampusPracticeGym(scene, {
        id: 'campus_gym_night_glare',
        displayName: '夜晚學校體育館（有眩光）',
        isNight: true,
        isDim: false,
        enableWindowGlare: false,
        enableLampGlare: true,
      }),
  },
  campus_gym_dim: {
    id: 'campus_gym_dim',
    name: '昏暗的學校體育館',
    subtitle: '老舊微暗黃燈・深沉夜間練球氛圍',
    emoji: '🕯️',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: false,
    allowRandomGlare: false,
    isNightVenue: true,
    isDimVenue: true,
    surfaceType: 'hardwood',
    surfaceBounceMult: 1.0,
    factory: (scene) =>
      new CampusPracticeGym(scene, {
        id: 'campus_gym_dim',
        displayName: '昏暗的學校體育館',
        isNight: true,
        isDim: true,
        enableWindowGlare: false,
        enableLampGlare: false,
      }),
  },
  campus_gym_day_clean: {
    id: 'campus_gym_day_clean',
    name: '學校體育館（日・無眩光）',
    subtitle: '白天柔和自然採光・零眩光舒適場',
    emoji: '☀️',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: false,
    allowRandomGlare: false,
    isNightVenue: false,
    surfaceType: 'hardwood',
    surfaceBounceMult: 1.0,
    factory: (scene) =>
      new CampusPracticeGym(scene, {
        id: 'campus_gym_day_clean',
        displayName: '學校體育館（日・無眩光）',
        isNight: false,
        enableWindowGlare: false,
        enableLampGlare: false,
      }),
  },
  campus_gym_night_clean: {
    id: 'campus_gym_night_clean',
    name: '學校體育館（夜・無眩光）',
    subtitle: '夜晚柔和室內照明・零眩光專注對戰',
    emoji: '🌌',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: false,
    allowRandomGlare: false,
    isNightVenue: true,
    surfaceType: 'hardwood',
    surfaceBounceMult: 1.0,
    factory: (scene) =>
      new CampusPracticeGym(scene, {
        id: 'campus_gym_night_clean',
        displayName: '學校體育館（夜・無眩光）',
        isNight: true,
        enableWindowGlare: false,
        enableLampGlare: false,
      }),
  },
  warehouse_court: {
    id: 'warehouse_court',
    name: '倉庫改建排球場',
    subtitle: '工業水泥・金屬桁架・高吊燈具',
    emoji: '🏭',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: true,
    allowRandomGlare: true,
    isNightVenue: false,
    surfaceType: 'rubber',
    surfaceBounceMult: 0.96,
    factory: (scene) => new WarehouseCourt(scene),
  },
  private_club_gym: {
    id: 'private_club_gym',
    name: '鐵皮鋼構排球館',
    subtitle: '實景還原・人字鋼構橘藍地墊',
    emoji: '🏐',
    category: 'indoor',
    hasArtificialLighting: true,
    hasClerestoryWindows: false,
    hasDirectLampGlare: true,
    allowRandomGlare: true,
    isNightVenue: false,
    surfaceType: 'taraflex',
    surfaceBounceMult: 1.0,
    factory: (scene) => new PrivateClubGym(scene),
  },

  // === 【半室內場 Semi-Indoor】 ===
  wind_rain_court: {
    id: 'wind_rain_court',
    name: '校園風雨球場',
    subtitle: '弧形採光遮雨棚・乾地但受風影響',
    emoji: '⛱️',
    category: 'semi_indoor',
    hasArtificialLighting: true,
    isNightVenue: false,
    surfaceType: 'pu',
    surfaceBounceMult: 0.99,
    factory: (scene) => new WindRainCourt(scene),
  },
  under_bridge: {
    id: 'under_bridge',
    name: '河濱高架橋下排球場',
    subtitle: '橋體完全遮雨雪・微風半室內街頭場',
    emoji: '🌉',
    category: 'semi_indoor',
    hasArtificialLighting: true,
    isNightVenue: false,
    bridgeShelterHalfWidth: 15.2,
    bridgeDeckY: 12.6,
    windAttenuation: 0.25,
    surfaceType: 'pu',
    surfaceBounceMult: 0.99,
    factory: (scene) => new UnderBridgeCourt(scene),
  },

  // === 【室外場 Outdoor】 ===
  spring_sakura: {
    id: 'spring_sakura',
    name: '春高櫻花球場',
    subtitle: '盛開櫻花樹群・花瓣隨風與球路飛舞',
    emoji: '🌸',
    category: 'outdoor',
    hasArtificialLighting: false,
    isNightVenue: false,
    surfaceType: 'pu',
    surfaceBounceMult: 1.0,
    factory: (scene) => new SpringSakuraCourt(scene),
  },
  autumn_maple: {
    id: 'autumn_maple',
    name: '秋楓紅葉球場',
    subtitle: '紅橘金楓樹群・楓葉飄落累積地毯',
    emoji: '🍁',
    category: 'outdoor',
    hasArtificialLighting: false,
    isNightVenue: false,
    surfaceType: 'pu',
    surfaceBounceMult: 1.0,
    factory: (scene) => new AutumnMapleCourt(scene),
  },
  night_campus: {
    id: 'night_campus',
    name: '校園星光場',
    subtitle: '星斗探照燈・對面校園大操場',
    emoji: '🌙',
    category: 'outdoor',
    hasArtificialLighting: true,
    isNightVenue: true,
    surfaceType: 'pu',
    surfaceBounceMult: 0.99,
    factory: (scene) => new CampusNightCourt(scene),
  },
  sunset_beach: {
    id: 'sunset_beach',
    name: '夕陽海灘球場',
    subtitle: '大氣散射落日・微光海浪沙灘',
    emoji: '🌅',
    category: 'outdoor',
    hasArtificialLighting: false,
    isNightVenue: false,
    surfaceType: 'sand',
    surfaceBounceMult: 0.82,
    factory: (scene) => new SunsetBeachCourt(scene),
  },
  sky_rooftop: {
    id: 'sky_rooftop',
    name: '黃昏高校天台',
    subtitle: '頂樓水泥圍網・都市天際線',
    emoji: '🏙️',
    category: 'outdoor',
    hasArtificialLighting: false,
    isNightVenue: false,
    surfaceType: 'concrete',
    surfaceBounceMult: 1.0,
    factory: (scene) => new SchoolRooftopCourt(scene),
  },
  alpine_clouds: {
    id: 'alpine_clouds',
    name: '高山雲海球場',
    subtitle: '高海拔松林雲霧・無觀眾飛鳥',
    emoji: '⛰️',
    category: 'outdoor',
    hasArtificialLighting: false,
    isNightVenue: false,
    surfaceType: 'concrete',
    surfaceBounceMult: 0.98,
    factory: (scene) => new AlpineCloudCourt(scene),
  },
  wild_meadow: {
    id: 'wild_meadow',
    name: '荒郊野外草坪球場',
    subtitle: '自然草地木柵欄・彈跳偏軟-15%',
    emoji: '🌿',
    category: 'outdoor',
    hasArtificialLighting: false,
    isNightVenue: false,
    surfaceType: 'grass',
    surfaceBounceMult: 0.85,
    factory: (scene) => new WildMeadowCourt(scene),
  },
};

export class CourtBuilder {
  constructor(scene, initialVenueId = 'anime_gym') {
    this.scene = scene;
    this.venueId = null;
    this.venueMeta = null;
    this.venue = null;
    this.officialsOverlay = null;
    this._overlayElapsed = 0;
    this.setVenue(initialVenueId);
  }

  setVenue(venueId = 'anime_gym') {
    this.clearOfficialsOverlay();
    const entry = VENUE_REGISTRY[venueId] || VENUE_REGISTRY.anime_gym;
    if (this.venue) {
      this.venue.dispose();
    }
    this.venueId = entry.id;
    this.venueMeta = entry;
    this.venue = entry.factory(this.scene);
    return entry;
  }

  /**
   * Attaches Story-Mode match officials (e.g., 預賽主副審 on outdoor courts, or 司線員/紀錄台 when needed)
   * cleanly over venues that don't already build full arena officials!
   */
  setOfficialsOverlay(config = null) {
    this.clearOfficialsOverlay();
    if (!config) return;
    // AnimeVolleyballGym already mounts full tournament officials (主副審 + 三席裁判 + 四角司線員) natively!
    if (this.venue?.officials) return;
    this._overlayElapsed = 0;
    const isCampusNight = this.venueId === 'night_campus';
    this.officialsOverlay = createMatchOfficialsSystem(this.scene, {
      mainRef: Boolean(config.mainRef),
      secondRef: Boolean(config.secondRef),
      lineJudges: Boolean(config.lineJudges),
      scorerTable: Boolean(config.scorerTable),
      mainRefSide: isCampusNight ? 1 : -1,
      refStandHeight: isCampusNight ? 1.38 : 1.34,
      buildRefStand: !isCampusNight, // CampusNightCourt already has a silver metal referee stand at x = +5.75!
      buildTableProp: Boolean(config.scorerTable),
    });
  }

  clearOfficialsOverlay() {
    if (this.officialsOverlay) {
      this.officialsOverlay.dispose();
      this.officialsOverlay = null;
    }
  }

  updateScoreboard3D(playerScore, oppScore, label = 'NATIONALS 3v3', playerSets = 0, oppSets = 0) {
    if (this.venue && this.venue.updateScoreboard3D) {
      this.venue.updateScoreboard3D(playerScore, oppScore, label, playerSets, oppSets);
    }
  }

  triggerNetWobble(impactPos = null) {
    if (this.venue && this.venue.triggerNetWobble) {
      this.venue.triggerNetWobble(impactPos);
    }
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    if (this.venue && this.venue.triggerCrowdCheer) {
      this.venue.triggerCrowdCheer(intensity, triggerWave);
    }
    if (this.officialsOverlay) {
      this.officialsOverlay.triggerSignal(triggerWave ? 1 : -1);
    }
  }

  update(dt, env = null, ballInfo = null) {
    if (this.venue && this.venue.update) {
      this.venue.update(dt, env, ballInfo);
    }
    if (this.officialsOverlay) {
      this._overlayElapsed += dt;
      this.officialsOverlay.update(dt, this._overlayElapsed);
    }
  }
}
