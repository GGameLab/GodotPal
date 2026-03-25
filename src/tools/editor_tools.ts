import { GodotEditorConnection } from '../backends/editor_connection.js';
import {
  ToolDefinition,
  prettyJson,
  requireString,
  optionalString,
  asStringRecord,
  textResult,
} from '../utils/tooling.js';

function buildScriptTemplate(args: Record<string, unknown>): string {
  const className = optionalString(args.className);
  const extendsType = optionalString(args.extendsType) || 'Node';
  const includeReady = args.includeReady !== false;
  const includeProcess = args.includeProcess === true;
  const includeInput = args.includeInput === true;
  const includePhysics = args.includePhysics === true;

  let template = '';
  if (className) {
    template += `class_name ${className}\n`;
  }
  template += `extends ${extendsType}\n\n`;
  if (includeReady) {
    template += 'func _ready():\n\tpass\n\n';
  }
  if (includeProcess) {
    template += 'func _process(delta):\n\tpass\n\n';
  }
  if (includePhysics) {
    template += 'func _physics_process(delta):\n\tpass\n\n';
  }
  if (includeInput) {
    template += 'func _input(event):\n\tpass\n\n';
  }

  return template.trimEnd();
}

async function callEditor(
  connection: GodotEditorConnection,
  command: string,
  params: Record<string, unknown> = {},
): Promise<string> {
  const result = await connection.sendCommand(command, params);
  return prettyJson(result);
}

