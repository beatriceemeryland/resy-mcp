import { spawn } from 'child_process';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const server = spawn('node', ['build/index.js', '--stdio'], {
  env: {
    ...process.env,
    RESY_API_KEY: process.env.RESY_API_KEY,
    RESY_AUTH_TOKEN: process.env.RESY_AUTH_TOKEN
  }
});

// Listen to stderr for debug logs
server.stderr.on('data', (data) => {
  console.log('DEBUG:', data.toString());
});

// Listen to stdout for responses
server.stdout.on('data', (data) => {
  console.log('RESPONSE:', data.toString());
});

server.on('error', (error) => {
  console.log('ERROR:', error);
});

// Wait a moment, then send initialization
setTimeout(() => {
  const initRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: {
        name: 'test-client',
        version: '1.0.0'
      }
    }
  };
  
  console.log('Initializing...');
  server.stdin.write(JSON.stringify(initRequest) + '\n');
}, 1000);

// Then send the search request
setTimeout(() => {
  const searchRequest = {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'search_restaurants',
      arguments: {
        query: 'Italian',
        location: 'New York',
        date: '2026-01-27',
        party_size: 2
      }
    }
  };
  
  console.log('Sending search request...');
  server.stdin.write(JSON.stringify(searchRequest) + '\n');
}, 3000);

// Kill after 15 seconds
setTimeout(() => {
  console.log('Killing server...');
  server.kill();
}, 15000);
