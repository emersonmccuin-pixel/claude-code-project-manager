# Problem Statement: Project Management for Claude Code Workflow

*Last Updated: 2025-02-02*

---

## Overview

Working across multiple projects with Claude Code in VS Code has become unmanageable. The core issue is **context fragmentation**—too many projects, too many windows, no central way to track state or navigate between them.

---

## The Environment

- **Workspace:** `E:\Claude Code Projects\` containing 10+ independent projects
- **Current Tool:** Claude Code via VS Code Extension
- **Repositories:** Mix of Bitbucket (work/HAAS Alert) and GitHub (personal)
- **Active Projects:** ~5 at any time, up to 10+

---

## Problem 1: Lost in Windows and Tabs

**Symptoms:**
- Multiple VS Code windows open, each with multiple tabs
- Can't quickly identify which window is which project
- Frequently open the wrong file in the wrong project context
- Context switching requires hunting through windows

**Impact:** Time wasted navigating. Mental overhead tracking what's where.

---

## Problem 2: Forgetting Where I Left Off

**Symptoms:**
- Return to a project after days/weeks, can't remember what I was doing
- Spend significant time re-orienting: reading code, checking git history, finding notes
- No consistent place to record "current state" across projects
- Claude Code sessions don't persist context between sessions

**Impact:** Ramp-up time on every project switch. Lost momentum. Sometimes duplicate work.

---

## Problem 3: No Central Dashboard

**Symptoms:**
- No single view showing all projects and their status
- Have to manually check each project to know its state
- No way to prioritize across projects
- Can't quickly answer "what needs attention?"

**Impact:** Projects fall through cracks. Hard to prioritize. No visibility into workload.

---

## Problem 4: Git/Deployment State is Opaque

**Symptoms:**
- Don't know which branch I'm on without navigating to the project
- Don't know if there are uncommitted changes
- PR status requires opening Bitbucket/GitHub in browser
- CI/CD pipeline status requires checking Bitbucket manually
- No unified view across GitHub (personal) and Bitbucket (work)

**Current Workflow:**
```
Feature branch → PR → merge to dev → staging → merge to main → production
```

**Impact:** Miss PR reviews. Forget about open PRs. Lose track of what's deployed vs. local.

---

## Problem 5: No Repeatable System

**Symptoms:**
- Different approaches for different projects (inconsistent)
- No enforced workflow or checkpoints
- Easy to skip steps (tests, commits, documentation)
- No structure for starting work, pausing work, or finishing work

**Impact:** Quality varies. Steps get skipped. No predictability.

---

## Requirements for a Solution

### Must Have

1. **Single dashboard view** of all projects with:
   - Project name and path
   - Git branch and status (uncommitted changes, ahead/behind)
   - Open PR status (if any)
   - Quick indicator of "needs attention"

2. **Easy project switching** that:
   - Takes me to the project quickly
   - Loads relevant context (what I was working on)
   - Shows current git/PR state on arrival

3. **Minimal manual maintenance**:
   - Auto-discover projects
   - Auto-read git state
   - Auto-fetch PR/CI status
   - "Where I left off" should be automatic or very low friction

4. **Works with both GitHub and Bitbucket**

### Nice to Have

1. **CI/CD pipeline status** for Bitbucket projects
2. **Todo/task tracking** per project
3. **Time-based history** (what did I work on last week)
4. **Works independently of Claude Code** for quick status checks

### Constraints

- Should integrate with existing workflow, not replace it entirely
- Shouldn't require significant ongoing maintenance
- Must handle projects with no git (local scripts/docs)
- Should work on Windows

---

## Success Criteria

The solution is successful if:

1. I can see all project statuses in < 5 seconds
2. Switching to a project and getting oriented takes < 30 seconds
3. I never forget about an open PR or pending review
4. "Where was I?" is answered automatically, not through archaeology
5. The system doesn't require daily manual updates to stay accurate

---

## Non-Goals

- Full project management (Jira-level features)
- Time tracking
- Team collaboration features
- Replacing git or existing CI/CD

---

## Current Pain Points Summary

| Problem | Frequency | Severity |
|---------|-----------|----------|
| Lost in windows/tabs | Daily | Medium |
| Forgetting where I left off | Weekly | High |
| No central dashboard | Daily | High |
| Git/PR state opaque | Daily | Medium |
| No repeatable system | Ongoing | Medium |

---

*This document captures the problems. See [OPTIONS.md](OPTIONS.md) for potential solutions.*
