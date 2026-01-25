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

  // Session storage
  interface Session {
    transport: InstanceType<typeof StreamableHTTPServerTransport>;
    server: McpServer;
    createdAt: number;
  }
  const sessions = new Map<string, Session>();

  // Clean up old sessions periodically (5 min TTL)
  setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (now - session.createdAt > 5 * 60 * 1000) {
        console.error(`Cleaning up stale session: ${id}`);
        session.transport.close();
        sessions.delete(id);
      }
    }
  }, 60000);

  // Health check endpoint
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // MCP POST endpoint
  app.post("/mcp", async (req, res) => {
    console.error("POST /mcp received");
    console.error("Body:", JSON.stringify(req.body));

    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    console.error("Session ID from header:", sessionId);

    let session: Session;

    if (sessionId && sessions.has(sessionId)) {
      // Existing session
      session = sessions.get(sessionId)!;
      console.error(`Using existing session: ${sessionId}`);
    } else if (req.body?.method === "initialize") {
      // New session
      const newSessionId = crypto.randomUUID();
      console.error(`Creating new session: ${newSessionId}`);

      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => newSessionId,
        enableJsonResponse: true,
      });

      const server = createMcpServer();
      await server.connect(transport);

      session = {
        transport,
        server,
        createdAt: Date.now(),
      };
      sessions.set(newSessionId, session);

      // Set session ID in response header
      res.setHeader("Mcp-Session-Id", newSessionId);
      console.error(`Session created and stored: ${newSessionId}`);
    } else {
      console.error("No valid session for request");
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32600, message: "Invalid request - no session" },
        id: req.body?.id || null,
      });
      return;
    }

    try {
      await session.transport.handleRequest(req, res);
      console.error("Request handled successfully");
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

  // GET endpoint for SSE stream
  app.get("/mcp", (req, res) => {
    console.error("GET /mcp - SSE request");

    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    console.error("Session ID from header:", sessionId);

    // Set SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    if (sessionId && sessions.has(sessionId)) {
      const session = sessions.get(sessionId)!;
      console.error(`SSE stream for session: ${sessionId}`);

      // Let the transport handle SSE
      session.transport.handleRequest(req, res).catch((error) => {
        console.error("Error handling SSE:", error);
      });
    } else {
      // No session - just keep connection open for now
      console.error("SSE stream without session - keeping open");
      res.write(": connected\n\n");

      const pingInterval = setInterval(() => {
        res.write(": ping\n\n");
      }, 30000);

      req.on("close", () => {
        console.error("SSE stream closed");
        clearInterval(pingInterval);
      });
    }
  });

  // DELETE endpoint for session cleanup
  app.delete("/mcp", (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    console.error("DELETE /mcp - session:", sessionId);

    if (sessionId && sessions.has(sessionId)) {
      const session = sessions.get(sessionId)!;
      session.transport.close();
      sessions.delete(sessionId);
      res.status(200).json({ status: "session closed" });
    } else {
      res.status(404).json({ error: "Session not found" });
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
