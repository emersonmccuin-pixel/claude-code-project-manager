# External APIs Research Findings

*Stream 5 of 5 - Covers Phases 5, 8, and 11*
*Research completed: 2026-02-02*

---

## Executive Summary

This document covers integration patterns for Git CLI, GitHub API/CLI, and Bitbucket API. The recommended approach uses **simple-git** for Git operations, **gh CLI** for GitHub (assuming pre-authenticated), and **direct REST API calls** for Bitbucket with app password authentication.

---

## Recommendations

| Component | Recommendation | Rationale |
|-----------|---------------|-----------|
| Git operations | **simple-git** | Most popular (5.9M weekly downloads), async/Promise-based, good TypeScript support, spawns child processes under the hood so no native modules to compile |
| GitHub PRs/Actions | **gh CLI** | Already installed/authenticated on user's system, JSON output, avoids managing tokens |
| Bitbucket PRs/Pipelines | **REST API direct** | No official CLI, app passwords work well, straightforward REST endpoints |
| Git detection | **which/where command** | Check if git binary exists before attempting operations |
| Caching | **In-memory + file-based** | Cache API responses for 5 minutes, git status on focus/interval |

---

## Gotchas / Warnings

| Warning | Why It Matters |
|---------|----------------|
| **Bitbucket app passwords deprecated June 2026** | Must plan migration to OAuth 2.0 before deadline |
| **Git ahead/behind requires fetch first** | `rev-list --count` uses cached data; must `git fetch` for accurate counts |
| **GitHub rate limits shared across GraphQL/REST** | 5,000 requests/hour for authenticated users; 60/hour unauthenticated |
| **Bitbucket pagination max 100 per page** | Must handle pagination for repos with many PRs |
| **gh auth status exit code bug** | In some versions, `gh auth status` returns 0 even when not authenticated |
| **simple-git spawns processes** | Can block event loop if not used with async/await properly |
| **Electron main process blocking** | All git/API calls MUST run in main process or worker, never renderer |
| **Bitbucket API statuses differ from UI** | API returns different status strings than what UI displays |

---

## Dependencies on Other Streams

| Stream | Dependency | Details |
|--------|------------|---------|
| Stream 1 (Electron Foundation) | IPC patterns | Git/API services run in main process, communicate via IPC |
| Stream 2 (Terminal Layer) | Shell execution | May need to spawn git/gh commands through PTY for some operations |
| Stream 4 (Data & State) | Caching storage | Cache API responses in electron-store or file-based storage |

---

## Provides to Other Streams

| Consumer | Data Provided |
|----------|--------------|
| Project Details (Phase 5) | Git status: branch, uncommitted changes, ahead/behind |
| PR Integration (Phase 8) | Pull request list, review status, comments count |
| CI/CD Visualizer (Phase 11) | Pipeline runs, job statuses, deployment status |
| Project Tree (Phase 4) | Repo type detection (GitHub/Bitbucket/local) |

---

## Research Answers

### Git CLI (Phase 5)

#### 1. Best way to call git from Node.js?

**Recommendation: simple-git**

| Library | Weekly Downloads | Stars | Pros | Cons |
|---------|-----------------|-------|------|------|
| simple-git | 5.9M | 3.7K | Easy API, async/await, no native modules | Spawns child processes |
| isomorphic-git | 494K | 7.7K | Pure JS, works in browser | Slower for large repos |
| nodegit | 47K | 5.7K | Native performance | Complex installation, native bindings |
| child_process | Built-in | N/A | Full control | Manual parsing, more boilerplate |

**simple-git** is the right choice because:
- Promises/async-await support out of the box
- No native modules (unlike nodegit) - easier Electron packaging
- Mature, widely used, good documentation
- TypeScript definitions included

#### 2. How to get current branch?

```typescript
import simpleGit, { SimpleGit } from 'simple-git';

const git: SimpleGit = simpleGit(projectPath);
const branchSummary = await git.branch();
const currentBranch = branchSummary.current;

// Or using raw command:
const result = await git.raw(['branch', '--show-current']);
const branch = result.trim();
```

#### 3. How to get uncommitted changes count?

```typescript
const status = await git.status();

const uncommittedCount =
  status.modified.length +
  status.created.length +
  status.deleted.length +
  status.renamed.length;

// status also provides:
// - status.not_added (untracked files)
// - status.conflicted
// - status.staged
```

#### 4. How to get ahead/behind remote?

```typescript
// IMPORTANT: Must fetch first for accurate counts
await git.fetch();

const status = await git.status();
const ahead = status.ahead;   // commits ahead of remote
const behind = status.behind; // commits behind remote

// Or using raw git command:
const result = await git.raw([
  'rev-list',
  '--left-right',
  '--count',
  `${currentBranch}...origin/${currentBranch}`
]);
const [aheadCount, behindCount] = result.trim().split('\t').map(Number);
```

#### 5. How to detect if directory is a git repo?

```typescript
import simpleGit from 'simple-git';

async function isGitRepo(path: string): Promise<boolean> {
  try {
    const git = simpleGit(path);
    const isRepo = await git.checkIsRepo();
    return isRepo;
  } catch {
    return false;
  }
}

// Alternative: Check for .git folder
import { existsSync } from 'fs';
import { join } from 'path';

function isGitRepoSync(path: string): boolean {
  return existsSync(join(path, '.git'));
}
```

#### 6. Performance: how to avoid blocking UI with git calls?

```typescript
// 1. Always use async methods (simple-git is async by default)
// 2. Run in Electron main process, not renderer
// 3. Use AbortController for cancellation

import simpleGit, { SimpleGit, SimpleGitOptions } from 'simple-git';

const options: Partial<SimpleGitOptions> = {
  baseDir: projectPath,
  binary: 'git',
  maxConcurrentProcesses: 6, // Limit parallel processes
  timeout: {
    block: 2000, // Timeout for blocking operations
  },
};

const git: SimpleGit = simpleGit(options);

// With AbortController (requires Node >= 16)
const controller = new AbortController();
const { signal } = controller;

try {
  const status = await git.status({ signal });
} catch (err) {
  if (err.name === 'AbortError') {
    console.log('Git operation cancelled');
  }
}

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);
```

---

### GitHub Integration (Phase 8)

#### 1. GitHub CLI (gh) vs REST API vs GraphQL - which for PR status?

