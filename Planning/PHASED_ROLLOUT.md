# Project Command Center - Phased Rollout Plan

*Last Updated: 2026-02-02*

---

## Rollout Philosophy

Each phase produces a **usable, testable slice** of the application. We don't move to the next phase until the current phase is working correctly.

### The Process for Every Phase

```
┌─────────────────────────────────────────────────────────────────────────┐
│  1. PLANNING                                                            │
│     - Review phase requirements                                         │
│     - Identify potential blockers                                       │
│     - Claude confirms understanding before building                     │
├─────────────────────────────────────────────────────────────────────────┤
│  2. BUILDING                                                            │
│     - Claude implements the phase                                       │
│     - Code follows existing patterns and conventions                    │
│     - Claude runs build/lint as it works                                │
│     - ADD LOGGING for all new services and IPC handlers (see below)    │
├─────────────────────────────────────────────────────────────────────────┤
│  3. CLAUDE E2E TESTING                                                  │
│     - Claude tests all success criteria                                 │
│     - Claude documents any issues found                                 │
│     - Claude fixes issues before handoff                                │
│     - Claude provides TEST REPORT                                       │
│     - VERIFY logs capture key events for debugging                      │
├─────────────────────────────────────────────────────────────────────────┤
│  4. USER TESTING                                                        │
│     - User follows testing instructions                                 │
│     - User notes issues and feedback                                    │
│     - User confirms phase is working or reports blockers                │
│     - User can check logs at %APPDATA%\project-command-center\logs\     │
├─────────────────────────────────────────────────────────────────────────┤
│  5. REFINEMENT                                                          │
│     - Address user feedback                                             │
│     - Fix any bugs found during user testing                            │
│     - User re-tests until satisfied                                     │
│     - Phase is COMPLETE when user signs off                             │
└─────────────────────────────────────────────────────────────────────────┘
```

### Logging Requirements (ALL Phases)

Every phase must include comprehensive logging for debugging and testing. The file logger (`app/src/main/file-logger.ts`) established in Phase 1 must be used consistently.

**Log Location:** `%APPDATA%\project-command-center\logs\app-YYYY-MM-DD.log`

**What to Log:**

| Category | Log Level | What to Capture |
|----------|-----------|-----------------|
| Service initialization | INFO | Service name, configuration, dependencies |
| IPC handlers | DEBUG | Handler registration, incoming requests with params |
| External API calls | INFO | Request sent, response status, errors |
| State changes | DEBUG | Before/after for significant state transitions |
| User actions | DEBUG | Button clicks, selections, mode changes |
| Errors | ERROR | Full error with stack, context, and recovery attempts |
| Performance | DEBUG | Long operations (>1s) with timing |

**Logging Pattern:**
```typescript
import { createFileLogger } from './file-logger'

const log = createFileLogger('ServiceName')

// Examples:
log.info('Service started', { config: { ... } })
log.debug('IPC handler called', { method, params })
log.error('Failed to fetch data', { error: err.message, stack: err.stack })
```

**Phase-Specific Logging Requirements:**

| Phase | Must Log |
|-------|----------|
| 2 | SDK connection, auth status, session create/resume, streaming events |
| 3a | Storage init, project scan results, file watcher events |
| 3b | Tree render, expand/collapse, selection changes |
| 3c | Project activation, session switching, cwd changes |
| 4a | Mode changes, context gauge updates, clear context |
| 4b | Task CRUD operations, persistence load/save |
| 5a | Git operations, status fetch, refresh triggers |
| 5b | GitHub API calls, auth status, PR fetch results |
| 5c | Bitbucket API calls, credential validation, PR fetch results |
| 6 | Keyboard shortcuts triggered, build/package steps |

**Testing Logs:**
- During E2E testing, verify logs capture the flow of operations
- After user testing, review logs to understand any reported issues
- Logs should tell the story of what happened without needing to reproduce

---

## Phase Summary

| Phase | Name | What You Get | Dependencies |
|-------|------|--------------|--------------|
| **1** | App Shell | Three-column layout, Claude + Terminal tabs | None |
| **2** | Claude Integration | Agent SDK, streaming, session persistence | Phase 1 |
| **3a** | Storage & State | Data layer, project scanner | Phase 2 |
| **3b** | Project Tree | Left column with project hierarchy | Phase 3a |
| **3c** | Project Activation | Switch projects, Project Details panel | Phase 3b |
| **4a** | Session Controls | Mode toggle, context gauge | Phase 3c |
| **4b** | Quick Tasks | Global todo list in right column | Phase 4a |
| **5a** | Git Status | Branch, uncommitted, ahead/behind | Phase 4b |
| **5b** | GitHub PRs | PR list via gh CLI | Phase 5a |
| **5c** | Bitbucket PRs | PR list via REST API | Phase 5b |
| **6** | Polish & Package | Error handling, shortcuts, installer | Phase 5c |
| **7** | Kanban Board *(optional)* | Per-project task boards | Phase 6 |
| **8** | CI/CD Visualizer *(optional)* | Pipeline status visualization | Phase 6 |

### Context Window Strategy

Heavy phases are split into mini-phases to avoid auto-compaction:
- **Phase 3** (3a → 3b → 3c): Fresh context after each
- **Phase 4** (4a → 4b): Fresh context after each
- **Phase 5** (5a → 5b → 5c): Fresh context after each

Each sub-phase ends with user approval before starting fresh context for the next.

---

## Layout Reference

All phases build on this three-column structure established in Phase 1:

