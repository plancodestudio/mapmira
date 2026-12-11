<p align="center">
  <img src="https://mapmira.com/brand/mapmira-mark-1024.png" width="96" height="96" alt="Mapmira">
</p>

# @mapmira/mcp

[Model Context Protocol](https://modelcontextprotocol.io) server for the [Mapmira](https://mapmira.com/docs/) map API. It lets AI assistants snap GPS traces to roads, read the roads and speed limits along a trace, route, geocode and draw map images.

It runs locally over stdio and calls the API with your key from `MAPMIRA_API_KEY`.

[![plancodestudio/mapmira MCP server](https://glama.ai/mcp/servers/plancodestudio/mapmira/badges/score.svg)](https://glama.ai/mcp/servers/plancodestudio/mapmira)

On [Glama](https://glama.ai/mcp/servers/plancodestudio/mapmira) you can browse the tools, check their quality score and try the server online with the [MCP Inspector](https://glama.ai/mcp/inspector) before installing it.

## Tools

| Tool | API operation |
|---|---|
| `snap_to_roads` | `POST /roads/v1/snap`: matched positions and path of a GPS trace |
| `get_trace_attributes` | `POST /roads/v1/trace-attributes`: roads, speed limits and road rules along a trace |
| `get_nearest_roads` | `POST /roads/v1/nearest`: closest road to single points |
| `compute_route` | `POST /routing/v1/routes` |
| `compute_route_matrix` | `POST /routing/v1/matrix` |
| `compute_isochrones` | `POST /routing/v1/isochrones` |
| `optimize_route` | `POST /routing/v1/optimized-routes` |
| `geocode` | `GET /search/v1/geocode` |
| `autocomplete` | `GET /search/v1/autocomplete` |
| `reverse_geocode` | `POST /search/v1/reverse` |
| `search_nearby_places` | `POST /search/v1/nearby` |
| `render_static_map` | `POST /maps/v1/static`, returned as image content |
| `get_status` | `GET /status/v1`: data dates and coverage |

Input schemas come from the API contract (5.5.0); positions are `[longitude, latitude]`. All tools are read-only. API errors are returned as tool errors carrying the problem details (`code`, `detail`, `field`, `requestId`). Some operations may answer `501 not_implemented` in a deployment that does not offer them yet.

## Setup

You need a Mapmira secret API key (`sk_...`). The server reads it from `MAPMIRA_API_KEY` and never sends it anywhere except the Mapmira API.

### Claude Desktop

`claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "mapmira": {
      "command": "npx",
      "args": ["-y", "@mapmira/mcp"],
      "env": { "MAPMIRA_API_KEY": "YOUR_API_KEY" }
    }
  }
}
```

### Cursor

`~/.cursor/mcp.json`, or `.cursor/mcp.json` in a project:

```json
{
  "mcpServers": {
    "mapmira": {
      "command": "npx",
      "args": ["-y", "@mapmira/mcp"],
      "env": { "MAPMIRA_API_KEY": "YOUR_API_KEY" }
    }
  }
}
```

### Claude Code

```sh
claude mcp add mapmira --env MAPMIRA_API_KEY=YOUR_API_KEY -- npx -y @mapmira/mcp
```

### Cline

Cline → MCP Servers → Configure → `cline_mcp_settings.json`, the same entry as above (`npx -y @mapmira/mcp` with `MAPMIRA_API_KEY` in `env`). Agents installing the server can follow [llms-install.md](https://github.com/plancodestudio/mapmira/blob/main/llms-install.md); no checkout or build is needed.

To run a local checkout instead of the npm package: `"command": "node", "args": ["/path/to/packages/mcp-server/src/index.js"]` (run `npm install` there first).

`MAPMIRA_BASE_URL` overrides the API address (default `https://api.mapmira.com`).

## Attribution and data use

Map data © OpenStreetMap contributors. When an assistant shows results, it should show the `attribution` text of the answer; the server's instructions tell it so. Static map images carry the credit on the image. Road attributes and speed limits are informational and may be outdated; road signs prevail.

## Links

- Documentation: https://mapmira.com/docs/
- API reference: https://mapmira.com/docs/api/
- For AI tools: https://mapmira.com/llms.txt

## Development

```sh
npm install
npm run generate   # rewrite src/tool-schemas.json and test fixtures from ../client-js/contract/openapi.json
npm test           # in-process MCP client, mocked fetch, no network
```

## MCP Registry

`server.json` describes this package for the [official MCP Registry](https://modelcontextprotocol.io/registry/quickstart), where Mapmira is listed as `com.mapmira/mapmira` (DNS authentication on mapmira.com) together with the hosted server `https://api.mapmira.com/mcp`. `mcpName` in `package.json` must equal that name.

## License

MIT
