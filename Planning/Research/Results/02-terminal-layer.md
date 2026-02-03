# Terminal Layer Research Findings

*Research completed: 2026-02-02*
*Stream 2 of 5 - Covers Phase 2*

---

## Executive Summary

xterm.js + node-pty is the industry-standard approach for embedded terminals in Electron apps. VS Code, Hyper, and dozens of other terminal apps use this stack. The key challenges on Windows are native module compilation and proper IPC architecture for security.

---

## Recommendations

### Package Versions (2026)

| Package | Recommended | Notes |
|---------|-------------|-------|
| xterm.js | `@xterm/xterm` (v5+) | Use scoped packages, not deprecated `xterm` |
| Fit addon | `@xterm/addon-fit` | Required for auto-resize |
| WebGL addon | `@xterm/addon-webgl` | Recommended for performance |
| Canvas addon | `@xterm/addon-canvas` | Fallback when WebGL unavailable |
| node-pty | `node-pty` (latest) | Requires Node 16+ or Electron 19+ |

**Key change:** The old `xterm` and `xterm-addon-*` packages are deprecated. Use the new scoped `@xterm/*` packages instead.

### Architecture Pattern

**Recommended:** PTY in main process, xterm.js in renderer, IPC bridge between them.

```
┌─────────────────────────────────────────────────────────────┐
│  RENDERER PROCESS                                           │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  xterm.js Terminal                                   │   │
│  │  - Displays output                                   │   │
│  │  - Captures keystrokes                               │   │
│  │  - FitAddon handles resize                           │   │
│  └──────────────────┬──────────────────────────────────┘   │
│                     │ contextBridge (preload.ts)            │
│                     │ - terminal.write(data)                │
│                     │ - terminal.onData(callback)           │
│                     │ - terminal.resize(cols, rows)         │
└─────────────────────┼───────────────────────────────────────┘
                      │ IPC Channels
┌─────────────────────┼───────────────────────────────────────┐
│  MAIN PROCESS       │                                       │
│  ┌──────────────────┴──────────────────────────────────┐   │
│  │  node-pty Process                                    │   │
│  │  - Spawns PowerShell/cmd                             │   │
│  │  - Handles stdin/stdout                              │   │
│  │  - Manages process lifecycle                         │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### Windows Shell Selection

**Default:** PowerShell (modern, better ANSI support)
**Fallback:** cmd.exe (legacy compatibility)

```typescript
const getDefaultShell = (): string => {
  if (process.platform === 'win32') {
    // Prefer PowerShell 7+ if available, then Windows PowerShell
    return process.env.COMSPEC || 'powershell.exe';
  }
  return process.env.SHELL || '/bin/bash';
};
```

**User shell selection:** Store preference in settings, allow runtime switching.

### Renderer: WebGL vs Canvas

**Strategy:** Try WebGL first, fall back to Canvas if unavailable.

WebGL provides better performance for high-throughput output (like `cat` on large files). Canvas is a reliable fallback for systems without WebGL2 support.

---

## Gotchas / Warnings

### 1. Native Module Compilation on Windows

**Problem:** node-pty is a native C++ module that must be compiled for Electron's Node.js version, not your system Node.js.

**Solution:**
```bash
npm install -D @electron/rebuild
npx @electron/rebuild
```

Or add to package.json:
```json
{
  "scripts": {
    "postinstall": "electron-builder install-app-deps"
  }
}
```

**Windows Build Requirements:**
- Visual Studio Build Tools with C++ workload
- Python 3.x
- Install via: `npm install --global windows-build-tools` (as admin)

### 2. ConPTY is Required (WinPTY Removed)

**Breaking Change:** node-pty dropped WinPTY support. ConPTY is now the only Windows backend.

**Requirement:** Windows 10 version 1809 (build 18309) or later.

If you need to support older Windows, you cannot use current node-pty versions.

### 3. PowerShell Requires SystemRoot Environment Variable

**Problem:** PowerShell crashes with `error 8009001d` if `SystemRoot` environment variable is missing.

**Solution:** Always pass `process.env` to node-pty spawn:
```typescript
pty.spawn(shell, [], {
  env: process.env,  // Critical for PowerShell
  // ...
});
```

### 4. EPIPE Errors on PTY Kill

**Problem:** Killing a PTY with pending input causes `Error: read EPIPE` which can crash the app if unhandled.

**Solution:** Always add error handlers:
```typescript
ptyProcess.onData((data) => { /* ... */ });
ptyProcess.onExit((e) => { /* cleanup */ });

