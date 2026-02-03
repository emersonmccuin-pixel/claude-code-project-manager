# Solution Options: Project Management System

*Last Updated: 2025-02-02*

---

## Options Overview

| Option | Approach | Complexity | Automation Level |
|--------|----------|------------|------------------|
| 1 | Manual tracking file + conventions | Low | None |
| 2 | Claude Code skill (`/projects`) | Medium | High |
| 3 | External tool (Obsidian/Notion) | Medium | Low |
| 4 | Terminal Claude Code + session management | Medium | Medium |
| 5 | Agent SDK standalone app | High | High |

---

## Option 1: Manual Tracking File + Conventions

**What it is:** A `PROJECTS.md` file in the workspace root that manually tracks all projects, their status, and next actions.

**Implementation:**
- Single markdown file listing all projects
- Each project has status, current branch, next action
- Rely on discipline to keep it updated

**Pros:**
- Zero setup
- Works outside Claude Code
- Simple to understand

**Cons:**
- Requires manual maintenance (won't happen consistently)
- No automation—git status, PR status all manual
- Stale quickly

**Verdict:** ❌ Rejected. Requires too much manual effort. Will become stale.

---

## Option 2: Claude Code Skill (`/projects`)

**What it is:** A custom skill that scans projects, reads git state, and presents a dashboard.

**Implementation:**
```
/projects              → Show dashboard of all projects + git state
/projects switch <n>   → Switch to project, show context
/projects update       → Record current status (optional)
```

**What can be automated:**
- Project discovery (scan directories)
- Git branch, uncommitted changes, ahead/behind
- GitHub PR status via `gh` CLI
- Bitbucket PR status via REST API
- Last modified timestamps

**What needs manual input:**
- "Where I left off" notes (but could be optional)

**Pros:**
- Lives inside Claude Code workflow
- High automation for git/PR state
- Low friction to use

**Cons:**
- Only works when Claude Code is running
- Project switching in same session (context can bleed)
- "Where I left off" still somewhat manual unless inferred

**Open Questions:**
- Can Bitbucket API be accessed with existing Atlassian MCP credentials?
- How to handle "context switch" cleanly within same Claude session?

**Verdict:** ✅ Viable. Good balance of automation and simplicity.

---

## Option 3: External Tool (Obsidian/Notion)

**What it is:** Use a dedicated note-taking/project management tool as the command center, with links back to VS Code.

**Implementation:**
- Obsidian vault or Notion workspace
- Project pages with metadata
- Links to VS Code via `vscode://file/path` protocol
- Daily notes for work tracking

**Pros:**
- Powerful project management features (Obsidian plugins, Notion databases)
- Works independently of Claude Code
- Good for time-based history

**Cons:**
- Another tool to manage
- No automation for git/PR state (manual updates)
- Context split between two systems

**Verdict:** ❌ Rejected. Adds another tool without solving automation problem.

---

## Option 4: Terminal Claude Code + Session Management

**What it is:** Switch from VS Code extension to terminal-based Claude Code with structured session management.

**Implementation:**
- Use Windows Terminal with named tabs (one per project)
- Each tab runs `claude` in that project's directory
- Claude Code's conversation memory persists per-project
- Combine with Option 2 (skill) for dashboard

**Pros:**
- Cleaner project isolation (separate terminal sessions)
- Each project has its own Claude context
- Named tabs provide visual navigation

**Cons:**
- Different workflow than VS Code extension
- Still need dashboard solution (combine with Option 2)
- "Where I left off" still not fully automatic

**Verdict:** ✅ Viable as workflow change, but needs Option 2 or 5 for dashboard.

---

## Option 5: Agent SDK Standalone App

**What it is:** A custom CLI application built with Claude Agent SDK that manages projects and spawns Claude sessions.

**Implementation:**
```
project-manager
├── Dashboard showing all projects
├── Git/PR/CI status (automated)
├── Project selection → spawns Claude session
└── Session persistence per project (SDK feature)
```

**Key SDK Features:**
- **Sessions:** Persistent per-project. Resume where you left off automatically.
- **Built-in tools:** Bash, Glob, Grep, Read for scanning state
- **MCP integration:** Connect Bitbucket API, GitHub, Jira
- **Subagents:** Specialized agents for different tasks

**Architecture:**
```
┌─────────────────────────────────────────────┐
│         Project Manager CLI                 │
│  (Python/TypeScript app using Agent SDK)   │
├─────────────────────────────────────────────┤
│  Dashboard: All projects + git/PR status    │
│  Commands: list, open, status, new          │
└─────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────┐
│  Claude Agent Sessions (per project)        │
│  - Persistent context per project           │
│  - Resume where you left off automatically  │
└─────────────────────────────────────────────┘
```

**Pros:**
- "Where I left off" is automatic (session memory)
- Clean project isolation (separate sessions)
- Full automation for git/PR/CI state
- Works independently (dashboard always available)
- Maximum customization

**Cons:**
- Most complex to build
- New tool to maintain

**Open Questions:**
- ~~How does session persistence actually work?~~ **Answered: Full context preserved**
- ~~What's the cost model for SDK usage?~~ **Answered: Can use Max plan via CLAUDE_CODE_OAUTH_TOKEN**
- [ ] Can it integrate with existing MCP servers?

**Verdict:** ✅ Most promising. Session persistence + Max plan support makes this attractive.

---

## Comparison Matrix

| Requirement | Opt 1 | Opt 2 | Opt 3 | Opt 4 | Opt 5 | Opt 2+4 |
|-------------|-------|-------|-------|-------|-------|---------|
| Single dashboard | ✅ | ✅ | ✅ | ⚠️ | ✅ | ✅ |
| Auto git status | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Auto PR status | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| "Where I left off" auto | ❌ | ⚠️ | ❌ | ⚠️ | ✅ | ⚠️ |
| Works outside Claude | ✅ | ❌ | ✅ | ❌ | ✅ | ❌ |
| Minimal maintenance | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| GitHub + Bitbucket | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Uses Max plan (no extra cost)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Project isolation | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ |

Legend: ✅ = Yes, ⚠️ = Partial, ❌ = No

---

## Current Thinking

**Leading option:** Option 5 (Agent SDK App)

### Cost Is No Longer a Blocker

**CORRECTED:** Agent SDK CAN use Max subscription via `CLAUDE_CODE_OAUTH_TOKEN`.

Both options now use Max plan - no additional API costs for either approach.

### Revised Assessment

**Option 5 (Agent SDK)** is now the leading choice because:
- Session persistence solves "where I left off" automatically
- Clean project isolation (separate sessions per project)
- Dashboard works independently of Claude Code sessions
- Uses Max plan (no extra cost)
- Full customization for git/PR/CI integration
- Can use Opus + extended thinking (your preference)

**Option 2 (Skill)** is still viable as a simpler alternative:
- Less work to build
- Lives inside existing Claude Code workflow
- But: no automatic session persistence, project switching is messier

### Recommended Architecture

```
┌─────────────────────────────────────────────┐
│     Project Manager CLI (Agent SDK)         │
│     Auth: CLAUDE_CODE_OAUTH_TOKEN (Max)     │
├─────────────────────────────────────────────┤
│  /list       → Dashboard of all projects    │
│  /open <n>   → Resume project session       │
│  /status     → Git/PR/CI details            │
└─────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────┐
│  Persistent Sessions (per project)          │
│  - Full context preserved                   │
│  - Opus + extended thinking                 │
│  - Resume exactly where you left off        │
└─────────────────────────────────────────────┘
```

**Next steps:**
1. Prototype the Agent SDK project manager
2. Test session persistence with Opus + thinking
3. Build git/Bitbucket/GitHub integration

---

## Research Findings

### Agent SDK Sessions (Researched 2025-02-02)

**How sessions work:**
- SDK automatically creates a session and returns a `session_id` in the first message
- Resume with `options: { resume: sessionId }` - SDK loads full conversation history and context
- Can **fork** sessions to branch off (explore alternatives without modifying original)
- Claude remembers everything from the session: files read, edits made, conversation history

**Session persistence is real and useful:**
```python
# First session
async for message in query(prompt="Help me build auth system"):
    if message.subtype == 'init':
        session_id = message.session_id  # Save this

# Later - resume with full context
async for message in query(
    prompt="Continue where we left off",
    options=ClaudeAgentOptions(resume=session_id)
):
    # Claude remembers everything from the first session
```

### Agent SDK Authentication - CORRECTED (2025-02-02)

**Good news:** Agent SDK CAN use Max subscription for personal use.

| Mode | Auth Method | Works? |
|------|-------------|--------|
| Interactive `claude` CLI | Max subscription | ✅ Yes |
| Agent SDK programmatic | `CLAUDE_CODE_OAUTH_TOKEN` | ✅ Yes |
| Agent SDK programmatic | `ANTHROPIC_API_KEY` | ✅ Yes (but costs money) |

**How to use Max subscription with Agent SDK:**

```bash
# Step 1: Generate token from your Max subscription
claude setup-token

# Step 2: Set environment variable (NOT ANTHROPIC_API_KEY)
export CLAUDE_CODE_OAUTH_TOKEN=<your-token>
```

**Confirmed working** as of SDK version 0.1.58+ (Dec 2025).

**Important caveat:** Official docs discourage third-party developers from using this for apps distributed to others. But for personal tools you build for yourself, it works fine.

**Cost implications (REVISED):**
- Option 2 (Skill): Uses Max plan ✅
- Option 5 (Agent SDK): **Also uses Max plan** via `CLAUDE_CODE_OAUTH_TOKEN` ✅

**Sources:**
- [GitHub: Claude Max Usage with SDK](https://github.com/anthropics/claude-agent-sdk-typescript/issues/11)
- [Claude Code with Pro/Max plan](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan)

### Research Still Needed

### Agent SDK
- [x] How does session persistence work exactly? **ANSWERED - full context preserved**
- [x] Cost model for SDK usage? **ANSWERED - Can use Max plan via `CLAUDE_CODE_OAUTH_TOKEN`**
- [ ] Can sessions be listed/managed programmatically? (list all sessions, delete old ones)
- [ ] MCP server integration details

### Bitbucket Integration
- [ ] Can existing Atlassian MCP credentials access Bitbucket API?
- [ ] What Bitbucket REST API endpoints needed? (PRs, pipelines)
- [ ] Is there a Bitbucket CLI worth using?

### GitHub Integration
- [ ] Confirm `gh` CLI is installed and authenticated
- [ ] What `gh` commands needed? (`gh pr list`, `gh pr status`)

---

## Decision Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2025-02-02 | Rejected Option 1 (manual tracking) | Won't maintain it consistently |
| 2025-02-02 | Rejected Option 3 (external tool) | Adds complexity without solving core automation need |
| 2025-02-02 | Exploring Options 2 and 5 | Best balance of automation and feasibility |
| 2025-02-02 | ~~Option 5 less attractive due to cost~~ | ~~Agent SDK requires API tokens~~ **CORRECTED** |
| 2025-02-02 | **Option 5 confirmed viable** | Agent SDK CAN use Max plan via `CLAUDE_CODE_OAUTH_TOKEN` |
| 2025-02-02 | **Option 5 is leading choice** | Session persistence + Max plan + Opus support = best fit |
| 2025-02-02 | **Tech stack: Electron + React** | Best terminal quality (xterm.js), fast dev, TypeScript SDK |
| 2025-02-02 | **Embedded terminal** | Preferred UX, fallback to external if issues |

---

*This document will be updated as we explore options further.*
