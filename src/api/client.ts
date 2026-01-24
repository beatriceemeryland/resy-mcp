import type {
  ResySearchResult,
  ResyVenue,
  FormattedVenue,
  FormattedSlot,
  VenueWithSlots,
} from "./types.js";

const RESY_API_BASE = "https://api.resy.com";

export class ResyClient {
  private apiKey: string;
  private authToken: string;

  constructor(apiKey: string, authToken: string) {
    this.apiKey = apiKey;
    this.authToken = authToken;
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `ResyAPI api_key="${this.apiKey}"`,
      "x-resy-auth-token": this.authToken,
      "x-resy-universal-auth": this.authToken,
      "Content-Type": "application/x-www-form-urlencoded",
      Origin: "https://resy.com",
      Referer: "https://resy.com/",
    };
  }

  async searchVenues(params: {
    query?: string;
    lat: number;
    lng: number;
    date: string;
    partySize: number;
    limit?: number;
  }): Promise<VenueWithSlots[]> {
    const structData = {
      availability: true,
      page: 1,
      per_page: params.limit || 20,
      slot_filter: {
        day: params.date,
        party_size: params.partySize,
      },
      types: ["venue"],
      order_by: "availability",
      geo: {
        latitude: params.lat,
        longitude: params.lng,
        radius: 16100,
      },
      query: params.query || "",
    };

    const body = `struct_data=${encodeURIComponent(JSON.stringify(structData))}`;

    const response = await fetch(`${RESY_API_BASE}/3/venuesearch/search`, {
      method: "POST",
      headers: this.getHeaders(),
      body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Resy API error: ${response.status} - ${errorText}`);
    }

    const data = (await response.json()) as ResySearchResult;
    return this.formatSearchResults(data, params.date, params.partySize);
  }

  async getVenueDetails(venueId: number): Promise<FormattedVenue | null> {
    const url = `${RESY_API_BASE}/3/venue?id=${venueId}`;

    const response = await fetch(url, {
      method: "GET",
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    if (data?.venue) {
      return this.formatVenue(data.venue);
    }
    return null;
  }

  private formatSearchResults(
    data: ResySearchResult,
    date: string,
    partySize: number
  ): VenueWithSlots[] {
    // Search endpoint returns hits as array of venues directly
    const hits = data?.search?.hits;
    if (!hits || !Array.isArray(hits)) {
      return [];
    }

    const results: VenueWithSlots[] = [];

    for (const venue of hits) {
      try {
        // Skip venues without valid ID
        const venueId = venue?.id?.resy;
        if (!venueId) {
          continue;
        }

        const formattedVenue = this.formatVenue(venue);

        // Extract slots from venue.availability.slots (included in search response)
        const rawSlots = venue?.availability?.slots ?? [];
        const formattedSlots = this.formatSlots(rawSlots, formattedVenue.urlSlug, date, partySize);

        results.push({
          venue: formattedVenue,
          slots: formattedSlots,
        });
      } catch (error) {
        console.error("Error formatting venue:", error);
        continue;
      }
    }

    return results;
  }

  private formatVenue(venue: ResyVenue): FormattedVenue {
    // Safely extract venue ID
    const id = venue?.id?.resy ?? 0;

    // Handle rating - can be object or number
    let rating: number | null = null;
    let ratingCount: number | null = null;
    if (venue?.rating) {
      if (typeof venue.rating === "object") {
        rating = venue.rating.average ?? null;
        ratingCount = venue.rating.count ?? null;
      } else if (typeof venue.rating === "number") {
        rating = venue.rating;
      }
    }

    // Handle price range - can be price_range or price_range_id
    const priceRangeValue = venue?.price_range ?? venue?.price_range_id ?? 2;
    const priceRange = "$".repeat(Math.min(Math.max(priceRangeValue, 1), 4));

    // Handle neighborhood - can be top-level or nested in location
    const neighborhood =
      venue?.neighborhood ?? venue?.location?.neighborhood ?? "";

    return {
      id,
      name: venue?.name ?? "Unknown Restaurant",
      neighborhood,
      city: venue?.location?.city ?? "",
      priceRange,
      cuisine: venue?.cuisine ?? [],
      imageUrl: venue?.images?.[0] ?? null,
      rating,
      ratingCount,
      urlSlug: venue?.url_slug ?? String(id),
    };
  }

  private formatSlots(
    slots: Array<{
      date?: { start?: string; end?: string };
      config?: { type?: string; id?: number; token?: string };
    }>,
    urlSlug: string,
    date: string,
    partySize: number
  ): FormattedSlot[] {
    if (!slots || !Array.isArray(slots)) {
      return [];
    }

    const results: FormattedSlot[] = [];

    for (const slot of slots) {
      try {
        const startTime = slot?.date?.start;
        if (!startTime) {
          continue;
        }

        let displayTime = "Time TBD";
        let timeParam = "";
        try {
          const timeDate = new Date(startTime);
          if (!isNaN(timeDate.getTime())) {
            const hours = timeDate.getHours();
            const minutes = timeDate.getMinutes();
            const ampm = hours >= 12 ? "PM" : "AM";
            const displayHours = hours % 12 || 12;
            const displayMinutes = minutes.toString().padStart(2, "0");
            displayTime = `${displayHours}:${displayMinutes} ${ampm}`;
            // Format time as HHMM for booking URL
            timeParam = `${hours.toString().padStart(2, "0")}${displayMinutes}`;
          }
        } catch {
          displayTime = startTime;
        }

        results.push({
          time: startTime,
          displayTime,
          type: slot?.config?.type ?? "Dining Room",
          bookingToken: slot?.config?.token?.toString() ?? "",
          bookingUrl: `https://resy.com/cities/ny/${urlSlug}?date=${date}&seats=${partySize}`,
        });
      } catch (error) {
        console.error("Error formatting slot:", error);
        continue;
      }
    }

    return results;
  }
}

export function createResyClient(): ResyClient {
  const apiKey = process.env.RESY_API_KEY;
  const authToken = process.env.RESY_AUTH_TOKEN;

  if (!apiKey || !authToken) {
    throw new Error(
      "RESY_API_KEY and RESY_AUTH_TOKEN environment variables are required"
    );
  }

  return new ResyClient(apiKey, authToken);
}
