# Research Prompt: Data & State Management

*Stream 4 of 5 — Covers Phases 4, 7, and 10*

---

## Your Mission

Research data persistence and state management patterns for an Electron + React app, covering project registry, settings, quick tasks, and Kanban boards.

---

## Context

We're building a desktop app that needs to persist:
- **Project registry** — list of tracked projects with metadata
- **Session mappings** — which Claude session belongs to which project
- **App settings** — root path, theme, default mode
- **Quick tasks** — simple global todo list
- **Kanban boards** — per-project task boards (Phase 10)

**Data location:** `%APPDATA%\project-command-center\`
**Project location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\app\`

---

## Research Questions

### Storage Strategy
1. JSON files vs SQLite for Electron apps — tradeoffs?
2. How to handle concurrent read/write (app + background processes)?
3. Best practices for atomic writes (prevent corruption)?
4. How to handle schema migrations as app evolves?

### React State Management
1. React 19 state patterns — Context vs Redux Toolkit vs Zustand vs Jotai?
2. How to sync React state with file-based persistence?
3. Best pattern for real-time updates (file changes → UI)?
4. How to handle optimistic updates with file persistence?

### Project Registry (Phase 4)
1. Best structure for project metadata?
2. How to handle project discovery (scanning filesystem)?
3. How to track "last active" efficiently?
4. How to handle projects that move or get deleted?

### Settings (Phase 6)
1. Standard patterns for Electron app settings?
2. How to handle settings migration between versions?
3. electron-store vs custom JSON — recommendations?

### Quick Tasks (Phase 7)
1. Simple task list data model?
2. How to handle task ordering (drag-and-drop reorder)?
3. Sync considerations if we add cloud backup later?

### Kanban Board (Phase 10)
1. Data model for Kanban with drag-and-drop?
2. How to handle task movement between columns efficiently?
3. react-beautiful-dnd vs @dnd-kit — current recommendations?
4. Per-project boards — separate files or single DB?

### IPC for Data
1. Should renderer read files directly or go through main process?
2. How to set up data subscription pattern (main notifies renderer of changes)?
3. How to batch writes for performance?

---

## Output Format

Write your findings to: `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\Planning\Research\Results\04-data-state.md`

Use this structure:

```markdown
## Data & State Management Research Findings

### Recommendations
- [Recommendation]: [Rationale]

### Gotchas / Warnings
- [Warning]: [Why it matters]

### Dependencies on Other Streams
- IPC patterns from Electron Foundation (Stream 1)
- Session metadata from Claude SDK (Stream 3)
- Git status data from External APIs (Stream 5)

### Provides to Other Streams
- Storage patterns for all persistent data
- State management approach for UI

### Code Patterns / Examples
[Include actual code snippets for:]
- Data storage service
- React state setup
- File persistence with atomic writes
- Kanban data model

### Updates to Implementation Guide
- Phase 4: [Specific changes for registry]
- Phase 7: [Specific changes for quick tasks]
- Phase 10: [Specific changes for Kanban]
```

---

## Resources to Check

- electron-store: https://github.com/sindresorhus/electron-store
- Zustand: https://github.com/pmndrs/zustand
- @dnd-kit: https://dndkit.com/
- react-beautiful-dnd: https://github.com/atlassian/react-beautiful-dnd
- SQLite in Electron patterns

---

## Scope Boundaries

**IN SCOPE:**
- Data persistence strategy
- React state management
- File storage patterns
- Kanban data model and drag-drop

**OUT OF SCOPE:**
- What data Claude SDK produces (Stream 3 defines that)
- Git/PR data structures (Stream 5 defines that)
- General Electron/React setup (Stream 1)

Research storage and state patterns only — other streams define what data exists.
