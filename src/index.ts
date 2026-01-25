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

  // Store active transports by session ID
  const transports = new Map<string, InstanceType<typeof StreamableHTTPServerTransport>>();

  // Health check endpoint
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // MCP endpoint - handles POST for messages and GET for SSE stream
  app.post("/mcp", async (req, res) => {
    console.error("POST /mcp received");
    console.error("Headers:", JSON.stringify(req.headers));
    console.error("Body:", JSON.stringify(req.body));

    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    let transport: InstanceType<typeof StreamableHTTPServerTransport>;

    if (sessionId && transports.has(sessionId)) {
      // Existing session
      transport = transports.get(sessionId)!;
      console.error(`Using existing session: ${sessionId}`);
    } else if (!sessionId && req.body?.method === "initialize") {
      // New session - create transport and server
      console.error("Creating new session for initialize request");
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => crypto.randomUUID(),
        onsessioninitialized: (id) => {
          console.error(`Session initialized: ${id}`);
          transports.set(id, transport);
        },
      });

      // Clean up on close
      transport.onclose = () => {
        const id = transport.sessionId;
        if (id) {
          console.error(`Transport closed, removing session: ${id}`);
          transports.delete(id);
        }
      };

      // Connect to MCP server
      const server = createMcpServer();
      await server.connect(transport);
      console.error("MCP server connected to transport");
    } else {
      // Invalid request
      console.error("Invalid request - no session and not initialize");
      res.status(400).json({ error: "Bad Request: No valid session" });
      return;
    }

    // Handle the request
    try {
      await transport.handleRequest(req, res);
      console.error("Request handled successfully");
    } catch (error) {
      console.error("Error handling request:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    }
  });

  // Handle GET for SSE stream (optional, for server-initiated messages)
  app.get("/mcp", async (req, res) => {
    console.error("GET /mcp received");
    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    if (!sessionId || !transports.has(sessionId)) {
      res.status(400).json({ error: "Invalid or missing session ID" });
      return;
    }

    const transport = transports.get(sessionId)!;
    try {
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error("Error handling SSE request:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    }
  });

  // Handle DELETE for session termination
  app.delete("/mcp", async (req, res) => {
    console.error("DELETE /mcp received");
    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    if (!sessionId || !transports.has(sessionId)) {
      res.status(400).json({ error: "Invalid or missing session ID" });
      return;
    }

    const transport = transports.get(sessionId)!;
    try {
      await transport.handleRequest(req, res);
      transports.delete(sessionId);
    } catch (error) {
      console.error("Error handling DELETE request:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    }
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
