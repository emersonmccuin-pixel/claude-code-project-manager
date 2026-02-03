# Claude Agent SDK Research Findings

*Research completed: 2026-02-02*

---

## Executive Summary

The **Claude Agent SDK** (formerly Claude Code SDK) is Anthropic's official TypeScript/Python SDK for building AI agents with Claude Code's capabilities. The SDK provides programmatic access to the same tools, agent loop, and context management that power the Claude Code CLI.

**Package:** `@anthropic-ai/claude-agent-sdk` (npm)

---

## Authentication

### How Authentication Works

The SDK supports multiple authentication methods:

1. **ANTHROPIC_API_KEY** - Standard API key (pay-per-use billing)
2. **CLAUDE_CODE_OAUTH_TOKEN** - OAuth token for Pro/Max subscribers
3. **Cloud Provider Tokens** - Bedrock, Vertex AI, Foundry

### Max Plan Authentication (CLAUDE_CODE_OAUTH_TOKEN)

**To generate an OAuth token:**
```bash
npm install -g @anthropic-ai/claude-code
claude setup-token
# Opens browser for authentication, outputs token
```

**Token format:** `sk-ant-oat01-...`

**Known Issues:**
- Some users report "Invalid API key" errors when using Max plan OAuth tokens with the SDK
- The SDK historically prioritized API keys; workarounds exist involving environment variable manipulation
- If `ANTHROPIC_API_KEY` is set, it overrides subscription authentication even for Max users

**Workaround for Max Plan:**
```bash
# Unset API key to force subscription auth
unset ANTHROPIC_API_KEY
export CLAUDE_CODE_OAUTH_TOKEN="sk-ant-oat01-..."
```

### Token Refresh

OAuth tokens have an expiration. Known issues:
- Token expiration during active sessions causes 401 loops
- `/login` command may not recover expired sessions properly
- Re-running `claude setup-token` generates fresh tokens

**Recommendation:** Implement token health checks on app startup and prompt for re-authentication when needed.

### Rate Limits

Max plan usage is subject to Claude.ai rate limits (not API rate limits). The SDK respects these limits transparently.

---

## Session Management

### Session Storage Location

Sessions are stored in the user's home directory:

```
~/.claude/
├── history.jsonl              # Session metadata index
├── projects/                  # Conversation transcripts
│   └── [encoded-path]/        # e.g., -home-user-project-name
│       ├── [session-uuid].jsonl
│       └── [summary-uuid].jsonl
├── session-env/               # Session environment data
└── todos/                     # Todo lists per session
```

**Path encoding:** `/mypath/my_project/` becomes `-mypath-my-project`

### Creating Sessions

Sessions are created automatically when calling `query()`:

```typescript
import { query } from '@anthropic-ai/claude-agent-sdk';

let sessionId: string | undefined;

for await (const message of query({
  prompt: "Help me with this codebase",
  options: {
    cwd: "/path/to/project",
    allowedTools: ["Read", "Grep", "Glob"],
    maxTurns: 10
  }
})) {
  // Capture session ID from init message
  if (message.type === 'system' && message.subtype === 'init') {
    sessionId = message.session_id;
  }
  // Process other messages...
}
```

### Resuming Sessions

```typescript
// Resume previous session
if (sessionId) {
  for await (const message of query({
    prompt: "Continue working on the feature",
    options: {
      resume: sessionId,  // Key option for resumption
      allowedTools: ["Read", "Write", "Edit"],
    }
  })) {
    // Claude remembers previous context
  }
}
```

### Session Forking

Create a branch from an existing session:

```typescript
for await (const message of query({
  prompt: "Try a different approach",
  options: {
    resume: sessionId,
    forkSession: true  // Creates new session ID, copies history
  }
})) {
  // New session, same starting point
}
```

### Listing/Deleting Sessions

**Not directly available in SDK.** You must:
1. Read `~/.claude/history.jsonl` for session metadata
2. Access files in `~/.claude/projects/[encoded-path]/` directly
3. Delete `.jsonl` files to remove sessions