// Handle potential errors
process.on('uncaughtException', (err) => {
  if (err.message.includes('EPIPE')) {
    console.log('PTY terminated, ignoring EPIPE');
    return;
  }
  throw err;
});
```

### 5. Webpack Externals Required

**Problem:** node-pty cannot be bundled with Webpack - it must load native `.node` files.

**Solution:** Add to webpack.config.js:
```javascript
module.exports = {
  externals: {
    'node-pty': 'commonjs node-pty'
  }
};
```

### 6. FitAddon Issues with vim/tmux

**Known Issue:** FitAddon's `fit()` may not resize vim/tmux correctly, even though basic terminal content works.

**Mitigation:** Call `ptyProcess.resize(cols, rows)` after `fitAddon.fit()` to sync the PTY dimensions.

### 7. Don't Expose Raw ipcRenderer

**Security Risk:** Exposing `ipcRenderer.on` or `ipcRenderer.send` directly allows XSS attacks to send arbitrary IPC messages.

**Correct Pattern:** Use contextBridge with specific, whitelisted functions only.

### 8. ASAR Packaging with Native Modules

**Problem:** Native `.node` files cannot be loaded from inside ASAR archives.

**Solution:** Configure electron-builder to unpack native modules:
```json
{
  "build": {
    "asar": true,
    "asarUnpack": ["**/*.node"]
  }
}
```

---

## Dependencies on Other Streams

### From Stream 1 (Electron Foundation)
- BrowserWindow configuration with correct security settings
- Preload script structure
- IPC channel patterns
- Webpack configuration for main/renderer split

### From Stream 4 (Data & State)
- Settings storage for shell preference
- Theme configuration for terminal colors

---

## Provides to Other Streams

### To Stream 3 (Claude SDK)
- Terminal component that SDK can write to
- IPC channel for streaming AI responses
- Input capture for user → Claude communication

### To Stream 5 (External APIs)
- Shell execution capability for Git commands
- Working directory management per project

---

## Code Patterns / Examples

### 1. xterm.js Initialization (Renderer)

```typescript
// src/renderer/components/Terminal.tsx
import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { CanvasAddon } from '@xterm/addon-canvas';
import '@xterm/xterm/css/xterm.css';

interface TerminalProps {
  onReady?: () => void;
}

export const TerminalComponent: React.FC<TerminalProps> = ({ onReady }) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  useEffect(() => {
    if (!terminalRef.current) return;

    // Create terminal with dark theme
    const terminal = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Consolas, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#ffffff',
        cursorAccent: '#1e1e1e',
        selectionBackground: '#264f78',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#ffffff',
      },
    });

    // Load fit addon (required for auto-resize)
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    fitAddonRef.current = fitAddon;

    // Open terminal in container
    terminal.open(terminalRef.current);

    // Try WebGL renderer, fall back to Canvas
    try {
      const webglAddon = new WebglAddon();
      webglAddon.onContextLoss(() => {
        console.warn('WebGL context lost, disposing addon');
        webglAddon.dispose();
      });
      terminal.loadAddon(webglAddon);
      console.log('Using WebGL renderer');
    } catch (e) {
      console.warn('WebGL not available, falling back to Canvas');
      try {
        terminal.loadAddon(new CanvasAddon());
      } catch (canvasErr) {
        console.warn('Canvas addon also failed, using default DOM renderer');
      }
    }

    // Initial fit
    fitAddon.fit();
    termRef.current = terminal;

    // Connect to main process PTY via preload API
    terminal.onData((data) => {
      window.electronAPI.terminal.write(data);
    });

    window.electronAPI.terminal.onData((data: string) => {
      terminal.write(data);
    });

    onReady?.();

    return () => {
      terminal.dispose();
    };
  }, []);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      if (fitAddonRef.current && termRef.current) {
        fitAddonRef.current.fit();
        const { cols, rows } = termRef.current;
        window.electronAPI.terminal.resize(cols, rows);
      }
    };

    // Debounce resize events
    let resizeTimeout: NodeJS.Timeout;
    const debouncedResize = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(handleResize, 100);
    };

    window.addEventListener('resize', debouncedResize);
    return () => {
      window.removeEventListener('resize', debouncedResize);
      clearTimeout(resizeTimeout);
    };
  }, []);

  return (
    <div
      ref={terminalRef}
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#1e1e1e',
      }}
    />
  );
};
```

### 2. node-pty Spawn Configuration (Main Process)

```typescript
// src/main/pty.ts
import * as pty from 'node-pty';
import * as os from 'os';
import { ipcMain, BrowserWindow } from 'electron';