export function createEditorTools(connection: GodotEditorConnection): ToolDefinition[] {
  return [
    {
      name: 'editor_connection_status',
      description: 'Return the current Godot editor WebSocket connection status used by the live editor tools.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(prettyJson(connection.status())),
    },
    {
      name: 'editor_get_project_info',
      description: 'Read current Godot project information from the running editor plugin.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_project_info')),
    },
    {
      name: 'editor_list_project_files',
      description: 'List project files from the running Godot editor, optionally filtered by extension list.',
      inputSchema: {
        type: 'object',
        properties: {
          extensions: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
      handler: async (args) => textResult(await callEditor(connection, 'list_project_files', {
        extensions: Array.isArray(args.extensions) ? args.extensions.filter((value): value is string => typeof value === 'string') : [],
      })),
    },
    {
      name: 'editor_get_project_structure',
      description: 'Read directory and file-count structure for the current project from the running editor.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_project_structure')),
    },
    {
      name: 'editor_get_project_settings',
      description: 'Read useful project settings from the running Godot editor.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_project_settings')),
    },
    {
      name: 'editor_list_project_resources',
      description: 'List scenes, scripts, textures, audio, models, and .tres/.res files from the running editor project.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'list_project_resources')),
    },
    {
      name: 'editor_create_node',
      description: 'Create a node in the live scene tree of the running Godot editor.',
      inputSchema: {
        type: 'object',
        properties: {
          parentPath: { type: 'string' },
          nodeType: { type: 'string' },
          nodeName: { type: 'string' },
        },
        required: ['parentPath', 'nodeType', 'nodeName'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'create_node', {
        parent_path: requireString(args.parentPath, 'parentPath'),
        node_type: requireString(args.nodeType, 'nodeType'),
        node_name: requireString(args.nodeName, 'nodeName'),
      })),
    },
    {
      name: 'editor_delete_node',
      description: 'Delete a node from the live scene tree of the running Godot editor.',
      inputSchema: {
        type: 'object',
        properties: {
          nodePath: { type: 'string' },
        },
        required: ['nodePath'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'delete_node', {
        node_path: requireString(args.nodePath, 'nodePath'),
      })),
    },
    {
      name: 'editor_update_node_property',
      description: 'Update a property on a node in the live scene tree.',
      inputSchema: {
        type: 'object',
        properties: {
          nodePath: { type: 'string' },
          property: { type: 'string' },
          value: {},
        },
        required: ['nodePath', 'property', 'value'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'update_node_property', {
        node_path: requireString(args.nodePath, 'nodePath'),
        property: requireString(args.property, 'property'),
        value: args.value,
      })),
    },
    {
      name: 'editor_get_node_properties',
      description: 'Read the current properties of a node in the live scene tree.',
      inputSchema: {
        type: 'object',
        properties: {
          nodePath: { type: 'string' },
        },
        required: ['nodePath'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'get_node_properties', {
        node_path: requireString(args.nodePath, 'nodePath'),
      })),
    },
    {
      name: 'editor_list_nodes',
      description: 'List child nodes under a parent node in the live scene tree.',
      inputSchema: {
        type: 'object',
        properties: {
          parentPath: { type: 'string' },
        },
        required: ['parentPath'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'list_nodes', {
        parent_path: requireString(args.parentPath, 'parentPath'),
      })),
    },
    {
      name: 'editor_create_script',
      description: 'Create a GDScript file in the current project and optionally attach it to a node.',
      inputSchema: {
        type: 'object',
        properties: {
          scriptPath: { type: 'string' },
          content: { type: 'string' },
          nodePath: { type: 'string' },
        },
        required: ['scriptPath', 'content'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'create_script', {
        script_path: requireString(args.scriptPath, 'scriptPath'),
        content: requireString(args.content, 'content'),
        node_path: optionalString(args.nodePath),
      })),
    },
    {
      name: 'editor_edit_script',
      description: 'Replace the content of an existing GDScript file in the current project.',
      inputSchema: {
        type: 'object',
        properties: {
          scriptPath: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['scriptPath', 'content'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'edit_script', {
        script_path: requireString(args.scriptPath, 'scriptPath'),
        content: requireString(args.content, 'content'),
      })),
    },
    {
      name: 'editor_get_script',
      description: 'Read a script either by script path or by node path in the running editor.',
      inputSchema: {
        type: 'object',
        properties: {
          scriptPath: { type: 'string' },
          nodePath: { type: 'string' },
        },
      },
      handler: async (args) => {
        const scriptPath = optionalString(args.scriptPath);
        const nodePath = optionalString(args.nodePath);
        if (!scriptPath && !nodePath) {
          throw new Error('Provide scriptPath or nodePath.');
        }
        return textResult(await callEditor(connection, 'get_script', {
          script_path: scriptPath,
          node_path: nodePath,
        }));
      },
    },
    {
      name: 'editor_get_script_metadata',
      description: 'Extract class, extends, method, and signal metadata from a script in the current project.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
        },
        required: ['path'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'get_script_metadata', {
        path: requireString(args.path, 'path'),
      })),
    },
    {
      name: 'editor_get_current_script',
      description: 'Read the currently active script from the Godot script editor.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_current_script')),
    },
    {
      name: 'editor_create_script_template',
      description: 'Generate a local GDScript template without needing a running Godot editor connection.',
      inputSchema: {
        type: 'object',
        properties: {
          className: { type: 'string' },
          extendsType: { type: 'string' },
          includeReady: { type: 'boolean' },
          includeProcess: { type: 'boolean' },
          includeInput: { type: 'boolean' },
          includePhysics: { type: 'boolean' },
        },
      },
      handler: async (args) => textResult(buildScriptTemplate(args)),
    },
    {
      name: 'editor_create_scene',
      description: 'Create a new scene in the current project via the live editor plugin.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          rootNodeType: { type: 'string' },
        },
        required: ['path'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'create_scene', {
        path: requireString(args.path, 'path'),
        root_node_type: optionalString(args.rootNodeType) || 'Node',
      })),
    },
    {
      name: 'editor_save_scene',
      description: 'Save the current edited scene through the live Godot editor plugin.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
        },
      },
      handler: async (args) => textResult(await callEditor(connection, 'save_scene', {
        path: optionalString(args.path),
      })),
    },
    {
      name: 'editor_open_scene',
      description: 'Open a scene in the running Godot editor.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
        },
        required: ['path'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'open_scene', {
        path: requireString(args.path, 'path'),
      })),
    },
    {
      name: 'editor_get_current_scene',
      description: 'Read the currently edited scene and its root node from the running editor.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_current_scene')),
    },
    {
      name: 'editor_get_scene_structure',
      description: 'Load a saved scene and return its node structure.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
        },
        required: ['path'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'get_scene_structure', {
        path: requireString(args.path, 'path'),
      })),
    },
    {
      name: 'editor_create_resource',
      description: 'Create a resource file in the current project via the live editor plugin.',
      inputSchema: {
        type: 'object',
        properties: {
          resourceType: { type: 'string' },
          resourcePath: { type: 'string' },
          properties: { type: 'object' },
        },
        required: ['resourceType', 'resourcePath'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'create_resource', {
        resource_type: requireString(args.resourceType, 'resourceType'),
        resource_path: requireString(args.resourcePath, 'resourcePath'),
        properties: asStringRecord(args.properties),
      })),
    },
    {
      name: 'editor_get_editor_state',
      description: 'Read the current editor state from the running Godot plugin.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_editor_state')),
    },
    {
      name: 'editor_get_selected_node',
      description: 'Read the currently selected node from the running Godot editor.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(await callEditor(connection, 'get_selected_node')),
    },
    {
      name: 'editor_execute_script',
      description: 'Execute arbitrary GDScript in the editor context of the running Godot plugin.',
      inputSchema: {
        type: 'object',
        properties: {
          code: { type: 'string' },
        },
        required: ['code'],
      },
      handler: async (args) => textResult(await callEditor(connection, 'execute_editor_script', {
        code: requireString(args.code, 'code'),
      })),
    },
  ];
}