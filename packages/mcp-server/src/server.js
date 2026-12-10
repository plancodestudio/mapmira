import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Mapmira, MapmiraError } from '@mapmira/client';
import * as z from 'zod';
import { TOOLS, INSTRUCTIONS } from './tools.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json');
const { schemas } = require('./tool-schemas.json');

/** Server icons (MCP 2025-11-25 Implementation.icons), served by the Mapmira website. */
export const ICONS = [
  { src: 'https://mapmira.com/brand/mapmira-icon.svg', mimeType: 'image/svg+xml', sizes: ['any'] },
  { src: 'https://mapmira.com/brand/mapmira-mark-1024.png', mimeType: 'image/png', sizes: ['1024x1024'] },
];

/**
 * Creates the Mapmira MCP server (not yet connected to a transport).
 * @param {{ apiKey?: string, baseUrl?: string, fetch?: typeof fetch }} [options]
 *   apiKey defaults to MAPMIRA_API_KEY; without one the tools answer with an error.
 */
export function createServer({ apiKey = process.env.MAPMIRA_API_KEY, baseUrl = process.env.MAPMIRA_BASE_URL, fetch } = {}) {
  const server = new McpServer(
    { name: 'mapmira', title: 'Mapmira', version, websiteUrl: 'https://mapmira.com/docs/', icons: ICONS },
    { instructions: INSTRUCTIONS },
  );
  let client;
  const mapmira = () => (client ??= new Mapmira({ apiKey, baseUrl, fetch }));

  for (const [name, tool] of Object.entries(TOOLS)) {
    server.registerTool(
      name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: z.fromJSONSchema(schemas[name]),
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
      },
      async (args) => {
        if (!apiKey) return failure('MAPMIRA_API_KEY is not set. Add your Mapmira API key to the MCP server environment.');
        try {
          const hasInput = Object.keys(schemas[name].properties ?? {}).length > 0;
          const result = hasInput ? await mapmira()[tool.operationId](args) : await mapmira()[tool.operationId]();
          return result instanceof Blob ? await image(result) : { content: [{ type: 'text', text: JSON.stringify(result) }] };
        } catch (error) {
          if (!(error instanceof MapmiraError)) throw error;
          const { status, code, detail, field, requestId, problem } = error;
          return failure(JSON.stringify({ ...problem, status, code, detail, field, requestId }));
        }
      },
    );
  }
  return server;
}

const failure = (text) => ({ isError: true, content: [{ type: 'text', text }] });

async function image(blob) {
  const data = Buffer.from(await blob.arrayBuffer()).toString('base64');
  return {
    content: [
      { type: 'image', data, mimeType: blob.type || 'image/png' },
      { type: 'text', text: 'Map image drawn by Mapmira. Map data © OpenStreetMap contributors (credit drawn on the image).' },
    ],
  };
}
