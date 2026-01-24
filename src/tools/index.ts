import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  searchRestaurants,
  searchRestaurantsSchema,
} from "./search-venues.js";

export function registerTools(server: McpServer): void {
  // Register search_restaurants tool
  server.tool(
    "search_restaurants",
    "Search for restaurants with availability on Resy. Returns a list of restaurants matching your criteria with available reservation times. Results include both structured JSON data and a styled HTML carousel for display.",
    searchRestaurantsSchema.shape,
    async (params) => {
      try {
        const input = searchRestaurantsSchema.parse(params);
        const result = await searchRestaurants(input);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(result.data, null, 2),
            },
            {
              type: "text" as const,
              text: `\n\n<!-- HTML CAROUSEL -->\n${result.html}`,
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
