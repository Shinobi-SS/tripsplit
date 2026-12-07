/**
 * Zero-API-Key Geocoding Helper
 * -----------------------------
 * 1. Instant built-in coordinates for major Indian & global travel cities
 *    (including all Rajasthan demo circuit stops).
 * 2. LocalStorage-cached OpenStreetMap Nominatim lookup for custom stops,
 *    with polite timeouts and graceful offline/rate-limit fallback.
 */

const CACHE_KEY = 'tripsplit:geocodeCache:v1';

export const BUILTIN_CITY_COORDS = {
  // Rajasthan Demo & Nearby
  delhi: { lat: 28.6139, lng: 77.209, label: 'Delhi, India' },
  'new delhi': { lat: 28.6139, lng: 77.209, label: 'New Delhi, India' },
  jaipur: { lat: 26.9124, lng: 75.7873, label: 'Jaipur, Rajasthan' },
  ajmer: { lat: 26.4499, lng: 74.6399, label: 'Ajmer, Rajasthan' },
  pushkar: { lat: 26.4897, lng: 74.5511, label: 'Pushkar, Rajasthan' },
  udaipur: { lat: 24.5854, lng: 73.7125, label: 'Udaipur, Rajasthan' },
  jodhpur: { lat: 26.2389, lng: 73.0243, label: 'Jodhpur, Rajasthan' },
  jaisalmer: { lat: 26.9157, lng: 70.9083, label: 'Jaisalmer, Rajasthan' },
  bikaner: { lat: 28.0229, lng: 73.3119, label: 'Bikaner, Rajasthan' },
  'mount abu': { lat: 24.5926, lng: 72.7156, label: 'Mount Abu, Rajasthan' },
  kota: { lat: 25.2138, lng: 75.8648, label: 'Kota, Rajasthan' },
  ranthambore: { lat: 26.0173, lng: 76.5026, label: 'Ranthambore, Rajasthan' },
  chittorgarh: { lat: 24.8887, lng: 74.6269, label: 'Chittorgarh, Rajasthan' },
  alwar: { lat: 27.553, lng: 76.6346, label: 'Alwar, Rajasthan' },

  // Major Indian Travel Destinations & Metros
  mumbai: { lat: 19.076, lng: 72.8777, label: 'Mumbai, Maharashtra' },
  bengaluru: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka' },
  bangalore: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka' },
  hyderabad: { lat: 17.385, lng: 78.4867, label: 'Hyderabad, Telangana' },
  chennai: { lat: 13.0827, lng: 80.2707, label: 'Chennai, Tamil Nadu' },
  kolkata: { lat: 22.5726, lng: 88.3639, label: 'Kolkata, West Bengal' },
  pune: { lat: 18.5204, lng: 73.8567, label: 'Pune, Maharashtra' },
  ahmedabad: { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad, Gujarat' },
  goa: { lat: 15.2993, lng: 74.124, label: 'Goa, India' },
  panaji: { lat: 15.4909, lng: 73.8278, label: 'Panaji, Goa' },
  chandigarh: { lat: 30.7333, lng: 76.7794, label: 'Chandigarh, India' },
  shimla: { lat: 31.1048, lng: 77.1734, label: 'Shimla, Himachal Pradesh' },
  manali: { lat: 32.2432, lng: 77.1892, label: 'Manali, Himachal Pradesh' },
  kaza: { lat: 32.2266, lng: 78.0714, label: 'Kaza, Spiti Valley' },
  spiti: { lat: 32.2461, lng: 78.0349, label: 'Spiti Valley, Himachal Pradesh' },
  dharamshala: { lat: 32.219, lng: 76.3234, label: 'Dharamshala, Himachal Pradesh' },
  leh: { lat: 34.1526, lng: 77.5771, label: 'Leh, Ladakh' },
  srinagar: { lat: 34.0837, lng: 74.7973, label: 'Srinagar, Kashmir' },
  rishikesh: { lat: 30.0869, lng: 78.2676, label: 'Rishikesh, Uttarakhand' },
  haridwar: { lat: 29.9457, lng: 78.1642, label: 'Haridwar, Uttarakhand' },
  dehradun: { lat: 30.3165, lng: 78.0322, label: 'Dehradun, Uttarakhand' },
  nainital: { lat: 29.3919, lng: 79.4542, label: 'Nainital, Uttarakhand' },
  mussoorie: { lat: 30.4598, lng: 78.0644, label: 'Mussoorie, Uttarakhand' },
  agra: { lat: 27.1767, lng: 78.0081, label: 'Agra, Uttar Pradesh' },
  varanasi: { lat: 25.3176, lng: 82.9739, label: 'Varanasi, Uttar Pradesh' },
  lucknow: { lat: 26.8467, lng: 80.9462, label: 'Lucknow, Uttar Pradesh' },
  amritsar: { lat: 31.634, lng: 74.8723, label: 'Amritsar, Punjab' },
  kochi: { lat: 9.9312, lng: 76.2673, label: 'Kochi, Kerala' },
  munnar: { lat: 10.0889, lng: 77.0595, label: 'Munnar, Kerala' },
  alleppey: { lat: 9.4981, lng: 76.3388, label: 'Alappuzha, Kerala' },
  ooty: { lat: 11.4102, lng: 76.695, label: 'Ooty, Tamil Nadu' },
  mysore: { lat: 12.2958, lng: 76.6394, label: 'Mysuru, Karnataka' },
  mysuru: { lat: 12.2958, lng: 76.6394, label: 'Mysuru, Karnataka' },
  coorg: { lat: 12.3375, lng: 75.8069, label: 'Coorg, Karnataka' },
  hampi: { lat: 15.335, lng: 76.46, label: 'Hampi, Karnataka' },
  pondicherry: { lat: 11.9416, lng: 79.8083, label: 'Puducherry, India' },
  puducherry: { lat: 11.9416, lng: 79.8083, label: 'Puducherry, India' },
  darjeeling: { lat: 27.041, lng: 88.2663, label: 'Darjeeling, West Bengal' },
  gangtok: { lat: 27.3314, lng: 88.6138, label: 'Gangtok, Sikkim' },
  guwahati: { lat: 26.1445, lng: 91.7362, label: 'Guwahati, Assam' },
  shillong: { lat: 25.5788, lng: 91.8933, label: 'Shillong, Meghalaya' },
  bhopal: { lat: 23.2599, lng: 77.4126, label: 'Bhopal, Madhya Pradesh' },
  indore: { lat: 22.7196, lng: 75.8577, label: 'Indore, Madhya Pradesh' },
  surat: { lat: 21.1702, lng: 72.8311, label: 'Surat, Gujarat' },
  vadodara: { lat: 22.3072, lng: 73.1812, label: 'Vadodara, Gujarat' },
  nagpur: { lat: 21.1458, lng: 79.0882, label: 'Nagpur, Maharashtra' },
  patna: { lat: 25.5941, lng: 85.1376, label: 'Patna, Bihar' },
  lonavala: { lat: 18.7557, lng: 73.4091, label: 'Lonavala, Maharashtra' },
  mahabaleshwar: { lat: 17.9307, lng: 73.6477, label: 'Mahabaleshwar, Maharashtra' },

  // Global Cities
  london: { lat: 51.5072, lng: -0.1276, label: 'London, UK' },
  paris: { lat: 48.8566, lng: 2.3522, label: 'Paris, France' },
  'new york': { lat: 40.7128, lng: -74.006, label: 'New York, USA' },
  'san francisco': { lat: 37.7749, lng: -122.4194, label: 'San Francisco, USA' },
  'los angeles': { lat: 34.0522, lng: -118.2437, label: 'Los Angeles, USA' },
  tokyo: { lat: 35.6762, lng: 139.6503, label: 'Tokyo, Japan' },
  kyoto: { lat: 35.0116, lng: 135.7681, label: 'Kyoto, Japan' },
  osaka: { lat: 34.6937, lng: 135.5023, label: 'Osaka, Japan' },
  singapore: { lat: 1.3521, lng: 103.8198, label: 'Singapore' },
  dubai: { lat: 25.2048, lng: 55.2708, label: 'Dubai, UAE' },
  'abu dhabi': { lat: 24.4539, lng: 54.3773, label: 'Abu Dhabi, UAE' },
  bangkok: { lat: 13.7563, lng: 100.5018, label: 'Bangkok, Thailand' },
  phuket: { lat: 7.8804, lng: 98.3923, label: 'Phuket, Thailand' },
  bali: { lat: -8.3405, lng: 115.092, label: 'Bali, Indonesia' },
  sydney: { lat: -33.8688, lng: 151.2093, label: 'Sydney, Australia' },
  melbourne: { lat: -37.8136, lng: 144.9631, label: 'Melbourne, Australia' },
  rome: { lat: 41.9028, lng: 12.4964, label: 'Rome, Italy' },
  barcelona: { lat: 41.3874, lng: 2.1686, label: 'Barcelona, Spain' },
  amsterdam: { lat: 52.3676, lng: 4.9041, label: 'Amsterdam, Netherlands' },
  zurich: { lat: 47.3769, lng: 8.5417, label: 'Zurich, Switzerland' },
  istanbul: { lat: 41.0082, lng: 28.9784, label: 'Istanbul, Turkey' },
  seoul: { lat: 37.5665, lng: 126.978, label: 'Seoul, South Korea' },
  toronto: { lat: 43.6532, lng: -79.3832, label: 'Toronto, Canada' },
  kathmandu: { lat: 27.7172, lng: 85.324, label: 'Kathmandu, Nepal' },
  colombo: { lat: 6.9271, lng: 79.8612, label: 'Colombo, Sri Lanka' },
};

const memoryCache = new Map();

function readStorageCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStorageCache(key, value) {
  try {
    const cache = readStorageCache();
    cache[key] = value;
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizePlaceName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function lookupBuiltinCoords(placeName) {
  const normalized = normalizePlaceName(placeName);
  if (!normalized) return null;

  if (BUILTIN_CITY_COORDS[normalized]) {
    return BUILTIN_CITY_COORDS[normalized];
  }

  // Try matching the first comma-separated segment (e.g. "Jaipur, Rajasthan" -> "jaipur")
  const primary = normalized.split(',')[0].trim();
  if (BUILTIN_CITY_COORDS[primary]) {
    return BUILTIN_CITY_COORDS[primary];
  }

  return null;
}

/**
 * Resolve coordinates for a place name:
 * 1) Built-in instant lookup
 * 2) Memory / localStorage cache
 * 3) Free OpenStreetMap Nominatim lookup (no API key) with 5s timeout & graceful fallback
 */
export async function resolveStopCoordinates(placeName) {
  const normalized = normalizePlaceName(placeName);
  if (!normalized) return null;

  const builtin = lookupBuiltinCoords(placeName);
  if (builtin) return builtin;

  if (memoryCache.has(normalized)) {
    return memoryCache.get(normalized);
  }

  const stored = readStorageCache();
  if (stored[normalized]) {
    memoryCache.set(normalized, stored[normalized]);
    return stored[normalized];
  }

  // Nominatim lookup with timeout
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      placeName.trim()
    )}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const results = await response.json();
    if (!Array.isArray(results) || results.length === 0) return null;

    const first = results[0];
    const coords = {
      lat: Number(first.lat),
      lng: Number(first.lon),
      label: first.display_name || placeName,
    };

    if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) {
      return null;
    }

    memoryCache.set(normalized, coords);
    writeStorageCache(normalized, coords);
    return coords;
  } catch {
    // Offline, aborted, or rate-limited — gracefully degrade without throwing
    return null;
  } finally {
    clearTimeout(timer);
  }
}
