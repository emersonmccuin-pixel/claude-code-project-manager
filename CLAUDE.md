# Project Command Center - Build Instructions

*Instructions for Claude Code when working on this project.*

---

## Quick Start (Every New Session)

1. **Read STATUS.md first**: `Planning/STATUS.md`
   - Check current phase
   - Check for blockers
   - Read "Last Session Summary"

2. **Read the current phase** in `Planning/PHASED_ROLLOUT.md`
   - Understand what to build
   - Review success criteria
   - Know what's NOT in scope

3. **Continue from where we left off**

---

## Project Overview

**What**: Desktop app for managing multiple Claude Code projects
**Stack**: Electron + React 19 + TypeScript + xterm.js + Claude Agent SDK
**Location**: `app/` directory (created in Phase 1)

---

## The Build Process

Every phase follows this flow:

```
PLANNING → BUILDING → CLAUDE E2E TEST → USER TEST → REFINEMENT → APPROVED
```

### 1. Planning
- Confirm understanding of phase requirements
- Identify blockers before starting
- Don't start building until requirements are clear

### 2. Building
- Implement the phase
- Run `npm run dev` to test as you go
- Fix TypeScript/lint errors immediately
- Follow patterns from IMPLEMENTATION_GUIDE.md
- **Add logging for all new services and IPC handlers** (see Debugging section)

### 3. Claude E2E Testing
- Test ALL success criteria from PHASED_ROLLOUT.md
- Fill out the E2E Test Report template
- Fix any issues found
- Only hand off when "Ready for User Testing: YES"

### 4. User Testing
- User follows testing instructions
- User reports results
- If issues: fix and re-test

### 5. Refinement
- Address user feedback
- Re-test specific issues
- Repeat until user approves

### 6. Approved
- Update STATUS.md
- Session ends
- Next session starts fresh for next phase

---

## Context Window Rules

**CRITICAL**: We use fresh context between phases to avoid auto-compaction.

- Each sub-phase (1, 2, 3a, 3b, 3c, etc.) = fresh session
- Don't try to do multiple phases in one session
- When phase is approved, session ends
- Update STATUS.md before ending

**If context feels heavy mid-phase:**
- User can call "checkpoint"
- Write handoff notes to STATUS.md
- End session, continue in fresh context

---

## File Reference

| File | Purpose | When to Read |
|------|---------|--------------|
| `Planning/STATUS.md` | Current progress | **Every session start** |
| `Planning/PHASED_ROLLOUT.md` | Phase details & tests | When building |
| `Planning/IMPLEMENTATION_GUIDE.md` | Technical details | When building |
| `Planning/DESIGN.md` | UI mockups | Reference |
| `Planning/Research/Results/` | Tech decisions | If stuck |

---

## What NOT To Do

- ❌ Skip phases
- ❌ Build features from future phases
- ❌ Continue past phase completion in same session
- ❌ Forget to update STATUS.md
- ❌ Hand off without E2E test report
- ❌ Assume user approved - wait for explicit approval

---

## Phase Checklist

Before handing off to user:

```
[ ] All success criteria tested
[ ] E2E Test Report filled out
[ ] No TypeScript errors
[ ] No console errors
[ ] App runs without crashes
[ ] Logging implemented for new services/IPC handlers
[ ] Key operations visible in log file
[ ] Ready for User Testing: YES
```

Before ending session:

```
[ ] User explicitly approved phase
[ ] STATUS.md updated with:
    - Current phase marked complete
    - Next phase marked as current
    - Last Session Summary filled in
    - Any known issues noted
```

---

## Code Standards

### TypeScript
- Strict mode enabled
- No `any` unless truly unavoidable
- Explicit types for function parameters

### React
- Functional components with hooks
- Zustand for state management
- No class components

### Electron
- Security: `contextIsolation: true`, `nodeIntegration: false`
- IPC through preload scripts only
- Never expose raw `ipcRenderer`

