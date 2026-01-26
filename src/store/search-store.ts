// In-memory store for search results with TTL expiration
import { randomUUID } from "crypto";

interface SearchResult {
  venues: Array<{
    venue: {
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
    };
    slots: Array<{
      time: string;
      displayTime: string;
      type: string;
      bookingToken: string;
      bookingUrl: string;
    }>;
  }>;
  searchLocation: string;
  date: string;
  partySize: number;
}

interface StoredSearch {
  createdAt: number;
  payload: SearchResult;
}

// TTL in milliseconds (48 hours)
const TTL_MS = 48 * 60 * 60 * 1000;

// Cleanup interval (run every 5 minutes)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

class SearchStore {
  private cache: Map<string, StoredSearch> = new Map();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startCleanup();
  }

  /**
   * Store search results and return a unique searchId
   */
  save(payload: SearchResult): string {
    const searchId = randomUUID();
    this.cache.set(searchId, {
      createdAt: Date.now(),
      payload,
    });
    console.error(`Stored search results: ${searchId} (${payload.venues.length} venues)`);
    return searchId;
  }

  /**
   * Retrieve search results by searchId
   * Returns null if not found or expired
   */
  get(searchId: string): SearchResult | null {
    const entry = this.cache.get(searchId);

    if (!entry) {
      console.error(`Search not found: ${searchId}`);
      return null;
    }

    // Check if expired
    if (Date.now() - entry.createdAt > TTL_MS) {
      console.error(`Search expired: ${searchId}`);
      this.cache.delete(searchId);
      return null;
    }

    return entry.payload;
  }

  /**
   * Start periodic cleanup of expired entries
   */
  private startCleanup(): void {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      let cleanedCount = 0;

      for (const [searchId, entry] of this.cache.entries()) {
        if (now - entry.createdAt > TTL_MS) {
          this.cache.delete(searchId);
          cleanedCount++;
        }
      }

      if (cleanedCount > 0) {
        console.error(`Cleaned up ${cleanedCount} expired search(es). Active: ${this.cache.size}`);
      }
    }, CLEANUP_INTERVAL_MS);

    // Don't prevent process exit
    this.cleanupTimer.unref();
  }

  /**
   * Get current cache size (for debugging)
   */
  size(): number {
    return this.cache.size;
  }
}

// Export singleton instance
export const searchStore = new SearchStore();
