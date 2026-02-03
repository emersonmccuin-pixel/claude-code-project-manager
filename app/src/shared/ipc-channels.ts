// IPC Channel definitions for type-safe communication
// between main and renderer processes

export const IPC_CHANNELS = {
  // Terminal/PTY channels
  PTY_SPAWN: 'pty:spawn',
  PTY_WRITE: 'pty:write',
  PTY_RESIZE: 'pty:resize',
  PTY_KILL: 'pty:kill',
  PTY_DATA: 'pty:data',
  PTY_EXIT: 'pty:exit',

  // Claude Agent SDK channels
  CLAUDE_INIT: 'claude:init',
  CLAUDE_SEND_PROMPT: 'claude:send-prompt',
  CLAUDE_DATA: 'claude:data',
  CLAUDE_SESSION_INFO: 'claude:session-info',
  CLAUDE_GET_SESSION: 'claude:get-session',
  CLAUDE_CLEAR_SESSION: 'claude:clear-session',

  // Phase 3a: Storage channels
  STORAGE_GET_SETTINGS: 'storage:get-settings',
  STORAGE_SET_SETTINGS: 'storage:set-settings',
  STORAGE_GET_PROJECTS: 'storage:get-projects',
  STORAGE_GET_SESSION_REGISTRY: 'storage:get-session-registry',
  STORAGE_SET_SESSION_REGISTRY: 'storage:set-session-registry',
  STORAGE_GET_LAST_ACTIVE: 'storage:get-last-active',
  STORAGE_SET_LAST_ACTIVE: 'storage:set-last-active',

  // Phase 3a: Project scanner channels
  PROJECTS_SCAN: 'projects:scan',
  PROJECTS_SCAN_RESULT: 'projects:scan-result',
  PROJECTS_UPDATED: 'projects:updated',
  PROJECTS_SET_ROOT_PATH: 'projects:set-root-path',
  PROJECTS_GET_ROOT_PATH: 'projects:get-root-path',

  // Phase 3c: Project activation channels
  PROJECT_OPEN_IN_VSCODE: 'project:open-in-vscode',
  PROJECT_OPEN_IN_EXPLORER: 'project:open-in-explorer',

  // Phase 4a: Session controls channels
  CLAUDE_SET_MODE: 'claude:set-mode',
  CLAUDE_GET_MODE: 'claude:get-mode',
  CLAUDE_CONTEXT_UPDATE: 'claude:context-update',
  CLAUDE_GET_CONTEXT: 'claude:get-context',

  // Phase 4b: Quick Tasks channels
  TASKS_GET_ALL: 'tasks:get-all',
  TASKS_ADD: 'tasks:add',
  TASKS_TOGGLE: 'tasks:toggle',
  TASKS_DELETE: 'tasks:delete',
  TASKS_UPDATE: 'tasks:update',

  // Phase 5a: Git Status channels
  GIT_GET_STATUS: 'git:get-status',
  GIT_REFRESH: 'git:refresh',

  // Phase 5b: GitHub PR channels
  GITHUB_CHECK_AUTH: 'github:check-auth',
  GITHUB_GET_PRS: 'github:get-prs',
  GITHUB_REFRESH_PRS: 'github:refresh-prs',
  GITHUB_OPEN_PR: 'github:open-pr',

  // Phase 5c: Bitbucket PR channels
  BITBUCKET_GET_AUTH_STATUS: 'bitbucket:get-auth-status',
  BITBUCKET_SET_CREDENTIALS: 'bitbucket:set-credentials',
  BITBUCKET_LOGOUT: 'bitbucket:logout',
  BITBUCKET_GET_PRS: 'bitbucket:get-prs',
  BITBUCKET_REFRESH_PRS: 'bitbucket:refresh-prs',
  BITBUCKET_OPEN_PR: 'bitbucket:open-pr',
} as const

export type IpcChannel = typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS]

// API types exposed to renderer via preload
export interface TerminalApi {
  spawn: (tabId: string, shell: string, args: string[], cwd: string) => Promise<boolean>
  write: (tabId: string, data: string) => void
  resize: (tabId: string, cols: number, rows: number) => void
  kill: (tabId: string) => void
  onData: (callback: (tabId: string, data: string) => void) => () => void
  onExit: (callback: (tabId: string, exitCode: number) => void) => () => void
}

