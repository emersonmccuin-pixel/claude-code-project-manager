# Unresolved Questions

*Questions that need verification before or during implementation.*
*Updated with research findings: 2026-02-02*

---

## 1. Agent SDK Authentication & Billing

### Question
Will the Agent SDK use API tokens (pay-per-token) or work with my Max plan subscription?

### Answer (Verified ✅)
**It uses your Max plan** — no extra token costs.

The Claude Agent SDK supports `CLAUDE_CODE_OAUTH_TOKEN` authentication, which ties to your existing Max subscription. This is the same auth mechanism Claude Code CLI uses.

**How it works:**
1. Run `claude setup-token` to generate an OAuth token
2. Set `CLAUDE_CODE_OAUTH_TOKEN` environment variable
3. SDK authenticates via OAuth, usage counts against Max plan limits

**IMPORTANT (from research):**
- If `ANTHROPIC_API_KEY` is set, it may override OAuth auth
- Unset `ANTHROPIC_API_KEY` when using Max plan OAuth
- Token format: `sk-ant-oat01-...`
- Known issues with 401 loops on token expiration

**Reference:** OPTIONS.md and Research/Results/03-claude-sdk.md

---

## 2. Context Window Tracking

### Question
How to get real-time token usage from Agent SDK?

### Answer (Resolved ✅)
**SDK provides usage in result messages.**

From SDK research:
- `message.type === 'result'` includes `cost_usd`, `num_turns`, `duration_ms`
- Track cumulative `inputTokens + outputTokens` from messages
- Context window is 200,000 tokens for most models
- Watch for `SDKCompactBoundaryMessage` to detect auto-compaction

**Implementation:**
```typescript
if (message.type === 'result') {
  const usage = {
    cost: message.cost_usd,
    turns: message.num_turns,
    duration: message.duration_ms
  };
  updateStatusBar(usage);
}
```

**Limitation:** Can't get exact token count per-message, only cumulative at result.

---

## 3. Mode Switching Mid-Session

### Question
How to change permissions mid-session?

### Answer (Resolved ✅)
**SDK supports mid-session mode changes via `q.setPermissionMode()`.**

From SDK research:
- Available modes: `'default'`, `'acceptEdits'`, `'bypassPermissions'`, `'plan'`
- Call `await q.setPermissionMode('acceptEdits')` during active query
- Changes take effect immediately
- No session restart required

**Implementation:**
```typescript
const q = query({ prompt, options });

// During processing, user clicks "Dangerous Mode"
await q.setPermissionMode('bypassPermissions');

// Continue processing with new permissions
```

**Warning:** `bypassPermissions` grants full autonomous access. All subagents inherit this mode.

---

## 4. Session Management API

### Question
Can sessions be listed/managed programmatically?

### Answer (Partially Resolved ⚠️)
**Limited API — must read files directly.**

From SDK research:
- Sessions stored in `~/.claude/projects/[encoded-path]/[session-uuid].jsonl`
- Path encoding: `/mypath/my_project/` → `-mypath-my-project`
- No SDK method to list sessions
- No SDK method to delete sessions
- Resume via `options.resume: sessionId`
- Session ID available from init message: `message.type === 'system' && message.subtype === 'init'`

**Implementation (our app):**
1. Store session IDs in `%APPDATA%/project-command-center/sessions.json`
2. Map project paths to session IDs
3. Read `~/.claude/history.jsonl` for session metadata if needed
4. Delete `.jsonl` files manually to remove sessions

**Limitation:** When resuming, SDK only streams NEW messages — historical messages are not replayed.

---

## 5. MCP Server Integration

### Question
MCP server integration details — can SDK connect to existing MCP servers?

### Answer (Resolved ✅)
**Fully supported via `mcpServers` option.**

From SDK research:
```typescript
const options: Options = {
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
    "Read", "Write", "Edit",
    "mcp__atlassian__*",           // All Atlassian tools
    "mcp__google-workspace__*"     // All Google tools
  ]
};
```

**Tool naming convention:** `mcp__<server-name>__<tool-name>`

**Also supported:**
- Stdio servers (local processes)
- File-based config via `.mcp.json` in project root
- Check server status via `q.mcpServerStatus()`

---

## 6. node-pty on Windows

### Question
Any gotchas with node-pty native module on Windows?

### Answer (Resolved ✅)
**Several important gotchas identified.**

From Terminal research:

**Requirements:**
- Windows 10 version 1809 (build 18309) or later
- Visual Studio Build Tools with C++ workload
- Python 3.x
- Install: `npm install --global windows-build-tools` (as admin)

**Critical:**
1. **ConPTY only** — WinPTY support removed. No workaround for older Windows.
2. **Must pass `process.env`** — PowerShell crashes without `SystemRoot` env var
3. **ASAR unpacking required** — Native `.node` files can't load from ASAR

**package.json:**
```json
{
  "scripts": {
    "postinstall": "electron-builder install-app-deps"
  }
}
```

**electron-builder config:**
```json
{
  "asar": true,
  "asarUnpack": ["**/*.node", "**/node-pty/**/*"]
}
```

**Error handling:** Catch EPIPE errors on PTY kill to prevent crashes.

---

## 7. Bitbucket API Authentication

### Question
What's the best auth method for Bitbucket REST API?

### Answer (Resolved ✅)
**App Password recommended, but plan for OAuth migration.**

From External APIs research:

**Recommended (for now):** App Password
- Simple setup: username + app password
- No token refresh needed
- Works well for desktop apps

**Implementation:**
```typescript
const auth = Buffer.from(`${username}:${appPassword}`).toString('base64');
const headers = {
  'Authorization': `Basic ${auth}`,
  'Accept': 'application/json'
};
```

**⚠️ CRITICAL WARNING:**
App passwords will be **deprecated June 9, 2026**. Must migrate to OAuth 2.0 before then.

**Rate limits:**
- 1,000 requests/hour for workspaces up to 100 seats
- Scales up to 10,000 for larger workspaces
- Check `X-RateLimit-Remaining` header

**Required scopes:**
- `Repositories: Read`
- `Pull requests: Read`
- `Pipelines: Read` (for CI/CD)

---

## Summary

| Question | Status | Phase Impact |
|----------|--------|--------------|
| SDK Auth & Billing | ✅ Resolved | None |
| Context Window Tracking | ✅ Resolved | Phase 6 |
| Mode Switching | ✅ Resolved | Phase 6 |
| Session Management | ⚠️ Partial | Phase 3 - need custom tracking |
| MCP Integration | ✅ Resolved | Phase 3, 10 |
| node-pty Windows | ✅ Resolved | Phase 2 |
| Bitbucket Auth | ✅ Resolved | Phase 8 - plan OAuth migration |

All major blockers resolved. Implementation can proceed with the research findings.