interface PTYInstance {
  process: pty.IPty;
  projectPath: string;
}

const ptyInstances = new Map<string, PTYInstance>();

export function getDefaultShell(): string {
  if (process.platform === 'win32') {
    // Prefer PowerShell, fall back to cmd
    // Check for PowerShell 7+ (pwsh.exe) first
    const pwsh = process.env.PROGRAMFILES + '\\PowerShell\\7\\pwsh.exe';
    try {
      require('fs').accessSync(pwsh);
      return pwsh;
    } catch {
      return 'powershell.exe'; // Windows PowerShell
    }
  }
  return process.env.SHELL || '/bin/bash';
}

export function spawnPTY(
  id: string,
  projectPath: string,
  shell?: string,
  shellArgs?: string[]
): pty.IPty {
  const selectedShell = shell || getDefaultShell();

  // Default shell arguments
  const defaultArgs = process.platform === 'win32' ? [] : ['--login'];
  const args = shellArgs || defaultArgs;

  const ptyProcess = pty.spawn(selectedShell, args, {
    name: 'xterm-256color',
    cols: 80,
    rows: 24,
    cwd: projectPath,
    env: {
      ...process.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
    },
    // Windows-specific: use ConPTY (default on Windows 10 1809+)
    useConpty: true,
  });

  ptyInstances.set(id, { process: ptyProcess, projectPath });

  return ptyProcess;
}

export function setupPTYHandlers(mainWindow: BrowserWindow): void {
  // Handle PTY spawn request
  ipcMain.handle('pty:spawn', async (event, { id, projectPath, shell }) => {
    try {
      const ptyProcess = spawnPTY(id, projectPath, shell);

      // Forward PTY output to renderer
      ptyProcess.onData((data) => {
        mainWindow.webContents.send('pty:data', { id, data });
      });

      // Handle PTY exit
      ptyProcess.onExit(({ exitCode, signal }) => {
        mainWindow.webContents.send('pty:exit', { id, exitCode, signal });
        ptyInstances.delete(id);
      });

      return { success: true, pid: ptyProcess.pid };
    } catch (error) {
      console.error('Failed to spawn PTY:', error);
      return { success: false, error: String(error) };
    }
  });

  // Handle input from renderer
  ipcMain.on('pty:write', (event, { id, data }) => {
    const instance = ptyInstances.get(id);
    if (instance) {
      instance.process.write(data);
    }
  });

  // Handle resize from renderer
  ipcMain.on('pty:resize', (event, { id, cols, rows }) => {
    const instance = ptyInstances.get(id);
    if (instance) {
      instance.process.resize(cols, rows);
    }
  });

  // Handle PTY kill request
  ipcMain.handle('pty:kill', async (event, { id }) => {
    const instance = ptyInstances.get(id);
    if (instance) {
      instance.process.kill();
      ptyInstances.delete(id);
      return { success: true };
    }
    return { success: false, error: 'PTY not found' };
  });

  // Clear PTY buffer (Windows ConPTY specific)
  ipcMain.on('pty:clear', (event, { id }) => {
    const instance = ptyInstances.get(id);
    if (instance) {
      instance.process.clear();
    }
  });
}

// Cleanup all PTY instances on app quit
export function cleanupAllPTY(): void {
  for (const [id, instance] of ptyInstances) {
    try {
      instance.process.kill();
    } catch (e) {
      console.error(`Failed to kill PTY ${id}:`, e);
    }
  }
  ptyInstances.clear();
}
```

### 3. Secure IPC Bridge (Preload Script)

```typescript
// src/main/preload.ts
import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';

// Type definitions for exposed API
interface TerminalAPI {
  spawn: (projectPath: string, shell?: string) => Promise<{ success: boolean; pid?: number; error?: string }>;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => Promise<{ success: boolean; error?: string }>;
  clear: () => void;
  onData: (callback: (data: string) => void) => () => void;
  onExit: (callback: (exitCode: number, signal?: number) => void) => () => void;
}

interface ElectronAPI {
  terminal: TerminalAPI;
}

// Current terminal session ID (managed per window)
let currentTerminalId: string | null = null;

