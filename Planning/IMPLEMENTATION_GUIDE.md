# Project Command Center - Implementation Guide

*Use this document for technical implementation details.*
*For phase structure and testing instructions, see [PHASED_ROLLOUT.md](PHASED_ROLLOUT.md).*

---

## ⚠️ Important: Phase Structure

**PHASED_ROLLOUT.md is the source of truth for phases.**

This document contains technical implementation details organized by topic. The phase numbers here are approximate - always refer to PHASED_ROLLOUT.md for:
- What to build in each phase
- Success criteria
- Testing instructions
- User approval process

---

## Project Overview

**What we're building:** A desktop application for managing multiple Claude Code projects with:
- Visual project browser (folder tree)
- Project status panel (git, PRs, session context)
- Embedded terminal with Claude sessions (using Agent SDK)
- Session persistence (resume where you left off)
- Mode switching, context gauge, quick tasks

**Tech Stack (Updated from Research - 2026-02-02):**
- **Electron** + **electron-vite** (build tooling - NOT Webpack)
- **React 19** + **TypeScript** (strict mode)
- **@xterm/xterm** + **@xterm/addon-fit** + **@xterm/addon-webgl** (terminal - scoped packages)
- **node-pty** (PTY - requires Windows 10 1809+ for ConPTY)
- **@anthropic-ai/claude-agent-sdk** (Claude integration)
- **electron-store** (data persistence)
- **Zustand** (React state management)
- **@dnd-kit** (drag-and-drop - NOT react-beautiful-dnd)
- **simple-git** (Git operations)
- `CLAUDE_CODE_OAUTH_TOKEN` for Max plan authentication