```
┌──────────────┬─────────────────────────────────┬──────────────────┐
│ LEFT COLUMN  │ CENTER COLUMN                   │ RIGHT COLUMN     │
│ (collapsible)│ (tabbed workspace)              │ (controls)       │
├──────────────┼─────────────────────────────────┼──────────────────┤
│              │  [Claude] [Terminal] [+]        │ [Details][Tasks] │
│  Projects    │ ──────────────────────────────  │ ─────────────────│
│  (Phase 3b)  │                                 │  Project Details │
│              │  $ claude                       │  (Phase 3c)      │
│  ├─ HAAS     │  │                              │                  │
│  │  ├─ CIA ● │  │  Welcome back. You were     │  Quick Tasks     │
│  │  └─ Data  │  │  working on the metrics...  │  (Phase 4b)      │
│  ├─ MCP      │  │                              │ ─────────────────│
│  └─ Career   │  │                              │  Mode Toggle     │
│              │  │                              │  (Phase 4a)      │
│  ● active    │                                 │                  │
│  ○ session   │                                 │  Context Gauge   │
│              │                                 │  (Phase 4a)      │
│ ─────────────│                                 │ ─────────────────│
│              │                                 │  Git/PR Info     │
│  [FUTURE]    │                                 │  (Phase 5)       │
│              │                                 │ ─────────────────│
│              │                                 │  [⚙ Settings]    │
├──────────────┴─────────────────────────────────┴──────────────────┤
│  [« Hide]              Project Name • branch • status             │
└───────────────────────────────────────────────────────────────────┘
```

### Center Column Tabs
- **Claude tab**: Claude Code session for active project (spawns `claude` CLI in Phase 1, upgrades to Agent SDK in Phase 2)
- **Terminal tab**: Raw PowerShell in the same working directory
- **[+] button**: Add additional terminal tabs (future)

### Right Column Structure
- **Mini-tab bar**: [Details] [Tasks] for switching top section content
- **Top section**: Project Details OR Quick Tasks (toggled by mini-tabs)
- **Middle section**: Mode Toggle + Context Gauge (session controls)
- **Bottom section**: Git/PR Info + Settings button

---

# Phase 1: App Shell

## Goal
Create the three-column layout with embedded terminals (Claude + raw shell) in the center.

## What You Will See
- Electron window with three-column layout
- Left column: Empty placeholder with "Projects" header (collapsible)
- Center column: Tab bar with **[Claude]** and **[Terminal]** tabs
  - Claude tab: Spawns `claude` CLI (basic CLI integration)
  - Terminal tab: Raw PowerShell
- Right column: Empty placeholder with "Controls" header
- Status bar at bottom with collapse toggle
- Both terminals work - can type commands and see output

## What You Will NOT See (Future Phases)
- No Agent SDK integration (Phase 2) - just basic CLI spawn
- No project tree (Phase 3b)
- No project-based working directory (Phase 3c) - uses app directory
- No mode toggle or context gauge (Phase 4)
- No git status or PR info (Phase 5)

## Technical Implementation

### What Gets Built
- Electron + React 19 + TypeScript project with electron-vite
- Three-column CSS layout (CSS Grid or Flexbox)
- Collapsible left column with toggle
- Tab bar component with Claude and Terminal tabs
- xterm.js terminal with WebGL rendering (Canvas fallback)
- node-pty for shell integration
- PTY manager supporting multiple terminals
- Secure IPC bridge (preload scripts)
- Status bar component

### Component Structure
```
App
├── LeftColumn (collapsible)
│   └── Placeholder ("Projects will appear here")
├── CenterColumn
│   ├── TabBar
│   │   ├── Tab ("Claude") - active by default
│   │   ├── Tab ("Terminal")
│   │   └── AddTabButton (disabled for now)
│   └── TerminalPanel (xterm.js)
│       └── Renders active tab's terminal
├── RightColumn
│   └── Placeholder ("Controls will appear here")
└── StatusBar
    └── CollapseToggle
```

### Terminal Architecture
```
Main Process:
├── PTYManager
│   ├── terminals: Map<tabId, IPty>
│   ├── create(tabId, shell, cwd) → spawns PTY
│   ├── write(tabId, data) → sends to PTY
│   ├── resize(tabId, cols, rows)
│   └── destroy(tabId)
│
Renderer Process:
├── useTerminal(tabId) hook
│   ├── Manages xterm.js instance
│   ├── Subscribes to PTY data via IPC
│   └── Handles resize events
```

### Tab Configuration (Phase 1)
| Tab | Shell Command | Working Directory |
|-----|---------------|-------------------|
| Claude | `claude` | App directory |
| Terminal | `powershell.exe` | App directory |

*Note: Working directory changes to active project in Phase 3c*

### Prerequisites
- Windows 10 version 1809+ (required for ConPTY)
- Node.js 18+
- Visual Studio Build Tools (for node-pty)
- Python 3.x
- Claude Code CLI installed (`claude --version` works)

---

### Testing Instructions for Phase 1

