# Electron Foundation Research Findings

*Research Date: 2026-02-02*
*Target: Electron + React 19 + TypeScript for Windows Desktop App*

---

## Executive Summary

For a 2025/2026 Electron + React 19 + TypeScript application with heavy IPC (terminal, Claude SDK, file system), the recommended stack is:

- **Build Tool**: electron-vite (Vite-based, vastly superior DX)
- **Project Structure**: Monorepo-style with separate `main/`, `preload/`, `renderer/` directories
- **IPC Pattern**: Strict contextBridge with typed channel definitions
- **Packaging**: electron-builder for cross-platform builds from CI
- **TypeScript**: Multiple tsconfig files for each process target

---

## Recommendations

### 1. Project Structure

**Recommendation**: Use the electron-vite convention with clear process separation.

```
app/
├── electron.vite.config.ts     # Single config for all processes
├── package.json
├── tsconfig.json               # Base config
├── tsconfig.node.json          # Main/preload config
├── tsconfig.web.json           # Renderer config
├── src/
│   ├── main/                   # Main process (Node.js context)
│   │   ├── index.ts            # Entry point
│   │   ├── ipc/                # IPC handlers by feature
│   │   │   ├── terminal.ts
│   │   │   ├── claude-sdk.ts
│   │   │   └── file-system.ts
│   │   ├── windows/            # Window management
│   │   └── services/           # Backend services
│   ├── preload/                # Preload scripts (bridge)
│   │   ├── index.ts            # Main preload
│   │   └── api/                # Exposed APIs
│   ├── renderer/               # React app
│   │   ├── src/
│   │   │   ├── App.tsx
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── store/          # Zustand stores
│   │   │   └── services/       # Frontend services
│   │   └── index.html
│   └── shared/                 # Shared types (main ↔ renderer)
│       ├── ipc-channels.ts     # Channel definitions
│       └── types/              # Shared TypeScript types
├── resources/                  # Static assets for packaging
└── out/                        # Build output (gitignored)
```

**Rationale**:
- Clear separation of process contexts prevents accidental Node.js usage in renderer
- Shared types in dedicated folder ensures type safety across IPC boundary
- Matches electron-vite's auto-discovery conventions
- Scales well for complex apps with many IPC channels

