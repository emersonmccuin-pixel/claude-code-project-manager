# Research Prompt: Terminal Layer

*Stream 2 of 5 — Covers Phase 2*

---

## Your Mission

Research xterm.js + node-pty integration in Electron, with focus on Windows compatibility and best practices for embedded terminal emulation.

---

## Context

We're building a desktop app with an embedded terminal that:
- Runs PowerShell/cmd on Windows
- Will later connect to Claude Agent SDK (Stream 3 handles that)
- Needs to resize dynamically with the window
- Must handle ANSI escape codes, colors, cursor positioning

**Project location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\app\`
**Target platform:** Windows (primary)

---

## Research Questions

### xterm.js Setup
1. Current recommended version of xterm.js for Electron?
2. Essential addons: xterm-addon-fit, xterm-addon-webgl — which are needed?
3. How to configure xterm.js for optimal rendering (webgl vs canvas)?
4. Theme customization — how to match our dark UI?

### node-pty Integration
1. How to spawn node-pty in Electron main process?
2. Windows-specific setup — PowerShell vs cmd vs Windows Terminal?
3. How to handle shell selection (let user choose)?
4. Environment variable passthrough from parent process?

### IPC Communication
1. Best pattern for streaming terminal data over IPC?
2. How to handle resize events (renderer → main → pty)?
3. Buffering strategies for high-throughput output?
4. How to handle terminal input (keystrokes → pty)?

### Windows Gotchas
1. node-pty native module compilation on Windows?
2. electron-rebuild requirements?
3. ConPTY vs WinPTY — which does node-pty use now?
4. Known issues with Windows Terminal integration?

### Error Handling
1. What happens when shell crashes?
2. How to detect and recover from pty failures?
3. How to handle "command not found" gracefully?

---

## Output Format

Write your findings to: `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\Planning\Research\Results\02-terminal-layer.md`

Use this structure:

```markdown
## Terminal Layer Research Findings

### Recommendations
- [Recommendation]: [Rationale]

### Gotchas / Warnings
- [Warning]: [Why it matters]

### Dependencies on Other Streams
- IPC patterns from Electron Foundation (Stream 1)
- Will provide terminal to Claude SDK (Stream 3)

### Provides to Other Streams
- Terminal component for SDK integration
- Shell execution capability for Git commands (Stream 5)

### Code Patterns / Examples
[Include actual code snippets for:]
- xterm.js initialization
- node-pty spawn configuration
- IPC channel setup
- Resize handling

### Updates to Implementation Guide
- Phase 2: [Specific changes]
```

---

## Resources to Check

- xterm.js docs: https://xtermjs.org/docs/
- node-pty GitHub: https://github.com/microsoft/node-pty
- Electron + xterm.js examples
- Windows Terminal source (for ConPTY patterns)

---

## Scope Boundaries

**IN SCOPE:**
- xterm.js configuration and rendering
- node-pty spawning and management
- IPC for terminal data
- Windows shell compatibility

**OUT OF SCOPE:**
- Claude SDK integration (Stream 3 handles SDK → terminal connection)
- Git command execution logic (Stream 5)
- General Electron setup (Stream 1)

Research the terminal layer only — other streams handle their integration with it.
