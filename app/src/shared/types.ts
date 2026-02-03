// Shared types for the Project Command Center
// Used by both main and renderer processes

export interface TerminalTab {
  id: string
  title: string
  type: 'claude' | 'terminal'
  shell?: string
  args?: string[]  // Command arguments (e.g., ['/c', 'claude'] for cmd.exe)
  cwd?: string
  projectPath?: string  // For Claude tabs: path to project for context
}

export interface TerminalData {
  tabId: string
  data: string
}

export interface TerminalResize {
  tabId: string
  cols: number
  rows: number
}

// ============================================================
// Phase 3a: Project and Storage Types
// ============================================================

/**
 * Markers that identify a folder as a "project"
 * A folder is considered a project if it contains any of these
 */
export const PROJECT_MARKERS = ['.git', 'package.json', 'CLAUDE.md', '.claude'] as const
export type ProjectMarker = typeof PROJECT_MARKERS[number]

/**
 * Represents a discovered project in the filesystem
 */
export interface Project {
  id: string                  // Unique identifier (derived from path)
  name: string                // Display name (folder name)
  path: string                // Absolute path to project root
  markers: ProjectMarker[]    // Which markers were found
  parentPath?: string         // Path to parent folder (for hierarchy)
  hasClaudeSession?: boolean  // Whether a Claude session exists for this project
  lastOpened?: string         // ISO date of last activation
}

/**
 * Represents a folder node in the project tree
 * Can be either a project or just a container folder
 */
export interface FolderNode {
  id: string
  name: string
  path: string
  isProject: boolean
  project?: Project           // Set if isProject is true
  children: FolderNode[]      // Child folders/projects
  isExpanded?: boolean        // UI state for tree view
}

/**
 * Session registry maps project paths to their Claude session IDs
 */
export interface SessionRegistry {
  [projectPath: string]: string  // path -> sessionId
}

/**
 * App settings stored in electron-store
 */
export interface AppSettings {
  projectRootPath: string       // Root path to scan for projects
  theme: 'dark' | 'light'       // Theme preference
  leftColumnWidth: number       // Width of left column in pixels
  leftColumnCollapsed: boolean  // Whether left column is collapsed
}

/**
 * Schema for electron-store
 */
export interface StoreSchema {
  settings: AppSettings
  projects: Project[]
  sessionRegistry: SessionRegistry
  lastActiveProjectPath?: string
  bitbucketCredentials?: BitbucketCredentials  // Phase 5c: Bitbucket credentials
}

/**
 * Event payloads for file watcher
 */
export interface FileWatcherEvent {
  type: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'
  path: string
}

/**
 * Result from project scan operation
 */
export interface ScanResult {
  projects: Project[]
  rootTree: FolderNode
  scannedAt: string  // ISO date
}

// ============================================================
// Phase 4a: Session Control Types
// ============================================================

/**
 * Permission modes for Claude sessions
 * - default: Normal mode, asks for permission on edits
 * - plan: Plan mode, plans but doesn't execute tools
 * - acceptEdits: Bypass mode, auto-approves all tool calls
 */
export type PermissionMode = 'default' | 'plan' | 'acceptEdits'

/**
 * Context usage information from Claude sessions
 */
export interface ContextUsage {
  usedTokens: number       // Approximate tokens used
  maxTokens: number        // Maximum context window size
  percentage: number       // 0-100 percentage used
  lastUpdated: string      // ISO date when updated
}

/**
 * Session controls state for the active project
 */
export interface SessionControlsState {
  mode: PermissionMode     // Current permission mode
  contextUsage: ContextUsage | null  // Context window usage
  isProcessing: boolean    // Whether a query is in progress
}

// ============================================================
// Phase 4b: Quick Tasks Types
// ============================================================

/**
 * A single task item in the Quick Tasks list
 */
export interface QuickTask {
  id: string           // Unique identifier (UUID)
  text: string         // Task description
  done: boolean        // Whether task is completed
  created: string      // ISO date when created
}

/**
 * Quick Tasks state
 */
