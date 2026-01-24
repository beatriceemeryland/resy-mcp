# Resy MCP Server

An MCP (Model Context Protocol) server that integrates with Resy's API to search restaurants and find available reservation slots. Returns both structured JSON data and styled HTML carousels.

## Features

- **search_restaurants**: Search for restaurants by name/location with availability
- **find_available_slots**: Find available reservation times at a specific restaurant
- HTML carousel output with Resy branding
- Dual transport support: stdio (for MCP Inspector/local) and HTTP/SSE (for remote access)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Get Resy Credentials

You'll need to extract credentials from your browser:

1. Log into [resy.com](https://resy.com)
2. Open browser developer tools (F12)
3. Go to the Network tab
4. Search for a restaurant and look at the API requests
5. Find these values:
   - `RESY_API_KEY`: From the `Authorization: ResyAPI api_key="..."` header
   - `RESY_AUTH_TOKEN`: From the `X-Resy-Auth-Token` header or cookies

### 3. Configure Environment

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env`:

```
RESY_API_KEY=your_api_key_here
RESY_AUTH_TOKEN=your_auth_token_here
PORT=3000
```

### 4. Build and Run

```bash
npm run build
```

**HTTP/SSE mode** (for remote access, ChatGPT, etc.):
```bash
npm start
```
The server will start on `http://localhost:3000`.

**Stdio mode** (for MCP Inspector, Claude Desktop, etc.):
```bash
npm run start:stdio
```

You can also use the `--stdio` flag or set `MCP_TRANSPORT=stdio` environment variable.

## Transport Modes

### HTTP/SSE Mode (default)

Used for remote access. Starts an Express server with SSE endpoints.

**Endpoints:**
- `GET /health` - Health check
- `GET /sse` - SSE endpoint for MCP communication
- `POST /messages` - Message handling endpoint

### Stdio Mode

Used for local MCP clients like MCP Inspector or Claude Desktop. Communicates via stdin/stdout. No HTTP server is started.

## MCP Client Configuration

**For Claude Desktop / stdio clients:**
```json
{
  "mcpServers": {
    "resy": {
      "command": "node",
      "args": ["/path/to/resy-mcp/build/index.js", "--stdio"],
      "env": {
        "RESY_API_KEY": "your_key",
        "RESY_AUTH_TOKEN": "your_token"
      }
    }
  }
}
```

**For HTTP/SSE clients:**
```json
{
  "mcpServers": {
    "resy": {
      "url": "http://localhost:3000/sse",
      "transport": "sse"
    }
  }
}
```

## Tools

### search_restaurants

Search for restaurants with availability.

**Parameters:**
- `location` (required): City or neighborhood (e.g., "New York", "SoHo")
- `date` (required): Date in YYYY-MM-DD format
- `party_size` (required): Number of guests (1-20)
- `query` (optional): Search query for restaurant name or cuisine
- `time_preference` (optional): Preferred time (e.g., "7pm", "dinner")
- `limit` (optional): Max results (default: 9)

**Example:**
```json
{
  "location": "New York",
  "date": "2026-02-14",
  "party_size": 2,
  "time_preference": "7pm"
}
```

### find_available_slots

Find available times at a specific restaurant.

**Parameters:**
- `venue_id` (required): Resy venue ID
- `date` (required): Date in YYYY-MM-DD format
- `party_size` (required): Number of guests (1-20)
- `time_preference` (optional): Preferred time

**Example:**
```json
{
  "venue_id": 12345,
  "date": "2026-02-14",
  "party_size": 2
}
```

## Deployment

### Render

Create a `render.yaml`:

```yaml
services:
  - type: web
    name: resy-mcp
    env: node
    buildCommand: npm install && npm run build
    startCommand: node build/index.js
    envVars:
      - key: RESY_API_KEY
        sync: false
      - key: RESY_AUTH_TOKEN
        sync: false
```

### Docker

```bash
npm run build
docker build -t resy-mcp .
docker run -p 3000:3000 \
  -e RESY_API_KEY=your_key \
  -e RESY_AUTH_TOKEN=your_token \
  resy-mcp
```

### Local with ngrok

```bash
npm start
ngrok http 3000
```

Use the ngrok URL for remote access.

## License

MIT