#### Claude E2E Test Report Template
```markdown
## Phase 1 E2E Test Report

### Build
- [ ] `npm install` completes without errors
- [ ] `npm run dev` starts without errors
- [ ] No TypeScript errors
- [ ] node-pty native module compiles successfully

### Layout
- [ ] Three columns visible
- [ ] Left column shows placeholder
- [ ] Center column has tab bar and terminal
- [ ] Right column shows placeholder
- [ ] Status bar at bottom

### Left Column
- [ ] "Projects" header visible
- [ ] Collapse toggle works (« Hide / »)
- [ ] Column collapses to thin strip or hides
- [ ] Column expands back

### Center Column - Tab Bar
- [ ] Tab bar visible with [Claude] and [Terminal] tabs
- [ ] Claude tab is active/selected by default
- [ ] Clicking Terminal tab switches to raw shell
- [ ] Clicking Claude tab switches back
- [ ] Active tab visually highlighted

### Claude Tab
- [ ] Terminal renders with dark theme
- [ ] Cursor visible and blinking
- [ ] `claude` CLI launches automatically
- [ ] Claude welcome message appears
- [ ] Can type a message and get Claude response
- [ ] Colors/ANSI codes render correctly

### Terminal Tab
- [ ] Switches to PowerShell
- [ ] Can type text
- [ ] Commands execute (try: `echo hello`, `dir`, `whoami`)
- [ ] Output displays correctly
- [ ] Colors/ANSI codes render

### Both Terminals
- [ ] Each terminal resizes when window resizes
- [ ] Switching tabs preserves terminal state (scroll position, history)
- [ ] No crashes when switching rapidly

### Right Column
- [ ] "Controls" header visible
- [ ] Placeholder text visible

### Status Bar
- [ ] Visible at bottom
- [ ] Collapse toggle present

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Start the app**
   - Navigate to `app/` directory
   - Run `npm run dev`
   - Window should open with three columns

2. **Test the layout**
   - Left column: Should say "Projects" with placeholder
   - Center: Tab bar with [Claude] and [Terminal] tabs
   - Right column: Should say "Controls" with placeholder
   - Bottom: Status bar

3. **Test collapse**
   - Click `[« Hide]` in status bar or left column
   - Left column should collapse
   - Click `[»]` to expand

4. **Test the Claude tab (should be active by default)**
   - Claude CLI should auto-launch
   - Type "Hello, can you hear me?" and press Enter
   - Claude should respond
   - Try a simple request like "What is 2+2?"

5. **Test the Terminal tab**
   - Click [Terminal] tab
   - Should switch to PowerShell
   - Type `echo hello` and press Enter → should print "hello"
   - Type `dir` → should list files

6. **Test tab switching**
   - Switch back to Claude tab
   - Previous Claude conversation should still be visible
   - Switch to Terminal tab
   - Previous commands should still be in history

7. **Test resizing**
   - Resize window → both terminals should resize
   - Make window very small → terminals should handle gracefully

**Report Format:**
```markdown
## Phase 1 User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Feedback
- (any UX or design feedback)

### Phase 1 Approved: YES / NO
```

---

# Phase 2: Claude Integration

## Goal
Connect Claude Agent SDK to the embedded terminal.

## What You Will See
- Same three-column layout from Phase 1
- Can chat with Claude in the terminal
- Claude responds in streaming text
- Session persists across app restarts
- Claude remembers previous conversation

## What You Will NOT See (Future Phases)
- No project tree (Phase 3b) - just one "global" session
- No mode switching or context gauge (Phase 4)
- No git/PR info (Phase 5)
- Cannot switch between projects (Phase 3c)

## Technical Implementation

### What Gets Built
- Claude Agent SDK integration
- Session management (SDK stores in ~/.claude/)
- App-level session registry
- Streaming output to terminal
- OAuth token authentication (Max plan)

### Prerequisites
- Phase 1 complete
- `CLAUDE_CODE_OAUTH_TOKEN` environment variable set
- Claude Max subscription (or API key fallback)

---

### Testing Instructions for Phase 2

#### Claude E2E Test Report Template
```markdown
## Phase 2 E2E Test Report

### SDK Connection
- [ ] SDK initializes without errors
- [ ] OAuth token is recognized OR API key fallback works
- [ ] No 401 errors in console

### Chat Functionality
- [ ] Can send a message to Claude
- [ ] Response streams in real-time
- [ ] Complete response displays correctly
- [ ] Can have multi-turn conversation
- [ ] Claude remembers earlier messages in conversation

### Session Persistence
- [ ] Close and reopen app
- [ ] Previous session context is restored
- [ ] Can continue conversation where left off

### Error Handling
- [ ] Graceful handling if token invalid
- [ ] Graceful handling if network unavailable

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**Setup:**
- Ensure `CLAUDE_CODE_OAUTH_TOKEN` is set in environment
- Or have `ANTHROPIC_API_KEY` as fallback

**What to Test:**

1. **Basic chat**
   - Start the app
   - Type a message like "Hello, can you hear me?"
   - Claude should respond

2. **Multi-turn conversation**
   - Ask Claude "What is 2+2?"
   - Then ask "And what's that times 3?"
   - Claude should remember the context (answer: 12)

3. **Session persistence**
   - Have a conversation about a specific topic
   - Close the app completely
   - Reopen the app
   - Ask "What were we talking about?"
   - Claude should remember

4. **Tool usage (basic)**
   - Ask Claude to "list the files in this directory"
   - Claude should use Bash tool and show files

**Known Limitations:**
- There's no way to switch projects - you're in one session
- No mode toggle or context gauge
- Working directory is app directory, not a specific project

**Report Format:**
```markdown
## Phase 2 User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Feedback
- (any UX or design feedback)

### Phase 2 Approved: YES / NO
```

---

# Phase 3a: Storage & State

## Goal
Build the data layer: persistent storage, React state management, and project discovery.

## What You Will See
- Nothing visible yet - this is infrastructure
- Console logs showing projects discovered
- Data persisting in `%APPDATA%/project-command-center/`

## What You Will NOT See
- No UI changes from Phase 2
- Project tree comes in Phase 3b
- Project activation comes in Phase 3c

## Technical Implementation

### What Gets Built
- electron-store configuration with schema
- Zustand store for React state
- Project scanner service
- chokidar file watcher for new projects
- IPC handlers for storage operations

### Prerequisites
- Phase 2 complete

---

### Testing Instructions for Phase 3a

