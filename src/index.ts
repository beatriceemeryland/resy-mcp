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

  // Session storage - transport and server per session
  interface Session {
    transport: InstanceType<typeof StreamableHTTPServerTransport>;
    server: McpServer;
  }
  const sessions = new Map<string, Session>();

  // SSE transport sessions (for ChatGPT compatibility)
  interface SSESession {
    transport: SSEServerTransport;
    server: McpServer;
  }
  const sseSessions = new Map<string, SSESession>();

  // SSE endpoint for ChatGPT MCP connector (GET /sse establishes connection)
  app.get("/sse", async (req, res) => {
    console.error("SSE connection request received");

    const server = createMcpServer();
    const transport = new SSEServerTransport("/messages", res);

    await server.connect(transport);

    // Use the transport's internal session ID
    const sessionId = transport.sessionId;
    sseSessions.set(sessionId, { transport, server });
    console.error(`SSE session created: ${sessionId}`);

    // Clean up on close
    res.on("close", () => {
      console.error(`SSE connection closed: ${sessionId}`);
      sseSessions.delete(sessionId);
    });

    console.error(`SSE server connected for session: ${sessionId}`);
  });

  // Messages endpoint for SSE transport
  app.post("/messages", async (req, res) => {
    const sessionId = req.query.sessionId as string;
    console.error(`POST /messages - sessionId: ${sessionId || "none"}`);

    if (!sessionId || !sseSessions.has(sessionId)) {
      console.error(`Session not found: ${sessionId}`);
      res.status(400).json({ error: "Invalid or missing session ID" });
      return;
    }

    const session = sseSessions.get(sessionId)!;
    try {
      await session.transport.handlePostMessage(req, res);
      console.error(`Message handled for session: ${sessionId}`);
    } catch (error) {
      console.error("Error handling message:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal error" });
      }
    }
  });

  // Health check endpoint
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      name: "resy-mcp",
      version: "1.0.0",
    });
  });

  // Handle all MCP requests (POST, GET, DELETE)
  app.all("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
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
    if (req.method === "POST" && req.body?.method === "initialize") {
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
