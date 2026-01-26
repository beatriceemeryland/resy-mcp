interface GeoLocation {
  lat: number;
  lng: number;
  displayName: string;
}

// Common location coordinates for Resy-supported cities
const KNOWN_LOCATIONS: Record<string, GeoLocation> = {
  // New York
  "new york": { lat: 40.7128, lng: -74.006, displayName: "New York" },
  nyc: { lat: 40.7128, lng: -74.006, displayName: "New York" },
  manhattan: { lat: 40.7831, lng: -73.9712, displayName: "Manhattan" },
  brooklyn: { lat: 40.6782, lng: -73.9442, displayName: "Brooklyn" },
  soho: { lat: 40.7233, lng: -74.0, displayName: "SoHo, New York" },
  tribeca: { lat: 40.7163, lng: -74.0086, displayName: "Tribeca, New York" },
  "west village": { lat: 40.7358, lng: -74.0036, displayName: "West Village, New York" },
  "east village": { lat: 40.7265, lng: -73.9815, displayName: "East Village, New York" },
  chelsea: { lat: 40.7465, lng: -74.0014, displayName: "Chelsea, New York" },
  williamsburg: { lat: 40.7081, lng: -73.9571, displayName: "Williamsburg, Brooklyn" },

  // Los Angeles
  "los angeles": { lat: 34.0522, lng: -118.2437, displayName: "Los Angeles" },
  la: { lat: 34.0522, lng: -118.2437, displayName: "Los Angeles" },
  "santa monica": { lat: 34.0195, lng: -118.4912, displayName: "Santa Monica" },
  "west hollywood": { lat: 34.0901, lng: -118.3617, displayName: "West Hollywood" },
  hollywood: { lat: 34.0928, lng: -118.3287, displayName: "Hollywood" },
  "beverly hills": { lat: 34.0736, lng: -118.4004, displayName: "Beverly Hills" },

  // San Francisco
  "san francisco": { lat: 37.7749, lng: -122.4194, displayName: "San Francisco" },
  sf: { lat: 37.7749, lng: -122.4194, displayName: "San Francisco" },
  "mission district": { lat: 37.7599, lng: -122.4148, displayName: "Mission District, SF" },
  soma: { lat: 37.7785, lng: -122.3951, displayName: "SoMa, San Francisco" },

  // Chicago
  chicago: { lat: 41.8781, lng: -87.6298, displayName: "Chicago" },
  "river north": { lat: 41.8925, lng: -87.6346, displayName: "River North, Chicago" },
  "west loop": { lat: 41.8838, lng: -87.6546, displayName: "West Loop, Chicago" },

  // Miami
  miami: { lat: 25.7617, lng: -80.1918, displayName: "Miami" },
  "south beach": { lat: 25.7826, lng: -80.1341, displayName: "South Beach, Miami" },
  wynwood: { lat: 25.8013, lng: -80.1993, displayName: "Wynwood, Miami" },

  // Austin
  austin: { lat: 30.2672, lng: -97.7431, displayName: "Austin" },

  // Boston
  boston: { lat: 42.3601, lng: -71.0589, displayName: "Boston" },
  "back bay": { lat: 42.3503, lng: -71.0805, displayName: "Back Bay, Boston" },

  // Washington DC
  washington: { lat: 38.9072, lng: -77.0369, displayName: "Washington DC" },
  dc: { lat: 38.9072, lng: -77.0369, displayName: "Washington DC" },
  "washington dc": { lat: 38.9072, lng: -77.0369, displayName: "Washington DC" },

  // Seattle
  seattle: { lat: 47.6062, lng: -122.3321, displayName: "Seattle" },

  // Denver
  denver: { lat: 39.7392, lng: -104.9903, displayName: "Denver" },

  // Philadelphia
  philadelphia: { lat: 39.9526, lng: -75.1652, displayName: "Philadelphia" },
  philly: { lat: 39.9526, lng: -75.1652, displayName: "Philadelphia" },

  // Nashville
  nashville: { lat: 36.1627, lng: -86.7816, displayName: "Nashville" },

  // Atlanta
  atlanta: { lat: 33.749, lng: -84.388, displayName: "Atlanta" },

  // Las Vegas
  "las vegas": { lat: 36.1699, lng: -115.1398, displayName: "Las Vegas" },
  vegas: { lat: 36.1699, lng: -115.1398, displayName: "Las Vegas" },

  // International
  london: { lat: 51.5074, lng: -0.1278, displayName: "London" },
  paris: { lat: 48.8566, lng: 2.3522, displayName: "Paris" },
  tokyo: { lat: 35.6762, lng: 139.6503, displayName: "Tokyo" },
  toronto: { lat: 43.6532, lng: -79.3832, displayName: "Toronto" },
  sydney: { lat: -33.8688, lng: 151.2093, displayName: "Sydney" },
};

export async function geocodeLocation(location: string): Promise<GeoLocation> {
  const normalizedLocation = location.toLowerCase().trim();

  // Check known locations first
  if (KNOWN_LOCATIONS[normalizedLocation]) {
    return KNOWN_LOCATIONS[normalizedLocation];
  }

  // Try partial matching - sort by key length descending to prioritize longer/more specific matches
  // This prevents "la" from matching "philadelphia" before "philadelphia" can match itself
  const sortedEntries = Object.entries(KNOWN_LOCATIONS).sort(
    (a, b) => b[0].length - a[0].length
  );

  for (const [key, value] of sortedEntries) {
    if (normalizedLocation.includes(key) || key.includes(normalizedLocation)) {
      return value;
    }
  }

  // Use OpenStreetMap Nominatim for unknown locations (free, no API key required)
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(location)}&format=json&limit=1`;
    const response = await fetch(url, {
      headers: {
        "User-Agent": "resy-mcp/1.0.0",
      },
    });

    if (response.ok) {
      const results = await response.json();
      if (results.length > 0) {
        return {
          lat: parseFloat(results[0].lat),
          lng: parseFloat(results[0].lon),
          displayName: results[0].display_name.split(",")[0],
        };
      }
    }
  } catch (error) {
    // Fall through to default
  }

  // Default to New York if nothing found
  console.error(`Could not geocode location "${location}", defaulting to New York`);
  return KNOWN_LOCATIONS["new york"];
}