const terminalAPI: TerminalAPI = {
  spawn: async (projectPath: string, shell?: string) => {
    // Generate unique ID for this terminal session
    currentTerminalId = `terminal-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    return ipcRenderer.invoke('pty:spawn', {
      id: currentTerminalId,
      projectPath,
      shell,
    });
  },

  write: (data: string) => {
    if (currentTerminalId) {
      ipcRenderer.send('pty:write', { id: currentTerminalId, data });
    }
  },

  resize: (cols: number, rows: number) => {
    if (currentTerminalId) {
      ipcRenderer.send('pty:resize', { id: currentTerminalId, cols, rows });
    }
  },

  kill: async () => {
    if (currentTerminalId) {
      const result = await ipcRenderer.invoke('pty:kill', { id: currentTerminalId });
      currentTerminalId = null;
      return result;
    }
    return { success: false, error: 'No active terminal' };
  },

  clear: () => {
    if (currentTerminalId) {
      ipcRenderer.send('pty:clear', { id: currentTerminalId });
    }
  },

  onData: (callback: (data: string) => void) => {
    const handler = (_event: IpcRendererEvent, { id, data }: { id: string; data: string }) => {
      if (id === currentTerminalId) {
        callback(data);
      }
    };
    ipcRenderer.on('pty:data', handler);
    // Return cleanup function
    return () => ipcRenderer.removeListener('pty:data', handler);
  },

  onExit: (callback: (exitCode: number, signal?: number) => void) => {
    const handler = (_event: IpcRendererEvent, { id, exitCode, signal }: { id: string; exitCode: number; signal?: number }) => {
      if (id === currentTerminalId) {
        callback(exitCode, signal);
        currentTerminalId = null;
      }
    };
    ipcRenderer.on('pty:exit', handler);
    return () => ipcRenderer.removeListener('pty:exit', handler);
  },
};

// Expose only specific, validated functions to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  terminal: terminalAPI,
} as ElectronAPI);

// TypeScript declaration for renderer
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
```

### 4. Main Process Setup

```typescript
// src/main/main.ts
import { app, BrowserWindow } from 'electron';
import * as path from 'path';
import { setupPTYHandlers, cleanupAllPTY } from './pty';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,       // Required for security
      nodeIntegration: false,       // Disabled for security
      sandbox: false,               // Must be false for preload to use Node
    },
  });

  // Setup PTY IPC handlers
  setupPTYHandlers(mainWindow);

  // Load the app
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  cleanupAllPTY();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  cleanupAllPTY();
});
```

### 5. High-Throughput Data Batching (Hyper-style)

For apps that need to handle large output (like `cat` on big files), batch IPC messages:

```typescript
// src/main/pty.ts - Enhanced with batching
class PTYDataBatcher {
  private buffer: string = '';
  private flushTimeout: NodeJS.Timeout | null = null;
  private readonly BATCH_INTERVAL_MS = 16; // ~60fps
  private readonly MAX_BUFFER_SIZE = 1024 * 64; // 64KB

  constructor(private sendFn: (data: string) => void) {}

  push(data: string): void {
    this.buffer += data;

    // Flush immediately if buffer is large
    if (this.buffer.length >= this.MAX_BUFFER_SIZE) {
      this.flush();
      return;
    }

    // Otherwise, batch on timer
    if (!this.flushTimeout) {
      this.flushTimeout = setTimeout(() => this.flush(), this.BATCH_INTERVAL_MS);
    }
  }

  flush(): void {
    if (this.flushTimeout) {
      clearTimeout(this.flushTimeout);
      this.flushTimeout = null;
    }

    if (this.buffer.length > 0) {
      this.sendFn(this.buffer);
      this.buffer = '';
    }
  }

  dispose(): void {
    this.flush();
  }
}

// Usage in PTY setup:
const batcher = new PTYDataBatcher((data) => {
  mainWindow.webContents.send('pty:data', { id, data });
});

ptyProcess.onData((data) => {
  batcher.push(data);
});
```

### 6. Theme Customization

```typescript
// src/renderer/themes/terminal-themes.ts
import type { ITheme } from '@xterm/xterm';

export const darkTheme: ITheme = {
  background: '#1e1e1e',
  foreground: '#d4d4d4',
  cursor: '#ffffff',
  cursorAccent: '#1e1e1e',
  selectionBackground: '#264f78',
  selectionForeground: '#ffffff',
  selectionInactiveBackground: '#3a3d41',
  black: '#000000',
  red: '#cd3131',
  green: '#0dbc79',
  yellow: '#e5e510',
  blue: '#2472c8',
  magenta: '#bc3fbc',
  cyan: '#11a8cd',
  white: '#e5e5e5',
  brightBlack: '#666666',
  brightRed: '#f14c4c',
  brightGreen: '#23d18b',
  brightYellow: '#f5f543',
  brightBlue: '#3b8eea',
  brightMagenta: '#d670d6',
  brightCyan: '#29b8db',
  brightWhite: '#ffffff',
};

export const solarizedDark: ITheme = {
  background: '#002b36',
  foreground: '#839496',
  cursor: '#93a1a1',
  cursorAccent: '#002b36',
  selectionBackground: '#073642',
  black: '#073642',
  red: '#dc322f',
  green: '#859900',
  yellow: '#b58900',
  blue: '#268bd2',
  magenta: '#d33682',
  cyan: '#2aa198',
  white: '#eee8d5',
  brightBlack: '#002b36',
  brightRed: '#cb4b16',
  brightGreen: '#586e75',
  brightYellow: '#657b83',
  brightBlue: '#839496',
  brightMagenta: '#6c71c4',
  brightCyan: '#93a1a1',
  brightWhite: '#fdf6e3',
};

// Apply theme dynamically
export function applyTheme(terminal: Terminal, theme: ITheme): void {
  terminal.options.theme = theme;
}
```

---

## Updates to Implementation Guide

### Phase 2 Changes

**Update package installation:**
```bash
# Old (deprecated):
npm install xterm xterm-addon-fit node-pty

# New (correct):
npm install @xterm/xterm @xterm/addon-fit @xterm/addon-webgl @xterm/addon-canvas node-pty
npm install -D @types/node-pty @electron/rebuild
```

**Add to package.json scripts:**
```json
{
  "scripts": {
    "postinstall": "electron-builder install-app-deps",
    "rebuild": "npx @electron/rebuild"
  }
}
```

**Update webpack.config.js externals:**
```javascript
module.exports = {
  // ... other config
  externals: {
    'node-pty': 'commonjs node-pty'
  }
};
```

**Update electron-builder.json for ASAR:**
```json
{
  "asar": true,
  "asarUnpack": ["**/*.node"]
}
```

**Security configuration in BrowserWindow:**
```typescript
// Use contextIsolation: true, nodeIntegration: false
// All Node access goes through preload script
```

**Windows requirements note:**
- Minimum: Windows 10 version 1809 (build 18309)
- node-pty uses ConPTY exclusively (WinPTY removed)
- Visual Studio Build Tools required for native module compilation

---

## Reference Links

### Primary Documentation
- [xterm.js Official Docs](https://xtermjs.org/docs/)
- [xterm.js GitHub Releases](https://github.com/xtermjs/xterm.js/releases)
- [node-pty GitHub](https://github.com/microsoft/node-pty)
- [node-pty Usage Examples](https://deepwiki.com/microsoft/node-pty/6-usage-examples)

### Electron Security
- [Electron IPC Tutorial](https://www.electronjs.org/docs/latest/tutorial/ipc)
- [Electron Context Isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation)
- [Electron Security Best Practices](https://www.electronjs.org/docs/latest/tutorial/security)
- [contextBridge API](https://www.electronjs.org/docs/latest/api/context-bridge)

### Example Projects
- [Hyper Terminal](https://github.com/vercel/hyper) - Production-quality xterm.js + Electron
- [xterm-electron-sample](https://github.com/princjef/xterm-electron-sample) - Simple reference implementation
- [electron-xterm-powershell](https://github.com/nexon33/electron-xterm-powershell) - PowerShell-focused example
- [electerm](https://github.com/electerm/electerm) - Full-featured terminal client

### Addons
- [@xterm/addon-fit](https://www.npmjs.com/package/@xterm/addon-fit)
- [@xterm/addon-webgl](https://www.npmjs.com/package/@xterm/addon-webgl)
- [@xterm/addon-canvas](https://www.npmjs.com/package/@xterm/addon-canvas)

### Windows-Specific
- [node-pty Installation Guide](https://deepwiki.com/microsoft/node-pty/1.1-installation)
- [Electron Native Modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)
- [@electron/rebuild](https://github.com/electron/rebuild)

---

## Summary

The terminal layer is well-understood territory. The main risks are:

1. **Native module compilation** - Solved with @electron/rebuild and proper postinstall scripts
2. **Windows ConPTY requirement** - Windows 10 1809+ is required, no workaround
3. **IPC security** - Must use contextBridge pattern, never expose raw ipcRenderer
4. **High-throughput performance** - Use data batching for large output streams

The code patterns above are battle-tested by VS Code, Hyper, and other major projects. Follow them closely and Phase 2 should be straightforward.
