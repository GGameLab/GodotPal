---
name: godotpal
description: Use this skill when working on Godot 4.6+ projects through the GodotPal MCP, especially when you need live editor control, headless Godot operations, or offline Godot docs lookup.
---

# GodotPal

Use this skill when the user is building, debugging, or editing a Godot project and the GodotPal MCP is available.

## Workflow

1. Check whether the task needs live editor state, headless automation, or only API reference.
2. For Godot API questions, prefer `docs_search` and `docs_read_page` before relying on memory.
3. For scene tree, script editor, selected node, or current-editor-state work, use the `editor_*` tools.
4. For launch/run/debug-output workflows or headless scene/resource changes, use the CLI tools.
5. If a live editor command fails, verify `editor_connection_status` before assuming the project state is wrong.

## Routing

Use docs tools when:
- The user asks how a Godot class, method, property, signal, or workflow works.
- You need current Godot 4.6+ API details.

Use editor tools when:
- The user wants to inspect or modify the currently open scene.
- The user wants node creation, node deletion, property updates, script editing, selected node inspection, or current editor state.
- The user expects changes to happen inside an already open Godot editor session.

Use CLI tools when:
- The user needs to launch the editor or run a project.
- The user wants captured runtime stdout or stderr.
- The editor plugin is unavailable.
- The user wants headless scene or UID operations against a project on disk.

## Important constraints

- Live editor tools depend on the `addons/godot_pal` plugin being enabled in the target Godot project.
- Headless tools depend on `GODOT_PATH` or automatic Godot detection resolving to a working Godot executable.
- Docs tools use the local offline docs bundle under `godot_doc` and can refresh it if needed.

## Default sequence

For implementation work in an open project:
1. `editor_connection_status`
2. `editor_get_project_info`
3. Relevant `editor_*` read tools
4. Relevant `editor_*` write tools
5. Re-read state if the change is structural

For debugging a project run:
1. `run_project`
2. `get_debug_output`
3. Apply fixes
4. `run_project` again if needed
5. `stop_project` when done

For API uncertainty:
1. `docs_search`
2. `docs_read_page`
3. Only then write or edit Godot code