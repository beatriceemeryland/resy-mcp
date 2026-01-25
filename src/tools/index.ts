import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  searchRestaurants,
  searchRestaurantsSchema,
} from "./search-venues.js";
import { searchStore } from "../store/search-store.js";

// Get the base URL for the UI links
function getBaseUrl(): string {
  // Check for custom BASE_URL env var first
  if (process.env.BASE_URL) {
    return process.env.BASE_URL;
  }
  // Render provides RENDER_EXTERNAL_URL in production
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL;
  }
  // Check if running on Render (they set RENDER=true)
  if (process.env.RENDER) {
    return "https://resy-mcp.onrender.com";
  }
  // Fallback for local development
  const port = process.env.PORT || 3000;
  return `http://localhost:${port}`;
}

export function registerTools(server: McpServer): void {
  // Register search_restaurants tool
  server.tool(
    "search_restaurants",
    "Search for restaurants with availability on Resy. IMPORTANT: When presenting results to the user, respond ONLY with the first text content returned (the summary message with the hyperlink). Do not include the raw JSON data in your response. The summary contains a markdown link labeled 'Resy Reservation Availability' that opens an interactive carousel with restaurant cards, photos, ratings, and bookable time slots.",
    searchRestaurantsSchema.shape,
    async (params) => {
      try {
        const input = searchRestaurantsSchema.parse(params);
        const result = await searchRestaurants(input);

        // Store the results and get a searchId
        const searchId = searchStore.save(result.data);

        // Build the UI URL
        const baseUrl = getBaseUrl();
        const uiUrl = `${baseUrl}/ui/search?sid=${searchId}`;

        // Count venues and slots for the summary
        const venueCount = result.data.venues.length;
        const totalSlots = result.data.venues.reduce(
          (sum, v) => sum + (v.slots?.length || 0),
          0
        );

        // Build a friendly message with the link (markdown format for ChatGPT)
        const summaryMessage = venueCount > 0
          ? `Found ${venueCount} restaurant${venueCount !== 1 ? "s" : ""} with ${totalSlots} available time slot${totalSlots !== 1 ? "s" : ""} in ${result.data.searchLocation} for ${result.data.date}. View interactive results: [Resy Reservation Availability](${uiUrl})`
          : `No restaurants found matching your criteria in ${result.data.searchLocation} for ${result.data.date}. Try adjusting your search.`;

        return {
          content: [
            {
              type: "text" as const,
              text: summaryMessage,
            },
            {
              type: "text" as const,
              text: JSON.stringify(result.data, null, 2),
            },
          ],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [
            {
              type: "text" as const,
              text: `Error searching restaurants: ${message}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
