import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Load .env from project root
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: join(__dirname, "..", ".env") });
import type { Request, Response, NextFunction } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerTools } from "./tools/index.js";

// Detect transport mode from args or environment
const isStdioMode =
  process.argv.includes("--stdio") ||
  process.env.MCP_TRANSPORT === "stdio";

// Factory function to create a new MCP server instance
function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "resy-mcp",
    version: "1.0.0",
  });
  registerTools(server);
  return server;
}

async function runStdioServer() {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Resy MCP server running on stdio");
}

async function runHttpServer() {
  const express = await import("express");
  const { StreamableHTTPServerTransport } = await import(
    "@modelcontextprotocol/sdk/server/streamableHttp.js"
  );

  const app = express.default();

  // Request logging
  app.use((req, _res, next) => {
    console.error(`${req.method} ${req.url}`);
    next();
  });

  // CORS middleware for all routes
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, Mcp-Session-Id");
    res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
    next();
  });

  app.use(express.default.json());

  // Health check endpoint
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // Stateless MCP endpoint - each request gets its own transport
  app.post("/mcp", async (req, res) => {
    console.error("POST /mcp received");
    console.error("Body:", JSON.stringify(req.body));

    try {
      // Create a new transport for this request (stateless mode)
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined, // Stateless - no sessions
        enableJsonResponse: true,
      });

      // Connect to a fresh MCP server
      const server = createMcpServer();
      await server.connect(transport);
      console.error("MCP server connected");

      // Handle the request
      await transport.handleRequest(req, res);
      console.error("Request handled successfully");

      // Close transport after handling
      await transport.close();
    } catch (error) {
      console.error("Error handling request:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal error" },
          id: req.body?.id || null,
        });
      }
    }
  });

  // GET endpoint for SSE stream (required by ChatGPT)
  app.get("/mcp", (_req, res) => {
    console.error("GET /mcp - opening SSE stream");

    // Set SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    // Send initial comment to establish connection
    res.write(": connected\n\n");

    // Keep connection alive with periodic pings
    const pingInterval = setInterval(() => {
      res.write(": ping\n\n");
    }, 30000);

    // Clean up on close
    _req.on("close", () => {
      console.error("GET /mcp - SSE stream closed");
      clearInterval(pingInterval);
    });
  });

  // CORS preflight
  app.options("*", (_req, res) => {
    res.status(204).end();
  });

  // Error handling middleware
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error("Server error:", err);
    res.status(500).json({ error: "Internal server error" });
  });

  const PORT = process.env.PORT || 3000;

  app.listen(PORT, () => {
    console.error(`Resy MCP server running on port ${PORT}`);
    console.error(`Health check: http://localhost:${PORT}/health`);
    console.error(`MCP endpoint: http://localhost:${PORT}/mcp`);
  });
}

// Run the appropriate server based on transport mode
if (isStdioMode) {
  runStdioServer().catch(console.error);
} else {
  runHttpServer().catch(console.error);
}