#### Claude E2E Test Report Template
```markdown
## Phase 3a E2E Test Report

### Storage Layer
- [ ] electron-store initializes without errors
- [ ] Config file created in %APPDATA%/project-command-center/
- [ ] Can read/write settings via IPC
- [ ] Data persists after restart

### Project Scanner
- [ ] Scanner finds projects in root path
- [ ] Correctly identifies project markers (.git, package.json, CLAUDE.md)
- [ ] Skips node_modules, .git, dist, build
- [ ] Returns project list to renderer

### File Watcher
- [ ] chokidar starts without errors
- [ ] New project folder detected (create test folder with .git)
- [ ] Event fires to update registry

### Zustand Store
- [ ] Store initializes
- [ ] Can load registry from main process
- [ ] State updates propagate

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Storage created**
   - Open `%APPDATA%/project-command-center/`
   - Should see config files

2. **Projects discovered**
   - Open DevTools (Ctrl+Shift+I)
   - Check console for "Projects found: X" or similar
   - Count should match your actual projects

3. **Persistence**
   - Close app
   - Reopen
   - Same project count in console

**Known Limitations:**
- No visual UI for projects yet (Phase 3b)
- Just verifying the data layer works

**Report Format:**
```markdown
## Phase 3a User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 3a Approved: YES / NO
```

---

# Phase 3b: Project Tree

## Goal
Populate the left column with the project tree.

## What You Will See
- Left column now shows folder hierarchy
- Your projects listed under root path
- Visual indicators: ● = active, ○ = has session
- Click to expand/collapse folders
- Click project to select (highlight)
- No activation yet - just the tree

## What You Will NOT See
- No project activation (Phase 3c)
- No session switching (Phase 3c)
- No mode toggle or context gauge (Phase 4)

## Technical Implementation

### What Gets Built
- ProjectTree component (replaces placeholder)
- TreeNode component (recursive)
- Selection state in Zustand
- Expand/collapse state

### Prerequisites
- Phase 3a complete

---

### Testing Instructions for Phase 3b

#### Claude E2E Test Report Template
```markdown
## Phase 3b E2E Test Report

### Project Tree
- [ ] Tree appears in left column
- [ ] Replaces placeholder text
- [ ] Projects listed in hierarchy
- [ ] Folders expandable/collapsible
- [ ] Project names display correctly

### Selection
- [ ] Click project → highlights
- [ ] Only one project selected at a time
- [ ] Selection state persists during session

### Session Indicators
- [ ] ● shows for active session (if any)
- [ ] ○ shows for projects with saved sessions
- [ ] No indicator for never-used projects

### Collapse Still Works
- [ ] Left column still collapsible
- [ ] Tree hidden when collapsed
- [ ] Tree shows when expanded

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Project listing**
   - Your projects should appear in left column
   - Folder hierarchy should be correct
   - Can expand/collapse folders

2. **Selection**
   - Click a project → should highlight
   - Click another → first deselects

3. **Collapse**
   - Collapse left column
   - Expand again
   - Tree should still be there

**Known Limitations:**
- Clicking does nothing except highlight
- No activation (Phase 3c)
- Terminal still shows global session

**Report Format:**
```markdown
## Phase 3b User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 3b Approved: YES / NO
```

---

# Phase 3c: Project Activation

## Goal
Enable session-per-project switching and display Project Details panel.

## What You Will See
- Double-click project in tree → activates it
- Terminal switches to that project's Claude session
- Working directory set to project path
- Status bar shows active project name
- Switching projects switches Claude sessions
- Sessions persist per project
- **Right column shows Project Details panel:**
  - Project name and path
  - Session info (active/inactive)
  - Action buttons: Open in VS Code, Open in Explorer

## What You Will NOT See (Future Phases)
- No mode toggle or context gauge (Phase 4a)
- No Quick Tasks (Phase 4b)
- No git status (Phase 5a)
- No PR information (Phase 5b/5c)

## Technical Implementation

### What Gets Built
- Project activation handler (double-click)
- Session-per-project management
- Session registry (maps project ID → session ID)
- Status bar project display
- Working directory switching
- **ProjectDetails component** in right column
- Mini-tab bar scaffold (Details tab only, Tasks disabled)

### Component Structure (Right Column after 3c)
```
RightColumn
├── MiniTabBar
│   ├── Tab ("Details") - active
│   └── Tab ("Tasks") - disabled placeholder
├── TopSection
│   └── ProjectDetails
│       ├── ProjectName
│       ├── ProjectPath
│       ├── SessionStatus (active/inactive)
│       └── ActionButtons
│           ├── OpenInVSCode
│           └── OpenInExplorer
├── Divider
├── MiddleSection
│   └── Placeholder ("Session controls coming in Phase 4a")
├── Divider
└── BottomSection
    └── Placeholder ("Git/PR info coming in Phase 5")
```

### Prerequisites
- Phase 3b complete

---

### Testing Instructions for Phase 3c

