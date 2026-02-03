import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type IpcApi } from '@shared/ipc-channels'
import type { AppSettings, Project, SessionRegistry, ScanResult, PermissionMode, ContextUsage, QuickTask, GitStatus, GitHubAuthStatus, GitHubPRResult, BitbucketAuthStatus, BitbucketPRResult } from '@shared/types'

// Create a safe API that only exposes specific methods
// Never expose raw ipcRenderer
const api: IpcApi = {
  terminal: {
    spawn: async (tabId: string, shell: string, args: string[], cwd: string): Promise<boolean> => {
      return ipcRenderer.invoke(IPC_CHANNELS.PTY_SPAWN, tabId, shell, args, cwd)
    },

    write: (tabId: string, data: string): void => {
      ipcRenderer.send(IPC_CHANNELS.PTY_WRITE, tabId, data)
    },

    resize: (tabId: string, cols: number, rows: number): void => {
      ipcRenderer.send(IPC_CHANNELS.PTY_RESIZE, tabId, cols, rows)
    },

    kill: (tabId: string): void => {
      ipcRenderer.send(IPC_CHANNELS.PTY_KILL, tabId)
    },

    onData: (callback: (tabId: string, data: string) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, tabId: string, data: string): void => {
        callback(tabId, data)
      }
      ipcRenderer.on(IPC_CHANNELS.PTY_DATA, handler)

      // Return cleanup function
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PTY_DATA, handler)
      }
    },

    onExit: (callback: (tabId: string, exitCode: number) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, tabId: string, exitCode: number): void => {
        callback(tabId, exitCode)
      }
      ipcRenderer.on(IPC_CHANNELS.PTY_EXIT, handler)

      // Return cleanup function
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PTY_EXIT, handler)
      }
    }
  },

  claude: {
    init: async (tabId: string, projectPath: string): Promise<{ success: boolean; sessionId?: string }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.CLAUDE_INIT, tabId, projectPath)
    },

    sendPrompt: async (tabId: string, prompt: string): Promise<{ success: boolean; error?: string }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.CLAUDE_SEND_PROMPT, tabId, prompt)
    },

    getSession: async (tabId: string) => {
      return ipcRenderer.invoke(IPC_CHANNELS.CLAUDE_GET_SESSION, tabId)
    },

    clearSession: (tabId: string): void => {
      ipcRenderer.send(IPC_CHANNELS.CLAUDE_CLEAR_SESSION, tabId)
    },

    onData: (callback: (tabId: string, data: string) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, tabId: string, data: string): void => {
        callback(tabId, data)
      }
      ipcRenderer.on(IPC_CHANNELS.CLAUDE_DATA, handler)

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.CLAUDE_DATA, handler)
      }
    },

    onSessionInfo: (callback: (tabId: string, info: { sessionId: string }) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, tabId: string, info: { sessionId: string }): void => {
        callback(tabId, info)
      }
      ipcRenderer.on(IPC_CHANNELS.CLAUDE_SESSION_INFO, handler)

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.CLAUDE_SESSION_INFO, handler)
      }
    },

    // Phase 4a: Session controls
    setMode: async (tabId: string, mode: PermissionMode): Promise<{ success: boolean }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.CLAUDE_SET_MODE, tabId, mode)
    },

    getMode: async (tabId: string): Promise<PermissionMode> => {
      return ipcRenderer.invoke(IPC_CHANNELS.CLAUDE_GET_MODE, tabId)
    },

    getContextUsage: async (tabId: string): Promise<ContextUsage | null> => {
      return ipcRenderer.invoke(IPC_CHANNELS.CLAUDE_GET_CONTEXT, tabId)
    },

    onContextUpdate: (callback: (tabId: string, usage: ContextUsage) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, tabId: string, usage: ContextUsage): void => {
        callback(tabId, usage)
      }
      ipcRenderer.on(IPC_CHANNELS.CLAUDE_CONTEXT_UPDATE, handler)

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.CLAUDE_CONTEXT_UPDATE, handler)
      }
    }
  },

  // Phase 3a: Storage API
  storage: {
    getSettings: async (): Promise<AppSettings> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_GET_SETTINGS)
    },

    setSettings: async (settings: Partial<AppSettings>): Promise<void> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_SET_SETTINGS, settings)
    },

    getProjects: async (): Promise<Project[]> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_GET_PROJECTS)
    },

    getSessionRegistry: async (): Promise<SessionRegistry> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_GET_SESSION_REGISTRY)
    },

    setSessionRegistry: async (registry: SessionRegistry): Promise<void> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_SET_SESSION_REGISTRY, registry)
    },

    getLastActiveProjectPath: async (): Promise<string | undefined> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_GET_LAST_ACTIVE)
    },

    setLastActiveProjectPath: async (path: string): Promise<void> => {
      return ipcRenderer.invoke(IPC_CHANNELS.STORAGE_SET_LAST_ACTIVE, path)
    }
  },

  // Phase 3a: Projects API
  projects: {
    scan: async (): Promise<ScanResult> => {
      return ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_SCAN)
    },

    setRootPath: async (path: string): Promise<void> => {
      return ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_SET_ROOT_PATH, path)
    },

    getRootPath: async (): Promise<string> => {
      return ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_GET_ROOT_PATH)
    },

    onProjectsUpdated: (callback: (projects: Project[]) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, projects: Project[]): void => {
        callback(projects)
      }
      ipcRenderer.on(IPC_CHANNELS.PROJECTS_UPDATED, handler)

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.PROJECTS_UPDATED, handler)
      }
    }
  },

  // Phase 3c: Project actions API
  projectActions: {
    openInVSCode: async (projectPath: string): Promise<{ success: boolean; error?: string }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.PROJECT_OPEN_IN_VSCODE, projectPath)
    },

    openInExplorer: async (projectPath: string): Promise<{ success: boolean; error?: string }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.PROJECT_OPEN_IN_EXPLORER, projectPath)
    }
  },

  // Phase 4b: Quick Tasks API
  tasks: {
    getAll: async (): Promise<QuickTask[]> => {
      return ipcRenderer.invoke(IPC_CHANNELS.TASKS_GET_ALL)
    },

    add: async (text: string): Promise<QuickTask> => {
      return ipcRenderer.invoke(IPC_CHANNELS.TASKS_ADD, text)
    },

    toggle: async (id: string): Promise<QuickTask | null> => {
      return ipcRenderer.invoke(IPC_CHANNELS.TASKS_TOGGLE, id)
    },

    delete: async (id: string): Promise<boolean> => {
      return ipcRenderer.invoke(IPC_CHANNELS.TASKS_DELETE, id)
    },

    update: async (id: string, text: string): Promise<QuickTask | null> => {
      return ipcRenderer.invoke(IPC_CHANNELS.TASKS_UPDATE, id, text)
    }
  },

  // Phase 5a: Git Status API
  git: {
    getStatus: async (projectPath: string): Promise<GitStatus> => {
      return ipcRenderer.invoke(IPC_CHANNELS.GIT_GET_STATUS, projectPath)
    },

    refresh: async (projectPath: string): Promise<GitStatus> => {
      return ipcRenderer.invoke(IPC_CHANNELS.GIT_REFRESH, projectPath)
    }
  },

  // Phase 5b: GitHub PR API
  github: {
    checkAuth: async (): Promise<GitHubAuthStatus> => {
      return ipcRenderer.invoke(IPC_CHANNELS.GITHUB_CHECK_AUTH)
    },

    getPRs: async (projectPath: string): Promise<GitHubPRResult> => {
      return ipcRenderer.invoke(IPC_CHANNELS.GITHUB_GET_PRS, projectPath)
    },

    refreshPRs: async (projectPath: string): Promise<GitHubPRResult> => {
      return ipcRenderer.invoke(IPC_CHANNELS.GITHUB_REFRESH_PRS, projectPath)
    },

    openPR: async (url: string): Promise<{ success: boolean }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.GITHUB_OPEN_PR, url)
    }
  },

  // Phase 5c: Bitbucket PR API
  bitbucket: {
    getAuthStatus: async (): Promise<BitbucketAuthStatus> => {
      return ipcRenderer.invoke(IPC_CHANNELS.BITBUCKET_GET_AUTH_STATUS)
    },

    setCredentials: async (username: string, appPassword: string): Promise<{ success: boolean }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.BITBUCKET_SET_CREDENTIALS, username, appPassword)
    },

    logout: async (): Promise<{ success: boolean }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.BITBUCKET_LOGOUT)
    },

    getPRs: async (projectPath: string): Promise<BitbucketPRResult> => {
      return ipcRenderer.invoke(IPC_CHANNELS.BITBUCKET_GET_PRS, projectPath)
    },

    refreshPRs: async (projectPath: string): Promise<BitbucketPRResult> => {
      return ipcRenderer.invoke(IPC_CHANNELS.BITBUCKET_REFRESH_PRS, projectPath)
    },

    openPR: async (url: string): Promise<{ success: boolean }> => {
      return ipcRenderer.invoke(IPC_CHANNELS.BITBUCKET_OPEN_PR, url)
    }
  }
}

// Expose the API to the renderer via contextBridge
// This is the ONLY safe way to expose IPC to renderer
contextBridge.exposeInMainWorld('api', api)
