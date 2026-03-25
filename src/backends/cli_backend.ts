import { spawn, execFile, ChildProcessWithoutNullStreams } from 'node:child_process';
import { promisify } from 'node:util';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..', '..');
const OPERATIONS_SCRIPT_PATH = join(REPO_ROOT, 'scripts', 'godot_operations.gd');

interface RunningProject {
  process: ChildProcessWithoutNullStreams;
  stdout: string[];
  stderr: string[];
  projectPath: string;
  startedAt: string;
}

export interface DocsafeProjectInfo {
  projectPath: string;
  projectName: string;
  scenes: string[];
  scripts: string[];
  assets: string[];
  other: string[];
}

export class GodotCliBackend {
  private godotPath: string | null = null;
  private runningProject: RunningProject | null = null;

  async detectGodotPath(): Promise<string> {
    if (this.godotPath && await this.isExecutable(this.godotPath)) {
      return this.godotPath;
    }

    const candidates = [
      process.env.GODOT_PATH,
      'godot',
      process.platform === 'win32' ? 'C:\\Program Files\\Godot\\Godot.exe' : undefined,
      process.platform === 'win32' ? 'C:\\Program Files\\Godot_v4.6\\Godot.exe' : undefined,
      process.platform === 'win32' ? `${process.env.USERPROFILE}\\scoop\\apps\\godot\\current\\Godot.exe` : undefined,
      process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : undefined,
      process.platform === 'linux' ? '/usr/bin/godot' : undefined,
      process.platform === 'linux' ? '/usr/local/bin/godot' : undefined,
    ].filter((value): value is string => typeof value === 'string' && value.length > 0);

    for (const candidate of candidates) {
      const normalized = normalize(candidate);
      if (await this.isExecutable(normalized)) {
        this.godotPath = normalized;
        return normalized;
      }
    }

    throw new Error('Unable to find a working Godot executable. Set GODOT_PATH to your Godot 4.6+ binary.');
  }

  async getVersion(): Promise<string> {
    const godotPath = await this.detectGodotPath();
    const { stdout } = await execFileAsync(godotPath, ['--version']);
    return stdout.trim();
  }