// Claude session info
export interface ClaudeSessionInfo {
  sessionId?: string
  projectPath?: string
  isProcessing: boolean
}

// Import Phase 4a types
import type { PermissionMode, ContextUsage } from './types'

// Claude API exposed to renderer via preload
export interface ClaudeApi {
  init: (tabId: string, projectPath: string) => Promise<{ success: boolean; sessionId?: string }>
  sendPrompt: (tabId: string, prompt: string) => Promise<{ success: boolean; error?: string }>
  getSession: (tabId: string) => Promise<ClaudeSessionInfo | null>
  clearSession: (tabId: string) => void
  onData: (callback: (tabId: string, data: string) => void) => () => void
  onSessionInfo: (callback: (tabId: string, info: { sessionId: string }) => void) => () => void
  // Phase 4a: Session controls
  setMode: (tabId: string, mode: PermissionMode) => Promise<{ success: boolean }>
  getMode: (tabId: string) => Promise<PermissionMode>
  getContextUsage: (tabId: string) => Promise<ContextUsage | null>
  onContextUpdate: (callback: (tabId: string, usage: ContextUsage) => void) => () => void
}

// Import types from shared types (forward reference for proper typing)
import type { AppSettings, Project, SessionRegistry, ScanResult, QuickTask, GitStatus, GitHubAuthStatus, GitHubPRResult, BitbucketAuthStatus, BitbucketPRResult } from './types'

// Phase 3a: Storage API exposed to renderer via preload
export interface StorageApi {
  getSettings: () => Promise<AppSettings>
  setSettings: (settings: Partial<AppSettings>) => Promise<void>
  getProjects: () => Promise<Project[]>
  getSessionRegistry: () => Promise<SessionRegistry>
  setSessionRegistry: (registry: SessionRegistry) => Promise<void>
  getLastActiveProjectPath: () => Promise<string | undefined>
  setLastActiveProjectPath: (path: string) => Promise<void>
}

// Phase 3a: Projects API exposed to renderer via preload
export interface ProjectsApi {
  scan: () => Promise<ScanResult>
  setRootPath: (path: string) => Promise<void>
  getRootPath: () => Promise<string>
  onProjectsUpdated: (callback: (projects: Project[]) => void) => () => void
}

// Phase 3c: Project actions API
export interface ProjectActionsApi {
  openInVSCode: (projectPath: string) => Promise<{ success: boolean; error?: string }>
  openInExplorer: (projectPath: string) => Promise<{ success: boolean; error?: string }>
}

// Phase 4b: Quick Tasks API
export interface TasksApi {
  getAll: () => Promise<QuickTask[]>
  add: (text: string) => Promise<QuickTask>
  toggle: (id: string) => Promise<QuickTask | null>
  delete: (id: string) => Promise<boolean>
  update: (id: string, text: string) => Promise<QuickTask | null>
}

// Phase 5a: Git Status API
export interface GitApi {
  getStatus: (projectPath: string) => Promise<GitStatus>
  refresh: (projectPath: string) => Promise<GitStatus>
}

// Phase 5b: GitHub PR API
export interface GitHubApi {
  checkAuth: () => Promise<GitHubAuthStatus>
  getPRs: (projectPath: string) => Promise<GitHubPRResult>
  refreshPRs: (projectPath: string) => Promise<GitHubPRResult>
  openPR: (url: string) => Promise<{ success: boolean }>
}

// Phase 5c: Bitbucket PR API
export interface BitbucketApi {
  getAuthStatus: () => Promise<BitbucketAuthStatus>
  setCredentials: (username: string, appPassword: string) => Promise<{ success: boolean }>
  logout: () => Promise<{ success: boolean }>
  getPRs: (projectPath: string) => Promise<BitbucketPRResult>
  refreshPRs: (projectPath: string) => Promise<BitbucketPRResult>
  openPR: (url: string) => Promise<{ success: boolean }>
}

export interface IpcApi {
  terminal: TerminalApi
  claude: ClaudeApi
  storage: StorageApi
  projects: ProjectsApi
  projectActions: ProjectActionsApi
  tasks: TasksApi
  git: GitApi
  github: GitHubApi
  bitbucket: BitbucketApi
}

// Extend Window interface for type-safe api access
declare global {
  interface Window {
    api: IpcApi
  }
}
