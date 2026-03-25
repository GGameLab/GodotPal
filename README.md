# GodotPal

GodotPal is a combined Model Context Protocol server for Godot 4.6+ workflows.

It merges two integration styles:

- Headless CLI operations for launching projects, running projects, inspecting output, and modifying scenes/resources through Godot CLI scripts.
- Live editor WebSocket operations for scene tree, script, project, and editor manipulation from an enabled Godot plugin.
- Local offline docs search and page reading using the Godot stable HTML docs bundle under `godot_doc`.

## What it includes

- CLI tools from the standalone `godot-mcp` style workflow
- Live editor/plugin tools from the WebSocket-based `Godot-MCP-main` style workflow
- Automatic docs bootstrap from the nightly offline docs zip when the local bundle is missing
- A Codex skill for routing work across docs, editor, and CLI backends

## Quick setup

Run one command from the repo root:

```powershell
npm.cmd run setup
```

`npm run setup` now launches a cross-platform Python setup script through a small Node wrapper. It works on Windows, macOS, and Linux as long as Python 3 is available as `python3`, `python`, or `py -3`.

This does all of the following:

- installs dependencies
- builds `GodotPal`
- reads the current built MCP version from `build/index.js`
- queries GitHub for the latest Godot release tag using `curl`
- downloads the offline Godot docs zip if needed
- extracts the docs into `godot_doc`
- deletes the downloaded zip after extraction
- prints the MCP config block to add to Codex

You can also run the Python script directly:

```bash
python3 ./scripts/setup.py
```

On Windows, `python ./scripts/setup.py` or `py -3 .\scripts\setup.py` also work if those commands are available.

## Docs bootstrap only

If you already installed dependencies and built the project, you can just prepare the docs bundle:

```powershell
npm.cmd run docs:prepare
```

To force a fresh docs download and re-extract:

```powershell
node .\scripts\bootstrap-docs.mjs --force-download
```

## Add to Codex MCP

After setup, add this to your Codex config:

```toml
[mcp_servers.godotpal]
command = "node"
args = ["G:\\Coding\\GodotPal\\build\\index.js"]
enabled = true
```

On this machine, the global Codex config file is:

```text
C:\Users\Tato\.codex\config.toml
```

## Manual install

If you prefer to run the steps yourself:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd run docs:prepare
```

Then point your MCP client at:

```text
node G:\Coding\GodotPal\build\index.js
```

## Godot project plugin setup

For live editor tools, copy or symlink `addons/godot_pal` into your Godot project's `addons/` directory and enable the `GodotPal` plugin inside Godot.

## Optional environment variables

```text
GODOT_PATH=C:\Path\To\Godot_v4.6-stable_win64.exe
GODOTPAL_EDITOR_URL=ws://127.0.0.1:9080
GODOTPAL_DOCS_URL=https://nightly.link/godotengine/godot-docs/workflows/build_offline_docs/master/godot-docs-html-stable.zip
```

## Tool groups

- CLI tools: `launch_editor`, `run_project`, `get_debug_output`, `stop_project`, `list_projects`, `inspect_project_filesystem`, `create_scene_headless`, `add_node_headless`, `load_sprite`, `export_mesh_library`, `save_scene_headless`, `get_uid`, `update_project_uids`
- Editor tools: `editor_*`
- Docs tools: `docs_status`, `docs_refresh`, `docs_search`, `docs_read_page`

## Notes

- On startup, GodotPal tries to ensure the offline docs bundle exists and can be indexed.
- If the docs are already extracted in `godot_doc`, GodotPal reuses them and removes any leftover downloaded zip.
- The latest-release version check depends on GitHub being reachable from `curl`; setup continues even if that check fails.
- Live editor tools require the Godot plugin to be enabled and reachable at `ws://127.0.0.1:9080` by default.
- If `GODOT_PATH` is not set and `godot` is not on `PATH`, CLI/headless Godot launch and run tools may fail until Godot is configured.