#### Claude E2E Test Report Template
```markdown
## Phase 3c E2E Test Report

### Project Activation
- [ ] Double-click project → activates
- [ ] Terminal shows new/resumed session
- [ ] Status bar shows project name

### Working Directory
- [ ] Ask Claude "pwd" or "what directory?" → correct project path
- [ ] Claude's file operations happen in project directory

### Session Per Project
- [ ] Activate Project A, tell Claude something unique
- [ ] Activate Project B, tell Claude something different
- [ ] Go back to Project A
- [ ] Claude remembers Project A context (not B's)

### Session Persistence
- [ ] Close app with active project
- [ ] Reopen app
- [ ] Reactivate same project
- [ ] Claude has previous context

### Status Bar
- [ ] Shows active project name
- [ ] Updates when switching projects

### Project Details Panel (Right Column)
- [ ] Mini-tab bar visible with [Details] and [Tasks] tabs
- [ ] Tasks tab is disabled/grayed out
- [ ] Details tab is active by default
- [ ] Project name displays correctly
- [ ] Project path displays correctly
- [ ] Session status shows (active/inactive)
- [ ] "Open in VS Code" button works
- [ ] "Open in Explorer" button works
- [ ] Details update when switching projects

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Activation**
   - Double-click a project in tree
   - Terminal should show Claude session
   - Ask "what directory am I in?" → should show project path

2. **Multi-project workflow**
   - Activate Project A
   - Say "Remember: we're working on the login feature"
   - Activate Project B (double-click different project)
   - Say "Remember: we're working on the dashboard"
   - Go back to Project A (double-click)
   - Ask "What are we working on?" → should say "login feature"

3. **Persistence**
   - Work in a project
   - Close app
   - Reopen, double-click same project
   - Context should be restored

4. **Status bar**
   - Check that project name appears in status bar
   - Switch projects, name should update

5. **Project Details panel (right column)**
   - Mini-tab bar at top: [Details] [Tasks]
   - Tasks tab should be disabled/grayed out
   - Project name and path display correctly
   - Click "Open in VS Code" → VS Code opens to project
   - Click "Open in Explorer" → File Explorer opens to project
   - Switch projects → Details update

**Known Limitations:**
- No mode toggle (Phase 4a)
- No context gauge (Phase 4a)
- No Quick Tasks (Phase 4b) - tab is disabled
- No git status (Phase 5a)
- No PRs (Phase 5b/5c)

**Report Format:**
```markdown
## Phase 3c User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 3c Approved: YES / NO
```

---

# Phase 4a: Session Controls

## Goal
Add mode toggle and context gauge to the right column.

## What You Will See
- Right column now has middle section with:
  - **Mode Toggle**: Radio buttons for Normal, Plan, Bypass Permissions
  - **Context Gauge**: Visual bar showing context usage (green/yellow/red)
  - **Clear Context button**
  - **Settings button** at bottom
- Mode changes affect Claude's behavior immediately
- Context gauge updates as you chat
- Top section still has Project Details from Phase 3c

## What You Will NOT See
- No Quick Tasks yet (Phase 4b)
- No git status (Phase 5a)
- No PR information (Phase 5b/5c)

## Technical Implementation

### What Gets Built
- ModeToggle component (radio buttons)
- ContextGauge component (progress bar)
- SDK permission mode integration via `q.setPermissionMode()`
- Context tracking from SDK result messages
- ClearContextButton (starts new session)
- Settings button (opens modal - basic for now)

### Component Structure (Right Column after 4a)
```
RightColumn
├── MiniTabBar
│   ├── Tab ("Details") - active
│   └── Tab ("Tasks") - disabled until 4b
├── TopSection (from Phase 3c)
│   └── ProjectDetails
├── Divider
├── MiddleSection ("Session Controls")
│   ├── ModeToggle
│   │   ├── RadioButton ("Normal")
│   │   ├── RadioButton ("Plan")
│   │   └── RadioButton ("Bypass Permissions")
│   ├── Divider
│   ├── ContextGauge
│   │   ├── ProgressBar
│   │   └── PercentageText
│   └── ClearContextButton
├── Divider
├── BottomSection
│   ├── Placeholder (for Git/PR - Phase 5)
│   └── SettingsButton
```

### Prerequisites
- Phase 3c complete

---

### Testing Instructions for Phase 4a

#### Claude E2E Test Report Template
```markdown
## Phase 4a E2E Test Report

### Right Column Layout
- [ ] Mode toggle section visible
- [ ] Context gauge section visible
- [ ] Settings button at bottom
- [ ] Project Details still visible at top

### Mode Toggle
- [ ] Three radio buttons visible (Normal, Plan, Bypass)
- [ ] Can select each mode
- [ ] Selection persists visually

### Mode Behavior
- [ ] Normal mode: Claude asks permission for edits
- [ ] Plan mode: Claude plans but doesn't execute
- [ ] Bypass mode: Claude auto-approves (test carefully)
- [ ] Mode change takes effect immediately

### Context Gauge
- [ ] Gauge visible with progress bar
- [ ] Percentage text shows
- [ ] Updates after Claude responses
- [ ] Color changes based on usage:
  - [ ] Green at low usage
  - [ ] Yellow at ~70-90%
  - [ ] Red at 90%+

### Clear Context
- [ ] Button visible
- [ ] Click triggers context clear flow
- [ ] New session starts

### Settings Button
- [ ] Button visible
- [ ] Click opens settings (even if minimal)

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Mode toggle**
   - Default should be "Normal"
   - Click "Plan" → ask Claude to create a file → should plan only
   - Click "Normal" → ask Claude to create a file → should ask permission
   - Click "Bypass" → ask Claude to create a file → should auto-approve (careful!)

2. **Context gauge**
   - Have a conversation
   - Watch gauge increase
   - Colors should shift as usage grows

3. **Clear context**
   - Fill up some context
   - Click "Clear Context"
   - Should start fresh session

4. **Settings**
   - Click settings button
   - Something should open (even if basic)

**Report Format:**
```markdown
## Phase 4a User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 4a Approved: YES / NO
```

---

# Phase 4b: Quick Tasks

## Goal
Add Quick Tasks panel to the right column, accessible via mini-tab.

## What You Will See
- Mini-tab bar at top of right column: [Details] [Tasks]
- Clicking [Tasks] shows Quick Tasks panel
- Quick Tasks is a simple todo list:
  - Checkbox items
  - Click to toggle done
  - Add new task button
  - Tasks persist globally (not per-project)
- Clicking [Details] switches back to Project Details

## What You Will NOT See
- No git status (Phase 5a)
- No PR information (Phase 5b/5c)

## Technical Implementation

### What Gets Built
- MiniTabBar component for right column top section
- QuickTasks component
- Task data model and storage (electron-store)
- Add/toggle/delete task functionality

### Data Model
```typescript
interface QuickTask {
  id: string;
  text: string;
  done: boolean;
  created: string; // ISO date
}
```

