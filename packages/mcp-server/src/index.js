#!/usr/bin/env node
// Mapmira MCP server over stdio. Configure the API key in MAPMIRA_API_KEY.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

if (!process.env.MAPMIRA_API_KEY) console.error('mapmira-mcp: MAPMIRA_API_KEY is not set; tool calls will fail until it is.');
await createServer().connect(new StdioServerTransport());