**Recommendation: gh CLI for this app**

| Approach | Pros | Cons |
|----------|------|------|
| gh CLI | Pre-authenticated, JSON output, simple | Requires gh installed, spawns process |
| REST API | Direct control, no external deps | Must manage tokens, rate limit headers |
| GraphQL | Efficient batching, fewer requests | Complex queries, token management |

**gh CLI is best because:**
- User already has it installed and authenticated (per requirements)
- JSON output makes parsing easy
- Avoids token management complexity
- One-liner commands for common operations

#### 2. How to list PRs for current branch?

```typescript
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

interface GitHubPR {
  number: number;
  title: string;
  state: string;
  reviewDecision: string | null;
  url: string;
  headRefName: string;
}

async function listPRsForBranch(repoPath: string, branch: string): Promise<GitHubPR[]> {
  const { stdout } = await execAsync(
    `gh pr list --head "${branch}" --json number,title,state,reviewDecision,url,headRefName`,
    { cwd: repoPath }
  );

  return JSON.parse(stdout);
}

// Or list all PRs for the repo:
async function listAllPRs(repoPath: string): Promise<GitHubPR[]> {
  const { stdout } = await execAsync(
    `gh pr list --json number,title,state,reviewDecision,url,headRefName,comments`,
    { cwd: repoPath }
  );

  return JSON.parse(stdout);
}
```

#### 3. How to get PR review status (approved, changes requested)?

```typescript
interface PRReviewStatus {
  number: number;
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  reviews: Array<{
    author: { login: string };
    state: string;
    submittedAt: string;
  }>;
}

async function getPRReviewStatus(repoPath: string, prNumber: number): Promise<PRReviewStatus> {
  const { stdout } = await execAsync(
    `gh pr view ${prNumber} --json number,reviewDecision,reviews`,
    { cwd: repoPath }
  );

  return JSON.parse(stdout);
}

// reviewDecision values:
// - APPROVED: All required reviews approve
// - CHANGES_REQUESTED: At least one reviewer requested changes
// - REVIEW_REQUIRED: Reviews needed but not yet provided
// - null: No review requirements
```

#### 4. How to get PR comments count?

```typescript
interface PRWithComments {
  number: number;
  title: string;
  comments: Array<{
    author: { login: string };
    body: string;
    createdAt: string;
  }>;
}

async function getPRComments(repoPath: string, prNumber: number): Promise<number> {
  const { stdout } = await execAsync(
    `gh pr view ${prNumber} --json comments`,
    { cwd: repoPath }
  );

  const data: PRWithComments = JSON.parse(stdout);
  return data.comments.length;
}
```

#### 5. Authentication: assume gh is already authenticated?

**Yes, assume gh is pre-authenticated.** But verify on startup:

```typescript
async function checkGitHubAuth(): Promise<{ authenticated: boolean; user?: string; error?: string }> {
  try {
    const { stdout, stderr } = await execAsync('gh auth status 2>&1');

    // Parse output for username
    const userMatch = stdout.match(/Logged in to github.com as (\S+)/);

    return {
      authenticated: true,
      user: userMatch ? userMatch[1] : undefined
    };
  } catch (error) {
    return {
      authenticated: false,
      error: 'GitHub CLI not authenticated. Run `gh auth login` to authenticate.'
    };
  }
}

// Also verify gh is installed:
async function checkGitHubCLI(): Promise<boolean> {
  try {
    await execAsync('gh --version');
    return true;
  } catch {
    return false;
  }
}
```

---

### GitHub Actions (Phase 11)

#### 1. How to get workflow run status for a branch?

```typescript
interface WorkflowRun {
  databaseId: number;
  name: string;
  displayTitle: string;
  headBranch: string;
  status: string;       // 'queued' | 'in_progress' | 'completed'
  conclusion: string | null;  // 'success' | 'failure' | 'cancelled' | null
  url: string;
  createdAt: string;
  updatedAt: string;
}

async function getWorkflowRunsForBranch(
  repoPath: string,
  branch: string,
  limit: number = 10
): Promise<WorkflowRun[]> {
  const { stdout } = await execAsync(
    `gh run list --branch "${branch}" --limit ${limit} --json databaseId,name,displayTitle,headBranch,status,conclusion,url,createdAt,updatedAt`,
    { cwd: repoPath }
  );

  return JSON.parse(stdout);
}
```

#### 2. gh run list vs API - which is better?

| Feature | gh run list | REST API |
|---------|------------|----------|
| Authentication | Uses existing gh auth | Requires token header |
| Output format | JSON with --json flag | JSON |
| Filtering | --branch, --status, --workflow | Query parameters |
| Rate limits | Same (uses API internally) | Same |
| Ease of use | Simple | More flexible |

**Recommendation: gh CLI** - simpler for our use case, handles auth automatically.

```typescript
// gh CLI approach (recommended)
const runs = await execAsync(
  `gh run list --branch dev --status completed --limit 5 --json conclusion,url`,
  { cwd: repoPath }
);

// REST API approach (if needed later)
const response = await fetch(
  `https://api.github.com/repos/${owner}/${repo}/actions/runs?branch=${branch}&per_page=5`,
  { headers: { Authorization: `token ${token}` } }
);
```

#### 3. How to get job-level status within a workflow?

```typescript
interface WorkflowJob {
  name: string;
  status: string;
  conclusion: string | null;
  startedAt: string;
  completedAt: string | null;
  steps: Array<{
    name: string;
    status: string;
    conclusion: string | null;
    number: number;
  }>;
}

async function getWorkflowJobs(repoPath: string, runId: number): Promise<WorkflowJob[]> {
  const { stdout } = await execAsync(
    `gh run view ${runId} --json jobs`,
    { cwd: repoPath }
  );

  const data = JSON.parse(stdout);
  return data.jobs;
}

