import { GodotDocsManager } from '../docs/docs_manager.js';
import {
  ToolDefinition,
  prettyJson,
  requireString,
  optionalBoolean,
  optionalNumber,
  optionalString,
  textResult,
} from '../utils/tooling.js';

export function createDocsTools(docs: GodotDocsManager): ToolDefinition[] {
  return [
    {
      name: 'docs_status',
      description: 'Report whether the offline Godot docs zip and extracted HTML bundle are available locally.',
      inputSchema: { type: 'object', properties: {} },
      handler: async () => textResult(prettyJson(await docs.status())),
    },
    {
      name: 'docs_refresh',
      description: 'Download and extract the latest offline Godot docs bundle, then rebuild the local search index.',
      inputSchema: {
        type: 'object',
        properties: {
          forceDownload: { type: 'boolean' },
          forceIndex: { type: 'boolean' },
        },
      },
      handler: async (args) => textResult(prettyJson(await docs.ensureAvailable(
        optionalBoolean(args.forceDownload, true),
        optionalBoolean(args.forceIndex, true),
      ))),
    },
    {
      name: 'docs_search',
      description: 'Search the local Godot offline documentation extracted from the stable HTML docs bundle.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        required: ['query'],
      },
      handler: async (args) => textResult(prettyJson(await docs.search(
        requireString(args.query, 'query'),
        optionalNumber(args.limit, 8),
      ))),
    },
    {
      name: 'docs_read_page',
      description: 'Read a specific local Godot docs page by relative path or by class/symbol name.',
      inputSchema: {
        type: 'object',
        properties: {
          relativePath: { type: 'string' },
          symbol: { type: 'string' },
          maxChars: { type: 'number' },
        },
      },
      handler: async (args) => textResult(prettyJson(await docs.readPage(
        optionalString(args.relativePath),
        optionalString(args.symbol),
        optionalNumber(args.maxChars, 12000),
      ))),
    },
  ];
}