### Storage
- Location: `%APPDATA%/project-command-center/tasks.json`
- Auto-save on changes
- Load on app start

### Component Structure (Right Column after 4b)
```
RightColumn
├── MiniTabBar
│   ├── Tab ("Details")
│   └── Tab ("Tasks")
├── TopSection (switched by mini-tabs)
│   ├── ProjectDetails (when Details active)
│   └── QuickTasks (when Tasks active)
│       ├── TaskList
│       │   └── TaskItem (checkbox + text)
│       └── AddTaskButton
├── Divider
├── MiddleSection ("Session Controls")
│   └── (same as 4a)
├── Divider
├── BottomSection
│   └── (same as 4a)
```

### Prerequisites
- Phase 4a complete

---

### Testing Instructions for Phase 4b

#### Claude E2E Test Report Template
```markdown
## Phase 4b E2E Test Report

### Mini-Tab Bar
- [ ] [Details] and [Tasks] tabs visible
- [ ] Details is active by default
- [ ] Clicking Tasks switches to Quick Tasks view
- [ ] Clicking Details switches back to Project Details
- [ ] Active tab visually highlighted

### Quick Tasks Panel
- [ ] Task list visible when Tasks tab active
- [ ] Add task button visible
- [ ] Empty state shows helpful message

### Task Management
- [ ] Can add a new task
- [ ] Task appears in list
- [ ] Can check/uncheck task (toggle done)
- [ ] Completed tasks show strikethrough
- [ ] Can delete task (if implemented)

### Persistence
- [ ] Add some tasks
- [ ] Close app completely
- [ ] Reopen app
- [ ] Tasks still there

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Mini-tab switching**
   - Click [Tasks] tab → Quick Tasks panel appears
   - Click [Details] tab → Project Details reappears
   - Mode toggle and context gauge stay visible (middle section)

2. **Add tasks**
   - Click add task button
   - Type task text
   - Task appears in list

3. **Toggle tasks**
   - Click checkbox → task marked done (strikethrough)
   - Click again → task marked undone

4. **Persistence**
   - Add a few tasks
   - Close app (completely quit)
   - Reopen app
   - Click [Tasks] tab
   - Tasks should still be there

**Report Format:**
```markdown
## Phase 4b User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 4b Approved: YES / NO
```

---

# Phase 5a: Git Status

## Goal
Add git status to the right column for the active project.

## What You Will See
- Right column now includes Git Status section:
  - Current branch name
  - Uncommitted changes count
  - Staged changes count
  - Ahead/behind remote
- Refresh button
- "Not a git repo" for non-git projects

## What You Will NOT See
- No PR information yet (Phase 5b/5c)

## Technical Implementation

### What Gets Built
- GitService with simple-git library
- GitStatus component in right column
- Refresh handler
- Error handling for non-git projects

### Right Column Now Has
```
RightColumn
├── ModeToggle
├── ContextGauge
├── Divider
├── GitStatus (NEW)
│   ├── BranchName
│   ├── ChangeCounts
│   ├── AheadBehind
│   └── RefreshButton
├── Divider
├── FuturePlaceholder (for PRs)
└── SettingsButton
```

### Prerequisites
- Phase 4 complete
- Git installed on system

---

### Testing Instructions for Phase 5a

#### Claude E2E Test Report Template
```markdown
## Phase 5a E2E Test Report

### GitService
- [ ] simple-git initializes
- [ ] Can get status for git repos
- [ ] Handles non-git directories gracefully

### Git Status Display
- [ ] Section appears in right column
- [ ] Branch name shows correctly
- [ ] Uncommitted changes count accurate
- [ ] Staged count accurate
- [ ] Ahead/behind remote shows

### Updates on Project Switch
- [ ] Switch to different project
- [ ] Git status updates for new project

### Edge Cases
- [ ] Non-git project shows "Not a git repository"
- [ ] Detached HEAD handled
- [ ] No remote → shows "no remote"

### Refresh
- [ ] Refresh button visible
- [ ] Click refresh → status updates
- [ ] Make a change → refresh → count updates

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Git status for real project**
   - Activate a git project
   - Right column should show branch name
   - Should show uncommitted count

2. **Make changes**
   - Edit a file in the project (outside the app)
   - Click refresh in the app
   - Uncommitted count should increase

3. **Non-git project**
   - Activate a folder without .git
   - Should show "Not a git repository"

4. **Switch projects**
   - Activate one project, note git status
   - Activate different project
   - Git status should update

**Known Limitations:**
- No PRs yet (Phase 5b/5c)
- Just local git status

**Report Format:**
```markdown
## Phase 5a User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 5a Approved: YES / NO
```

---

# Phase 5b: GitHub PRs

## Goal
Add GitHub pull request information to the right column.

## What You Will See
- For GitHub repos, right column shows PR section:
  - Open PRs for the repo
  - PR title, number
  - Review status (Approved, Changes Requested, Pending)
- Click PR to open in browser

## What You Will NOT See
- No Bitbucket PRs yet (Phase 5c)

## Technical Implementation

### What Gets Built
- GitHubService using `gh` CLI
- PRList component
- Caching layer (5-minute TTL)
- Browser open handler

### Prerequisites
- Phase 5a complete
- `gh` CLI installed: `gh --version`
- `gh` authenticated: `gh auth status`

---

### Testing Instructions for Phase 5b

