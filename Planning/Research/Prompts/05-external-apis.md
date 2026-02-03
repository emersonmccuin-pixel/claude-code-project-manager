# Research Prompt: External APIs

*Stream 5 of 5 — Covers Phases 5, 8, and 11*

---

## Your Mission

Research Git CLI integration, GitHub API/CLI, and Bitbucket API for fetching repository status, pull requests, and CI/CD pipeline information.

---

## Context

We're building a desktop app that shows:
- **Git status** — branch, uncommitted changes, ahead/behind remote
- **Pull requests** — open PRs, review status, comments
- **CI/CD status** — pipeline runs, pass/fail, deployment status

User has both GitHub (personal) and Bitbucket (work) repositories.

**Project location:** `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\app\`

---

## Research Questions

### Git CLI (Phase 5)
1. Best way to call git from Node.js? (child_process vs simple-git vs isomorphic-git)
2. How to get current branch? (`git branch --show-current`)
3. How to get uncommitted changes count? (`git status --porcelain`)
4. How to get ahead/behind remote? (`git rev-list --count`)
5. How to detect if directory is a git repo?
6. Performance: how to avoid blocking UI with git calls?

### GitHub Integration (Phase 8)
1. GitHub CLI (`gh`) vs GitHub REST API vs GraphQL — which for PR status?
2. How to list PRs for current branch?
3. How to get PR review status (approved, changes requested)?
4. How to get PR comments count?
5. Authentication: assume `gh` is already authenticated?

### GitHub Actions (Phase 11)
1. How to get workflow run status for a branch?
2. `gh run list` vs API — which is better?
3. How to get job-level status within a workflow?
4. How often can we poll without hitting rate limits?

### Bitbucket Integration (Phase 8)
1. Bitbucket REST API authentication options?
2. How to list PRs: `GET /repositories/{workspace}/{repo}/pullrequests`
3. How to get PR approval status?
4. How to handle pagination for large PR lists?

### Bitbucket Pipelines (Phase 11)
1. API endpoint for pipeline status?
2. How to filter by branch?
3. How to get step-level status?
4. Rate limits and caching strategies?

### Caching & Performance
1. How often to refresh git status? (on focus? on interval?)
2. How to cache PR/CI data to avoid excessive API calls?
3. How to handle offline mode gracefully?

### Error Handling
1. What if git is not installed?
2. What if gh CLI is not authenticated?
3. What if Bitbucket credentials are invalid?
4. How to show meaningful errors to user?

---

## Output Format

Write your findings to: `E:\Claude Code Projects\CLAUDE\Claude Code Project Manager\Planning\Research\Results\05-external-apis.md`

Use this structure:

```markdown
## External APIs Research Findings

### Recommendations
- [Recommendation]: [Rationale]

### Gotchas / Warnings
- [Warning]: [Why it matters]

### Dependencies on Other Streams
- Terminal layer (Stream 2) if we run git via shell
- IPC patterns from Electron Foundation (Stream 1)
- Data storage for caching (Stream 4)

### Provides to Other Streams
- Git status data for project details
- PR status for display
- CI/CD status for visualizer

### Code Patterns / Examples
[Include actual code snippets for:]
- Git status fetching
- GitHub PR fetching (gh CLI)
- Bitbucket API calls
- Caching strategy

### Updates to Implementation Guide
- Phase 5: [Specific changes for git status]
- Phase 8: [Specific changes for PR integration]
- Phase 11: [Specific changes for CI/CD visualizer]
```

---

## Resources to Check

- GitHub CLI docs: https://cli.github.com/manual/
- GitHub REST API: https://docs.github.com/en/rest
- Bitbucket REST API: https://developer.atlassian.com/cloud/bitbucket/rest/
- simple-git npm package
- isomorphic-git

---

## Scope Boundaries

**IN SCOPE:**
- Git CLI usage patterns
- GitHub CLI and API
- Bitbucket API
- CI/CD status APIs
- Caching strategies
- Error handling

**OUT OF SCOPE:**
- How to display the data in UI (that's implementation)
- Terminal integration details (Stream 2)
- Data persistence patterns (Stream 4)

Research API integration patterns only — other streams handle storage and display.
