import { buildSeed } from './seed.mjs';
import raw from '../content/site-content.json' with { type: 'json' };
import research from '../content/locations-research.json' with { type: 'json' };
import ARTWORK from '../content/civil-artwork.json' with { type: 'json' };

export const ORIGINAL_LOCATIONS = Object.fromEntries(research.locations.map(x => [x.key, {
  key: x.key, label: x.location_label, lat: x.lat, lng: x.lng, precision: x.precision,
  pointLabel: x.point_label || (x.precision === 'site' ? 'Facility location' : 'Work area'),
  query: x.google_maps_search_query,
}]));
export const ORIGINAL_PROJECT_PINS = Object.fromEntries(raw.projects.map(p => [p.id, p.locationKeys]));
export const SEED = buildSeed({ ...raw, locations: ORIGINAL_LOCATIONS });
export const MAP_CONFIG = raw.map;
export { ARTWORK };
