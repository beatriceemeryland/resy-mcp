import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { randomUUID } from "crypto";

// Load .env from project root
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: join(__dirname, "..", ".env") });
import type { Request, Response, NextFunction } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { registerTools } from "./tools/index.js";
import { searchStore } from "./store/search-store.js";
import { generateSearchPage } from "./ui/search-page.js";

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

  app.use(
    express.default.json({
      type: ["application/json", "application/*+json", "application/json-rpc"],
    })
  );

  // CORS middleware for all routes
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, Mcp-Session-Id, mcp-session-id");
    res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
    next();
  });

  // Session storage - transport and server per session
  interface Session {
    transport: InstanceType<typeof StreamableHTTPServerTransport>;
    server: McpServer;
  }
  const sessions = new Map<string, Session>();

// Single active SSE session (simplify for ChatGPT compatibility)
let activeSSESession: { transport: SSEServerTransport; server: McpServer } | null = null;

// SSE endpoint for ChatGPT MCP connector (GET /sse establishes connection)
app.get("/sse", async (req, res) => {
  console.error("SSE connection request received");

  const server = createMcpServer();
  const transport = new SSEServerTransport("/messages", res);

  await server.connect(transport);
  activeSSESession = { transport, server };

  console.error(`SSE session created: ${transport.sessionId}`);

  // Clean up on close
  res.on("close", () => {
    console.error(`SSE connection closed: ${transport.sessionId}`);
    if (activeSSESession?.transport === transport) {
      activeSSESession = null;
    }
  });
});

// Reject POST /sse (ChatGPT may probe; don't hang)
app.post("/sse", (_req, res) => {
  res.status(405).send("Use GET /sse");
});

// Conditional body parsing for /messages:
// - If JSON, let express.json handle it (req.body is an object)
// - Otherwise, fall back to raw text (req.body is a string)
app.use("/messages", (req, _res, next) => {
  const ct = String(req.headers["content-type"] || "").toLowerCase();

  if (
    ct.includes("application/json") ||
    ct.includes("application/json-rpc") ||
    ct.includes("+json")
  ) {
    return next();
  }

  return express.default.text({ type: "*/*" })(req, _res as any, next);
});

// Messages endpoint for SSE transport
app.post("/messages", async (req, res) => {
  res.on("finish", () => {
    console.error(`POST /messages finished: ${res.statusCode}`);
  });

  const sessionId = String(req.query.sessionId || "");
  console.error(`POST /messages - sessionId: ${sessionId || "none"}`);
  console.error(
    `Active session: ${activeSSESession?.transport.sessionId || "none"}`
  );
  console.error("Content-Type:", req.headers["content-type"] || "none");

  if (!sessionId) {
    console.error("Missing sessionId query param");
    res.status(400).json({ error: "Missing sessionId" });
    return;
  }

  if (!activeSSESession) {
    console.error("No active SSE session");
    res.status(400).json({ error: "No active SSE session" });
    return;
  }

  // If fallback text parser ran, convert to JSON
  let bodyForSdk: any = req.body;
  if (typeof bodyForSdk === "string") {
    try {
      bodyForSdk = JSON.parse(bodyForSdk);
    } catch {
      console.error("Invalid JSON body");
      res.status(400).json({ error: "Invalid JSON body" });
      return;
    }
  }

  try {
    // IMPORTANT: pass the body to the SDK (otherwise it may try to re-read the stream and 400)
    await activeSSESession.transport.handlePostMessage(req, res, bodyForSdk);
    console.error("Message handled");
  } catch (error) {
    console.error("Error handling message:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal error" });
    }
  }
});

  // Root route for Render health checks
  app.get("/", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // Health check endpoint
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // ============================================
  // Search Results UI Routes
  // ============================================

  // API endpoint: Returns JSON search results for a given searchId
  app.get("/api/search", (req, res) => {
    const searchId = req.query.sid as string;

    if (!searchId) {
      res.status(400).json({ error: "Missing sid parameter" });
      return;
    }

    const results = searchStore.get(searchId);

    if (!results) {
      res.status(404).json({ error: "Search not found or expired" });
      return;
    }

    res.json(results);
  });

  // UI endpoint: Returns HTML page that renders the carousel
  app.get("/ui/search", (req, res) => {
    const searchId = req.query.sid as string;

    if (!searchId) {
      res.status(400).send("Missing search ID");
      return;
    }

    // Generate and return the HTML page
    // The page will fetch data from /api/search?sid=...
    const html = generateSearchPage(searchId);
    res.setHeader("Content-Type", "text/html");
    res.send(html);
  });

  // ============================================
  // MCP Protocol Routes
  // ============================================

  // Handle all MCP requests (POST, GET, DELETE)
  app.all("/mcp", async (req, res) => {
    const sessionId = (req.headers["mcp-session-id"] as string | undefined);
    console.error(`${req.method} /mcp - Session: ${sessionId || "none"}`);

    // Handle existing session
    if (sessionId && sessions.has(sessionId)) {
      const session = sessions.get(sessionId)!;
      console.error(`Using existing session: ${sessionId}`);

      if (req.method === "DELETE") {
        await session.transport.close();
        sessions.delete(sessionId);
        res.status(200).json({ status: "session deleted" });
        return;
      }

      try {
        await session.transport.handleRequest(req, res);
        console.error(`Request handled for session: ${sessionId}`);
      } catch (error) {
        console.error("Error handling request:", error);
        if (!res.headersSent) {
          res.status(500).json({ error: "Internal error" });
        }
      }
      return;
    }

    // New session - only allow POST with initialize
    const isInitialize =
      (req.method === "POST") &&
      (
        req.body?.method === "initialize" ||
        (Array.isArray(req.body) && req.body.some((m: any) => m?.method === "initialize"))
      );

    if (isInitialize) {
      console.error("Creating new session for initialize request");

      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
      });

      const server = createMcpServer();

      // Store session when initialized
      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid && sessions.has(sid)) {
          console.error(`Transport closed, removing session: ${sid}`);
          sessions.delete(sid);
        }
      };

      await server.connect(transport);

      try {
        await transport.handleRequest(req, res);
        // Store session after successful handling
        if (transport.sessionId) {
          sessions.set(transport.sessionId, { transport, server });
          console.error(`Session created: ${transport.sessionId}`);
        }
      } catch (error) {
        console.error("Error handling initialize:", error);
        if (!res.headersSent) {
          res.status(500).json({ error: "Internal error" });
        }
      }
      return;
    }

    // Invalid request - no session and not initialize
    console.error("Invalid request - no session");
    if (req.method === "GET") {
      // Return 400 for GET without session per MCP spec
      res.status(400).json({ error: "Session required" });
    } else {
      res.status(400).json({ error: "Bad request - session required" });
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
    console.error(`SSE endpoint: http://localhost:${PORT}/sse`);
    console.error(`MCP endpoint: http://localhost:${PORT}/mcp`);
  });
}

// Run the appropriate server based on transport mode
if (isStdioMode) {
  runStdioServer().catch(console.error);
} else {
  runHttpServer().catch(console.error);
}