#### Claude E2E Test Report Template
```markdown
## Phase 5b E2E Test Report

### GitHub Auth
- [ ] `gh auth status` check works
- [ ] Shows warning if not authenticated

### PR Fetching
- [ ] PRs fetch for GitHub repos
- [ ] Caching works (no spam on refresh)

### PR Display
- [ ] PR section appears in right column
- [ ] PR title shows
- [ ] PR number shows
- [ ] Review status shows

### PR Actions
- [ ] Click PR → opens in browser
- [ ] Correct URL opens

### Error Handling
- [ ] Non-GitHub repo → no PRs section (or "N/A")
- [ ] gh not installed → graceful message
- [ ] gh not authenticated → graceful message

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**Setup:**
- Ensure `gh` CLI installed: `gh --version`
- Ensure authenticated: `gh auth status`

**What to Test:**

1. **GitHub repo with open PRs**
   - Activate a GitHub project
   - Should show PR list in right column
   - Title, number, review status visible

2. **Click to open**
   - Click a PR
   - Should open in browser

3. **No PRs**
   - Activate a GitHub repo with no open PRs
   - Should show "No open PRs" or similar

4. **Not a GitHub repo**
   - Activate a non-GitHub project
   - PR section should indicate N/A or not show

**Known Limitations:**
- No Bitbucket PRs (Phase 5c)
- Only shows open PRs, not closed/merged

**Report Format:**
```markdown
## Phase 5b User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 5b Approved: YES / NO
```

---

# Phase 5c: Bitbucket PRs

## Goal
Add Bitbucket pull request information to the right column.

## What You Will See
- For Bitbucket repos, right column shows PR section:
  - Open PRs for the repo
  - PR title, ID
  - Status
- Click PR to open in browser
- Settings for Bitbucket credentials

## What You Will NOT See (Future Phases)
- No Kanban board (Phase 7)
- No CI/CD visualization (Phase 8)

## Technical Implementation

### What Gets Built
- BitbucketService using REST API
- App password authentication
- Unified PR interface (same display for GitHub/Bitbucket)
- Bitbucket credentials in settings

### Prerequisites
- Phase 5b complete
- Bitbucket app password (Settings → Personal → App passwords)

### Important Note
Bitbucket app passwords deprecated June 9, 2026. OAuth 2.0 migration will be needed.

---

### Testing Instructions for Phase 5c

#### Claude E2E Test Report Template
```markdown
## Phase 5c E2E Test Report

### Bitbucket Auth
- [ ] Can configure credentials in settings
- [ ] Credentials stored securely
- [ ] Auth test works

### PR Fetching
- [ ] PRs fetch for Bitbucket repos
- [ ] Workspace/repo parsed from remote URL
- [ ] Caching works

### PR Display
- [ ] PR section shows for Bitbucket repos
- [ ] PR title shows
- [ ] PR ID shows
- [ ] Status shows

### PR Actions
- [ ] Click PR → opens in browser
- [ ] Correct Bitbucket URL opens

### Error Handling
- [ ] No credentials → shows setup prompt
- [ ] Invalid credentials → clear error
- [ ] Non-Bitbucket repo → no Bitbucket section

### Unified Display
- [ ] GitHub and Bitbucket PRs use same UI pattern
- [ ] Clear indicator of source (GitHub vs Bitbucket)

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**Setup:**
- Create Bitbucket app password:
  - Bitbucket → Settings → Personal → App passwords
  - Permissions: Repositories (read), Pull requests (read)
- Have workspace and username ready

**What to Test:**

1. **Configure credentials**
   - Open settings
   - Enter Bitbucket username and app password
   - Save

2. **Bitbucket repo with open PRs**
   - Activate a Bitbucket project
   - Should show PR list
   - Title, ID visible

3. **Click to open**
   - Click a PR
   - Should open in Bitbucket browser

4. **Mixed repos**
   - If you have both GitHub and Bitbucket projects
   - Each shows correct PRs from correct source

**Known Limitations:**
- App passwords deprecated June 2026
- OAuth migration will be needed later

**Report Format:**
```markdown
## Phase 5c User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 5c Approved: YES / NO
```

---

# Phase 6: Polish & Package

## Goal
Final polish, error handling, keyboard shortcuts, and create distributable.

## What You Will See
- Professional error messages (not stack traces)
- Loading spinners and skeletons
- Keyboard shortcuts:
  - `Ctrl+1-9` - Quick switch to project by position
  - `Ctrl+L` - Clear terminal
  - `Ctrl+\`` - Toggle left column
- Retro visual theme (amber/gold on dark) - if time permits
- Windows installer (.exe)

## What You Will NOT See (Future Phases)
- No Kanban board (Phase 7 - optional)
- No CI/CD visualization (Phase 8 - optional)

## Technical Implementation

### What Gets Built
- Error boundaries throughout
- Loading states for all async operations
- Global keyboard shortcut handling
- Retro CSS theme (based on reference image)
- electron-builder configuration
- Windows installer

---

### Testing Instructions for Phase 6

#### Claude E2E Test Report Template
```markdown
## Phase 6 E2E Test Report

### Error Handling
- [ ] Network error → user-friendly message
- [ ] Invalid project path → graceful handling
- [ ] SDK connection fail → clear feedback
- [ ] No stack traces shown to user

### Loading States
- [ ] Project scan shows loading indicator
- [ ] PR fetch shows loading indicator
- [ ] Git status shows loading indicator

### Keyboard Shortcuts
- [ ] Ctrl+1 through Ctrl+9 → switch projects
- [ ] Ctrl+L → clear terminal
- [ ] Ctrl+` → toggle left column

### Visual Theme (if implemented)
- [ ] Dark background
- [ ] Amber/gold accents
- [ ] Monospace font
- [ ] Consistent styling

### Build & Package
- [ ] `npm run build` completes
- [ ] Installer created in dist/
- [ ] Installer runs on Windows

### Clean Install Test
- [ ] Install on system without dev tools
- [ ] App launches correctly
- [ ] All features work

### Issues Found
- (list any issues)