// Example usage for CI/CD visualizer:
async function getPipelineStatus(repoPath: string, branch: string) {
  // Get latest run
  const runs = await getWorkflowRunsForBranch(repoPath, branch, 1);

  if (runs.length === 0) {
    return { status: 'unknown', jobs: [] };
  }

  const latestRun = runs[0];
  const jobs = await getWorkflowJobs(repoPath, latestRun.databaseId);

  return {
    status: latestRun.conclusion || latestRun.status,
    url: latestRun.url,
    jobs
  };
}
```

#### 4. How often can we poll without hitting rate limits?

**GitHub Limits:**
- Authenticated: 5,000 requests/hour = ~83 requests/minute
- Secondary limit: 900 points/minute for REST

**Safe Polling Intervals:**

| Use Case | Interval | Rationale |
|----------|----------|-----------|
| Active project (focused) | 60 seconds | Real-time feel without hitting limits |
| Background projects | 5 minutes | Minimal impact, still current |
| Manual refresh | On-demand | User-triggered |

```typescript
const POLLING_INTERVALS = {
  ACTIVE_PROJECT: 60_000,      // 1 minute
  BACKGROUND_PROJECT: 300_000,  // 5 minutes
  MINIMUM_BETWEEN_REQUESTS: 1000  // 1 second debounce
};

// Check remaining rate limit
async function getRateLimitStatus(): Promise<{ remaining: number; reset: Date }> {
  const { stdout } = await execAsync('gh api rate_limit');
  const data = JSON.parse(stdout);

  return {
    remaining: data.rate.remaining,
    reset: new Date(data.rate.reset * 1000)
  };
}
```

---

### Bitbucket Integration (Phase 8)

#### 1. Bitbucket REST API authentication options?

| Method | Use Case | Expiration |
|--------|----------|------------|
| App Password | Scripts, CLI tools | Never (until revoked) |
| OAuth 2.0 | Third-party apps | Access token expires |
| Repository Access Token | CI/CD, automation | Configurable |

**Recommendation: App Password** for this desktop app.

**WARNING: App passwords will be deprecated June 9, 2026. Plan OAuth 2.0 migration.**

```typescript
// App Password authentication
const BITBUCKET_USERNAME = process.env.BITBUCKET_USERNAME;
const BITBUCKET_APP_PASSWORD = process.env.BITBUCKET_APP_PASSWORD;

const auth = Buffer.from(`${BITBUCKET_USERNAME}:${BITBUCKET_APP_PASSWORD}`).toString('base64');

const headers = {
  'Authorization': `Basic ${auth}`,
  'Accept': 'application/json'
};
```

#### 2. How to list PRs

```typescript
interface BitbucketPR {
  id: number;
  title: string;
  state: 'OPEN' | 'MERGED' | 'DECLINED' | 'SUPERSEDED';
  source: {
    branch: { name: string };
  };
  destination: {
    branch: { name: string };
  };
  author: {
    display_name: string;
    account_id: string;
  };
  created_on: string;
  updated_on: string;
  links: {
    html: { href: string };
  };
}

interface BitbucketPRResponse {
  values: BitbucketPR[];
  page: number;
  pagelen: number;
  size: number;
  next?: string;  // URL for next page
}

