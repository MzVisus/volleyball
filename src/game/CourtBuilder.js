import { AnimeVolleyballGym } from './venues/AnimeVolleyballGym.js';

/**
 * Modular Venue Manager (CourtBuilder)
 * Hosts the active 3D volleyball venue so additional venues (Beach, Sunset Park, Nationals Dome, etc.)
 * can be registered and swapped cleanly in the future!
 */
export const VENUE_REGISTRY = {
  anime_gym: {
    id: 'anime_gym',
    name: '全國大賽室內體育館 (AnimeVolleyballGym)',
    factory: (scene) => new AnimeVolleyballGym(scene),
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
