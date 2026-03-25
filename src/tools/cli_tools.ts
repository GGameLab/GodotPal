import { GodotCliBackend } from '../backends/cli_backend.js';
import {
  ToolDefinition,
  prettyJson,
  requireString,
  optionalBoolean,
  optionalString,
  asStringRecord,
  textResult,
} from '../utils/tooling.js';

export function createCliTools(cli: GodotCliBackend): ToolDefinition[] {
  return [
    {
      name: 'get_godot_version',
      description: 'Detect the configured Godot executable and return its version.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await cli.getVersion()),
    },
    {
      name: 'launch_editor',
      description: 'Launch the Godot editor, optionally opening a specific project.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
        },
      },
      handler: async (args) => textResult(prettyJson(await cli.launchEditor(optionalString(args.projectPath)))),
    },
    {
      name: 'run_project',
      description: 'Run a Godot project and begin capturing stdout and stderr for later inspection.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          scene: { type: 'string' },
        },
        required: ['projectPath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.runProject(requireString(args.projectPath, 'projectPath'), optionalString(args.scene)))),
    },
    {
      name: 'get_debug_output',
      description: 'Return recent stdout and stderr captured from the currently running Godot project.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(prettyJson(cli.getDebugOutput())),
    },
    {
      name: 'stop_project',
      description: 'Stop the currently running Godot project launched through GodotPal.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(prettyJson(await cli.stopProject())),
    },
    {
      name: 'list_projects',
      description: 'Scan a directory for Godot projects containing a project.godot file.',
      inputSchema: {
        type: 'object',
        properties: {
          directory: { type: 'string' },
          recursive: { type: 'boolean' },
        },
        required: ['directory'],
      },
      handler: async (args) => textResult(prettyJson(cli.listProjects(requireString(args.directory, 'directory'), optionalBoolean(args.recursive, true)))),
    },
    {
      name: 'inspect_project_filesystem',
      description: 'Inspect a Godot project on disk and summarize its top-level scene, script, asset, and other folders.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
        },
        required: ['projectPath'],
      },
      handler: async (args) => textResult(prettyJson(cli.inspectProject(requireString(args.projectPath, 'projectPath')))),
    },
    {
      name: 'create_scene_headless',
      description: 'Create a new scene in a Godot project using headless Godot script execution.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          scenePath: { type: 'string' },
          rootNodeType: { type: 'string' },
        },
        required: ['projectPath', 'scenePath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.createSceneHeadless(
        requireString(args.projectPath, 'projectPath'),
        requireString(args.scenePath, 'scenePath'),
        optionalString(args.rootNodeType) || 'Node',
      ))),
    },
    {
      name: 'add_node_headless',
      description: 'Add a node to a scene file through the headless Godot operations script.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          scenePath: { type: 'string' },
          nodeType: { type: 'string' },
          nodeName: { type: 'string' },
          parentNodePath: { type: 'string' },
          properties: { type: 'object' },
        },
        required: ['projectPath', 'scenePath', 'nodeType', 'nodeName'],
      },
      handler: async (args) => textResult(prettyJson(await cli.addNodeHeadless(
        requireString(args.projectPath, 'projectPath'),
        requireString(args.scenePath, 'scenePath'),
        requireString(args.nodeType, 'nodeType'),
        requireString(args.nodeName, 'nodeName'),
        optionalString(args.parentNodePath),
        asStringRecord(args.properties),
      ))),
    },
    {
      name: 'load_sprite',
      description: 'Assign a texture to a compatible sprite-like node in a scene file using headless Godot.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          scenePath: { type: 'string' },
          nodePath: { type: 'string' },
          texturePath: { type: 'string' },
        },
        required: ['projectPath', 'scenePath', 'nodePath', 'texturePath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.loadSprite(
        requireString(args.projectPath, 'projectPath'),
        requireString(args.scenePath, 'scenePath'),
        requireString(args.nodePath, 'nodePath'),
        requireString(args.texturePath, 'texturePath'),
      ))),
    },
    {
      name: 'export_mesh_library',
      description: 'Export a MeshLibrary resource from a 3D scene through headless Godot.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          scenePath: { type: 'string' },
          outputPath: { type: 'string' },
          meshItemNames: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['projectPath', 'scenePath', 'outputPath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.exportMeshLibrary(
        requireString(args.projectPath, 'projectPath'),
        requireString(args.scenePath, 'scenePath'),
        requireString(args.outputPath, 'outputPath'),
        Array.isArray(args.meshItemNames) ? args.meshItemNames.filter((value): value is string => typeof value === 'string') : undefined,
      ))),
    },
    {
      name: 'save_scene_headless',
      description: 'Save or duplicate a scene file using the headless Godot operations script.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          scenePath: { type: 'string' },
          newPath: { type: 'string' },
        },
        required: ['projectPath', 'scenePath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.saveSceneHeadless(
        requireString(args.projectPath, 'projectPath'),
        requireString(args.scenePath, 'scenePath'),
        optionalString(args.newPath),
      ))),
    },
    {
      name: 'get_uid',
      description: 'Read a Godot resource UID for a file in a Godot 4.4+ project.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
          filePath: { type: 'string' },
        },
        required: ['projectPath', 'filePath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.getUid(
        requireString(args.projectPath, 'projectPath'),
        requireString(args.filePath, 'filePath'),
      ))),
    },
    {
      name: 'update_project_uids',
      description: 'Resave project resources to regenerate or refresh Godot UIDs.',
      inputSchema: {
        type: 'object',
        properties: {
          projectPath: { type: 'string' },
        },
        required: ['projectPath'],
      },
      handler: async (args) => textResult(prettyJson(await cli.updateProjectUids(requireString(args.projectPath, 'projectPath')))),
    },
  ];
}