async function listBitbucketPRs(
  workspace: string,
  repoSlug: string,
  state: 'OPEN' | 'MERGED' | 'DECLINED' = 'OPEN'
): Promise<BitbucketPR[]> {
  const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pullrequests?state=${state}&pagelen=50`;

  const response = await fetch(url, { headers });
  const data: BitbucketPRResponse = await response.json();

  return data.values;
}

// Filter by source branch:
async function getPRsForBranch(
  workspace: string,
  repoSlug: string,
  branchName: string
): Promise<BitbucketPR[]> {
  const allPRs = await listBitbucketPRs(workspace, repoSlug);
  return allPRs.filter(pr => pr.source.branch.name === branchName);
}
```

#### 3. How to get PR approval status?

```typescript
interface BitbucketParticipant {
  user: {
    display_name: string;
    account_id: string;
  };
  role: 'PARTICIPANT' | 'REVIEWER';
  approved: boolean;
  state: 'approved' | 'changes_requested' | null;
}

interface PRWithParticipants extends BitbucketPR {
  participants: BitbucketParticipant[];
}

async function getPRApprovalStatus(
  workspace: string,
  repoSlug: string,
  prId: number
): Promise<{
  approved: boolean;
  approvers: string[];
  changesRequested: boolean;
  changesRequestedBy: string[];
}> {
  const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pullrequests/${prId}?fields=participants`;

  const response = await fetch(url, { headers });
  const pr: PRWithParticipants = await response.json();

  const approvers = pr.participants
    .filter(p => p.approved)
    .map(p => p.user.display_name);

  const changesRequestedBy = pr.participants
    .filter(p => p.state === 'changes_requested')
    .map(p => p.user.display_name);

  return {
    approved: approvers.length > 0 && changesRequestedBy.length === 0,
    approvers,
    changesRequested: changesRequestedBy.length > 0,
    changesRequestedBy
  };
}
```

#### 4. How to handle pagination for large PR lists?

```typescript
async function getAllBitbucketPRs(
  workspace: string,
  repoSlug: string
): Promise<BitbucketPR[]> {
  const allPRs: BitbucketPR[] = [];
  let url: string | undefined =
    `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pullrequests?pagelen=100`;

  while (url) {
    const response = await fetch(url, { headers });
    const data: BitbucketPRResponse = await response.json();

    allPRs.push(...data.values);
    url = data.next;  // Will be undefined when no more pages

    // Rate limit protection: wait between pages
    if (url) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  return allPRs;
}
```

---

### Bitbucket Pipelines (Phase 11)

#### 1. API endpoint for pipeline status?

```typescript
interface BitbucketPipeline {
  uuid: string;
  build_number: number;
  state: {
    name: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED' | 'HALTED';
    result?: {
      name: 'SUCCESSFUL' | 'FAILED' | 'ERROR' | 'STOPPED';
    };
  };
  target: {
    ref_name: string;  // Branch name
    commit: {
      hash: string;
    };
  };
  created_on: string;
  completed_on?: string;
  links: {
    html: { href: string };
  };
}

interface BitbucketPipelineResponse {
  values: BitbucketPipeline[];
  page: number;
  pagelen: number;
  next?: string;
}

async function listPipelines(
  workspace: string,
  repoSlug: string,
  limit: number = 10
): Promise<BitbucketPipeline[]> {
  const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pipelines/?pagelen=${limit}&sort=-created_on`;

  const response = await fetch(url, { headers });
  const data: BitbucketPipelineResponse = await response.json();

  return data.values;
}
```

#### 2. How to filter by branch?

```typescript
// Bitbucket API doesn't support direct branch filtering
// Must filter client-side after fetching

async function getPipelinesForBranch(
  workspace: string,
  repoSlug: string,
  branchName: string,
  limit: number = 5
): Promise<BitbucketPipeline[]> {
  // Fetch more than needed since we'll filter
  const pipelines = await listPipelines(workspace, repoSlug, limit * 3);

  return pipelines
    .filter(p => p.target.ref_name === branchName)
    .slice(0, limit);
}

// For better performance, use status filter to reduce initial results:
async function getActivePipelinesForBranch(
  workspace: string,
  repoSlug: string,
  branchName: string
): Promise<BitbucketPipeline[]> {
  const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pipelines/?status=PENDING&status=BUILDING&status=IN_PROGRESS`;

  const response = await fetch(url, { headers });
  const data: BitbucketPipelineResponse = await response.json();

  return data.values.filter(p => p.target.ref_name === branchName);
}
```

#### 3. How to get step-level status?

```typescript
interface PipelineStep {
  uuid: string;
  name: string;
  state: {
    name: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED' | 'HALTED';
    result?: {
      name: 'SUCCESSFUL' | 'FAILED' | 'ERROR' | 'NOT_RUN';
    };
  };
  started_on?: string;
  completed_on?: string;
  run_number: number;
}

async function getPipelineSteps(
  workspace: string,
  repoSlug: string,
  pipelineUuid: string
): Promise<PipelineStep[]> {
  const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pipelines/${pipelineUuid}/steps/`;

  const response = await fetch(url, { headers });
  const data = await response.json();

  return data.values;
}

// Full pipeline status with steps:
async function getFullPipelineStatus(
  workspace: string,
  repoSlug: string,
  branchName: string
) {
  const pipelines = await getPipelinesForBranch(workspace, repoSlug, branchName, 1);

  if (pipelines.length === 0) {
    return { status: 'unknown', steps: [] };
  }

  const latest = pipelines[0];
  const steps = await getPipelineSteps(workspace, repoSlug, latest.uuid);

  return {
    status: latest.state.result?.name || latest.state.name,
    url: latest.links.html.href,
    steps: steps.map(s => ({
      name: s.name,
      status: s.state.result?.name || s.state.name
    }))
  };
}
```

#### 4. Rate limits and caching strategies?

**Bitbucket Rate Limits:**
- 1,000 requests/hour for workspaces with up to 100 seats
- Scaled up to 10,000 requests/hour for larger workspaces
- Check `X-RateLimit-Remaining` header

```typescript
// Rate limit aware fetcher
async function bitbucketFetch(url: string): Promise<Response> {
  const response = await fetch(url, { headers });

  const remaining = parseInt(response.headers.get('X-RateLimit-Remaining') || '1000');
  const nearLimit = response.headers.get('X-RateLimit-NearLimit') === 'true';

  if (nearLimit || remaining < 100) {
    console.warn(`Bitbucket rate limit warning: ${remaining} requests remaining`);
  }

  return response;
}
```

---

### Caching & Performance

#### 1. How often to refresh git status?

| Trigger | Action | Rationale |
|---------|--------|-----------|
| Window focus | Full refresh | User returning to app |
| File system change | Debounced refresh | Local changes detected |
| Manual refresh | Full refresh | User requested |
| Interval (60s) | Lightweight check | Background sync |

```typescript
import { watch } from 'chokidar';

class GitStatusWatcher {
  private watcher: FSWatcher | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;

  start(projectPath: string, onUpdate: (status: GitStatus) => void) {
    // Watch .git directory for changes
    this.watcher = watch(`${projectPath}/.git`, {
      ignoreInitial: true,
      persistent: true
    });

    this.watcher.on('all', () => {
      // Debounce rapid changes
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(async () => {
        const status = await getGitStatus(projectPath);
        onUpdate(status);
      }, 500);
    });
  }

  stop() {
    this.watcher?.close();
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
  }
}
```

#### 2. How to cache PR/CI data to avoid excessive API calls?

```typescript
interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

class APICache {
  private cache = new Map<string, CacheEntry<unknown>>();
  private DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  set<T>(key: string, data: T, ttl: number = this.DEFAULT_TTL): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      expiresAt: Date.now() + ttl
    });
  }

  invalidate(keyPattern: string): void {
    for (const key of this.cache.keys()) {
      if (key.includes(keyPattern)) {
        this.cache.delete(key);
      }
    }
  }
}

// Usage:
const cache = new APICache();

async function getCachedPRs(workspace: string, repo: string): Promise<BitbucketPR[]> {
  const cacheKey = `bitbucket:prs:${workspace}:${repo}`;

  const cached = cache.get<BitbucketPR[]>(cacheKey);
  if (cached) return cached;

  const prs = await listBitbucketPRs(workspace, repo);
  cache.set(cacheKey, prs);

  return prs;
}
```

#### 3. How to handle offline mode gracefully?

```typescript
class OfflineAwareService {
  private isOnline = navigator.onLine;
  private lastKnownData = new Map<string, unknown>();

  constructor() {
    window.addEventListener('online', () => this.isOnline = true);
    window.addEventListener('offline', () => this.isOnline = false);
  }

  async fetchWithFallback<T>(
    key: string,
    fetcher: () => Promise<T>
  ): Promise<{ data: T | null; offline: boolean; stale: boolean }> {
    if (!this.isOnline) {
      const cached = this.lastKnownData.get(key) as T | undefined;
      return {
        data: cached || null,
        offline: true,
        stale: true
      };
    }

    try {
      const data = await fetcher();
      this.lastKnownData.set(key, data);
      return { data, offline: false, stale: false };
    } catch (error) {
      // Network error - return cached if available
      const cached = this.lastKnownData.get(key) as T | undefined;
      return {
        data: cached || null,
        offline: true,
        stale: true
      };
    }
  }
}
```

---

### Error Handling

#### 1. What if git is not installed?

```typescript
async function checkGitInstalled(): Promise<{ installed: boolean; version?: string; error?: string }> {
  try {
    const { stdout } = await execAsync('git --version');
    const versionMatch = stdout.match(/git version ([\d.]+)/);
    return {
      installed: true,
      version: versionMatch ? versionMatch[1] : undefined
    };
  } catch {
    return {
      installed: false,
      error: 'Git is not installed or not in PATH. Please install Git from https://git-scm.com'
    };
  }
}

// Windows-specific check:
async function findGitBinary(): Promise<string | null> {
  const paths = [
    'git',
    'C:\\Program Files\\Git\\bin\\git.exe',
    'C:\\Program Files (x86)\\Git\\bin\\git.exe',
    `${process.env.USERPROFILE}\\AppData\\Local\\Programs\\Git\\bin\\git.exe`
  ];

  for (const path of paths) {
    try {
      await execAsync(`"${path}" --version`);
      return path;
    } catch {
      continue;
    }
  }

  return null;
}
```

#### 2. What if gh CLI is not authenticated?

```typescript
interface AuthStatus {
  ghInstalled: boolean;
  ghAuthenticated: boolean;
  user?: string;
  error?: string;
  helpText?: string;
}

async function checkGitHubStatus(): Promise<AuthStatus> {
  // Check if gh is installed
  try {
    await execAsync('gh --version');
  } catch {
    return {
      ghInstalled: false,
      ghAuthenticated: false,
      error: 'GitHub CLI (gh) is not installed',
      helpText: 'Install from https://cli.github.com and run `gh auth login`'
    };
  }

  // Check authentication
  try {
    const { stdout } = await execAsync('gh auth status 2>&1');
    const userMatch = stdout.match(/Logged in to github.com as (\S+)/);

    return {
      ghInstalled: true,
      ghAuthenticated: true,
      user: userMatch ? userMatch[1] : undefined
    };
  } catch {
    return {
      ghInstalled: true,
      ghAuthenticated: false,
      error: 'Not authenticated with GitHub',
      helpText: 'Run `gh auth login` in terminal to authenticate'
    };
  }
}
```

#### 3. What if Bitbucket credentials are invalid?

```typescript
async function validateBitbucketCredentials(
  username: string,
  appPassword: string
): Promise<{ valid: boolean; error?: string; helpText?: string }> {
  const auth = Buffer.from(`${username}:${appPassword}`).toString('base64');

  try {
    const response = await fetch('https://api.bitbucket.org/2.0/user', {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json'
      }
    });

    if (response.status === 401) {
      return {
        valid: false,
        error: 'Invalid Bitbucket credentials',
        helpText: 'Check username and app password. Create app password at https://bitbucket.org/account/settings/app-passwords/'
      };
    }

    if (response.status === 403) {
      return {
        valid: false,
        error: 'Insufficient permissions',
        helpText: 'App password needs "Repositories: Read" and "Pull requests: Read" scopes'
      };
    }

    return { valid: response.ok };
  } catch (error) {
    return {
      valid: false,
      error: 'Network error connecting to Bitbucket',
      helpText: 'Check internet connection'
    };
  }
}
```

#### 4. How to show meaningful errors to user?

```typescript
interface UserFriendlyError {
  title: string;
  message: string;
  action?: {
    label: string;
    handler: () => void;
  };
  technical?: string;  // For debugging
}

function formatError(error: unknown): UserFriendlyError {
  if (error instanceof Error) {
    // Git errors
    if (error.message.includes('not a git repository')) {
      return {
        title: 'Not a Git Repository',
        message: 'This folder is not tracked by Git.',
        action: {
          label: 'Initialize Git',
          handler: () => initGitRepo()
        }
      };
    }

    // Network errors
    if (error.message.includes('ENOTFOUND') || error.message.includes('ECONNREFUSED')) {
      return {
        title: 'Connection Failed',
        message: 'Unable to connect to the server. Check your internet connection.',
        technical: error.message
      };
    }

    // Rate limit errors
    if (error.message.includes('rate limit') || error.message.includes('403')) {
      return {
        title: 'Rate Limited',
        message: 'Too many requests. Please wait a few minutes before trying again.',
        technical: error.message
      };
    }
  }

  // Generic fallback
  return {
    title: 'Something Went Wrong',
    message: 'An unexpected error occurred.',
    technical: String(error)
  };
}
```

---

## Complete Code Patterns / Examples

### GitService - Full Implementation

```typescript
// src/main/services/git.ts
import simpleGit, { SimpleGit, SimpleGitOptions, StatusResult } from 'simple-git';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface GitStatus {
  isRepo: boolean;
  branch: string;
  uncommitted: number;
  staged: number;
  untracked: number;
  ahead: number;
  behind: number;
  hasRemote: boolean;
  lastFetch?: Date;
}

export class GitService {
  private gitInstances = new Map<string, SimpleGit>();

  private getGit(projectPath: string): SimpleGit {
    if (!this.gitInstances.has(projectPath)) {
      const options: Partial<SimpleGitOptions> = {
        baseDir: projectPath,
        binary: 'git',
        maxConcurrentProcesses: 6,
        timeout: { block: 5000 }
      };
      this.gitInstances.set(projectPath, simpleGit(options));
    }
    return this.gitInstances.get(projectPath)!;
  }

  async isGitRepo(path: string): Promise<boolean> {
    try {
      const git = this.getGit(path);
      return await git.checkIsRepo();
    } catch {
      return false;
    }
  }

  async getStatus(projectPath: string): Promise<GitStatus> {
    const git = this.getGit(projectPath);

    try {
      const isRepo = await git.checkIsRepo();
      if (!isRepo) {
        return {
          isRepo: false,
          branch: '',
          uncommitted: 0,
          staged: 0,
          untracked: 0,
          ahead: 0,
          behind: 0,
          hasRemote: false
        };
      }

      const status: StatusResult = await git.status();

      return {
        isRepo: true,
        branch: status.current || 'HEAD detached',
        uncommitted: status.modified.length + status.deleted.length + status.renamed.length,
        staged: status.staged.length,
        untracked: status.not_added.length,
        ahead: status.ahead,
        behind: status.behind,
        hasRemote: status.tracking !== null
      };
    } catch (error) {
      console.error('Git status error:', error);
      return {
        isRepo: false,
        branch: '',
        uncommitted: 0,
        staged: 0,
        untracked: 0,
        ahead: 0,
        behind: 0,
        hasRemote: false
      };
    }
  }

  async fetch(projectPath: string): Promise<void> {
    const git = this.getGit(projectPath);
    try {
      await git.fetch(['--all', '--prune']);
    } catch (error) {
      console.warn('Fetch failed (may be offline):', error);
    }
  }

  async getRemoteUrl(projectPath: string): Promise<string | null> {
    const git = this.getGit(projectPath);
    try {
      const remotes = await git.getRemotes(true);
      const origin = remotes.find(r => r.name === 'origin');
      return origin?.refs.fetch || null;
    } catch {
      return null;
    }
  }

  detectRepoType(remoteUrl: string | null): 'github' | 'bitbucket' | 'local' {
    if (!remoteUrl) return 'local';
    if (remoteUrl.includes('github.com')) return 'github';
    if (remoteUrl.includes('bitbucket.org')) return 'bitbucket';
    return 'local';
  }

  cleanup(projectPath: string): void {
    this.gitInstances.delete(projectPath);
  }
}

export const gitService = new GitService();
```

### GitHubService - Full Implementation

```typescript
// src/main/services/github.ts
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface GitHubPR {
  number: number;
  title: string;
  state: string;
  url: string;
  headRefName: string;
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  comments: number;
  isDraft: boolean;
}

export interface GitHubWorkflowRun {
  databaseId: number;
  name: string;
  displayTitle: string;
  headBranch: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: 'success' | 'failure' | 'cancelled' | 'skipped' | null;
  url: string;
  createdAt: string;
}

export class GitHubService {
  private cache = new Map<string, { data: unknown; expires: number }>();
  private CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  async checkAuth(): Promise<{ authenticated: boolean; user?: string }> {
    try {
      const { stdout } = await execAsync('gh auth status 2>&1');
      const userMatch = stdout.match(/Logged in to github.com as (\S+)/);
      return { authenticated: true, user: userMatch?.[1] };
    } catch {
      return { authenticated: false };
    }
  }

  async listPRs(repoPath: string, branch?: string): Promise<GitHubPR[]> {
    const cacheKey = `prs:${repoPath}:${branch || 'all'}`;
    const cached = this.getFromCache<GitHubPR[]>(cacheKey);
    if (cached) return cached;

    try {
      const branchArg = branch ? `--head "${branch}"` : '';
      const { stdout } = await execAsync(
        `gh pr list ${branchArg} --json number,title,state,url,headRefName,reviewDecision,comments,isDraft`,
        { cwd: repoPath }
      );

      const prs = JSON.parse(stdout);
      this.setCache(cacheKey, prs);
      return prs;
    } catch (error) {
      console.error('GitHub PR list error:', error);
      return [];
    }
  }

  async getPRDetails(repoPath: string, prNumber: number): Promise<GitHubPR | null> {
    try {
      const { stdout } = await execAsync(
        `gh pr view ${prNumber} --json number,title,state,url,headRefName,reviewDecision,comments,isDraft`,
        { cwd: repoPath }
      );
      return JSON.parse(stdout);
    } catch {
      return null;
    }
  }

  async listWorkflowRuns(
    repoPath: string,
    branch: string,
    limit: number = 5
  ): Promise<GitHubWorkflowRun[]> {
    const cacheKey = `runs:${repoPath}:${branch}`;
    const cached = this.getFromCache<GitHubWorkflowRun[]>(cacheKey);
    if (cached) return cached;

    try {
      const { stdout } = await execAsync(
        `gh run list --branch "${branch}" --limit ${limit} --json databaseId,name,displayTitle,headBranch,status,conclusion,url,createdAt`,
        { cwd: repoPath }
      );

      const runs = JSON.parse(stdout);
      this.setCache(cacheKey, runs, 60 * 1000); // 1 minute cache for runs
      return runs;
    } catch (error) {
      console.error('GitHub workflow runs error:', error);
      return [];
    }
  }

  async getWorkflowJobs(repoPath: string, runId: number) {
    try {
      const { stdout } = await execAsync(
        `gh run view ${runId} --json jobs`,
        { cwd: repoPath }
      );
      return JSON.parse(stdout).jobs;
    } catch {
      return [];
    }
  }

  invalidateCache(pattern?: string): void {
    if (pattern) {
      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) this.cache.delete(key);
      }
    } else {
      this.cache.clear();
    }
  }

  private getFromCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry || Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  private setCache(key: string, data: unknown, ttl: number = this.CACHE_TTL): void {
    this.cache.set(key, { data, expires: Date.now() + ttl });
  }
}

export const githubService = new GitHubService();
```

### BitbucketService - Full Implementation

```typescript
// src/main/services/bitbucket.ts

export interface BitbucketConfig {
  username: string;
  appPassword: string;
}

export interface BitbucketPR {
  id: number;
  title: string;
  state: 'OPEN' | 'MERGED' | 'DECLINED' | 'SUPERSEDED';
  sourceBranch: string;
  destinationBranch: string;
  author: string;
  url: string;
  approved: boolean;
  approvers: string[];
  commentCount: number;
}

export interface BitbucketPipeline {
  uuid: string;
  buildNumber: number;
  state: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED' | 'HALTED';
  result?: 'SUCCESSFUL' | 'FAILED' | 'ERROR' | 'STOPPED';
  branch: string;
  commitHash: string;
  url: string;
  createdOn: string;
}

export class BitbucketService {
  private config: BitbucketConfig | null = null;
  private cache = new Map<string, { data: unknown; expires: number }>();
  private CACHE_TTL = 5 * 60 * 1000;

  configure(config: BitbucketConfig): void {
    this.config = config;
    this.cache.clear();
  }

  private get headers(): HeadersInit {
    if (!this.config) {
      throw new Error('Bitbucket not configured');
    }
    const auth = Buffer.from(
      `${this.config.username}:${this.config.appPassword}`
    ).toString('base64');

    return {
      'Authorization': `Basic ${auth}`,
      'Accept': 'application/json'
    };
  }

  async validateCredentials(): Promise<{ valid: boolean; user?: string; error?: string }> {
    try {
      const response = await fetch('https://api.bitbucket.org/2.0/user', {
        headers: this.headers
      });

      if (response.status === 401) {
        return { valid: false, error: 'Invalid credentials' };
      }

      if (response.ok) {
        const user = await response.json();
        return { valid: true, user: user.display_name };
      }

      return { valid: false, error: `HTTP ${response.status}` };
    } catch (error) {
      return { valid: false, error: 'Network error' };
    }
  }

  async listPRs(workspace: string, repoSlug: string): Promise<BitbucketPR[]> {
    const cacheKey = `prs:${workspace}:${repoSlug}`;
    const cached = this.getFromCache<BitbucketPR[]>(cacheKey);
    if (cached) return cached;

    try {
      const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pullrequests?state=OPEN&pagelen=50`;
      const response = await fetch(url, { headers: this.headers });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const prs: BitbucketPR[] = data.values.map((pr: any) => ({
        id: pr.id,
        title: pr.title,
        state: pr.state,
        sourceBranch: pr.source.branch.name,
        destinationBranch: pr.destination.branch.name,
        author: pr.author.display_name,
        url: pr.links.html.href,
        approved: pr.participants?.some((p: any) => p.approved) || false,
        approvers: pr.participants?.filter((p: any) => p.approved).map((p: any) => p.user.display_name) || [],
        commentCount: pr.comment_count || 0
      }));

      this.setCache(cacheKey, prs);
      return prs;
    } catch (error) {
      console.error('Bitbucket PR list error:', error);
      return [];
    }
  }

  async getPRsForBranch(workspace: string, repoSlug: string, branch: string): Promise<BitbucketPR[]> {
    const allPRs = await this.listPRs(workspace, repoSlug);
    return allPRs.filter(pr => pr.sourceBranch === branch);
  }

  async listPipelines(workspace: string, repoSlug: string, limit: number = 10): Promise<BitbucketPipeline[]> {
    const cacheKey = `pipelines:${workspace}:${repoSlug}`;
    const cached = this.getFromCache<BitbucketPipeline[]>(cacheKey);
    if (cached) return cached;

    try {
      const url = `https://api.bitbucket.org/2.0/repositories/${workspace}/${repoSlug}/pipelines/?pagelen=${limit}&sort=-created_on`;
      const response = await fetch(url, { headers: this.headers });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const pipelines: BitbucketPipeline[] = data.values.map((p: any) => ({
        uuid: p.uuid,
        buildNumber: p.build_number,
        state: p.state.name,
        result: p.state.result?.name,
        branch: p.target.ref_name,
        commitHash: p.target.commit.hash,
        url: p.links.html.href,
        createdOn: p.created_on
      }));

      this.setCache(cacheKey, pipelines, 60 * 1000); // 1 minute cache
      return pipelines;
    } catch (error) {
      console.error('Bitbucket pipelines error:', error);
      return [];
    }
  }

  async getPipelinesForBranch(workspace: string, repoSlug: string, branch: string): Promise<BitbucketPipeline[]> {
    const pipelines = await this.listPipelines(workspace, repoSlug, 30);
    return pipelines.filter(p => p.branch === branch).slice(0, 5);
  }

  parseRepoFromUrl(remoteUrl: string): { workspace: string; repoSlug: string } | null {
    // Handle SSH: git@bitbucket.org:workspace/repo.git
    const sshMatch = remoteUrl.match(/git@bitbucket\.org:([^/]+)\/([^.]+)/);
    if (sshMatch) {
      return { workspace: sshMatch[1], repoSlug: sshMatch[2] };
    }

    // Handle HTTPS: https://bitbucket.org/workspace/repo.git
    const httpsMatch = remoteUrl.match(/bitbucket\.org\/([^/]+)\/([^/.]+)/);
    if (httpsMatch) {
      return { workspace: httpsMatch[1], repoSlug: httpsMatch[2] };
    }

    return null;
  }

  invalidateCache(pattern?: string): void {
    if (pattern) {
      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) this.cache.delete(key);
      }
    } else {
      this.cache.clear();
    }
  }

  private getFromCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry || Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  private setCache(key: string, data: unknown, ttl: number = this.CACHE_TTL): void {
    this.cache.set(key, { data, expires: Date.now() + ttl });
  }
}