export interface QuickTasksState {
  tasks: QuickTask[]
  isLoading: boolean
}

// ============================================================
// Phase 5a: Git Status Types
// ============================================================

/**
 * Git status information for a project
 */
export interface GitStatus {
  isGitRepo: boolean           // Whether this is a git repository
  branch: string | null        // Current branch name
  isDetached: boolean          // HEAD is in detached state
  staged: number               // Number of staged changes
  unstaged: number             // Number of unstaged changes (modified + deleted)
  untracked: number            // Number of untracked files
  ahead: number                // Commits ahead of remote
  behind: number               // Commits behind remote
  hasRemote: boolean           // Whether tracking a remote branch
  lastFetched: string | null   // ISO date of last fetch (for UI)
}

/**
 * Git status state for the active project
 */
export interface GitStatusState {
  status: GitStatus | null     // Current git status
  isLoading: boolean           // Whether fetching status
  error: string | null         // Error message if fetch failed
  projectPath: string | null   // Path of project this status is for
}

// ============================================================
// Phase 5b: GitHub PR Types
// ============================================================

/**
 * Review status for a pull request
 */
export type PRReviewStatus =
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'COMMENTED'
  | 'PENDING'
  | 'REVIEW_REQUIRED'

/**
 * A GitHub pull request
 */
export interface GitHubPR {
  number: number               // PR number
  title: string                // PR title
  url: string                  // URL to open in browser
  author: string               // Author login
  isDraft: boolean             // Whether PR is a draft
  reviewStatus: PRReviewStatus // Aggregated review status
  createdAt: string            // ISO date when created
  updatedAt: string            // ISO date when last updated
  headBranch: string           // Source branch name
  baseBranch: string           // Target branch name
}

/**
 * Result of checking gh CLI authentication
 */
export interface GitHubAuthStatus {
  isAuthenticated: boolean     // Whether gh is authenticated
  username?: string            // Authenticated user (if any)
  error?: string               // Error message (if not authenticated)
}

/**
 * Result of fetching PRs for a repo
 */
export interface GitHubPRResult {
  isGitHubRepo: boolean        // Whether this is a GitHub repo
  prs: GitHubPR[]              // List of open PRs
  error?: string               // Error message (if fetch failed)
  lastFetched: string | null   // ISO date of last fetch
}

/**
 * Remote info extracted from git remote URL
 */
export interface RemoteInfo {
  type: 'github' | 'bitbucket' | 'gitlab' | 'unknown'
  owner: string                // Owner/org name
  repo: string                 // Repository name
  url: string                  // Original URL
}

// ============================================================
// Phase 5c: Bitbucket PR Types
// ============================================================

/**
 * Bitbucket credentials (App Password authentication)
 */
export interface BitbucketCredentials {
  username: string             // Bitbucket username
  appPassword: string          // App password for API access
  configured: boolean          // Whether credentials are set
}

/**
 * Result of checking Bitbucket authentication
 */
export interface BitbucketAuthStatus {
  isAuthenticated: boolean     // Whether credentials are valid
  username?: string            // Authenticated user (if any)
  error?: string               // Error message (if not authenticated)
}

/**
 * A Bitbucket pull request
 */
export interface BitbucketPR {
  id: number                   // PR ID
  title: string                // PR title
  url: string                  // URL to open in browser
  author: string               // Author display name
  state: 'OPEN' | 'MERGED' | 'DECLINED' | 'SUPERSEDED'
  createdAt: string            // ISO date when created
  updatedAt: string            // ISO date when last updated
  sourceBranch: string         // Source branch name
  destinationBranch: string    // Target branch name
  commentCount: number         // Number of comments
  taskCount: number            // Number of tasks
  approvalCount: number        // Number of approvals
}

/**
 * Result of fetching PRs from Bitbucket
 */
export interface BitbucketPRResult {
  isBitbucketRepo: boolean     // Whether this is a Bitbucket repo
  prs: BitbucketPR[]           // List of open PRs
  error?: string               // Error message (if fetch failed)
  lastFetched: string | null   // ISO date of last fetch
}
