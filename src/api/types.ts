// Raw venue from Resy API - fields may be missing
export interface ResyVenue {
  id?: {
    resy?: number;
  };
  name?: string;
  location?: {
    neighborhood?: string;
    city?: string;
    region?: string;
  };
  // API returns both formats depending on endpoint
  neighborhood?: string;
  price_range?: number;
  price_range_id?: number;
  cuisine?: string[];
  images?: string[];
  rating?: {
    average?: number;
    count?: number;
  } | number;
  url_slug?: string;
  // Availability data included in search response
  availability?: {
    slots?: Array<{
      date?: {
        start?: string;
        end?: string;
      };
      config?: {
        type?: string;
        id?: number;
        token?: string;
      };
    }>;
  };
}

// Search endpoint returns hits array directly with venue data
export interface ResySearchResult {
  search?: {
    hits?: ResyVenue[];
    page?: number;
    nbPages?: number;
    nbHits?: number;
  };
}

export interface FormattedVenue {
  id: number;
  name: string;
  neighborhood: string;
  city: string;
  priceRange: string;
  cuisine: string[];
  imageUrl: string | null;
  rating: number | null;
  ratingCount: number | null;
  urlSlug: string;
}

export interface FormattedSlot {
  time: string;
  displayTime: string;
  type: string;
  bookingToken: string;
  bookingUrl: string;
}

export interface VenueWithSlots {
  venue: FormattedVenue;
  slots: FormattedSlot[];
}

export interface SearchResponse {
  data: {
    venues: VenueWithSlots[];
    searchLocation: string;
    date: string;
    partySize: number;
  };
  html: string;
}