export const bitbucketService = new BitbucketService();
```

### Unified PR Service

```typescript
// src/main/services/pr-service.ts
import { gitService, GitStatus } from './git';
import { githubService, GitHubPR } from './github';
import { bitbucketService, BitbucketPR } from './bitbucket';

export interface UnifiedPR {
  id: number | string;
  title: string;
  state: string;
  url: string;
  branch: string;
  reviewStatus: 'approved' | 'changes_requested' | 'pending' | 'none';
  commentCount: number;
  source: 'github' | 'bitbucket';
}

export class PRService {
  async getPRsForProject(projectPath: string, currentBranch: string): Promise<UnifiedPR[]> {
    const remoteUrl = await gitService.getRemoteUrl(projectPath);
    const repoType = gitService.detectRepoType(remoteUrl);

    if (repoType === 'github') {
      return this.getGitHubPRs(projectPath, currentBranch);
    }

    if (repoType === 'bitbucket' && remoteUrl) {
      return this.getBitbucketPRs(remoteUrl, currentBranch);
    }

    return [];
  }

  private async getGitHubPRs(projectPath: string, branch: string): Promise<UnifiedPR[]> {
    const prs = await githubService.listPRs(projectPath, branch);

    return prs.map(pr => ({
      id: pr.number,
      title: pr.title,
      state: pr.state,
      url: pr.url,
      branch: pr.headRefName,
      reviewStatus: this.mapGitHubReviewStatus(pr.reviewDecision),
      commentCount: pr.comments,
      source: 'github' as const
    }));
  }

