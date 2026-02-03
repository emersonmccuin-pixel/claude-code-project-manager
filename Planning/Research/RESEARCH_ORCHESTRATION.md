# Research Swarm Orchestration Guide

*Use this document to run parallel research agents before building the Project Command Center.*

---

## Overview

Before implementing, we run 5 parallel research agents to validate and enrich each phase of the implementation guide. A coordinator then consolidates findings, identifies conflicts, and updates the planning docs.

---

## How to Execute

### Step 1: Launch Research Swarm

Tell Claude:

```
Read the research orchestration guide at:
E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\Planning\Research\RESEARCH_ORCHESTRATION.md

Then launch all 5 research agents in parallel using the prompt files in the Research/Prompts/ folder.
```

### Step 2: Wait for Results

All 5 agents run simultaneously. Each writes findings to `Research/Results/`.

### Step 3: Coordination Pass

After all agents complete, tell Claude:

```
All research agents have completed. Read all results in Research/Results/ and perform the coordination pass:
1. Identify conflicts between streams
2. Find integration gaps
3. Validate phase dependencies
4. Update IMPLEMENTATION_GUIDE.md with findings
```

---

## Research Streams

| Stream | Prompt File | Output File | Phases |
|--------|-------------|-------------|--------|
| Electron Foundation | `Prompts/01-electron-foundation.md` | `Results/01-electron-foundation.md` | 1, 9 |
| Terminal Layer | `Prompts/02-terminal-layer.md` | `Results/02-terminal-layer.md` | 2 |
| Claude SDK | `Prompts/03-claude-sdk.md` | `Results/03-claude-sdk.md` | 3, 6 |
| Data & State | `Prompts/04-data-state.md` | `Results/04-data-state.md` | 4, 7, 10 |
| External APIs | `Prompts/05-external-apis.md` | `Results/05-external-apis.md` | 5, 8, 11 |

---

## Expected Output Structure

Each research agent produces findings in this format:

```markdown
## [Stream Name] Research Findings

### Recommendations
- [Specific recommendation with rationale]

### Gotchas / Warnings
- [Things that could break or cause issues]

### Dependencies on Other Streams
- [What this stream needs from others]

### Provides to Other Streams
- [What this stream provides to others]

### Code Patterns / Examples
- [Relevant code snippets]

### Updates to Implementation Guide
- [Specific changes to make to phases]
```

---

## Coordination Checklist

After all research completes, verify:

- [ ] No conflicting IPC patterns (Electron ↔ Terminal ↔ SDK)
- [ ] State management approach is consistent across phases
- [ ] File paths and storage locations don't conflict
- [ ] Dependencies between phases are correctly ordered
- [ ] All unresolved questions have answers or documented blockers
- [ ] Tech stack versions are compatible (React 19, Electron, etc.)

---

## Files to Update After Research

1. `IMPLEMENTATION_GUIDE.md` — Add research findings to each phase
2. `Unresolved Questions.md` — Mark questions as resolved or document blockers
3. `DESIGN.md` — Update if UI/UX decisions change based on research

---

## Project Context

**Project:** Claude Code Project Manager
**Location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\`
**Tech Stack:** Electron + React 19 + TypeScript + xterm.js + Claude Agent SDK
**Target Platform:** Windows (primary), cross-platform (future)