### File Organization
```
app/
├── src/
│   ├── main/           # Electron main process
│   │   ├── index.ts
│   │   ├── ipc/        # IPC handlers by feature
│   │   └── services/   # Backend services
│   ├── preload/        # Secure bridge
│   │   └── index.ts
│   ├── renderer/       # React app
│   │   └── src/
│   │       ├── components/
│   │       ├── stores/     # Zustand stores
│   │       └── App.tsx
│   └── shared/         # Shared types
│       ├── types.ts
│       └── ipc-channels.ts
```

---

## Common Commands

```bash
# Development
cd app
npm run dev          # Start dev server with hot reload

# Build
npm run build        # Production build
npm run preview      # Preview production build

# Native modules (if node-pty issues)
npm run rebuild      # Rebuild native modules for Electron
```

---

## Debugging

### Log Files

**Location**: `%APPDATA%\project-command-center\logs\app-YYYY-MM-DD.log`

Full path example: `C:\Users\<username>\AppData\Roaming\project-command-center\logs\app-2026-02-02.log`

**What's logged:**
- Application startup and environment info
- PTY spawn attempts, data events, and exit codes
- IPC handler registration
- Renderer events (load, fail, console messages)
- Uncaught exceptions and unhandled rejections

**How to use:**
1. Run the app with `npm run dev`
2. Reproduce the issue
3. Read the log file for timestamps, errors, and data flow

**Log format:**
```
[timestamp] [LEVEL] [Context] Message
  Data: { structured data }
```

**Tip:** New sessions append to the daily log with a session header. Look for `=== APPLICATION STARTING ===` to find session boundaries.

### Adding Logging (Required for Each Phase)

All new services and IPC handlers **must** use the file logger:

```typescript
import { createFileLogger } from './file-logger'

const log = createFileLogger('ServiceName')

// Log levels:
log.info('Service started', { config })        // Key events
log.debug('Handler called', { params })        // Verbose detail
log.warn('Potential issue', { context })       // Warnings
log.error('Failed', { error: err.message })    // Errors
```

**What to log per phase:**
- Service initialization (INFO)
- IPC handler registration and calls (DEBUG)
- External API calls and responses (INFO)
- State changes (DEBUG)
- Errors with context (ERROR)

See PHASED_ROLLOUT.md "Logging Requirements" section for phase-specific guidance.

---

## Troubleshooting

### node-pty build fails
```bash
npm install --global windows-build-tools  # As admin
npx @electron/rebuild -f -w node-pty
```

### Electron window blank
- Check DevTools console (Ctrl+Shift+I)
- Check log file for renderer errors
- Verify preload path is correct
- Check for CSP violations

### Claude SDK not connecting
1. Check `CLAUDE_CODE_OAUTH_TOKEN` is set
2. Unset `ANTHROPIC_API_KEY` (can override OAuth)
3. Run `claude setup-token` to refresh

### Terminal not working
1. Check log file for PTY spawn errors
2. Look for "PTY spawned successfully" or "Failed to spawn PTY"
3. Verify shell exists (e.g., `powershell.exe`, `cmd.exe`)
4. Check for exit codes in logs

---

## Session Start Template

When starting a new session, say:

```
I'm continuing work on Project Command Center.

Current state from STATUS.md:
- Current Phase: [X]
- Phase Status: [status]
- Last Session: [summary]

I'll now read PHASED_ROLLOUT.md for Phase [X] requirements and continue.
```

---

## Session End Template

When ending a session, update STATUS.md:

```markdown
| **Current Phase** | [completed phase] |
| **Phase Status** | Complete - User Approved |

| [phase] | ✅ Complete | [date] | [notes] |

### Last Session Summary
- **Date**: [date]
- **What was done**: [summary]
- **What's next**: Start Phase [X+1]
```

---

*Follow this process exactly. No shortcuts. Quality over speed.*
