# Installing the Mapmira MCP server (for AI agents such as Cline)

The server is published on npm as `@mapmira/mcp`. Do not clone or build this repository: `npx` downloads and runs the published package.

## 1. Get an API key

The server needs a Mapmira secret API key (`sk_...`). If the user has not given one, ask for it. A free key (monthly allowance, no card) is created at https://mapmira.com/console/login/?screen=signup.

## 2. Add the server to the MCP settings

Add this entry to the `mcpServers` object of the MCP settings file (for Cline: `cline_mcp_settings.json`), keeping any servers already there:

```json
{
  "mcpServers": {
    "mapmira": {
      "command": "npx",
      "args": ["-y", "@mapmira/mcp"],
      "env": { "MAPMIRA_API_KEY": "THE_USERS_API_KEY" }
    }
  }
}
```

On Windows, if `npx` is not found when the server starts, use `"command": "cmd"` and `"args": ["/c", "npx", "-y", "@mapmira/mcp"]`.

Requirements: Node.js 18 or newer. Nothing else to install or configure.

## 3. Check it works

Call the `get_status` tool. It returns the service status and the dates of the road, address and map data.

- A result with data dates: the server is set up.
- `401 unauthorized`: the server runs, but the API key is wrong. Ask the user for the key again.

## Tools

`snap_to_roads`, `get_trace_attributes`, `get_nearest_roads`, `compute_route`, `compute_route_matrix`, `compute_isochrones`, `optimize_route`, `geocode`, `autocomplete`, `reverse_geocode`, `search_nearby_places`, `render_static_map`, `get_status`. All are read-only. Positions are `[longitude, latitude]`.

Documentation: https://mapmira.com/docs/ (MCP section: https://mapmira.com/docs/#mcp).