  private async getBitbucketPRs(remoteUrl: string, branch: string): Promise<UnifiedPR[]> {
    const repoInfo = bitbucketService.parseRepoFromUrl(remoteUrl);
    if (!repoInfo) return [];

    const prs = await bitbucketService.getPRsForBranch(
      repoInfo.workspace,
      repoInfo.repoSlug,
      branch
    );

    return prs.map(pr => ({
      id: pr.id,
      title: pr.title,
      state: pr.state,
      url: pr.url,
      branch: pr.sourceBranch,
      reviewStatus: pr.approved ? 'approved' : 'pending',
      commentCount: pr.commentCount,
      source: 'bitbucket' as const
    }));
  }

  private mapGitHubReviewStatus(
    decision: GitHubPR['reviewDecision']
  ): UnifiedPR['reviewStatus'] {
    switch (decision) {
      case 'APPROVED': return 'approved';
      case 'CHANGES_REQUESTED': return 'changes_requested';
      case 'REVIEW_REQUIRED': return 'pending';
      default: return 'none';
    }
  }
}

export const prService = new PRService();
```

---

## Updates to Implementation Guide

### Phase 5: Project Details Panel - Git Status

**Add to Tasks:**

1. Install simple-git:
   ```bash
   npm install simple-git
   ```

2. Create GitService as shown in code patterns above (`src/main/services/git.ts`)

3. Add IPC handlers in main process:
   ```typescript
   // src/main/main.ts
   import { ipcMain } from 'electron';
   import { gitService } from './services/git';

   ipcMain.handle('git:status', async (_, projectPath: string) => {
     return gitService.getStatus(projectPath);
   });

   ipcMain.handle('git:fetch', async (_, projectPath: string) => {
     await gitService.fetch(projectPath);
     return gitService.getStatus(projectPath);
   });

   ipcMain.handle('git:isRepo', async (_, path: string) => {
     return gitService.isGitRepo(path);
   });
   ```

4. Call from renderer via preload:
   ```typescript
   // src/renderer/hooks/useGitStatus.ts
   const status = await window.electron.invoke('git:status', projectPath);
   ```

5. Add startup check for git installation:
   ```typescript
   // On app ready, verify git is available
   const gitCheck = await checkGitInstalled();
   if (!gitCheck.installed) {
     showErrorDialog('Git Required', gitCheck.error);
   }
   ```

**Update Success Criteria:**
- Git status shows branch name
- Uncommitted changes count displays correctly
- Ahead/behind remote shows (after fetch)
- Graceful error if git not installed

---

### Phase 8: Git & PR Integration

**Add to Tasks:**

1. Install no additional packages (using gh CLI and fetch)

2. Create services as shown above:
   - `src/main/services/github.ts`
   - `src/main/services/bitbucket.ts`
   - `src/main/services/pr-service.ts`

3. Add IPC handlers:
   ```typescript
   ipcMain.handle('github:checkAuth', async () => {
     return githubService.checkAuth();
   });

   ipcMain.handle('pr:list', async (_, projectPath: string, branch: string) => {
     return prService.getPRsForProject(projectPath, branch);
   });

   ipcMain.handle('bitbucket:configure', async (_, config: BitbucketConfig) => {
     bitbucketService.configure(config);
     return bitbucketService.validateCredentials();
   });
   ```

4. Add settings UI for Bitbucket credentials:
   - Username input
   - App password input (masked)
   - "Test Connection" button
   - Store encrypted in electron-store

5. Update ProjectDetails component:
   - Add PR section below git status
   - Show PR title, review status badge, comment count
   - Click to open in browser

**Update Success Criteria:**
- GitHub PRs display for GitHub repos (requires gh authenticated)
- Bitbucket PRs display after credentials configured
- PR review status shown with colored badge
- Click PR opens in browser
- Graceful error handling for auth failures

---

### Phase 11: CI/CD Visualizer

**Add to Tasks:**

1. Extend GitHub service with workflow methods (already included above)

2. Extend Bitbucket service with pipeline methods (already included above)

3. Create CI/CD service:
   ```typescript
   // src/main/services/cicd-service.ts
   export interface PipelineStage {
     name: string;
     branch: string;
     status: 'success' | 'failure' | 'running' | 'pending' | 'unknown';
     url?: string;
     lastRun?: Date;
   }

   export class CICDService {
     async getPipelineStatus(projectPath: string, branches: string[]): Promise<PipelineStage[]> {
       const repoType = gitService.detectRepoType(await gitService.getRemoteUrl(projectPath));

       // Fetch status for each configured branch
       // Map to unified format
       // Return stages array
     }
   }
   ```

4. Create CICDVisualizer component:
   - Horizontal flow diagram
   - Color-coded status circles
   - Connecting arrows
   - Click to view details

5. Add refresh mechanism:
   - Manual refresh button
   - Auto-refresh every 60 seconds when panel visible
   - Loading state while fetching

**Update Success Criteria:**
- Pipeline stages display horizontally
- Status colors reflect actual CI state
- GitHub Actions integration works
- Bitbucket Pipelines integration works
- Click stage opens pipeline in browser
- Configurable stages per project

---

## Dependencies to Install

```bash
# Phase 5 (Git)
npm install simple-git

