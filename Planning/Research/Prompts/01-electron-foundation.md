# Research Prompt: Electron Foundation

*Stream 1 of 5 — Covers Phases 1 and 9*

---

## Your Mission

Research best practices for scaffolding an Electron + React 19 + TypeScript application in 2025/2026. Focus on project structure, build tooling, IPC patterns, and packaging for Windows.

---

## Context

We're building a desktop app called "Project Command Center" with:
- Electron shell
- React 19 frontend (renderer process)
- TypeScript throughout
- Heavy IPC usage (terminal, Claude SDK, file system)
- Windows as primary target

**Project location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\app\`

---

## Research Questions

### Project Structure
1. What's the recommended folder structure for Electron + React + TypeScript in 2025?
2. Should we use a monorepo structure or flat?
3. Where should shared types live (main ↔ renderer)?

### Build Tooling
1. Webpack 5 vs Vite for Electron React apps — which is better now?
2. What's the recommended TypeScript config for Electron (multiple tsconfigs)?
3. How to handle hot reload for both main and renderer processes?

### IPC Patterns
1. What's the secure IPC pattern for Electron in 2025? (contextBridge, preload scripts)
2. How to type IPC channels for TypeScript safety?
3. Best practices for bidirectional streaming over IPC (needed for terminal and SDK)?

### Security
1. Should nodeIntegration be enabled or disabled?
2. What's the recommended CSP for Electron apps with React?
3. How to safely expose Node APIs to renderer?

### Packaging (Phase 9)
1. electron-builder vs electron-forge — current recommendation?
2. How to handle native modules (node-pty) in packaged app?
3. Code signing for Windows — what's required?
4. Auto-update setup for Electron apps?

---

## Output Format

Write your findings to: `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\Planning\Research\Results\01-electron-foundation.md`

Use this structure:

```markdown
## Electron Foundation Research Findings

### Recommendations
- [Recommendation]: [Rationale]

### Gotchas / Warnings
- [Warning]: [Why it matters]

### Dependencies on Other Streams
- What we need from Terminal Layer (Stream 2)
- What we need from Claude SDK (Stream 3)

### Provides to Other Streams
- IPC patterns for Terminal Layer
- IPC patterns for Claude SDK
- Build config for all streams

### Code Patterns / Examples
[Include actual code snippets for recommended patterns]

### Updates to Implementation Guide
- Phase 1: [Specific changes]
- Phase 9: [Specific changes]
```

---

## Resources to Check

- Electron docs (2025): https://www.electronjs.org/docs/latest
- Electron security checklist
- electron-builder docs
- Vite plugin for Electron (if recommending Vite)
- Recent Electron + React boilerplates on GitHub

---

## Scope Boundaries

**IN SCOPE:**
- Project scaffolding
- Build configuration
- IPC architecture
- Packaging and distribution

**OUT OF SCOPE:**
- Terminal implementation (Stream 2)
- Claude SDK integration (Stream 3)
- State management details (Stream 4)
- External API calls (Stream 5)

Only research the foundation — other streams handle their specific integrations.