**Known limitation:** When resuming, SDK only streams NEW messages; historical messages are not replayed.

---

## Streaming Output

### Message Types (SDKMessage union)

```typescript
type SDKMessage =
  | SDKAssistantMessage    // Claude's response content
  | SDKUserMessage         // User input
  | SDKResultMessage       // Final result with stats
  | SDKSystemMessage       // Init, errors, etc.
  | SDKPartialAssistantMessage  // Streaming chunks
  | SDKCompactBoundaryMessage;  // Context compaction marker
```

### Basic Streaming Pattern

```typescript
import { query } from '@anthropic-ai/claude-agent-sdk';

for await (const message of query({
  prompt: "Analyze this code",
  options: {
    allowedTools: ["Read", "Grep"],
    maxTurns: 5
  }
})) {
  switch (message.type) {
    case 'system':
      if (message.subtype === 'init') {
        console.log(`Session: ${message.session_id}`);
      }
      break;

    case 'assistant':
      // Claude's reasoning and responses
      for (const block of message.message.content) {
        if (block.type === 'text') {
          process.stdout.write(block.text);
        } else if (block.type === 'tool_use') {
          console.log(`\nUsing tool: ${block.name}`);
        }
      }
      break;

    case 'user':
      // Tool results (automated by SDK)
      break;

    case 'result':
      console.log(`\n\nCompleted: ${message.result}`);
      console.log(`Cost: $${message.cost_usd}`);
      console.log(`Turns: ${message.num_turns}`);
      break;
  }
}
```

### Tool Use Output Handling

Assistant messages contain `tool_use` blocks:

```typescript
if (message.type === 'assistant') {
  for (const block of message.message.content) {
    if (block.type === 'tool_use') {
      // block.name: "Read", "Write", "Bash", etc.
      // block.input: Tool-specific parameters
      // block.id: Used to correlate with tool_result
      console.log(`Tool: ${block.name}`);
      console.log(`Input: ${JSON.stringify(block.input, null, 2)}`);
    }
  }
}
```

User messages contain `tool_result` blocks:

```typescript
if (message.type === 'user') {
  for (const block of message.message.content) {
    if (block.type === 'tool_result') {
      // block.tool_use_id: Correlates to tool_use
      // block.content: Result of tool execution
      console.log(`Result for ${block.tool_use_id}`);
    }
  }
}
```

### Integrating with xterm.js

For terminal display, parse and format messages:

