# Research Prompt: Claude Agent SDK

*Stream 3 of 5 — Covers Phases 3 and 6*

---

## Your Mission

Research the Claude Agent SDK (TypeScript) capabilities, focusing on session management, authentication, streaming, and integration patterns for an Electron desktop app.

---

## Context

We're building a desktop app that:
- Runs Claude sessions per-project with persistence
- Uses Max plan authentication (CLAUDE_CODE_OAUTH_TOKEN)
- Needs to display Claude output in an embedded terminal
- Wants to track context window usage
- Needs to switch permission modes mid-session (normal, plan, dangerous)

**Project location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\app\`

---

## Research Questions

### Authentication
1. How does CLAUDE_CODE_OAUTH_TOKEN authentication work with the SDK?
2. Is this the same as Claude Code CLI auth?
3. How to refresh tokens if they expire?
4. Any rate limits with Max plan via SDK?

### Session Management
1. How to create and persist sessions?
2. Can we resume a session by ID?
3. How to list existing sessions?
4. Where are sessions stored? Can we access session files directly?
5. How to delete/cleanup old sessions?

### Streaming Output
1. How does the SDK stream responses?
2. What's the event/callback pattern for receiving output?
3. How to handle tool use output (Read, Write, Bash results)?
4. How to display streaming output in xterm.js?

### Context Window
1. Can we get current token usage from SDK?
2. Is there a usage callback or event?
3. How to estimate remaining context?
4. How to "clear context" or start fresh while preserving some memory?

### Permission Modes
1. How to set permission mode (allowedTools, permissionMode)?
2. Can we change permissions mid-session?
3. What modes are available? (normal, plan, yolo/dangerous?)
4. How to handle permission prompts programmatically?

### MCP Integration
1. Can the SDK connect to external MCP servers?
2. How to pass MCP server configs?
3. Can we use existing Atlassian/Google MCP servers?

### Tool Configuration
1. How to specify which tools Claude can use?
2. How to add custom tools?
3. Can we restrict tools per-session?

---

## Output Format

Write your findings to: `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\Planning\Research\Results\03-claude-sdk.md`

Use this structure:

```markdown
## Claude Agent SDK Research Findings

### Recommendations
- [Recommendation]: [Rationale]

### Gotchas / Warnings
- [Warning]: [Why it matters]

### Dependencies on Other Streams
- Terminal from Stream 2 (for output display)
- IPC patterns from Stream 1 (SDK runs in main process)

### Provides to Other Streams
- Session context for State management (Stream 4)
- May need to call Git commands (Stream 5)

### Code Patterns / Examples
[Include actual code snippets for:]
- SDK initialization with OAuth
- Session creation and resumption
- Streaming output handling
- Permission mode configuration

### Updates to Implementation Guide
- Phase 3: [Specific changes]
- Phase 6: [Specific changes for status bar/mode switching]

### Answers to Unresolved Questions
- Context window tracking: [Answer]
- Mode switching mid-session: [Answer]
- Session management API: [Answer]
- MCP integration: [Answer]
```

---

## Resources to Check

- Claude Agent SDK docs: https://docs.anthropic.com/en/docs/agents-and-tools/claude-code/sdk
- Claude Code source (if available)
- SDK TypeScript types
- Any SDK examples or tutorials

---

## Scope Boundaries

**IN SCOPE:**
- SDK authentication and initialization
- Session lifecycle management
- Streaming and output handling
- Permission modes and tool configuration
- Context tracking
- MCP integration possibilities

**OUT OF SCOPE:**
- Terminal rendering (Stream 2)
- Where to store session metadata locally (Stream 4)
- Git/PR operations (Stream 5)

Research the SDK capabilities only — other streams handle integration details.
