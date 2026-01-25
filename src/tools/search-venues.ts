import { z } from "zod";
import { createResyClient } from "../api/client.js";
import { geocodeLocation } from "../utils/geocoding.js";
import { filterSlotsByTimePreference } from "../utils/formatters.js";
import { generateCarouselHtml } from "../templates/carousel.js";
import type { SearchResponse, VenueWithSlots } from "../api/types.js";

export const searchRestaurantsSchema = z.object({
  query: z
    .string()
    .optional()
    .describe("Search query for restaurant name or cuisine type"),
  location: z
    .string()
    .describe(
      "City or neighborhood to search in (e.g., 'New York', 'SoHo', 'San Francisco')"
    ),
  date: z.string().describe("Date for reservation in YYYY-MM-DD format"),
  party_size: z
    .number()
    .int()
    .min(1)
    .max(20)
    .describe("Number of guests"),
  time_preference: z
    .string()
    .optional()
    .describe("Preferred time (e.g., '7pm', '19:00', 'dinner', 'lunch')"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(7)
    .describe("Maximum number of restaurants to show in carousel (default: 7, max: 10)"),
});

export type SearchRestaurantsInput = z.infer<typeof searchRestaurantsSchema>;

export async function searchRestaurants(
  input: SearchRestaurantsInput
): Promise<SearchResponse> {
  const client = createResyClient();

  // Geocode the location
  const geo = await geocodeLocation(input.location);

  // Always fetch 15 venues to ensure enough with images after filtering
  const venues = await client.searchVenues({
    query: input.query,
    lat: geo.lat,
    lng: geo.lng,
    date: input.date,
    partySize: input.party_size,
    limit: 15,
  });

  // Filter to venues with images, apply time preference to slots, and limit to requested count
  const venuesWithFilteredSlots: VenueWithSlots[] = venues
    .filter((v) => v?.venue && v.venue.imageUrl) // Only include venues with images
    .map((v) => ({
      venue: v.venue,
      slots: filterSlotsByTimePreference(v.slots ?? [], input.time_preference, 4),
    }))
    .filter((v) => v.slots.length > 0) // Only include venues that have slots matching the time preference
    .slice(0, input.limit); // Limit to requested count (default 7)

  // Generate HTML carousel
  const html = generateCarouselHtml(venuesWithFilteredSlots, {
    location: geo.displayName,
    date: input.date,
    partySize: input.party_size,
  });

  return {
    data: {
      venues: venuesWithFilteredSlots,
      searchLocation: geo.displayName,
      date: input.date,
      partySize: input.party_size,
    },
    html,
  };
}
