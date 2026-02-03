# Project Command Center - Design Specification

*Last Updated: 2026-02-02*

---

## Vision

A desktop command center for managing multiple Claude Code projects. Three-column layout with collapsible panels, tabbed center workspace, and controls sidebar. Retro "command center" aesthetic (amber/gold on dark) to be applied after core functionality is built.

---

## Core UI Layout

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│  PROJECT COMMAND CENTER                                         [─] [□] [×]          │
├──────────────┬───────────────────────────────────────────────┬───────────────────────┤
│              │  [Claude] [Terminal] [+]                      │ [Details] [Tasks]     │
│  PROJECTS    │ ──────────────────────────────────────────────│ ──────────────────────│
│              │                                               │  CIA 2.0              │
│  ├─ HAAS     │  $ claude                                     │  E:\...\HAAS CIA 2.0  │
│  │  ├─ CIA ● │  │                                            │  Session: Active      │
│  │  └─ Data  │  │                                            │  [VS Code] [Explorer] │
│  ├─ MCP      │  │  Welcome back. You were working on the     │ ──────────────────────│
│  │  ├─ google│  │  metrics endpoint...                       │  MODE                 │
│  │  └─ snow  │  │                                            │  ○ Normal             │
│  └─ Career   │  │                                            │  ● Plan               │
│              │  │                                            │  ○ Bypass Permissions │
│  ● active    │  │                                            │ ──────────────────────│
│  ○ session   │  │                                            │  CONTEXT WINDOW       │
│              │  │                                            │  [████████░░] 78%     │
│ ─────────────│  │                                            │  [Clear Context]      │
│              │  │                                            │ ──────────────────────│
│  [FUTURE]    │  │                                            │  GIT STATUS           │
│  Section     │  │                                            │  main • 2 uncommitted │
│              │  │                                            │  [Open PR: #123]      │
│ ─────────────│  │                                            │ ──────────────────────│
│              │ ─┴────────────────────────────────────────────│  [⚙ Settings]         │
│  [FUTURE]    │                                               │                       │
│              │                                               │                       │
├──────────────┴───────────────────────────────────────────────┴───────────────────────┤
│  [« Hide]                              CIA 2.0 • main • 2 uncommitted                │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Three-Column Structure

### Left Column: Navigation (Collapsible)

**Width**: ~200px (can be collapsed to icon-only or fully hidden)

#### Section 1: Project Tree (Required)
- Folder hierarchy from root (`E:\Claude Code Projects`)
- Shows folders with `.git` or `CLAUDE.md`
- Visual indicators:
  - ● Solid dot = active session running
  - ○ Open dot = has saved session (can resume)
  - No dot = no session
- Click to select, double-click to activate
- Right-click context menu

#### Section 2: [Future Expansion]
- Placeholder for future functionality
- Ideas: Quick tasks, favorites, recent projects, search

#### Section 3: [Future Expansion]
- Placeholder for future functionality
- Ideas: MCP server status, notifications

**Collapse behavior**:
- Click `[« Hide]` to collapse to thin strip
- Click `[»]` to expand back

---

### Center Column: Workspace (Tabbed)

**Width**: Flexible (fills remaining space)

#### Tab Bar
- Shows open tabs
- `[Claude]` - Claude Code session for active project (default)
- `[Terminal]` - Raw PowerShell in same working directory
- `[+]` - Add new tab (future: additional terminals)
- Tabs can be closed (except last one)
- Drag to reorder (future)

#### Tab Content: Claude (Primary)
- Embedded xterm.js terminal running Claude Code
- Spawns `claude` CLI initially, upgrades to Agent SDK
- Full terminal experience with colors, scrollback
- Working directory set to active project
- Session persists per project

#### Tab Content: Terminal
- Raw PowerShell terminal
- Same working directory as Claude tab
- For quick shell commands without Claude
- Useful for git operations, npm commands, etc.

#### Future Tab Ideas
- Diff viewer
- Session history
- Notes/scratchpad

---

### Right Column: Controls Sidebar

**Width**: ~220px (fixed)

#### Mini-Tab Bar (Top)
- `[Details]` - Project Details panel
- `[Tasks]` - Quick Tasks panel
- Switches content of top section only

#### Top Section: Project Details (default) OR Quick Tasks

**When Details tab active:**
- Project name (large text)
- Full path (truncated with tooltip)
- Session status (Active/Inactive)
- Action buttons:
  - `[Open in VS Code]`
  - `[Open in Explorer]`

**When Tasks tab active:**
- Simple todo list
- Checkbox items (click to toggle done)
- `[+ Add Task]` button
- Tasks persist globally (not per-project)

#### Middle Section: Session Controls (Always visible)
**Mode Toggle**
- Radio button group:
  - ○ Normal - Standard Claude Code behavior
  - ○ Plan - Explore and plan, no execution
  - ○ Bypass Permissions - Auto-approve (dangerous)
- Change takes effect immediately

**Context Window**
- Visual gauge bar showing context usage
- Percentage text
- Color coding:
  - Green: 0-70%
  - Yellow: 70-90%
  - Red: 90-100%
- `[Clear Context]` button - summarize and reset

#### Bottom Section: Git/PR Info
- Current branch name
- Uncommitted changes count
- Open PR link (if any)
- Ahead/behind remote indicator

#### Settings Button
- `[⚙ Settings]` at bottom
- Opens settings modal/panel

---

### Status Bar (Bottom)

Thin bar showing:
- Left column toggle (`[« Hide]` / `[»]`)
- Active project name
- Current git branch
- Quick status (uncommitted files count)

---

## Visual Theme (Future Phase)

Reference image: `Design Reference Images/image copy 2.png`

**Target aesthetic**: Retro command center / military briefing
- Dark background (#1a1a1a or similar)
- Amber/gold text and accents (#FFB000)
- Monospace font (Share Tech Mono, VT323, or similar)
- Beveled panel borders (CSS inset/outset)
- Subtle scan line overlay (CSS)
- CRT glow effects on text (CSS text-shadow)

**Implementation**: Pure CSS layer on top of functional components. Build functionality first with basic dark theme, apply retro styling as final polish phase.

---

## Component Hierarchy

```
App
├── LeftColumn (collapsible)
│   ├── ProjectTree
│   ├── FutureSection (placeholder)
│   └── FutureSection (placeholder)
├── CenterColumn
│   ├── TabBar
│   │   ├── Tab (Claude) - default
│   │   ├── Tab (Terminal)
│   │   └── AddTabButton
│   └── TabContent
│       └── TerminalPanel (xterm.js) - renders active tab
├── RightColumn
│   ├── MiniTabBar
│   │   ├── Tab (Details)
│   │   └── Tab (Tasks)
│   ├── TopSection (switched by mini-tabs)
│   │   ├── ProjectDetails (when Details active)
│   │   │   ├── ProjectName
│   │   │   ├── ProjectPath
│   │   │   ├── SessionStatus
│   │   │   └── ActionButtons
│   │   └── QuickTasks (when Tasks active)
│   │       ├── TaskList
│   │       └── AddTaskButton
│   ├── MiddleSection (Session Controls)
│   │   ├── ModeToggle
│   │   ├── ContextGauge
│   │   └── ClearContextButton
│   ├── BottomSection (Git/PR Info)
│   │   ├── BranchName
│   │   ├── UncommittedCount
│   │   └── OpenPRLink
│   └── SettingsButton
└── StatusBar
```

---

## Interactions

### Project Selection & Activation

1. User clicks project in tree → project highlighted
2. User double-clicks (or presses Enter) → project activates
3. Terminal tab shows Claude session for that project
4. Status bar updates with project info
5. If session exists, Claude resumes with context

### Mode Switching

| Mode | Behavior |
|------|----------|
| **Normal** | Standard Claude Code - asks permission for edits/commands |
| **Plan** | Claude explores and plans but won't execute changes |
| **Bypass Permissions** | Auto-approve everything (use with caution) |

Mode change applies immediately to active session.

### Context Management

- Gauge updates in real-time (if SDK supports)
- At 90%: gauge turns yellow
- At 95%: gauge turns red, warning appears
- `[Clear Context]`: Prompts Claude to summarize, then resets session

### Column Collapse

- Left column: Click toggle to collapse/expand
- Right column: Always visible (controls needed during work)

---

## Technical Stack

**Decided:**
- **Electron** - Desktop shell
- **React 19** - UI framework
- **TypeScript** - Type safety throughout
- **xterm.js** - Terminal emulator
- **Zustand** - State management
- **Claude Agent SDK** - Session management

**Why this stack:**
- xterm.js is proven for terminal embedding
- React + TypeScript = fast development with safety
- Zustand is simple, no boilerplate
- Agent SDK handles Claude session complexity

---

## Data Model

### Project Registry
```json
{
  "projects": {
    "cia-2.0": {
      "path": "E:\\Claude Code Projects\\HAAS Alert\\HAAS CIA 2.0",
      "name": "CIA 2.0",
      "session_id": "sess_abc123",
      "last_active": "2025-02-02T14:30:00Z"
    }
  }
}
```

### App Settings
```json
{
  "root_path": "E:\\Claude Code Projects",
  "default_mode": "normal",
  "context_warning_threshold": 90,
  "left_column_collapsed": false,
  "theme": "dark"
}
```

---

## Resolved Questions

*All questions answered via research - see [Unresolved Questions.md](Unresolved%20Questions.md) for details.*

1. **Context window tracking**: ✅ SDK provides `ModelUsage` with token counts in result messages. Track cumulative usage against 200K context window.

2. **Mode switching mid-session**: ✅ Supported via `q.setPermissionMode()`. Can switch between 'default', 'acceptEdits', 'bypassPermissions', 'plan' during active query.

3. **Session storage**: ✅ Sessions stored in `~/.claude/projects/[encoded-path]/`. No listing API - must read files directly. Resume via `options.resume: sessionId`.

4. **MCP integration**: ✅ Fully supported via `mcpServers` option. Tool naming: `mcp__<server>__<tool>`.

---

## MVP Phases

*See [PHASED_ROLLOUT.md](PHASED_ROLLOUT.md) for detailed implementation plan and testing instructions.*

| Phase | Name | Deliverables |
|-------|------|--------------|
| **1** | App Shell | Three-column layout, Claude + Terminal tabs, xterm.js |
| **2** | Claude Integration | Agent SDK, streaming, session management |
| **3a** | Storage & State | electron-store, project scanner |
| **3b** | Project Tree | Left column tree with session indicators |
| **3c** | Project Activation | Session switching, Project Details panel |
| **4a** | Session Controls | Mode toggle, context gauge |
| **4b** | Quick Tasks | Global todo list in right column |
| **5a** | Git Status | Branch, uncommitted, ahead/behind |
| **5b** | GitHub PRs | PR list via gh CLI |
| **5c** | Bitbucket PRs | PR list via REST API |
| **6** | Polish & Package | Error handling, shortcuts, installer, retro theme |

**Optional (Post-MVP):**
- [ ] Kanban board per project
- [ ] CI/CD pipeline visualization
- [ ] MCP server status panel
- [ ] Keyboard shortcuts customization

---

*Layout structure locked. Visual theme deferred to Phase 6.*