### Ready for User Testing: YES / NO
```

#### User Testing Instructions

**What to Test:**

1. **Error handling**
   - Try to activate a project that doesn't exist
   - Disconnect network and try to fetch PRs
   - Check that error messages are helpful, not technical

2. **Loading states**
   - When switching projects, should see loading indicators
   - Scanning should show progress

3. **Keyboard shortcuts**
   - Press Ctrl+1 → should switch to first project
   - Press Ctrl+L → should clear terminal
   - Press Ctrl+` → should toggle left column

4. **Visual theme**
   - Does it look like the reference image?
   - Is it consistent throughout?

5. **Install the packaged app**
   - Run the installer from `dist/`
   - Launch the installed app
   - Verify all features work

**Report Format:**
```markdown
## Phase 6 User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Feedback
- (any UX or design feedback)

### Phase 6 Approved: YES / NO
```

---

# Phase 7: Kanban Board (OPTIONAL)

## Goal
Add per-project task boards with drag-and-drop.

## What You Will See
- New tab in center column: "Board"
- Kanban columns: To Do, In Progress, Review, Done
- Drag tasks between columns
- Tasks saved per project

## Technical Implementation

### What Gets Built
- @dnd-kit integration
- KanbanBoard, KanbanColumn, KanbanCard components
- Per-project board storage
- New tab in TabBar

---

### Testing Instructions for Phase 7

**What to Test:**

1. **Board tab**
   - Click "Board" tab in center column
   - Kanban board should display

2. **Task management**
   - Click "Add Task" in a column
   - Enter task title
   - Task appears

3. **Drag and drop**
   - Drag a task to different column
   - Task should stay in new column

4. **Per-project isolation**
   - Add tasks to Project A's board
   - Switch to Project B
   - Project B should have separate board

**Report Format:**
```markdown
## Phase 7 User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 7 Approved: YES / NO
```

---

# Phase 8: CI/CD Visualizer (OPTIONAL)

## Goal
Add visual pipeline showing CI/CD status across environments.

## What You Will See
- New tab in center column: "Pipeline"
- Visual flow: Local → Feature → Dev → Master → Production
- Color-coded status (green/red/yellow)
- Click stage to open in browser

## Technical Implementation

### What Gets Built
- GitHubService workflow methods
- BitbucketService pipeline methods
- CICDVisualizer component
- New tab in TabBar

---

### Testing Instructions for Phase 8

**What to Test:**

1. **Pipeline tab**
   - Click "Pipeline" tab
   - Should see flow diagram

2. **Status display**
   - Green = passing, Red = failing, Yellow = running
   - Click to open in browser

**Report Format:**
```markdown
## Phase 8 User Test Results

### What Worked
- (list what worked)

### Issues Found
- (list issues with steps to reproduce)

### Phase 8 Approved: YES / NO
```

---

## Appendix A: Known Limitations by Phase

| Phase | What's NOT Working Yet |
|-------|----------------------|
| 1 | Claude CLI only (no SDK), no projects, no controls - layout + dual terminals |
| 2 | No project switching - one global session only, but full SDK streaming |
| 3a | No UI changes - just data layer. Console logs only |
| 3b | No project activation - just the tree with selection |
| 3c | No mode toggle, no context gauge, no Quick Tasks, no git/PR info |
| 4a | No Quick Tasks yet, no git/PR info |
| 4b | No git status, no PRs - but core UI complete |
| 5a | No PRs - just local git status |
| 5b | No Bitbucket PRs - GitHub only |
| 5c | Core app complete. No Kanban, no CI/CD |
| 6 | All core features complete, polished, packaged |
| 7 | Kanban added (optional feature) |
| 8 | CI/CD added (optional feature) |

---

## Appendix B: Phase Transition Checklist

Before moving to the next phase:

```markdown
## Phase [N] → Phase [N+1] Checklist

### Claude Confirmation
- [ ] All success criteria from Phase [N] pass
- [ ] E2E test report provided
- [ ] No critical issues remaining

### User Confirmation
- [ ] User testing completed
- [ ] User test results provided
- [ ] User approved Phase [N] as complete

### Code Quality
- [ ] Build passes (`npm run build`)
- [ ] No TypeScript errors
- [ ] No console errors in production build

### Logging Verification
- [ ] All new services use `createFileLogger()`
- [ ] IPC handlers log incoming requests
- [ ] Errors logged with context and stack traces
- [ ] Key operations visible in log file
- [ ] Logs reviewed during testing for completeness

### Documentation
- [ ] Any deviations from plan documented
- [ ] Known issues documented

### Sign-off
- [ ] User explicitly approves moving to Phase [N+1]
```

---

## Appendix C: Quick Reference - What Works When

### After Phase 1
You can: Open app, see three-column layout, use Claude (CLI) and Terminal tabs, collapse left panel

### After Phase 2
You can: Chat with Claude via Agent SDK, have streaming responses, persistent sessions

### After Phase 3a
You can: See projects discovered in console (no UI yet)

### After Phase 3b
You can: See project tree in left column, click to select

### After Phase 3c
You can: Double-click to activate projects, switch sessions, see Project Details in right column

### After Phase 4a
You can: Switch Claude modes (Normal/Plan/Bypass), see context usage, clear context

### After Phase 4b
You can: Manage Quick Tasks in right column, switch between Details and Tasks tabs

### After Phase 5a
You can: See git branch, uncommitted changes, ahead/behind

### After Phase 5b
You can: See GitHub PRs, click to open in browser

### After Phase 5c
You can: See Bitbucket PRs, full git/PR integration complete

### After Phase 6
You can: Use keyboard shortcuts, install the app, enjoy retro theme

### After Phase 7
You can: Manage tasks on Kanban boards per project

### After Phase 8
You can: Monitor CI/CD pipelines visually

---

*This document defines the rollout process. Start with Phase 1 and proceed sequentially. Do not skip phases. Each phase must be approved before moving forward.*
