#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { GodotCliBackend } from './backends/cli_backend.js';
import { GodotEditorConnection } from './backends/editor_connection.js';
import { GodotDocsManager } from './docs/docs_manager.js';
import { createCliTools } from './tools/cli_tools.js';
import { createEditorTools } from './tools/editor_tools.js';
import { createDocsTools } from './tools/docs_tools.js';
import { ToolDefinition, errorResult } from './utils/tooling.js';

async function main(): Promise<void> {
  const cli = new GodotCliBackend();
  const editor = new GodotEditorConnection();
  const docs = new GodotDocsManager();

  try {
    const status = await docs.ensureAvailable(false, false);
    console.error(`[GodotPal] Docs ready: ${status.extractedDirectory} (${status.indexedPages} pages indexed)`);
  } catch (error) {
    console.error(`[GodotPal] Docs bootstrap skipped: ${(error as Error).message}`);
  }

  const toolDefinitions: ToolDefinition[] = [
    ...createCliTools(cli),
    ...createEditorTools(editor),
    ...createDocsTools(docs),
  ];
  const toolMap = new Map(toolDefinitions.map((tool) => [tool.name, tool]));

  const server = new Server(
    {
      name: 'godotpal',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toolDefinitions.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<any> => {
    const toolName = request.params.name;
    const tool = toolMap.get(toolName);
    if (!tool) {
      return errorResult(`Unknown tool: ${toolName}`) as any;
    }

    try {
      return (await tool.handler((request.params.arguments ?? {}) as Record<string, unknown>)) as any;
    } catch (error) {
      return errorResult((error as Error).message || `Tool failed: ${toolName}`) as any;
    }
  });

  server.onerror = (error) => {
    console.error('[GodotPal MCP Error]', error);
  };

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[GodotPal] MCP server running on stdio');

  const shutdown = async () => {
    editor.disconnect();
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('[GodotPal] Failed to start:', error);
  process.exit(1);
});