```typescript
// In renderer process (after IPC)
import { Terminal } from '@xterm/xterm';

const term = new Terminal();

function writeToTerminal(message: SDKMessage) {
  switch (message.type) {
    case 'assistant':
      for (const block of message.message.content) {
        if (block.type === 'text') {
          term.write(block.text);
        } else if (block.type === 'tool_use') {
          term.write(`\r\n\x1b[36m> ${block.name}\x1b[0m\r\n`);
        }
      }
      break;

    case 'result':
      term.write(`\r\n\x1b[32m[Done: ${message.num_turns} turns, $${message.cost_usd.toFixed(4)}]\x1b[0m\r\n`);
      break;
  }
}
```

---

## Context Window Tracking

### Token Usage in Messages

The SDK provides `ModelUsage` information:

```typescript
type ModelUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  costUSD: number;
  contextWindow: number;  // Total available (e.g., 200000)
}
```

### Tracking Usage During Conversation

Usage is reported in result messages:

```typescript
for await (const message of query({ prompt, options })) {
  if (message.type === 'result') {
    const usage = {
      cost: message.cost_usd,
      turns: message.num_turns,
      duration: message.duration_ms,
      apiTime: message.duration_api_ms
    };
    updateStatusBar(usage);
  }
}
```

### Context Window Status

The Query object provides `accountInfo()` which may include context data:

```typescript
const q = query({ prompt, options });
const info = await q.accountInfo();
// Contains subscription/account details
```

### Estimating Remaining Context

The SDK handles auto-compaction automatically when approaching limits. Watch for `SDKCompactBoundaryMessage` to detect compaction events.

**Practical approach:** Track cumulative `inputTokens + outputTokens` against `contextWindow` (200,000 for most models).

### Clearing Context

To start fresh while preserving memory:

1. **End current session** - Let the query complete
2. **Start new session** - Call `query()` without `resume`
3. **Reference CLAUDE.md** - Project memory persists across sessions

The SDK doesn't support mid-session context clearing. Implement at application level by tracking session boundaries.

---

## Permission Modes

### Available Modes

```typescript
type PermissionMode =
  | 'default'           // Standard permission behavior
  | 'acceptEdits'       // Auto-accept file edits (Read, Write, Edit)
  | 'bypassPermissions' // Bypass ALL permission checks (dangerous)
  | 'plan';             // Planning mode - no execution
```

### Setting Permission Mode

At session start:

```typescript
for await (const message of query({
  prompt: "Refactor this code",
  options: {
    permissionMode: 'acceptEdits',
    allowedTools: ["Read", "Write", "Edit", "Glob", "Grep"]
  }
})) {
  // Tools execute with auto-accept for edits
}
```

### Changing Permissions Mid-Session

The Query object exposes `setPermissionMode()`:

```typescript
const q = query({ prompt, options });

// Start processing
for await (const message of q) {
  if (needsDangerousMode) {
    await q.setPermissionMode('bypassPermissions');
  }
  // Continue processing
}
```

### Custom Permission Handler

Use `canUseTool` for granular control:

```typescript
for await (const message of query({
  prompt: "Work on this project",
  options: {
    canUseTool: async (toolName, input, { signal, suggestions }) => {
      if (toolName === 'Bash' && input.command?.includes('rm')) {
        return { type: 'deny', message: 'Delete commands blocked' };
      }
      if (toolName === 'Write') {
        // Prompt user in UI
        const approved = await showPermissionDialog(toolName, input);
        return approved
          ? { type: 'allow' }
          : { type: 'deny', message: 'User declined' };
      }
      return { type: 'allow' };
    }
  }
})) {
  // ...
}
```

### Security Warning

`bypassPermissions` grants full autonomous system access. All subagents inherit this mode. Use with extreme caution.

---

## MCP Integration

### Configuration Methods

**In-code configuration:**

```typescript
for await (const message of query({
  prompt: "Use the GitHub MCP to list issues",
  options: {
    mcpServers: {
      "github": {
        type: "http",
        url: "https://api.github.com/mcp",
        headers: {
          "Authorization": "Bearer YOUR_PAT"
        }
      }
    },
    allowedTools: ["mcp__github__*"]  // Wildcard for all server tools
  }
})) {
  // ...
}
```

**Stdio servers (local processes):**

```typescript
mcpServers: {
  "filesystem": {
    type: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/allow"],
    env: { "SOME_VAR": "value" }
  }
}
```

### File-based Configuration

Create `.mcp.json` in project root (SDK loads automatically with `settingSources: ['project']`):

```json
{
  "mcpServers": {
    "atlassian": {
      "type": "http",
      "url": "http://localhost:9000/sse"
    },
    "google-workspace": {
      "type": "http",
      "url": "http://localhost:8080/mcp"
    }
  }
}
```

### Tool Naming Convention

MCP tools follow: `mcp__<server-name>__<tool-name>`

Examples:
- `mcp__github__list_issues`
- `mcp__atlassian__get_jira_ticket`
- `mcp__google-workspace__search_gmail`

### Allowing MCP Tools

```typescript
allowedTools: [
  "Read", "Write",                    // Built-in tools
  "mcp__atlassian__*",                // All Atlassian tools
  "mcp__google-workspace__send_email" // Specific tool
]
```

### MCP Server Status

```typescript
const q = query({ prompt, options });
const status = await q.mcpServerStatus();
// Returns array of { name, connected, tools, error? }
```

---

## Tool Configuration

### Built-in Tools

Common tools:
- `Read` - Read file contents
- `Write` - Write file contents
- `Edit` - Edit existing files
- `Glob` - Find files by pattern
- `Grep` - Search file contents
- `Bash` - Execute shell commands
- `WebSearch` - Search the web
- `WebFetch` - Fetch URL content
- `TodoWrite` - Manage task lists
- `NotebookEdit` - Edit Jupyter notebooks

### Restricting Tools Per-Session

```typescript
// Read-only session
const readOnlyOptions = {
  allowedTools: ["Read", "Glob", "Grep"],
  disallowedTools: ["Write", "Edit", "Bash"]
};

// Full access session
const fullAccessOptions = {
  allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
  permissionMode: 'acceptEdits'
};
```

### Custom Tools

Use hooks for custom tool behavior:

```typescript
options: {
  hooks: {
    PreToolUse: [{
      matcher: "Bash",
      hooks: [async (input, toolUseId, { signal }) => {
        // Log all bash commands
        console.log(`Bash: ${input.tool_input.command}`);
        return { decision: 'continue' };
      }]
    }],
    PostToolUse: [{
      matcher: "*",
      hooks: [async (input, toolUseId, { signal }) => {
        // Process all tool results
        return { decision: 'continue' };
      }]
    }]
  }
}
```

---

## V2 Interface (Preview)

The V2 API simplifies multi-turn conversations:

```typescript
import {
  unstable_v2_createSession,
  unstable_v2_resumeSession
} from '@anthropic-ai/claude-agent-sdk';

// Create session
const session = await unstable_v2_createSession(options);

// First turn
session.send("Analyze this codebase");
for await (const message of session.stream()) {
  // Handle messages
}

// Follow-up turn (same session)
session.send("Now implement the fix");
for await (const message of session.stream()) {
  // Claude remembers previous context
}

// Later: resume by ID
const resumed = await unstable_v2_resumeSession(sessionId, options);
```

**Warning:** V2 is marked unstable. APIs may change before stabilization.

---

## Complete Options Reference

```typescript
interface Options {
  // Model
  model?: string;            // 'sonnet', 'opus', 'haiku', or full model ID
  fallbackModel?: string;    // Fallback if primary fails

  // Working Directory
  cwd?: string;              // Project directory (CRITICAL for file operations)

  // Tools
  allowedTools?: string[];   // Tools to permit
  disallowedTools?: string[];// Tools to block

  // MCP
  mcpServers?: Record<string, McpServerConfig>;

  // Permissions
  permissionMode?: PermissionMode;
  canUseTool?: CanUseToolCallback;

  // Session
  resume?: string;           // Session ID to resume
  forkSession?: boolean;     // Fork instead of continue

  // Execution
  maxTurns?: number;         // Limit agent turns
  maxBudgetUSD?: number;     // Cost limit
  maxThinkingTokens?: number;

  // System Prompt
  systemPrompt?: string | SystemPromptPreset;

  // Settings
  settingSources?: ('user' | 'project' | 'local')[];

  // Hooks
  hooks?: HookConfig;

  // Subagents
  agents?: Record<string, AgentDefinition>;

  // Output
  outputFormat?: { type: 'json_schema'; schema: object };
}
```

---

## Recommendations

| Recommendation | Rationale |
|----------------|-----------|
| Use V1 API for production | V2 is unstable; V1 is well-documented |
| Implement token health check | OAuth tokens expire; catch 401s early |
| Store session IDs in your DB | SDK doesn't expose session listing API |
| Use `cwd` option always | Without it, SDK runs in temp directory |
| Set `settingSources: ['project']` | Loads CLAUDE.md and project config |
| Start with `permissionMode: 'default'` | Add `canUseTool` for custom UI prompts |
| Wrap SDK calls in IPC handlers | SDK must run in Electron main process |

---

## Gotchas / Warnings

| Warning | Impact |
|---------|--------|
| OAuth tokens may not work with SDK | Known issue; API key may be required |
| Session resume doesn't replay history | Only new messages stream |
| `bypassPermissions` is inherited | Subagents get full access |
| No built-in session listing | Must read `~/.claude/` files directly |
| V2 API is unstable | May change without notice |
| Path encoding for sessions | Moving projects breaks session resume |
| Context compaction is automatic | Can't control when it happens |

---

## Dependencies on Other Streams

| Stream | Dependency |
|--------|------------|
| Stream 2 (Terminal UI) | SDK output needs formatting for xterm.js |
| Stream 1 (IPC) | SDK runs in main process, UI in renderer |
| Stream 4 (State) | Session IDs and context usage need persistence |
| Stream 5 (Git) | Claude may invoke Git commands via Bash tool |

---

## Provides to Other Streams

| Stream | What This Provides |
|--------|-------------------|
| Stream 4 (State) | Session IDs, token usage, cost tracking |
| Stream 2 (Terminal) | Formatted message events for display |
| Stream 6 (Status Bar) | Context usage, permission mode state |

---

## Code Patterns / Examples

### SDK Initialization with OAuth

```typescript
// main/claude-service.ts
import { query, Options } from '@anthropic-ai/claude-agent-sdk';

export class ClaudeService {
  private sessionId?: string;

  async startSession(projectPath: string, options: Partial<Options> = {}) {
    // Ensure OAuth token is set in environment
    if (!process.env.CLAUDE_CODE_OAUTH_TOKEN) {
      throw new Error('CLAUDE_CODE_OAUTH_TOKEN not set');
    }

    // Unset API key to force OAuth
    delete process.env.ANTHROPIC_API_KEY;

    const defaultOptions: Options = {
      cwd: projectPath,
      model: 'claude-sonnet-4-5-20250929',
      allowedTools: ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash'],
      permissionMode: 'default',
      settingSources: ['project'],
      maxTurns: 100,
      ...options
    };

    return { options: defaultOptions };
  }
}
```

### Session Creation and Resumption

```typescript
// main/claude-service.ts (continued)
export class ClaudeService {
  async query(prompt: string, options: Options, callbacks: {
    onMessage: (msg: SDKMessage) => void;
    onSessionId: (id: string) => void;
  }) {
    const q = query({ prompt, options });

    for await (const message of q) {
      // Capture session ID
      if (message.type === 'system' && message.subtype === 'init') {
        this.sessionId = message.session_id;
        callbacks.onSessionId(message.session_id);
      }

      callbacks.onMessage(message);
    }
  }

  async resume(prompt: string, sessionId: string, options: Partial<Options>) {
    return this.query(prompt, {
      ...options,
      resume: sessionId
    } as Options, {
      onMessage: () => {},
      onSessionId: () => {}
    });
  }
}
```

### Streaming Output Handling

```typescript
// main/ipc-handlers.ts
import { ipcMain } from 'electron';
import { query, SDKMessage } from '@anthropic-ai/claude-agent-sdk';

ipcMain.handle('claude:query', async (event, { prompt, options }) => {
  const q = query({ prompt, options });

  for await (const message of q) {
    // Send each message to renderer via IPC
    event.sender.send('claude:message', serializeMessage(message));

    // Handle specific message types
    if (message.type === 'result') {
      return {
        sessionId: message.session_id,
        cost: message.cost_usd,
        turns: message.num_turns,
        result: message.result
      };
    }
  }
});

function serializeMessage(msg: SDKMessage): object {
  // Strip non-serializable parts for IPC
  return JSON.parse(JSON.stringify(msg));
}
```

### Permission Mode Configuration

```typescript
// UI-driven permission handling
const options: Options = {
  cwd: projectPath,
  permissionMode: 'default',
  canUseTool: async (toolName, input, { signal }) => {
    // Send permission request to renderer
    const response = await showPermissionPrompt(toolName, input);

    if (response.remember) {
      // User wants to auto-approve this tool
      return {
        type: 'allow',
        addToSettings: true  // Persist decision
      };
    }

    return response.approved
      ? { type: 'allow' }
      : { type: 'deny', message: 'User declined' };
  }
};

// Switching modes mid-session
const q = query({ prompt, options });

// Later, user clicks "Dangerous Mode"
await q.setPermissionMode('bypassPermissions');
```

### MCP Server Integration

```typescript
// With your existing Atlassian and Google MCP servers
const options: Options = {
  cwd: projectPath,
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
    // Built-in
    "Read", "Write", "Edit", "Glob", "Grep", "Bash",
    // MCP tools
    "mcp__atlassian__*",
    "mcp__google-workspace__*"
  ]
};
```

---

## Updates to Implementation Guide

### Phase 3: Claude Integration

```markdown
## Changes

1. **Package**: Use `@anthropic-ai/claude-agent-sdk` (not deprecated `@anthropic-ai/claude-code`)

2. **Authentication**:
   - Implement OAuth token validation on startup
   - Handle token expiration gracefully
   - Provide re-authentication flow in UI

3. **Session Management**:
   - Store session IDs in SQLite per-project
   - Implement session list by reading `~/.claude/projects/`
   - Add session cleanup for old projects

4. **Output Streaming**:
   - Create message-to-terminal formatter
   - Handle tool_use and tool_result blocks
   - Send messages via IPC to renderer

5. **Permission System**:
   - Implement canUseTool callback with UI prompts
   - Store user permission preferences
   - Add mode switcher in status bar
```

### Phase 6: Status Bar / Mode Switching

```markdown
## Changes

1. **Context Display**:
   - Track cumulative tokens from result messages
   - Show percentage of 200K context used
   - Display cost accumulator

2. **Mode Switching**:
   - Add dropdown for permission modes
   - Call q.setPermissionMode() on change
   - Show current mode indicator

3. **Session Info**:
   - Display session ID (truncated)
   - Show turn count from result messages
   - Add "New Session" button
```

---

## Answers to Unresolved Questions

### Context Window Tracking

**Answer:** The SDK provides `ModelUsage` with `contextWindow` (total) and token counts. Track `inputTokens + outputTokens` cumulatively. Auto-compaction happens automatically when approaching limits.

### Mode Switching Mid-Session

**Answer:** Yes, supported via `query.setPermissionMode(mode)`. Can switch between 'default', 'acceptEdits', 'bypassPermissions', and 'plan' during an active query.

### Session Management API

**Answer:** Limited. SDK provides `resume` option and session ID in messages. No listing/deletion API. Must read `~/.claude/` filesystem directly for session management.

### MCP Integration

**Answer:** Fully supported. Configure via `mcpServers` option or `.mcp.json` file. Your existing Atlassian and Google MCP servers can connect via HTTP transport. Tool naming: `mcp__<server>__<tool>`.

---

## Sources

- [Agent SDK Reference - TypeScript](https://platform.claude.com/docs/en/agent-sdk/typescript)
- [Agent SDK Overview](https://platform.claude.com/docs/en/agent-sdk/overview)
- [Session Management](https://platform.claude.com/docs/en/agent-sdk/sessions)
- [Configure Permissions](https://platform.claude.com/docs/en/agent-sdk/permissions)
- [Connect to External Tools with MCP](https://platform.claude.com/docs/en/agent-sdk/mcp)
- [Tracking Costs and Usage](https://platform.claude.com/docs/en/agent-sdk/cost-tracking)
- [Intercept and Control Agent Behavior with Hooks](https://platform.claude.com/docs/en/agent-sdk/hooks)
- [TypeScript SDK V2 Interface (Preview)](https://platform.claude.com/docs/en/agent-sdk/typescript-v2-preview)
- [@anthropic-ai/claude-agent-sdk on npm](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk)
- [GitHub: anthropics/claude-agent-sdk-typescript](https://github.com/anthropics/claude-agent-sdk-typescript)
- [OAuth Token Issue #6536](https://github.com/anthropics/claude-code/issues/6536)
- [Session Resumption Issue #2778](https://github.com/anthropics/claude-code/issues/2778)
- [Claude Code Memory Management](https://code.claude.com/docs/en/memory)
- [Migrate Claude Code Sessions](https://www.vincentschmalbach.com/migrate-claude-code-sessions-to-a-new-computer/)
