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
  // Dynamic import to avoid loading express in stdio mode
  const express = await import("express");
  const { SSEServerTransport } = await import(
    "@modelcontextprotocol/sdk/server/sse.js"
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
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization");
    next();
  });

  // Store active transports by session
  const transports = new Map<string, InstanceType<typeof SSEServerTransport>>();

  // Health check endpoint
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // SSE endpoint for MCP communication
  app.get("/sse", async (req, res) => {
    console.error("New SSE connection");

    // Create a new MCP server and transport for this connection
    const server = createMcpServer();
    const transport = new SSEServerTransport("/messages", res);

    // Store transport using its internal sessionId (sent to client in endpoint event)
    transports.set(transport.sessionId, transport);
    console.error(`SSE session created: ${transport.sessionId}`);

    // Handle client disconnect
    req.on("close", () => {
      console.error(`SSE connection closed: ${transport.sessionId}`);
      transports.delete(transport.sessionId);
    });

    // Connect the server to this transport - this starts the SSE stream
    await server.connect(transport);
    console.error(`MCP server connected for session: ${transport.sessionId}`);
  });

  // Message posting endpoint
  app.post("/messages", express.default.json(), async (req, res) => {
    console.error("POST /messages received");
    console.error("Query params:", req.query);
    console.error("Body:", JSON.stringify(req.body));

    const sessionId = req.query.sessionId as string;

    if (!sessionId) {
      console.error("No sessionId provided");
      res.status(400).json({ error: "sessionId query parameter required" });
      return;
    }

    const transport = transports.get(sessionId);
    console.error("Active sessions:", Array.from(transports.keys()));

    if (!transport) {
      console.error(`Session not found: ${sessionId}`);
      res.status(404).json({ error: "Session not found" });
      return;
    }

    try {
      console.error("Handling message for session:", sessionId);
      await transport.handlePostMessage(req, res);
    } catch (error) {
      console.error("Error handling message:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // CORS preflight (headers already set by middleware)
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
    console.error(`SSE endpoint: http://localhost:${PORT}/sse`);
  });
}

// Run the appropriate server based on transport mode
if (isStdioMode) {
  runStdioServer().catch(console.error);
} else {
  runHttpServer().catch(console.error);
}
