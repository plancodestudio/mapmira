<p align="center">
  <img src="https://mapmira.com/brand/mapmira-mark-1024.png" width="96" height="96" alt="Mapmira">
</p>

# Mapmira

Mapmira is a map API: geocoding, reverse geocoding and address autocomplete, routing (directions, distance matrix, isochrones, route optimization), map matching (snap to roads, road attributes, speed limits) and static map images, worldwide. Every account has a free monthly allowance, commercial use included, and no card is needed to sign up.

- Website and docs: https://mapmira.com/docs/
- API reference: https://mapmira.com/docs/api/ · OpenAPI: https://mapmira.com/reference/openapi.json
- For AI agents: https://mapmira.com/llms.txt and https://mapmira.com/llms-full.txt
- Free API key: https://mapmira.com/console/login/?screen=signup
- Pricing: https://mapmira.com/pricing/

This repository holds the official clients, the MCP server package and examples. The API itself is a hosted service.

| Folder | Package | What it is |
|---|---|---|
| [`packages/client-js`](packages/client-js) | npm `@mapmira/client` | TypeScript client (ESM, Node 18+ and browsers, no runtime dependencies) |
| [`packages/client-python`](packages/client-python) | PyPI `mapmira` | Python 3.9+ client on `httpx` |
| [`packages/mcp-server`](packages/mcp-server) | npm `@mapmira/mcp` | Model Context Protocol server (stdio) |
| [`packages/examples`](packages/examples) | — | GPS CSV to roads, trip speed limits, a static trip report |

## Quick start

```bash
curl 'https://api.mapmira.com/search/v1/geocode?q=Unter+den+Linden+5,+Berlin' \
  --header 'Authorization: Bearer YOUR_API_KEY'
```

```js
import { Mapmira } from "@mapmira/client";
const mapmira = new Mapmira({ apiKey: process.env.MAPMIRA_API_KEY });
const data = await mapmira.geocode({ q: "Unter den Linden 5, Berlin" }); // the `data` object of the answer
```

```python
from mapmira import Mapmira
with Mapmira("YOUR_API_KEY") as client:
    print(client.geocode(q="Unter den Linden 5, Berlin"))
```

## Use from AI agents (MCP)

Remote MCP server, nothing to install: `https://api.mapmira.com/mcp` (Streamable HTTP, header `Authorization: Bearer YOUR_API_KEY`). It is listed in the official MCP Registry as `com.mapmira/mapmira`.

Local (stdio) server from npm, for Claude Desktop, Cursor, Cline and other MCP clients: `npx -y @mapmira/mcp` with `MAPMIRA_API_KEY` set ([packages/mcp-server](packages/mcp-server)). Agents that install it themselves can follow [llms-install.md](llms-install.md).

[![plancodestudio/mapmira MCP server](https://glama.ai/mcp/servers/plancodestudio/mapmira/badges/score.svg)](https://glama.ai/mcp/servers/plancodestudio/mapmira)

On [Glama](https://glama.ai/mcp/servers/plancodestudio/mapmira) you can browse the tools, check their quality score and try the server online with the [MCP Inspector](https://glama.ai/mcp/inspector) before installing it. The hosted server has its own page: [Mapmira MCP connector](https://glama.ai/mcp/connectors/com.mapmira/mapmira).

```bash
claude mcp add --transport http mapmira https://api.mapmira.com/mcp --header "Authorization: Bearer YOUR_API_KEY"
codex mcp add mapmira --url https://api.mapmira.com/mcp --bearer-token-env-var MAPMIRA_API_KEY
```

## License

MIT, © 2026 Plan and Code Studio. Map data © OpenStreetMap contributors; see https://mapmira.com/attribution/.
