import { AnimeVolleyballGym } from './venues/AnimeVolleyballGym.js';
import { CampusNightCourt } from './venues/CampusNightCourt.js';
import { SunsetBeachCourt } from './venues/SunsetBeachCourt.js';
import { SchoolRooftopCourt } from './venues/SchoolRooftopCourt.js';

/**
 * Modular Venue Manager (CourtBuilder)
 * Hosts the active 3D volleyball venue and allows live switching across all 4 anime venues!
 */
export const VENUE_REGISTRY = {
  anime_gym: {
    id: 'anime_gym',
    name: '全國大賽室內體育館',
    factory: (scene) => new AnimeVolleyballGym(scene),
  },
  night_campus: {
    id: 'night_campus',
    name: '校園星光夜場（實景還原）',
    factory: (scene) => new CampusNightCourt(scene),
  },
  sunset_beach: {
    id: 'sunset_beach',
    name: '熱血夕陽海灘球場',
    factory: (scene) => new SunsetBeachCourt(scene),
  },
  sky_rooftop: {
    id: 'sky_rooftop',
    name: '黃昏高校天台球場',
    factory: (scene) => new SchoolRooftopCourt(scene),
  },
};

export class CourtBuilder {
  constructor(scene, initialVenueId = 'anime_gym') {
    this.scene = scene;
    this.venueId = null;
    this.venue = null;
    this.setVenue(initialVenueId);
  }

  setVenue(venueId = 'anime_gym') {
    const entry = VENUE_REGISTRY[venueId] || VENUE_REGISTRY.anime_gym;
    if (this.venue) {
      this.venue.dispose();
    }
    this.venueId = entry.id;
    this.venue = entry.factory(this.scene);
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

  triggerCrowdCheer(intensity = 1.0) {
    if (this.venue && this.venue.triggerCrowdCheer) {
      this.venue.triggerCrowdCheer(intensity);
    }
  }

  update(dt) {
    if (this.venue && this.venue.update) {
      this.venue.update(dt);
    }
  }
}