**Project Location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\app\`

---

## Research Findings Summary (2026-02-02)

> Full research details in `Planning/Research/Results/`

### Key Decisions from Research

| Area | Decision | Rationale |
|------|----------|-----------|
| Build Tool | **electron-vite** | ~300ms startup vs 10-30s Webpack, native TS support |
| IPC Security | **contextBridge + preload** | nodeIntegration: false, contextIsolation: true |
| State Management | **Zustand** | 3KB, hooks-based, persist middleware |
| Storage | **electron-store** | Atomic writes, no native modules, migrations built-in |
| Drag-and-Drop | **@dnd-kit** | react-beautiful-dnd is deprecated |
| Git Library | **simple-git** | 5.9M downloads, async/Promise, no native modules |
| Terminal Packages | **@xterm/*** | Old `xterm` package is deprecated |
| Packaging | **electron-builder** | Better native module handling than Forge |

### Critical Warnings

1. **node-pty requires ConPTY** - Windows 10 version 1809+ required (WinPTY removed)
2. **Bitbucket app passwords deprecated June 2026** - Plan OAuth 2.0 migration
3. **xterm packages renamed** - Use `@xterm/xterm` not `xterm`
4. **OAuth token issues** - May need to unset `ANTHROPIC_API_KEY` for Max plan auth
5. **Session resume doesn't replay history** - Only new messages stream

---

## Phase 1: App Shell (Layout + Terminals)

> **See PHASED_ROLLOUT.md for full Phase 1 requirements and testing instructions.**
> This section covers the technical setup. Phase 1 delivers: three-column layout, Claude tab, Terminal tab.

### Goal
Create the Electron + React 19 + TypeScript project with three-column layout and dual terminals (Claude CLI + raw PowerShell).

### What Gets Built
- electron-vite project scaffolding
- Three-column layout (Left: collapsible, Center: tabbed, Right: placeholder)
- Tab bar with [Claude] and [Terminal] tabs
- xterm.js + node-pty integration
- Claude tab spawns `claude` CLI
- Terminal tab spawns PowerShell
- Status bar with collapse toggle

### Research Updates Applied
- Using **electron-vite** instead of Webpack (300ms vs 30s dev startup)
- Using **multiple tsconfig** files for process separation
- **Security defaults**: nodeIntegration: false, contextIsolation: true, sandbox: true
- Shared types in dedicated folder for type-safe IPC

### Tasks

1. **Initialize the project with electron-vite:**
   ```bash
   cd "E:\Claude Code Projects\CLAUDE\Claude Code Project Manager"
   npm create @electron-vite/app@latest app -- --template react-ts
   cd app
   npm install
   ```

2. **Verify/update dependencies:**
   ```bash
   npm install react@19 react-dom@19
   npm install -D @types/react @types/react-dom
   ```

3. **Project structure (electron-vite convention):**
   ```
   app/
   ├── electron.vite.config.ts     # Single config for all processes
   ├── package.json
   ├── tsconfig.json               # Base config
   ├── tsconfig.node.json          # Main/preload config
   ├── tsconfig.web.json           # Renderer config
   ├── src/
   │   ├── main/                   # Main process (Node.js)
   │   │   ├── index.ts
   │   │   └── ipc/                # IPC handlers by feature
   │   ├── preload/                # Preload scripts (bridge)
   │   │   └── index.ts
   │   ├── renderer/               # React app
   │   │   ├── src/
   │   │   │   ├── App.tsx
   │   │   │   └── components/
   │   │   └── index.html
   │   └── shared/                 # Shared types (main ↔ renderer)
   │       ├── ipc-channels.ts     # Channel definitions
   │       └── types.ts
   ├── resources/                  # Static assets for packaging
   └── out/                        # Build output (gitignored)
   ```

4. **Configure electron-vite** (`electron.vite.config.ts`):
   ```typescript
   import { defineConfig } from 'electron-vite'
   import react from '@vitejs/plugin-react'

   export default defineConfig({
     main: {
       build: {
         rollupOptions: {
           external: ['node-pty', '@anthropic-ai/claude-agent-sdk']
         }
       }
     },
     preload: {},
     renderer: {
       plugins: [react()]
     }
   })
   ```

5. **Configure TypeScript (base `tsconfig.json`):**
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

6. **Create BrowserWindow with security settings** (`src/main/index.ts`):
   ```typescript
   const mainWindow = new BrowserWindow({
     width: 1200,
     height: 800,
     webPreferences: {
       nodeIntegration: false,        // NEVER enable
       contextIsolation: true,        // Keep enabled
       sandbox: true,                 // Keep enabled (disable only for preload Node access)
       preload: path.join(__dirname, '../preload/index.js')
     }
   })
   ```

7. **Create IPC types** (`src/shared/ipc-channels.ts`):
   ```typescript
   // Define channel types for type-safe IPC
   export interface IpcApi {
     terminal: TerminalApi;
     claude: ClaudeApi;
     fs: FileSystemApi;
   }

   declare global {
     interface Window {
       api: IpcApi;
     }
   }
   ```

8. **Add npm scripts** (electron-vite defaults):
   ```json
   {
     "scripts": {
       "dev": "electron-vite dev",
       "build": "electron-vite build",
       "preview": "electron-vite preview",
       "postinstall": "electron-builder install-app-deps"
     }
   }
   ```

### Success Criteria
- `npm run dev` opens an Electron window with hot reload
- Window shows React app with placeholder UI
- No console errors
- DevTools accessible for debugging

### Deliverables
- Working Electron + React 19 app with electron-vite
- Security-compliant BrowserWindow configuration
- Type-safe IPC foundation

---

## Phase 2: Embedded Terminal with xterm.js

### Goal
Get xterm.js working in the Electron app with a real shell using node-pty.

### Prerequisites
- Phase 1 complete
- Working Electron + React app
- Windows 10 version 1809+ (required for ConPTY)

### Research Updates Applied
- Using **scoped @xterm/* packages** (old `xterm` is deprecated)
- Using **WebGL addon** for performance, Canvas fallback
- **ConPTY only** (WinPTY removed from node-pty)
- PTY runs in **main process**, IPC to renderer
- **High-throughput batching** for large outputs

### Tasks

1. **Install xterm dependencies (UPDATED PACKAGES):**
   ```bash
   npm install @xterm/xterm @xterm/addon-fit @xterm/addon-webgl @xterm/addon-canvas
   npm install node-pty
   npm install -D @electron/rebuild
   ```

2. **Configure native module rebuilding:**
   ```json
   // package.json scripts
   {
     "scripts": {
       "postinstall": "electron-builder install-app-deps",
       "rebuild": "npx @electron/rebuild -f -w node-pty"
     }
   }
   ```

3. **Update electron-vite config for node-pty:**
   ```typescript
   // electron.vite.config.ts
   main: {
     build: {
       rollupOptions: {
         external: ['node-pty']  // Don't bundle native module
       }
     }
   }
   ```

4. **Create Terminal component** (`src/renderer/src/components/Terminal.tsx`):
   ```typescript
   import { Terminal } from '@xterm/xterm';
   import { FitAddon } from '@xterm/addon-fit';
   import { WebglAddon } from '@xterm/addon-webgl';
   import { CanvasAddon } from '@xterm/addon-canvas';
   import '@xterm/xterm/css/xterm.css';

   // Key implementation:
   // - Try WebGL first, fall back to Canvas
   // - FitAddon for auto-resize
   // - Debounced resize handler
   // - Cleanup on unmount
   ```

5. **Create PTY handler in main process** (`src/main/ipc/terminal.ts`):
   ```typescript
   import * as pty from 'node-pty';

   // Key implementation:
   // - Spawn PowerShell with process.env (REQUIRED for SystemRoot)
   // - useConpty: true (Windows 10 1809+)
   // - Data batching for high-throughput (16ms batches)
   // - Error handling for EPIPE on kill
   ```

6. **Create secure preload bridge** (`src/preload/index.ts`):
   ```typescript
   // Expose ONLY specific methods, never raw ipcRenderer
   contextBridge.exposeInMainWorld('api', {
     terminal: {
       spawn: (projectPath, shell) => ipcRenderer.invoke('pty:spawn', ...),
       write: (data) => ipcRenderer.send('pty:write', ...),
       resize: (cols, rows) => ipcRenderer.send('pty:resize', ...),
       onData: (callback) => { /* subscription with cleanup */ },
       onExit: (callback) => { /* subscription with cleanup */ }
     }
   });
   ```

7. **Add to main layout with proper sizing:**
   - Terminal component fills container
   - FitAddon.fit() on resize
   - Sync PTY dimensions after fit

### Windows Requirements
- Windows 10 version 1809 (build 18309) or later
- Visual Studio Build Tools with C++ workload
- Python 3.x
- Install build tools: `npm install --global windows-build-tools` (as admin)

### Success Criteria
- Terminal appears in app with dark theme
- Can type commands and see output
- Terminal resizes with window (debounced)
- PowerShell works correctly with colors/ANSI
- No crashes on PTY kill

### Deliverables
- Working embedded terminal with WebGL rendering
- Secure IPC bridge (no raw ipcRenderer exposure)
- Proper cleanup on component unmount

---

## Phase 3: Claude Agent SDK Integration

### Goal
Connect the embedded terminal to Claude Agent SDK with session persistence.

### Prerequisites
- Phase 2 complete
- Working embedded terminal
- `CLAUDE_CODE_OAUTH_TOKEN` environment variable set

### Research Updates Applied
- Package is **`@anthropic-ai/claude-agent-sdk`**
- Sessions stored in **`~/.claude/projects/[encoded-path]/`**
- Resume via **`resume: sessionId`** option
- Permission mode changeable mid-session via **`q.setPermissionMode()`**
- MCP integration supported via **`mcpServers`** option
- **OAuth token issue**: May need to unset `ANTHROPIC_API_KEY`

### Tasks

1. **Install Claude Agent SDK:**
   ```bash
   npm install @anthropic-ai/claude-agent-sdk
   ```

2. **Create SDK wrapper** (`src/main/services/claude.ts`):
   ```typescript
   import { query, Options, SDKMessage } from '@anthropic-ai/claude-agent-sdk';

   export class ClaudeService {
     private sessionId?: string;

     async startSession(projectPath: string, options: Partial<Options> = {}) {
       // IMPORTANT: Unset API key to force OAuth auth
       delete process.env.ANTHROPIC_API_KEY;

       const defaultOptions: Options = {
         cwd: projectPath,  // CRITICAL - sets working directory
         model: 'claude-sonnet-4-5-20250929',
         allowedTools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
         permissionMode: 'default',
         settingSources: ['project'],  // Load CLAUDE.md
         maxTurns: 100,
         ...options
       };

       return defaultOptions;
     }

     async query(prompt: string, options: Options, callbacks: {
       onMessage: (msg: SDKMessage) => void;
       onSessionId: (id: string) => void;
     }) {
       const q = query({ prompt, options });

       for await (const message of q) {
         // Capture session ID from init message
         if (message.type === 'system' && message.subtype === 'init') {
           this.sessionId = message.session_id;
           callbacks.onSessionId(message.session_id);
         }
         callbacks.onMessage(message);
       }
     }

     async resume(prompt: string, sessionId: string, options: Partial<Options>) {
       return query({ prompt, options: { ...options, resume: sessionId } as Options });
     }
   }
   ```

3. **Session management (stored by SDK in ~/.claude/):**
   ```typescript
   // SDK stores sessions automatically
   // Path encoding: /mypath/my_project/ → -mypath-my-project
   // Location: ~/.claude/projects/[encoded-path]/[session-uuid].jsonl

   // Our app stores mapping:
   interface SessionRegistry {
     sessions: Record<string, {
       projectId: string;
       sessionId: string;
       projectPath: string;
       lastActive: string;
     }>;
   }
   // Store in: %APPDATA%/project-command-center/sessions.json
   ```

4. **Connect SDK to terminal (streaming output):**
   ```typescript
   // In IPC handler
   for await (const message of query({ prompt, options })) {
     // Send to renderer for terminal display
     mainWindow.webContents.send('claude:message', serializeMessage(message));

     if (message.type === 'result') {
       return {
         sessionId: message.session_id,
         cost: message.cost_usd,
         turns: message.num_turns
       };
     }
   }
   ```

5. **Handle message types for terminal display:**
   ```typescript
   function formatForTerminal(msg: SDKMessage): string {
     switch (msg.type) {
       case 'assistant':
         return msg.message.content.map(block => {
           if (block.type === 'text') return block.text;
           if (block.type === 'tool_use') return `\n> ${block.name}\n`;
         }).join('');
       case 'result':
         return `\n[Done: ${msg.num_turns} turns, $${msg.cost_usd.toFixed(4)}]\n`;
     }
   }
   ```

6. **Configure MCP servers (optional):**
   ```typescript
   const options: Options = {
     // ... other options
     mcpServers: {
       "atlassian": {
         type: "http",
         url: "http://localhost:9000/sse"
       },
       "google-workspace": {
         type: "http",
         url: "http://localhost:8080/mcp"
       }
     },
     allowedTools: [
       "Read", "Write", "Edit", "Bash",
       "mcp__atlassian__*",
       "mcp__google-workspace__*"
     ]
   };
   ```

### Known Issues
- OAuth tokens may not work; API key might be required as fallback
- Session resume doesn't replay history (only new messages stream)
- Token expiration can cause 401 loops - implement health check

### Success Criteria
- Can chat with Claude in embedded terminal
- Session persists across app restarts (via resume option)
- Claude remembers previous conversation context
- Streaming output displays in real-time

### Deliverables
- Working Claude integration with streaming
- Session persistence using SDK's native storage
- App-level session registry for UI

---

## Phase 4: Project Tree & Registry

### Goal
Build the left panel with folder hierarchy and project registration.

### Prerequisites
- Phase 3 complete
- Working Claude integration

### Research Updates Applied
- Using **electron-store** for persistence (atomic writes, migrations)
- Using **Zustand** for React state management
- Using **chokidar** for file watching
- Main process owns data, renderer queries via IPC

### Tasks

1. **Install dependencies:**
   ```bash
   npm install electron-store zustand chokidar
   ```

2. **Create data models** (`src/shared/types.ts`):
   ```typescript
   export interface Project {
     id: string;
     name: string;
     path: string;
     sessionId?: string;
     lastActive?: Date | string;
     repoType?: 'github' | 'bitbucket' | 'local';
     repoUrl?: string;
   }

   export interface ProjectRegistry {
     rootPath: string;
     projects: Record<string, Project>;
   }

   export interface AppSettings {
     rootPath: string;
     defaultMode: 'normal' | 'plan' | 'dangerous';
     theme: 'light' | 'dark';
     contextWarningThreshold: number;
   }
   ```

3. **Create storage service** (`src/main/services/storage.ts`):
   ```typescript
   import Store from 'electron-store';

   const store = new Store({
     name: 'project-command-center',
     schema: { /* JSON Schema for validation */ },
     migrations: {
       '2': (store) => { /* migration logic */ }
     }
   });

   // IPC handlers for renderer access
   ipcMain.handle('storage:getRegistry', () => store.get('registry'));
   ipcMain.handle('storage:updateProject', (_, id, data) => { /* ... */ });
   ```

4. **Create Zustand store** (`src/renderer/src/stores/registryStore.ts`):
   ```typescript
   import { create } from 'zustand';

   interface RegistryState {
     registry: ProjectRegistry;
     isLoading: boolean;
     loadRegistry: () => Promise<void>;
     updateProject: (id: string, data: Partial<Project>) => Promise<void>;
   }

   export const useRegistryStore = create<RegistryState>((set, get) => ({
     // Fetch from main process via IPC
     loadRegistry: async () => {
       const registry = await window.api.storage.getRegistry();
       set({ registry });
     }
   }));
   ```

5. **Create ProjectTree component** (`src/renderer/src/components/ProjectTree.tsx`):
   - Recursive folder tree display
   - Visual indicators:
     - ● = active session
     - ○ = has saved session
   - Click to select
   - Double-click to activate

6. **Create project scanner** (`src/main/services/scanner.ts`):
   ```typescript
   import chokidar from 'chokidar';

   const SKIP_DIRS = ['node_modules', '.git', 'dist', 'build'];
   const PROJECT_MARKERS = ['.git', 'CLAUDE.md', 'package.json'];

   async function scanDirectory(rootPath: string): Promise<Project[]> {
     // Recursive scan with depth limit
     // Skip SKIP_DIRS
     // Mark as project if has PROJECT_MARKERS
   }

   // Watch for new projects
   function startProjectWatcher(rootPath: string, onNewProject: (p: Project) => void) {
     const watcher = chokidar.watch(rootPath, { depth: 5, ignoreInitial: true });
     watcher.on('addDir', async (path) => { /* check if project */ });
   }
   ```

7. **Create preload API** (`src/preload/index.ts`):
   ```typescript
   contextBridge.exposeInMainWorld('api', {
     storage: {
       getSettings: () => ipcRenderer.invoke('storage:getSettings'),
       setSettings: (s) => ipcRenderer.invoke('storage:setSettings', s),
       getRegistry: () => ipcRenderer.invoke('storage:getRegistry'),
       updateProject: (id, data) => ipcRenderer.invoke('storage:updateProject', id, data)
     },
     projects: {
       scan: () => ipcRenderer.invoke('projects:scan')
     },
     onStorageChange: (channel, callback) => {
       ipcRenderer.on(`storage:changed:${channel}`, (_, data) => callback(data));
       return () => ipcRenderer.removeListener(...);
     }
   });
   ```

### Data Storage Location
```
%APPDATA%\project-command-center\
├── config.json          # Main config (electron-store)
├── boards\              # Per-project Kanban boards (Phase 10)
└── cache\               # API response cache
```

### Success Criteria
- Tree shows folder hierarchy
- Projects are visually distinguished
- Can click to select project
- Registry persists across restarts
- File watcher detects new projects

### Deliverables
- Working project tree with Zustand state
- electron-store based registry
- File watching for new project detection

---

## Phase 5: Project Details Panel

### Goal
Build the right panel showing project details when selected.

### Prerequisites
- Phase 4 complete
- Working project tree

### Tasks

1. **Create ProjectDetails component** (`src/renderer/components/ProjectDetails.tsx`):
   ```typescript
   interface ProjectDetailsProps {
     project: Project | null;
     onActivate: (project: Project) => void;
   }
   ```

2. **Display static info:**
   - Project name
   - Full path
   - Last active timestamp
   - Session status (has session / no session)

3. **Git status integration:**
   ```typescript
   // Run in project directory:
   // git branch --show-current
   // git status --porcelain
   // git rev-list --count HEAD...@{upstream}
   ```
   - Current branch
   - Uncommitted changes count
   - Ahead/behind remote

4. **Session context display:**
   - If session exists, show last known context
   - "You were working on: ..."
   - Pull from session metadata or Claude's memory

5. **Action buttons:**
   - **[Activate]** - Start/resume Claude session
   - **[Open in VS Code]** - `code <path>`
   - **[Open in Explorer]** - Open folder

6. **Wire up activation:**
   - Click Activate → Load session → Terminal shows Claude
   - Working directory set to project path

### Success Criteria
- Selecting project shows details
- Git status displays correctly
- Activate button starts Claude session in that project

### Deliverables
- Working details panel
- Git integration
- Project activation flow

---

## Phase 6: Status Bar & Controls

### Goal
Build the bottom status bar with mode selector, context gauge, and controls.

### Prerequisites
- Phase 5 complete
- Working project activation

### Research Updates Applied
- **Context tracking**: SDK provides `inputTokens + outputTokens` in result messages
- **Permission modes**: 'default', 'acceptEdits', 'bypassPermissions', 'plan'
- **Mid-session mode change**: Use `q.setPermissionMode(mode)`
- **Context window**: 200K tokens for most models, auto-compaction automatic

### Tasks

1. **Create StatusBar component** (`src/renderer/src/components/StatusBar.tsx`):
   ```typescript
   interface StatusBarProps {
     mode: 'default' | 'acceptEdits' | 'bypassPermissions' | 'plan';
     contextUsage: number; // 0-100
     tokenCount: { input: number; output: number };
     cost: number;
     turns: number;
     onModeChange: (mode: string) => void;
     onClearContext: () => void;
   }
   ```

2. **Mode selector dropdown:**
   - **Default** - Standard permission prompts
   - **Accept Edits** - Auto-accept file edits (Read/Write/Edit)
   - **Plan Mode** - Planning only, no execution
   - **Bypass Permissions** - DANGEROUS - full autonomous access
   - Update SDK via `q.setPermissionMode()` when changed

3. **Context usage gauge:**
   ```typescript
   // Track cumulative tokens from SDK result messages
   const contextWindow = 200_000; // Claude 4
   const used = tokenCount.input + tokenCount.output;
   const percentage = (used / contextWindow) * 100;

   // Color coding:
   // Green: 0-70%
   // Yellow: 70-90%
   // Red: 90-100% (auto-compaction may trigger)
   ```

4. **Get context usage from SDK messages:**
   ```typescript
   // In SDK message handler
   if (message.type === 'result') {
     updateStatusBar({
       cost: message.cost_usd,
       turns: message.num_turns,
       // Note: Track cumulative tokens across messages
     });
   }

   // Watch for compaction events
   if (message.type === 'compact_boundary') {
     // Context was auto-compacted
     resetTokenCount();
   }
   ```

5. **Clear Context button:**
   - Option 1: Start new session (no resume)
   - Option 2: Fork session (`forkSession: true`)
   - Confirm dialog: "Start fresh session? Claude will load CLAUDE.md but lose conversation context."

6. **Settings panel (via electron-store):**
   ```typescript
   interface AppSettings {
     rootPath: string;
     defaultMode: 'default' | 'acceptEdits' | 'bypassPermissions' | 'plan';
     theme: 'light' | 'dark';
     contextWarningThreshold: number; // Default 90
   }
   ```

7. **Display additional info:**
   - Session ID (truncated)
   - Turn count
   - Cost accumulator
   - "New Session" button

### Success Criteria
- Mode can be changed mid-session
- Context gauge shows approximate usage
- Clear context starts fresh session
- Settings persist via electron-store

### Deliverables
- Working status bar with mode dropdown
- Context tracking from SDK messages
- Settings integration

---

## Phase 7: Quick Tasks Panel

### Goal
Add the simple global todo list in the left panel.

### Prerequisites
- Phase 6 complete

### Tasks

1. **Create data model:**
   ```typescript
   interface QuickTask {
     id: string;
     text: string;
     done: boolean;
     created: Date;
   }
   ```

2. **Create QuickTasks component** (`src/renderer/components/QuickTasks.tsx`):
   - List of checkbox items
   - Click checkbox to toggle done
   - Click text to edit inline
   - [+ Add task] button at bottom

3. **Task storage:**
   - Save to `%APPDATA%/project-command-center/tasks.json` (via electron-store)
   - Load on app start
   - Auto-save on changes

4. **Interactions:**
   - Enter to add new task
   - Delete/backspace on empty to remove
   - Drag to reorder (optional, can skip for MVP)

5. **Styling:**
   - Compact list
   - Strikethrough completed tasks
   - Subtle background

### Success Criteria
- Can add tasks
- Can check/uncheck tasks
- Tasks persist across restarts

### Deliverables
- Working quick tasks
- Persistent storage

---

## Phase 8: Git & PR Integration

### Goal
Add real-time git status and PR information.

### Prerequisites
- Phase 7 complete
- Core app working
- `gh` CLI installed and authenticated (for GitHub)

### Research Updates Applied
- Using **simple-git** library (5.9M downloads, async, no native modules)
- Using **gh CLI** for GitHub (pre-authenticated)
- Using **REST API** for Bitbucket with app password
- **Caching**: 5-minute TTL, in-memory + file-based
- **Warning**: Bitbucket app passwords deprecated June 2026

### Tasks

1. **Install dependencies:**
   ```bash
   npm install simple-git
   ```

2. **Create GitService** (`src/main/services/git.ts`):
   ```typescript
   import simpleGit, { SimpleGit, SimpleGitOptions } from 'simple-git';

   export interface GitStatus {
     isRepo: boolean;
     branch: string;
     uncommitted: number;
     staged: number;
     untracked: number;
     ahead: number;
     behind: number;
     hasRemote: boolean;
   }

   export class GitService {
     private gitInstances = new Map<string, SimpleGit>();

     async getStatus(projectPath: string): Promise<GitStatus> {
       const git = this.getGit(projectPath);
       const status = await git.status();

       return {
         isRepo: true,
         branch: status.current || 'HEAD detached',
         uncommitted: status.modified.length + status.deleted.length,
         staged: status.staged.length,
         untracked: status.not_added.length,
         ahead: status.ahead,
         behind: status.behind,
         hasRemote: status.tracking !== null
       };
     }

     async fetch(projectPath: string): Promise<void> {
       await this.getGit(projectPath).fetch(['--all', '--prune']);
     }

     detectRepoType(remoteUrl: string | null): 'github' | 'bitbucket' | 'local' {
       if (!remoteUrl) return 'local';
       if (remoteUrl.includes('github.com')) return 'github';
       if (remoteUrl.includes('bitbucket.org')) return 'bitbucket';
       return 'local';
     }
   }
   ```

3. **Create GitHub service** (`src/main/services/github.ts`):
   ```typescript
   import { exec } from 'child_process';
   import { promisify } from 'util';
   const execAsync = promisify(exec);

   export interface GitHubPR {
     number: number;
     title: string;
     state: string;
     url: string;
     reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
     comments: number;
   }

   export class GitHubService {
     private cache = new Map<string, { data: unknown; expires: number }>();
     private CACHE_TTL = 5 * 60 * 1000; // 5 minutes

     async checkAuth(): Promise<{ authenticated: boolean; user?: string }> {
       try {
         const { stdout } = await execAsync('gh auth status 2>&1');
         const userMatch = stdout.match(/Logged in to github.com as (\S+)/);
         return { authenticated: true, user: userMatch?.[1] };
       } catch {
         return { authenticated: false };
       }
     }

     async listPRs(repoPath: string, branch?: string): Promise<GitHubPR[]> {
       const branchArg = branch ? `--head "${branch}"` : '';
       const { stdout } = await execAsync(
         `gh pr list ${branchArg} --json number,title,state,url,reviewDecision,comments`,
         { cwd: repoPath }
       );
       return JSON.parse(stdout);
     }
   }
   ```

4. **Create Bitbucket service** (`src/main/services/bitbucket.ts`):
   ```typescript
   export interface BitbucketConfig {
     username: string;
     appPassword: string;
   }

   export class BitbucketService {
     private config: BitbucketConfig | null = null;

     configure(config: BitbucketConfig): void {
       this.config = config;
     }

     async listPRs(workspace: string, repoSlug: string): Promise<BitbucketPR[]> {
       const auth = Buffer.from(`${this.config.username}:${this.config.appPassword}`).toString('base64');
       const response = await fetch(
         `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pullrequests?state=OPEN`,
         { headers: { 'Authorization': `Basic ${auth}` } }
       );
       const data = await response.json();
       return data.values;
     }

     parseRepoFromUrl(url: string): { workspace: string; repoSlug: string } | null {
       // Handle SSH and HTTPS URLs
     }
   }
   ```

5. **Create unified PR service** (`src/main/services/pr-service.ts`):
   ```typescript
   export interface UnifiedPR {
     id: number | string;
     title: string;
     url: string;
     reviewStatus: 'approved' | 'changes_requested' | 'pending' | 'none';
     commentCount: number;
     source: 'github' | 'bitbucket';
   }

   // Abstracts GitHub vs Bitbucket behind common interface
   ```

6. **Caching strategy:**
   - Cache API responses for 5 minutes
   - Invalidate on manual refresh
   - Rate limit aware (GitHub: 5000/hour, Bitbucket: 1000/hour)

7. **Error handling:**
   - Check if git installed on startup
   - Check if gh authenticated
   - Validate Bitbucket credentials
   - Show meaningful errors to user

8. **Refresh triggers:**
   - On project select
   - On window focus
   - Manual refresh button
   - Background interval (60s for active project)

### Success Criteria
- Git status shows branch, uncommitted, ahead/behind
- GitHub PRs display with review status
- Bitbucket PRs display after credentials configured
- Graceful error handling for missing tools/auth

### Deliverables
- GitService with simple-git
- GitHubService with gh CLI
- BitbucketService with REST API
- Unified PR interface

---

## Phase 9: Polish & Packaging

### Goal
Final polish, error handling, and create distributable.

### Prerequisites
- All previous phases complete

### Tasks

1. **Error handling:**
   - Graceful handling of missing git
   - Handle SDK connection failures
   - Handle missing credentials

2. **Loading states:**
   - Spinner while loading project details
   - Skeleton while scanning projects
   - Progress for long operations

3. **Keyboard shortcuts:**
   - `Ctrl+1-9` - Quick switch projects
   - `Ctrl+T` - New task
   - `Ctrl+L` - Clear terminal
   - `Escape` - Back to dashboard

4. **Styling polish:**
   - Consistent spacing
   - Dark theme
   - Resize handles between panels

5. **App icon and metadata:**
   - Create app icon
   - Set app name: "Project Command Center"
   - Version number

6. **Build distributable:**
   ```bash
   npm run build
   # Creates installer in dist/
   ```

7. **Test on clean system:**
   - Install on fresh Windows
   - Verify all features work
   - Check file associations

### Success Criteria
- App is polished and professional
- Handles errors gracefully
- Can be installed from distributable

### Deliverables
- Polished application
- Windows installer

---

## Configuration Files Reference

### Environment Variables

```bash
# Required for Claude SDK with Max plan
CLAUDE_CODE_OAUTH_TOKEN=<your-token>