**Sources**:
- [Electron.JS Files structure and best practices](https://hassanagmir.com/blogs/electronjs-files-structure-and-best-practices)
- [electron-vite Development Guide](https://electron-vite.org/guide/dev)

---

### 2. Build Tooling: electron-vite over Webpack

**Recommendation**: Use electron-vite (Vite-based) instead of Webpack.

**Why Vite wins for this project**:
| Aspect | Vite | Webpack |
|--------|------|---------|
| Dev server startup | ~300ms | 10-30s |
| HMR speed | <50ms | 1-5s |
| Config complexity | Minimal | Significant |
| TypeScript support | Native (esbuild) | Requires loaders |
| React 19 support | First-class | Requires config |
| Learning curve | Low | High |

**electron-vite specifics**:
```typescript
// electron.vite.config.ts
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    // Main process config - compiles to CommonJS
    build: {
      rollupOptions: {
        external: ['node-pty', '@anthropic-ai/sdk']
      }
    }
  },
  preload: {
    // Preload config - sandboxed environment
  },
  renderer: {
    // Renderer config - full Vite React setup
    plugins: [react()]
  }
})
```

**Caveat**: Electron requires CommonJS in main process. electron-vite handles the ES→CJS transpilation automatically.

**Sources**:
- [Vite vs. Webpack Comparison - Kinsta](https://kinsta.com/blog/vite-vs-webpack/)
- [electron-vite Official Site](https://electron-vite.org/)
- [Vite vs Webpack 2025 - Medium](https://mohitdecodes.medium.com/%EF%B8%8F-vite-vs-webpack-modern-build-tools-compared-2025-c41a63e09cf0)

---

### 3. TypeScript Configuration

**Recommendation**: Use multiple tsconfig files with project references.

**Base tsconfig.json**:
```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "baseUrl": ".",
    "paths": {
      "@shared/*": ["src/shared/*"],
      "@main/*": ["src/main/*"],
      "@renderer/*": ["src/renderer/src/*"]
    }
  },
  "references": [
    { "path": "./tsconfig.node.json" },
    { "path": "./tsconfig.web.json" }
  ]
}
```

**tsconfig.node.json** (main + preload):
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "types": ["node"],
    "lib": ["ESNext"]
  },
  "include": ["src/main/**/*", "src/preload/**/*", "src/shared/**/*"]
}
```

**tsconfig.web.json** (renderer):
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "types": ["vite/client"],
    "lib": ["ESNext", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx"
  },
  "include": ["src/renderer/**/*", "src/shared/**/*"]
}
```

**Key insight**: The shared types folder is included in BOTH configs, enabling type-safe IPC.

**Sources**:
- [Mastering Electron Preload with TypeScript](https://www.xjavascript.com/blog/electron-preload-typescript/)
- [JS Garden: Secure Electron with TypeScript and Vite](https://js-garden.vercel.app/blog/electron-with-typescript-and-vite-as-a-build-system)

---

### 4. IPC Security Pattern

**Recommendation**: Strict contextBridge with typed, minimal API surface.

**Core security requirements** (non-negotiable):
1. `nodeIntegration: false` (default since Electron 5)
2. `contextIsolation: true` (default since Electron 12)
3. `sandbox: true` for preload (default since Electron 20)
4. Never expose raw `ipcRenderer` methods

**Secure preload pattern**:
```typescript
// src/preload/index.ts
import { contextBridge, ipcRenderer } from 'electron'
import type { IpcApi } from '@shared/ipc-channels'

const api: IpcApi = {
  // Terminal operations - one method per action
  terminal: {
    create: (options) => ipcRenderer.invoke('terminal:create', options),
    write: (id, data) => ipcRenderer.invoke('terminal:write', id, data),
    resize: (id, cols, rows) => ipcRenderer.invoke('terminal:resize', id, cols, rows),
    destroy: (id) => ipcRenderer.invoke('terminal:destroy', id),
    // Streaming: renderer subscribes to events
    onData: (callback) => {
      const handler = (_: unknown, id: string, data: string) => callback(id, data)
      ipcRenderer.on('terminal:data', handler)
      return () => ipcRenderer.removeListener('terminal:data', handler)
    }
  },

  // Claude SDK operations
  claude: {
    startSession: () => ipcRenderer.invoke('claude:start'),
    sendMessage: (message) => ipcRenderer.invoke('claude:send', message),
    stopSession: () => ipcRenderer.invoke('claude:stop'),
    onResponse: (callback) => {
      const handler = (_: unknown, chunk: string) => callback(chunk)
      ipcRenderer.on('claude:response', handler)
      return () => ipcRenderer.removeListener('claude:response', handler)
    }
  },

  // File system operations
  fs: {
    readFile: (path) => ipcRenderer.invoke('fs:read', path),
    writeFile: (path, content) => ipcRenderer.invoke('fs:write', path, content),
    selectDirectory: () => ipcRenderer.invoke('fs:select-directory')
  }
}

contextBridge.exposeInMainWorld('api', api)
```

**What NOT to do**:
```typescript
// DANGEROUS - Never do this
contextBridge.exposeInMainWorld('ipcRenderer', ipcRenderer)
contextBridge.exposeInMainWorld('require', require)
contextBridge.exposeInMainWorld('fs', require('fs'))
```

**Sources**:
- [Electron Security Documentation](https://www.electronjs.org/docs/latest/tutorial/security)
- [Context Isolation - Electron](https://www.electronjs.org/docs/latest/tutorial/context-isolation)
- [Electron IPC Tutorial](https://www.electronjs.org/docs/latest/tutorial/ipc)

---

### 5. Typed IPC Channels

**Recommendation**: Define channel types in shared module for compile-time safety.

**Shared type definitions**:
```typescript
// src/shared/ipc-channels.ts

// Terminal types
export interface TerminalOptions {
  cwd?: string
  env?: Record<string, string>
  shell?: string
}

export interface TerminalApi {
  create: (options?: TerminalOptions) => Promise<string> // returns terminal ID
  write: (id: string, data: string) => Promise<void>
  resize: (id: string, cols: number, rows: number) => Promise<void>
  destroy: (id: string) => Promise<void>
  onData: (callback: (id: string, data: string) => void) => () => void
}

// Claude SDK types
export interface ClaudeMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ClaudeApi {
  startSession: () => Promise<string> // session ID
  sendMessage: (message: string) => Promise<void>
  stopSession: () => Promise<void>
  onResponse: (callback: (chunk: string) => void) => () => void
}

// File system types
export interface FileSystemApi {
  readFile: (path: string) => Promise<string>
  writeFile: (path: string, content: string) => Promise<void>
  selectDirectory: () => Promise<string | null>
}

// Complete API exposed to renderer
export interface IpcApi {
  terminal: TerminalApi
  claude: ClaudeApi
  fs: FileSystemApi
}

// Extend Window for TypeScript
declare global {
  interface Window {
    api: IpcApi
  }
}
```

**Main process handler typing**:
```typescript
// src/main/ipc/terminal.ts
import { ipcMain, BrowserWindow } from 'electron'
import type { TerminalOptions } from '@shared/ipc-channels'

export function registerTerminalHandlers(mainWindow: BrowserWindow) {
  ipcMain.handle('terminal:create', async (event, options?: TerminalOptions) => {
    // Validate sender
    if (event.sender !== mainWindow.webContents) {
      throw new Error('Unauthorized IPC sender')
    }
    // Implementation...
    return terminalId
  })

  ipcMain.handle('terminal:write', async (event, id: string, data: string) => {
    // Validate inputs
    if (typeof id !== 'string' || typeof data !== 'string') {
      throw new Error('Invalid arguments')
    }
    // Implementation...
  })
}
```

**Sources**:
- [Adding TypeSafety to Electron IPC - Medium](https://kishannirghin.medium.com/adding-typesafety-to-electron-ipc-with-typescript-d12ba589ea6a)
- [typesafe-ipc GitHub](https://github.com/orourkek/typesafe-ipc)
- [Electron IPC Response/Request Architecture - LogRocket](https://blog.logrocket.com/electron-ipc-response-request-architecture-with-typescript/)

---

### 6. Streaming Over IPC (Terminal & Claude SDK)

**Recommendation**: Use event-based streaming with cleanup pattern.

**Pattern for real-time streaming**:
```typescript
// Main process: sending stream data
export function setupTerminalStreaming(mainWindow: BrowserWindow) {
  const terminals = new Map<string, IPty>()

  ipcMain.handle('terminal:create', async (event, options?: TerminalOptions) => {
    const id = crypto.randomUUID()
    const pty = spawn(options?.shell || 'powershell.exe', [], {
      cwd: options?.cwd || process.env.HOME,
      cols: 80,
      rows: 24,
      env: { ...process.env, ...options?.env }
    })

    // Stream data to renderer
    pty.onData((data) => {
      mainWindow.webContents.send('terminal:data', id, data)
    })

    pty.onExit(({ exitCode }) => {
      mainWindow.webContents.send('terminal:exit', id, exitCode)
      terminals.delete(id)
    })

    terminals.set(id, pty)
    return id
  })
}
```

```typescript
// Renderer: consuming stream with React hook
function useTerminal(id: string | null) {
  const [output, setOutput] = useState<string[]>([])

  useEffect(() => {
    if (!id) return

    const cleanup = window.api.terminal.onData((termId, data) => {
      if (termId === id) {
        setOutput(prev => [...prev, data])
      }
    })

    return cleanup // Removes listener on unmount
  }, [id])

  return output
}
```

**For Claude SDK streaming**:
```typescript
// Main process
async function handleClaudeStream(mainWindow: BrowserWindow, message: string) {
  const stream = await anthropic.messages.stream({
    model: 'claude-sonnet-4-20250514',
    messages: [{ role: 'user', content: message }],
    max_tokens: 4096
  })

  for await (const event of stream) {
    if (event.type === 'content_block_delta') {
      mainWindow.webContents.send('claude:response', event.delta.text)
    }
  }

  mainWindow.webContents.send('claude:complete')
}
```

**Sources**:
- [electron-ipc-stream - GitHub](https://github.com/jprichardson/electron-ipc-stream)
- [Electron IPC Documentation](https://www.electronjs.org/docs/latest/tutorial/ipc)

---

### 7. Content Security Policy

**Recommendation**: Set strict CSP via HTTP headers, not meta tags.

```typescript
// src/main/index.ts
import { session } from 'electron'

app.whenReady().then(() => {
  // Set CSP headers for all requests
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'", // Required for most UI libraries
          "img-src 'self' data: https:",
          "font-src 'self'",
          "connect-src 'self' https://api.anthropic.com", // For Claude API
          "object-src 'none'",
          "base-uri 'self'"
        ].join('; ')
      }
    })
  })

  createWindow()
})
```

**BrowserWindow security settings**:
```typescript
const mainWindow = new BrowserWindow({
  webPreferences: {
    nodeIntegration: false,          // NEVER enable
    contextIsolation: true,          // Keep enabled
    sandbox: true,                   // Keep enabled
    webSecurity: true,               // Keep enabled
    allowRunningInsecureContent: false,
    preload: path.join(__dirname, '../preload/index.js')
  }
})
```

**Sources**:
- [Electron Security Documentation](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron CSP Examples](https://content-security-policy.com/examples/electron/)

---

### 8. Packaging: electron-builder

**Recommendation**: Use electron-builder for cross-platform CI builds.

**Why electron-builder over Electron Forge**:
| Aspect | electron-builder | Electron Forge |
|--------|------------------|----------------|
| Cross-platform from CI | Yes | Limited |
| Native module handling | Built-in | Manual config |
| Auto-update | electron-updater | Squirrel (limited) |
| Popularity | 13k+ stars | Growing |
| Config style | Declarative JSON | Plugin-based |

**package.json configuration**:
```json
{
  "build": {
    "appId": "com.projectcommandcenter.app",
    "productName": "Project Command Center",
    "directories": {
      "output": "dist",
      "buildResources": "resources"
    },
    "files": [
      "out/**/*",
      "resources/**/*"
    ],
    "asar": true,
    "asarUnpack": [
      "**/*.node",
      "**/node-pty/**/*"
    ],
    "win": {
      "target": [
        {
          "target": "nsis",
          "arch": ["x64"]
        }
      ],
      "icon": "resources/icon.ico"
    },
    "nsis": {
      "oneClick": false,
      "perMachine": true,
      "allowToChangeInstallationDirectory": true
    },
    "publish": {
      "provider": "github",
      "owner": "your-org",
      "repo": "project-command-center"
    }
  }
}
```

**Sources**:
- [electron-builder Documentation](https://www.electron.build/)
- [Why Electron Forge - Comparison](https://www.electronforge.io/core-concepts/why-electron-forge)
- [Packaging Your Application - Electron](https://www.electronjs.org/docs/latest/tutorial/tutorial-packaging)

---

### 9. Native Modules (node-pty)

**Recommendation**: Use @electron/rebuild and unpack from ASAR.

**Setup**:
```bash
npm install --save node-pty
npm install --save-dev @electron/rebuild
```

**package.json scripts**:
```json
{
  "scripts": {
    "postinstall": "electron-rebuild",
    "rebuild": "electron-rebuild -f -w node-pty"
  }
}
```

**electron-builder config for node-pty**:
```json
{
  "build": {
    "asarUnpack": [
      "**/*.node",
      "**/node-pty/**/*"
    ],
    "win": {
      "extraResources": [
        {
          "from": "node_modules/node-pty/build/Release",
          "to": "node-pty"
        }
      ]
    }
  }
}
```

**Windows-specific requirements**:
1. Windows Build Tools: `npm install --global windows-build-tools`
2. Python 2.7 or 3.x
3. Visual Studio Build Tools (C++ workload)

**Sources**:
- [Native Node Modules - Electron](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)
- [@electron/rebuild - npm](https://www.npmjs.com/package/@electron/rebuild)
- [Electron Forge + node-pty Guide](https://thomasdeegan.medium.com/electron-forge-node-pty-9dd18d948956)

---

### 10. Windows Code Signing

**Recommendation**: Use Azure Trusted Signing for cost-effective signing without SmartScreen warnings.

**Options ranked by cost/effectiveness**:

1. **Azure Trusted Signing** (Recommended for US/Canada)
   - Cheapest option (~$9.99/month)
   - No SmartScreen warnings
   - Cloud-based, works in CI
   - Requirement: 3+ years verifiable business history

2. **EV Certificate with Cloud HSM**
   - DigiCert KeyLocker, AWS CloudHSM, Azure Key Vault
   - ~$300-500/year + HSM costs
   - No SmartScreen warnings
   - Works in CI

3. **Standard OV Certificate** (No longer available since June 2023)
   - All new certificates require hardware storage (FIPS 140-2)

**CI configuration (GitHub Actions)**:
```yaml
# .github/workflows/build.yml
- name: Sign Windows App
  if: matrix.os == 'windows-latest'
  env:
    AZURE_TENANT_ID: ${{ secrets.AZURE_TENANT_ID }}
    AZURE_CLIENT_ID: ${{ secrets.AZURE_CLIENT_ID }}
    AZURE_CLIENT_SECRET: ${{ secrets.AZURE_CLIENT_SECRET }}
  run: |
    npx electron-builder --win --publish never
```

**Sources**:
- [Code Signing - Electron](https://www.electronjs.org/docs/latest/tutorial/code-signing)
- [How to Sign Windows App with Electron Builder](https://securityboulevard.com/2025/12/how-to-sign-a-windows-app-with-electron-builder/)
- [@electron/windows-sign](https://github.com/electron/windows-sign)

---

### 11. Auto-Update

**Recommendation**: Use electron-updater with NSIS installer.

**Setup**:
```bash
npm install electron-updater
```

**Main process integration**:
```typescript
// src/main/updater.ts
import { autoUpdater } from 'electron-updater'
import { app, BrowserWindow } from 'electron'

export function setupAutoUpdater(mainWindow: BrowserWindow) {
  // Don't check on first run (Windows-specific issue)
  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify()
  }

  autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update:available', info.version)
  })

  autoUpdater.on('download-progress', (progress) => {
    mainWindow.webContents.send('update:progress', progress.percent)
  })

  autoUpdater.on('update-downloaded', (info) => {
    mainWindow.webContents.send('update:ready', info.version)
  })

  autoUpdater.on('error', (error) => {
    mainWindow.webContents.send('update:error', error.message)
  })
}

// Called from renderer via IPC
export function installUpdate() {
  autoUpdater.quitAndInstall()
}
```

**Sources**:
- [Auto Update - electron-builder](https://www.electron.build/auto-update.html)
- [Updating Applications - Electron](https://www.electronjs.org/docs/latest/tutorial/updates)

---

## Gotchas / Warnings

### Critical

1. **node-pty Windows build failures**: Requires Visual Studio Build Tools with C++ workload. Run `npm install --global windows-build-tools` before installing node-pty.

2. **ASAR packaging breaks node-pty**: Native .node files and spawn-helper must be unpacked. Use `asarUnpack` in electron-builder config.

3. **June 2023 signing requirement**: All Windows code signing certificates now require hardware storage (FIPS 140-2). Software-only OV certs no longer available.

4. **First-run auto-update crash**: On Windows, don't check for updates on first run. The app throws user-unfriendly errors.

### Important

5. **Electron + ES Modules**: Electron main process requires CommonJS. electron-vite handles transpilation, but be aware when importing npm packages.

6. **Preload sandbox since Electron 20**: Preload scripts run in sandboxed environment without full Node.js access. Only limited APIs available.

7. **IPC sender validation**: Always validate `event.sender` in IPC handlers. Iframes and child windows can also send IPC messages.

8. **React 19 compatibility**: Verify electron-vite and React plugin versions support React 19 features (Actions, use() hook, etc.).

### Minor

9. **HMR false positives**: Vite HMR can sometimes fail silently. If changes don't reflect, restart the dev server.

10. **Cross-platform builds**: electron-builder can build Windows from macOS/Linux but native modules (node-pty) may fail. Use CI with Windows runners.

---

## Dependencies on Other Streams

### From Terminal Layer (Stream 2)
- Terminal options interface (shell path, cwd, env vars)
- Terminal lifecycle events (data, resize, exit)
- PTY management patterns

### From Claude SDK (Stream 3)
- Message streaming interface
- Session management patterns
- Error handling requirements

### From React UI (Stream 4)
- State management patterns for async IPC
- Component lifecycle integration with IPC subscriptions

---

## Provides to Other Streams

### To Terminal Layer (Stream 2)
- IPC channel patterns for terminal operations
- Streaming data pattern using `webContents.send()`
- node-pty packaging configuration

### To Claude SDK (Stream 3)
- IPC channel patterns for Claude operations
- Streaming response pattern
- External API CSP configuration

### To React UI (Stream 4)
- Type-safe IPC API exposed via `window.api`
- React hook patterns for IPC subscriptions
- Build configuration for React 19 + TypeScript

### To Packaging (Phase 9)
- electron-builder base configuration
- Native module handling
- Code signing guidance
- Auto-update setup

---

## Code Patterns / Examples

### Complete Preload Script Example

```typescript
// src/preload/index.ts
import { contextBridge, ipcRenderer } from 'electron'
import type { IpcApi } from '@shared/ipc-channels'

// Type-safe event subscription factory
function createSubscription<T extends unknown[]>(
  channel: string
): (callback: (...args: T) => void) => () => void {
  return (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, ...args: T) => {
      callback(...args)
    }
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  }
}

const api: IpcApi = {
  terminal: {
    create: (opts) => ipcRenderer.invoke('terminal:create', opts),
    write: (id, data) => ipcRenderer.invoke('terminal:write', id, data),
    resize: (id, cols, rows) => ipcRenderer.invoke('terminal:resize', id, cols, rows),
    destroy: (id) => ipcRenderer.invoke('terminal:destroy', id),
    onData: createSubscription<[string, string]>('terminal:data'),
    onExit: createSubscription<[string, number]>('terminal:exit')
  },
  claude: {
    startSession: () => ipcRenderer.invoke('claude:start'),
    sendMessage: (msg) => ipcRenderer.invoke('claude:send', msg),
    stopSession: () => ipcRenderer.invoke('claude:stop'),
    onResponse: createSubscription<[string]>('claude:response'),
    onComplete: createSubscription<[]>('claude:complete'),
    onError: createSubscription<[string]>('claude:error')
  },
  fs: {
    readFile: (path) => ipcRenderer.invoke('fs:read', path),
    writeFile: (path, content) => ipcRenderer.invoke('fs:write', path, content),
    selectDirectory: () => ipcRenderer.invoke('fs:select-directory'),
    selectFile: (filters) => ipcRenderer.invoke('fs:select-file', filters)
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:version'),
    getPlatform: () => ipcRenderer.invoke('app:platform'),
    quit: () => ipcRenderer.invoke('app:quit')
  }
}

contextBridge.exposeInMainWorld('api', api)
```

### Complete Main Process IPC Handler

```typescript
// src/main/ipc/index.ts
import { ipcMain, BrowserWindow, dialog, app } from 'electron'
import { registerTerminalHandlers } from './terminal'
import { registerClaudeHandlers } from './claude-sdk'

export function registerAllIpcHandlers(mainWindow: BrowserWindow) {
  // Validate sender helper
  const validateSender = (event: Electron.IpcMainInvokeEvent) => {
    if (event.sender !== mainWindow.webContents) {
      throw new Error('Unauthorized IPC sender')
    }
  }

  // Register feature-specific handlers
  registerTerminalHandlers(mainWindow, validateSender)
  registerClaudeHandlers(mainWindow, validateSender)

  // File system handlers
  ipcMain.handle('fs:read', async (event, path: string) => {
    validateSender(event)
    const fs = await import('fs/promises')
    return fs.readFile(path, 'utf-8')
  })

  ipcMain.handle('fs:write', async (event, path: string, content: string) => {
    validateSender(event)
    const fs = await import('fs/promises')
    await fs.writeFile(path, content, 'utf-8')
  })

  ipcMain.handle('fs:select-directory', async (event) => {
    validateSender(event)
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  // App info handlers
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('app:platform', () => process.platform)
  ipcMain.handle('app:quit', () => app.quit())
}
```

### React Hook for IPC Subscription

```typescript
// src/renderer/src/hooks/useIpcSubscription.ts
import { useEffect, useRef, useCallback } from 'react'

export function useIpcSubscription<T extends unknown[]>(
  subscribe: (callback: (...args: T) => void) => () => void,
  handler: (...args: T) => void,
  deps: React.DependencyList = []
) {
  const handlerRef = useRef(handler)

  // Keep handler reference current
  useEffect(() => {
    handlerRef.current = handler
  }, [handler])

  useEffect(() => {
    const unsubscribe = subscribe((...args: T) => {
      handlerRef.current(...args)
    })

    return unsubscribe
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

// Usage example
function TerminalOutput({ terminalId }: { terminalId: string }) {
  const [output, setOutput] = useState<string>('')

  useIpcSubscription(
    window.api.terminal.onData,
    (id, data) => {
      if (id === terminalId) {
        setOutput(prev => prev + data)
      }
    },
    [terminalId]
  )

  return <pre>{output}</pre>
}
```

---

## Updates to Implementation Guide

### Phase 1: Foundation Changes

1. **Use electron-vite instead of manual Vite setup**
   - Install: `npm create @electron-vite/app@latest`
   - Significantly reduces boilerplate

2. **Add strict TypeScript configuration**
   - Use the tsconfig patterns above
   - Enable path aliases from day one

3. **Implement IPC types immediately**
   - Create `src/shared/ipc-channels.ts` as first file
   - All IPC work builds on these types

4. **Set up security defaults in BrowserWindow**
   - Copy the security settings exactly
   - No exceptions for "development convenience"

### Phase 9: Packaging Changes

1. **Use electron-builder, not Electron Forge**
   - Better cross-platform CI support
   - Native module handling is simpler

2. **Add node-pty ASAR unpacking**
   - Include in initial config, don't retrofit

3. **Plan for Windows code signing early**
   - Azure Trusted Signing requires business verification
   - Start application process before Phase 9

4. **Auto-update considerations**
   - GitHub Releases is simplest provider
   - Test update flow in development builds

---

## Source References

### Official Documentation
- [Electron Security](https://www.electronjs.org/docs/latest/tutorial/security)
- [Context Isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation)
- [IPC Tutorial](https://www.electronjs.org/docs/latest/tutorial/ipc)
- [Native Node Modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)
- [Code Signing](https://www.electronjs.org/docs/latest/tutorial/code-signing)

### Build Tools
- [electron-vite](https://electron-vite.org/)
- [electron-builder](https://www.electron.build/)
- [Vite vs Webpack Comparison](https://kinsta.com/blog/vite-vs-webpack/)

### TypeScript & IPC
- [typesafe-ipc](https://github.com/orourkek/typesafe-ipc)
- [Electron IPC Architecture - LogRocket](https://blog.logrocket.com/electron-ipc-response-request-architecture-with-typescript/)

### Native Modules
- [@electron/rebuild](https://www.npmjs.com/package/@electron/rebuild)
- [node-pty with Electron Forge](https://thomasdeegan.medium.com/electron-forge-node-pty-9dd18d948956)