# No additional packages for Phases 8 and 11
# Uses built-in fetch API and child_process for gh CLI
```

---

## Sources

### Git Libraries
- [simple-git vs isomorphic-git vs nodegit](https://npm-compare.com/isomorphic-git,nodegit,simple-git)
- [simple-git npm](https://www.npmjs.com/package/simple-git)
- [isomorphic-git](https://isomorphic-git.org/)

### Git Commands
- [Figuring out ahead/behind](https://brandonrozek.com/blog/ahead-behind-git/)
- [git-rev-list Documentation](https://git-scm.com/docs/git-rev-list)

### GitHub CLI
- [gh pr status](https://cli.github.com/manual/gh_pr_status)
- [gh run list](https://cli.github.com/manual/gh_run_list)
- [gh auth status](https://cli.github.com/manual/gh_auth_status)
- [Top gh CLI Commands](https://adamj.eu/tech/2025/11/24/github-top-gh-cli-commands/)
- [GitHub Actions in Terminal](https://github.blog/news-insights/product-news/work-with-github-actions-in-your-terminal-with-github-cli/)

### GitHub API
- [REST API Workflow Runs](https://docs.github.com/en/rest/actions/workflow-runs)
- [Rate Limits REST API](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
- [Rate Limits GraphQL](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api)
- [Making Most of Rate Limits](https://jamiemagee.co.uk/blog/making-the-most-of-github-rate-limits/)

### Bitbucket API
- [Bitbucket Cloud REST API](https://developer.atlassian.com/cloud/bitbucket/rest/)
- [Using App Passwords](https://support.atlassian.com/bitbucket-cloud/docs/using-app-passwords/)
- [Pipelines API](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pipelines/)
- [API Request Limits](https://support.atlassian.com/bitbucket-cloud/docs/api-request-limits/)
- [Scaled Rate Limits](https://www.atlassian.com/blog/bitbucket/introducing-scaled-rate-limits-for-bitbucket-cloud-api)

### Electron Performance
- [Electron Performance Guide](https://www.electronjs.org/docs/latest/tutorial/performance)
- [Node.js Blocking vs Non-Blocking](https://nodejs.org/en/docs/guides/blocking-vs-non-blocking)