  async launchEditor(projectPath?: string): Promise<{ godotPath: string; projectPath?: string }> {
    const godotPath = await this.detectGodotPath();
    const args = projectPath ? ['-e', '--path', resolve(projectPath)] : ['-e'];
    const child = spawn(godotPath, args, {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();

    return {
      godotPath,
      projectPath: projectPath ? resolve(projectPath) : undefined,
    };
  }

  async runProject(projectPath: string, scene?: string): Promise<{ godotPath: string; projectPath: string; scene?: string }> {
    if (this.runningProject) {
      throw new Error('A Godot project is already running through GodotPal. Stop it before launching another one.');
    }

    const godotPath = await this.detectGodotPath();
    const absoluteProjectPath = resolve(projectPath);
    this.assertGodotProject(absoluteProjectPath);

    const args = ['--path', absoluteProjectPath];
    if (scene) {
      args.push(scene);
    }

    const child = spawn(godotPath, args, {
      stdio: 'pipe',
    });

    const stdout: string[] = [];
    const stderr: string[] = [];
    child.stdout.on('data', (chunk) => this.pushLines(stdout, chunk.toString()));
    child.stderr.on('data', (chunk) => this.pushLines(stderr, chunk.toString()));
    child.on('exit', () => {
      this.runningProject = null;
    });

    this.runningProject = {
      process: child,
      stdout,
      stderr,
      projectPath: absoluteProjectPath,
      startedAt: new Date().toISOString(),
    };

    return {
      godotPath,
      projectPath: absoluteProjectPath,
      scene,
    };
  }

  getDebugOutput(): Record<string, unknown> {
    if (!this.runningProject) {
      return {
        running: false,
        message: 'No Godot project is currently running through GodotPal.',
      };
    }

    return {
      running: true,
      projectPath: this.runningProject.projectPath,
      startedAt: this.runningProject.startedAt,
      stdout: this.runningProject.stdout.slice(-200),
      stderr: this.runningProject.stderr.slice(-200),
    };
  }

  async stopProject(): Promise<Record<string, unknown>> {
    if (!this.runningProject) {
      return {
        stopped: false,
        message: 'No Godot project is currently running through GodotPal.',
      };
    }

    const active = this.runningProject;
    if (process.platform === 'win32') {
      await execFileAsync('taskkill', ['/pid', String(active.process.pid), '/t', '/f']);
    } else {
      active.process.kill('SIGTERM');
    }

    this.runningProject = null;
    return {
      stopped: true,
      projectPath: active.projectPath,
    };
  }

  listProjects(directory: string, recursive = true): Array<{ name: string; path: string }> {
    const absoluteDirectory = resolve(directory);
    const results: Array<{ name: string; path: string }> = [];
    this.scanForProjects(absoluteDirectory, recursive, results);
    return results.sort((left, right) => left.path.localeCompare(right.path));
  }

  inspectProject(projectPath: string): DocsafeProjectInfo {
    const absoluteProjectPath = resolve(projectPath);
    this.assertGodotProject(absoluteProjectPath);

    const projectFile = join(absoluteProjectPath, 'project.godot');
    const projectText = readFileSync(projectFile, 'utf8');
    const projectNameMatch = projectText.match(/config\/name="([^"]+)"/);

    const info: DocsafeProjectInfo = {
      projectPath: absoluteProjectPath,
      projectName: projectNameMatch?.[1] || statSync(absoluteProjectPath).isDirectory() ? absoluteProjectPath.split(/[/\\]/).pop() || 'Godot Project' : 'Godot Project',
      scenes: [],
      scripts: [],
      assets: [],
      other: [],
    };

    for (const entry of readdirSync(absoluteProjectPath, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) {
        continue;
      }

      if (!entry.isDirectory()) {
        info.other.push(entry.name);
        continue;
      }

      const lower = entry.name.toLowerCase();
      if (lower.includes('scene')) {
        info.scenes.push(entry.name);
      } else if (lower.includes('script')) {
        info.scripts.push(entry.name);
      } else if (['assets', 'textures', 'sprites', 'audio', 'sounds', 'music', 'models'].includes(lower)) {
        info.assets.push(entry.name);
      } else {
        info.other.push(entry.name);
      }
    }

    return info;
  }

  async createSceneHeadless(projectPath: string, scenePath: string, rootNodeType = 'Node'): Promise<Record<string, unknown>> {
    return await this.executeOperation('create_scene', { scenePath, rootNodeType }, projectPath);
  }

  async addNodeHeadless(
    projectPath: string,
    scenePath: string,
    nodeType: string,
    nodeName: string,
    parentNodePath?: string,
    properties?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    return await this.executeOperation('add_node', {
      scenePath,
      nodeType,
      nodeName,
      parentNodePath,
      properties,
    }, projectPath);
  }

  async loadSprite(projectPath: string, scenePath: string, nodePath: string, texturePath: string): Promise<Record<string, unknown>> {
    return await this.executeOperation('load_sprite', { scenePath, nodePath, texturePath }, projectPath);
  }

  async exportMeshLibrary(
    projectPath: string,
    scenePath: string,
    outputPath: string,
    meshItemNames?: string[],
  ): Promise<Record<string, unknown>> {
    return await this.executeOperation('export_mesh_library', { scenePath, outputPath, meshItemNames }, projectPath);
  }

  async saveSceneHeadless(projectPath: string, scenePath: string, newPath?: string): Promise<Record<string, unknown>> {
    return await this.executeOperation('save_scene', { scenePath, newPath }, projectPath);
  }

  async getUid(projectPath: string, filePath: string): Promise<Record<string, unknown>> {
    return await this.executeOperation('get_uid', { filePath }, projectPath);
  }

  async updateProjectUids(projectPath: string): Promise<Record<string, unknown>> {
    return await this.executeOperation('resave_resources', {}, projectPath);
  }

  private async executeOperation(
    operation: string,
    params: Record<string, unknown>,
    projectPath: string,
  ): Promise<Record<string, unknown>> {
    const godotPath = await this.detectGodotPath();
    const absoluteProjectPath = resolve(projectPath);
    this.assertGodotProject(absoluteProjectPath);

    mkdirSync(dirname(OPERATIONS_SCRIPT_PATH), { recursive: true });
    const args = [
      '--headless',
      '--path',
      absoluteProjectPath,
      '--script',
      OPERATIONS_SCRIPT_PATH,
      operation,
      JSON.stringify(this.toSnakeCase(params)),
    ];

    try {
      const { stdout, stderr } = await execFileAsync(godotPath, args);
      return {
        operation,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      };
    } catch (error) {
      const execError = error as Error & { stdout?: string; stderr?: string };
      throw new Error([
        execError.message,
        execError.stdout?.trim(),
        execError.stderr?.trim(),
      ].filter(Boolean).join('\n'));
    }
  }

  private async isExecutable(candidate: string): Promise<boolean> {
    try {
      if (candidate !== 'godot' && !existsSync(candidate)) {
        return false;
      }
      await execFileAsync(candidate, ['--version']);
      return true;
    } catch {
      return false;
    }
  }

  private assertGodotProject(projectPath: string): void {
    const projectFile = join(projectPath, 'project.godot');
    if (!existsSync(projectFile)) {
      throw new Error(`${projectPath} is not a Godot project. Expected ${projectFile}.`);
    }
  }

  private pushLines(target: string[], chunk: string): void {
    for (const line of chunk.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }
      target.push(trimmed);
      if (target.length > 500) {
        target.shift();
      }
    }
  }

  private scanForProjects(
    directory: string,
    recursive: boolean,
    results: Array<{ name: string; path: string }>,
  ): void {
    if (!existsSync(directory)) {
      throw new Error(`${directory} does not exist.`);
    }

    const projectFile = join(directory, 'project.godot');
    if (existsSync(projectFile)) {
      results.push({
        name: directory.split(/[/\\]/).pop() || directory,
        path: directory,
      });
      if (!recursive) {
        return;
      }
    }

    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) {
        continue;
      }
      this.scanForProjects(join(directory, entry.name), recursive, results);
    }
  }

  private toSnakeCase(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((entry) => this.toSnakeCase(entry));
    }

    if (!value || typeof value !== 'object') {
      return value;
    }

    const record = value as Record<string, unknown>;
    const transformed: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(record)) {
      if (entry === undefined) {
        continue;
      }
      const snakeKey = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
      transformed[snakeKey] = this.toSnakeCase(entry);
    }
    return transformed;
  }
}