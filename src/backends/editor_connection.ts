interface PendingCommand {
  resolve: (value: any) => void;
  reject: (reason?: unknown) => void;
  timeout: NodeJS.Timeout;
}

interface GodotResponse {
  status?: 'success' | 'error';
  result?: unknown;
  message?: string;
  commandId?: string;
  type?: string;
}

interface GodotCommand {
  type: string;
  params: Record<string, unknown>;
  commandId: string;
}

export interface EditorConnectionStatus {
  url: string;
  connected: boolean;
  pendingCommands: number;
}

export class GodotEditorConnection {
  private ws: any = null;
  private connected = false;
  private readonly pending = new Map<string, PendingCommand>();
  private nextId = 1;

  constructor(
    private readonly url: string = process.env.GODOTPAL_EDITOR_URL || 'ws://127.0.0.1:9080',
    private readonly timeoutMs: number = Number(process.env.GODOTPAL_EDITOR_TIMEOUT_MS || '20000'),
  ) {}

  status(): EditorConnectionStatus {
    return {
      url: this.url,
      connected: this.connected,
      pendingCommands: this.pending.size,
    };
  }

  isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    if (this.connected && this.ws) {
      return;
    }

    const WebSocketCtor = (globalThis as any).WebSocket;
    if (!WebSocketCtor) {
      throw new Error('Global WebSocket is not available in this Node runtime');
    }

    await new Promise<void>((resolve, reject) => {
      const socket = new WebSocketCtor(this.url, 'json');
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) {
          return;
        }

        settled = true;
        try {
          socket.close();
        } catch {
          // ignore close errors on timeout
        }
        reject(new Error(`Timed out connecting to ${this.url}`));
      }, this.timeoutMs);

      socket.onopen = () => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);
        this.ws = socket;
        this.connected = true;
        resolve();
      };

      socket.onerror = () => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);
        reject(new Error(`Failed connecting to ${this.url}`));
      };

      socket.onclose = () => {
        this.connected = false;
        this.ws = null;
        for (const [commandId, pending] of this.pending.entries()) {
          clearTimeout(pending.timeout);
          pending.reject(new Error(`Editor connection closed before response for ${commandId}`));
          this.pending.delete(commandId);
        }
      };

      socket.onmessage = (event: any) => {
        const raw = typeof event.data === 'string' ? event.data : String(event.data ?? '');
        let response: GodotResponse;

        try {
          response = JSON.parse(raw) as GodotResponse;
        } catch {
          return;
        }

        if (!response.commandId) {
          return;
        }

        const pending = this.pending.get(response.commandId);
        if (!pending) {
          return;
        }

        clearTimeout(pending.timeout);
        this.pending.delete(response.commandId);

        if (response.status === 'error') {
          pending.reject(new Error(response.message || 'Unknown Godot editor error'));
          return;
        }

        pending.resolve(response.result);
      };
    });
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  async sendCommand<T = unknown>(type: string, params: Record<string, unknown> = {}): Promise<T> {
    if (!this.connected || !this.ws) {
      await this.connect();
    }

    if (!this.ws || this.ws.readyState !== 1) {
      throw new Error('Editor WebSocket is not open');
    }

    const commandId = `cmd_${this.nextId++}`;
    const payload: GodotCommand = {
      type,
      params,
      commandId,
    };

    return await new Promise<T>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(commandId);
        reject(new Error(`Timed out waiting for Godot editor response to ${type}`));
      }, this.timeoutMs);

      this.pending.set(commandId, { resolve, reject, timeout });
      this.ws.send(JSON.stringify(payload));
    });
  }
}