# Get token with:
claude setup-token
```

### App Data Location

```
Windows: %APPDATA%\project-command-center\
  ├── registry.json      # Project registry
  ├── sessions.json      # Session ID mappings
  ├── tasks.json         # Quick tasks
  └── settings.json      # App settings
```

### Default Settings

```json
{
  "rootPath": "E:\\Claude Code Projects",
  "defaultMode": "normal",
  "contextWarningThreshold": 90,
  "theme": "dark",
  "autoRefreshInterval": 300000
}
```

---

## Troubleshooting

### Log Files (First Step for Any Issue)

**Location**: `%APPDATA%\project-command-center\logs\app-YYYY-MM-DD.log`

Full path: `C:\Users\<username>\AppData\Roaming\project-command-center\logs\app-2026-02-02.log`

The file logger captures:
- Main process startup and environment
- PTY spawn/write/exit events with tabId and data
- IPC handler registration
- Renderer console messages
- Uncaught exceptions

**Always check logs first when debugging issues.**

---

### node-pty build fails
```bash
# Install Windows Build Tools (run as admin)
npm install --global windows-build-tools

# Rebuild for Electron
npx @electron/rebuild -f -w node-pty
```

**Requirements:**
- Visual Studio Build Tools with C++ workload
- Python 3.x
- Windows 10 version 1809+ (ConPTY required)

### Electron window blank
- Check log file for startup errors
- Check `npm run dev` shows no errors
- Check browser DevTools console (Ctrl+Shift+I)
- Verify preload script path is correct
- Check for CSP violations in console

### Claude SDK not connecting
1. Verify `CLAUDE_CODE_OAUTH_TOKEN` is set
2. **IMPORTANT**: Unset `ANTHROPIC_API_KEY` (can override OAuth)
3. Run `claude setup-token` to refresh token
4. Check network connectivity to `api.anthropic.com`
5. Token may have expired - re-run setup-token

### Terminal not responding
- **Check log file** for PTY spawn errors and data events
- Look for "PTY spawned successfully" or "Failed to spawn PTY" in logs
- Check IPC channels are connected in preload
- Verify PTY process spawned (look for pid in logs)
- Ensure `contextIsolation: true` in BrowserWindow
- Verify renderer uses `window.api.terminal.*` not raw ipcRenderer

### xterm.js not rendering
- Ensure `@xterm/xterm/css/xterm.css` is imported
- Check container has non-zero height
- Call `fitAddon.fit()` after container is visible
- WebGL may fail - check CanvasAddon fallback

### Git commands failing
- Verify git is installed: `git --version`
- Check PATH includes git binary
- For GitHub: verify `gh auth status` shows authenticated
- For Bitbucket: verify app password has correct scopes

### Rate limit errors
- GitHub: Check `gh api rate_limit` for remaining
- Bitbucket: Check `X-RateLimit-Remaining` header
- Increase polling interval
- Implement exponential backoff

---

## Reference Links

### Core Technologies
- [electron-vite](https://electron-vite.org/) - Build tooling
- [Electron Security](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron IPC](https://www.electronjs.org/docs/latest/tutorial/ipc)

### Terminal
- [@xterm/xterm](https://xtermjs.org/docs/) - Terminal emulator
- [node-pty](https://github.com/microsoft/node-pty) - PTY for Windows
- [@electron/rebuild](https://github.com/electron/rebuild)

### Claude SDK
- [Agent SDK Overview](https://platform.claude.com/docs/en/agent-sdk/overview)
- [Agent SDK TypeScript Reference](https://platform.claude.com/docs/en/agent-sdk/typescript)
- [Session Management](https://platform.claude.com/docs/en/agent-sdk/sessions)
- [Permissions](https://platform.claude.com/docs/en/agent-sdk/permissions)

### State & Storage
- [electron-store](https://github.com/sindresorhus/electron-store)
- [Zustand](https://zustand.docs.pmnd.rs/)
- [@dnd-kit](https://dndkit.com/)

### Git & APIs
- [simple-git](https://github.com/steveukx/git-js)
- [GitHub CLI](https://cli.github.com/manual/)
- [GitHub Actions API](https://docs.github.com/en/rest/actions)
- [Bitbucket REST API](https://developer.atlassian.com/cloud/bitbucket/rest/)
- [Bitbucket Pipelines API](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pipelines/)

### Packaging
- [electron-builder](https://www.electron.build/)
- [Windows Code Signing](https://www.electronjs.org/docs/latest/tutorial/code-signing)

---

*Start each phase by reading this document and the relevant section. Begin with "I'm starting Phase X of the Project Command Center build. Here's what I need to do..." and reference this guide.*

---

## Phase 10: Kanban Board

### Goal
Add a project-level task board with drag-and-drop status management.

### Prerequisites
- Phase 9 complete
- Core app working and polished

### Research Updates Applied
- Using **@dnd-kit** (NOT react-beautiful-dnd which is deprecated)
- Using **electron-store** for per-project board storage
- Task order stored as **array of IDs** (not position integers)
- **DragOverlay** for smooth drag experience

### Tasks

1. **Install dependencies:**
   ```bash
   npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
   ```

2. **Create data models:**
   ```typescript
   interface KanbanTask {
     id: string;
     title: string;
     description?: string;
     projectId: string;
     jiraKey?: string;
     created: string;
     updated: string;
   }

   interface KanbanColumn {
     id: string;
     title: string;
     taskIds: string[];  // Order = position, no integers needed
   }

   interface KanbanBoard {
     projectId: string;
     columns: KanbanColumn[];
     tasks: Record<string, KanbanTask>;  // Flat map for efficient lookup
   }
   ```

3. **Create KanbanBoard component** (`src/renderer/src/components/KanbanBoard.tsx`):
   ```typescript
   import {
     DndContext,
     DragOverlay,
     closestCorners,
     KeyboardSensor,
     PointerSensor,
     useSensor,
     useSensors
   } from '@dnd-kit/core';
   import {
     SortableContext,
     sortableKeyboardCoordinates,
     verticalListSortingStrategy
   } from '@dnd-kit/sortable';

   // Key implementation:
   // - DndContext wraps entire board
   // - SortableContext per column
   // - DragOverlay for dragged item preview
   // - closestCorners collision detection
   ```

4. **Create KanbanColumn component:**
   ```typescript
   import { useDroppable } from '@dnd-kit/core';

   // useDroppable for column as drop target
   // SortableContext with verticalListSortingStrategy
   ```

5. **Create KanbanCard component:**
   ```typescript
   import { useSortable } from '@dnd-kit/sortable';
   import { CSS } from '@dnd-kit/utilities';

   // useSortable for draggable + droppable
   // CSS.Transform for smooth animation
   ```

6. **Board storage** (`src/main/services/kanban-storage.ts`):
   ```typescript
   import Store from 'electron-store';
   import path from 'path';
   import { app } from 'electron';

   const boardsDir = path.join(app.getPath('userData'), 'boards');

   function getBoardStore(projectId: string): Store<KanbanBoard> {
     return new Store<KanbanBoard>({
       name: projectId,
       cwd: boardsDir,
       defaults: {
         projectId,
         columns: [
           { id: 'todo', title: 'To Do', taskIds: [] },
           { id: 'in_progress', title: 'In Progress', taskIds: [] },
           { id: 'review', title: 'Review', taskIds: [] },
           { id: 'done', title: 'Done', taskIds: [] }
         ],
         tasks: {}
       }
     });
   }
   ```

7. **Drag handlers:**
   ```typescript
   const handleDragEnd = (event: DragEndEvent) => {
     const { active, over } = event;
     if (!over) return;

     if (sourceColumn.id === destColumn.id) {
       // Reorder within column - splice array
       reorderColumn(projectId, columnId, newTaskIds);
     } else {
       // Move between columns
       moveTask(projectId, taskId, sourceColumnId, destColumnId, destIndex);
     }
   };
   ```

8. **Jira integration (optional):**
   - Fetch tasks from Jira project if configured
   - Use existing Atlassian MCP or REST API
   - Map Jira statuses to Kanban columns
   - Two-way sync (move in Kanban → update Jira)

9. **UI integration:**
   - "Board" tab in project details
   - Keyboard shortcut: `Ctrl+B` to toggle
   - Add task button per column
   - Click task to edit details modal

### Key Implementation Notes
- Tasks stored in flat `Record<string, KanbanTask>` for O(1) lookup
- Columns store only `taskIds: string[]` - array order IS position
- Moving task = remove ID from source array, insert at dest index
- Use `closestCorners` collision detection for columns

### Success Criteria
- Can create tasks on board
- Drag-and-drop works smoothly (with DragOverlay)
- Tasks persist per project
- Reordering within column works
- Moving between columns works

### Deliverables
- Working Kanban board with @dnd-kit
- Per-project board storage in electron-store
- (Optional) Jira integration

---

## Phase 11: CI/CD Visualizer

### Goal
Add a visual pipeline showing branch states and deployment status across environments.

### Prerequisites
- Phase 10 complete
- Git/PR integration working (Phase 8)

### Research Updates Applied
- **GitHub Actions**: Use gh CLI (`gh run list`, `gh run view`)
- **Bitbucket Pipelines**: REST API with step-level status
- **Polling**: 60s for active project, 5min for background
- **Rate limits**: GitHub 5000/hour, Bitbucket 1000/hour

### Tasks

1. **Create data models:**
   ```typescript
   interface PipelineStage {
     name: string;
     branch?: string;
     status: 'success' | 'failure' | 'running' | 'pending' | 'unknown';
     lastRun?: Date;
     commitSha?: string;
     url?: string;
   }

   interface WorkflowJob {
     name: string;
     status: string;
     conclusion: string | null;
     steps: Array<{ name: string; status: string; conclusion: string | null }>;
   }

   interface CICDPipeline {
     projectId: string;
     stages: PipelineStage[];
     source: 'github' | 'bitbucket';
   }
   ```

2. **Extend GitHubService with workflow methods:**
   ```typescript
   export class GitHubService {
     async listWorkflowRuns(repoPath: string, branch: string, limit = 5): Promise<WorkflowRun[]> {
       const { stdout } = await execAsync(
         `gh run list --branch "${branch}" --limit ${limit} --json databaseId,name,status,conclusion,url,createdAt`,
         { cwd: repoPath }
       );
       return JSON.parse(stdout);
     }

     async getWorkflowJobs(repoPath: string, runId: number): Promise<WorkflowJob[]> {
       const { stdout } = await execAsync(
         `gh run view ${runId} --json jobs`,
         { cwd: repoPath }
       );
       return JSON.parse(stdout).jobs;
     }
   }
   ```

3. **Extend BitbucketService with pipeline methods:**
   ```typescript
   export class BitbucketService {
     async listPipelines(workspace: string, repoSlug: string, limit = 10): Promise<BitbucketPipeline[]> {
       const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pipelines/?pagelen=${limit}&sort=-created_on`;
       // ... fetch and map response
     }

     async getPipelineSteps(workspace: string, repoSlug: string, pipelineUuid: string): Promise<PipelineStep[]> {
       const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pipelines/${pipelineUuid}/steps/`;
       // ... fetch and map response
     }

     async getPipelinesForBranch(workspace: string, repoSlug: string, branch: string): Promise<BitbucketPipeline[]> {
       // Bitbucket API doesn't support branch filtering - filter client-side
       const pipelines = await this.listPipelines(workspace, repoSlug, 30);
       return pipelines.filter(p => p.target.ref_name === branch).slice(0, 5);
     }
   }
   ```

4. **Create CICDService** (`src/main/services/cicd-service.ts`):
   ```typescript
   export class CICDService {
     async getPipelineStatus(projectPath: string, branches: string[]): Promise<PipelineStage[]> {
       const repoType = gitService.detectRepoType(await gitService.getRemoteUrl(projectPath));

       const stages: PipelineStage[] = [];
       for (const branch of branches) {
         if (repoType === 'github') {
           const runs = await githubService.listWorkflowRuns(projectPath, branch, 1);
           stages.push(this.mapGitHubRun(runs[0], branch));
         } else if (repoType === 'bitbucket') {
           const runs = await bitbucketService.getPipelinesForBranch(workspace, repo, branch);
           stages.push(this.mapBitbucketRun(runs[0], branch));
         }
       }
       return stages;
     }
   }
   ```

5. **Create CICDVisualizer component:**
   ```typescript
   // Horizontal flow diagram: Local → Feature → Dev → Master → Production
   // Color-coded circles:
   //   - Green: success
   //   - Red: failure
   //   - Yellow/Spinner: running
   //   - Gray: pending/unknown
   // Connecting arrows between stages
   // Click to open in browser
   ```

6. **Polling strategy:**
   ```typescript
   const POLLING_INTERVALS = {
     ACTIVE_PROJECT: 60_000,      // 1 minute when visible
     BACKGROUND_PROJECT: 300_000,  // 5 minutes for inactive
     MINIMUM_BETWEEN_REQUESTS: 1000  // Debounce
   };

   // Check rate limit before polling
   async function checkGitHubRateLimit(): Promise<{ remaining: number; reset: Date }> {
     const { stdout } = await execAsync('gh api rate_limit');
     const data = JSON.parse(stdout);
     return { remaining: data.rate.remaining, reset: new Date(data.rate.reset * 1000) };
   }
   ```

7. **Environment configuration:**
   ```typescript
   interface EnvironmentConfig {
     name: string;
     branch: string;
     deployUrl?: string;
   }

   const defaultStages: EnvironmentConfig[] = [
     { name: 'Local', branch: '' },
     { name: 'Feature', branch: '' },  // Current branch
     { name: 'Dev', branch: 'dev' },
     { name: 'Master', branch: 'master' },
     { name: 'Production', branch: 'production' }
   ];
   ```

8. **Per-project configuration:**
   - Store in project registry (electron-store)
   - Allow customizing stage names and branches
   - Some projects: `dev → staging → prod`
   - Others: `main → production`

### Rate Limit Considerations
- **GitHub**: 5,000 requests/hour authenticated
- **Bitbucket**: 1,000 requests/hour (scales with workspace size)
- Cache responses, respect `X-RateLimit-Remaining` header
- Back off when approaching limits

### Success Criteria
- Visual pipeline renders correctly
- Status colors reflect actual CI state
- GitHub Actions integration works
- Bitbucket Pipelines integration works
- Click stage opens in browser
- Polling doesn't hit rate limits

### Deliverables
- Working CI/CD visualizer
- GitHub Actions integration via gh CLI
- Bitbucket Pipelines integration via REST API
- Configurable stages per project
- Rate-limit aware polling
