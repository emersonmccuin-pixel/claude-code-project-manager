/**
 * Zustand store for project state management
 *
 * Manages:
 * - Projects list from main process
 * - Selected/active project
 * - App settings
 * - Session registry
 */

import { create } from 'zustand'
import type {
  Project,
  FolderNode,
  AppSettings,
  SessionRegistry,
  ScanResult,
} from '@shared/types'

// Default settings (should match main process defaults)
const DEFAULT_SETTINGS: AppSettings = {
  projectRootPath: '',
  theme: 'dark',
  leftColumnWidth: 250,
  leftColumnCollapsed: false,
}

interface ProjectState {
  // Projects
  projects: Project[]
  rootTree: FolderNode | null
  isScanning: boolean
  lastScannedAt: string | null

  // Selection
  selectedProjectId: string | null
  activeProjectId: string | null

  // Tree UI state
  expandedNodes: Record<string, boolean>  // nodeId -> isExpanded

  // Settings
  settings: AppSettings

  // Session registry
  sessionRegistry: SessionRegistry

  // Loading state
  isInitialized: boolean
  isLoading: boolean
  error: string | null

  // Actions - Projects
  setProjects: (projects: Project[]) => void
  setRootTree: (tree: FolderNode) => void
  setScanning: (scanning: boolean) => void

  // Actions - Selection
  selectProject: (projectId: string | null) => void
  activateProject: (projectId: string | null) => void

  // Actions - Tree UI
  toggleNode: (nodeId: string) => void
  expandNode: (nodeId: string) => void
  collapseNode: (nodeId: string) => void
  expandAll: () => void
  collapseAll: () => void

  // Actions - Settings
  setSettings: (settings: Partial<AppSettings>) => void

  // Actions - Sessions
  setSessionRegistry: (registry: SessionRegistry) => void
  setSessionForProject: (projectPath: string, sessionId: string) => void

  // Actions - Initialization
  initialize: () => Promise<void>
  scanProjects: () => Promise<void>

  // Actions - Error handling
  setError: (error: string | null) => void
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  // Initial state
  projects: [],
  rootTree: null,
  isScanning: false,
  lastScannedAt: null,
  selectedProjectId: null,
  activeProjectId: null,
  expandedNodes: {},
  settings: DEFAULT_SETTINGS,
  sessionRegistry: {},
  isInitialized: false,
  isLoading: true,
  error: null,

  // Actions - Projects
  setProjects: (projects) => {
    console.log('[ProjectStore] Setting projects:', projects.length)
    set({ projects })
  },

  setRootTree: (tree) => {
    set({ rootTree: tree })
  },

  setScanning: (scanning) => {
    set({ isScanning: scanning })
  },

  // Actions - Selection
  selectProject: (projectId) => {
    console.log('[ProjectStore] Selecting project:', projectId)
    set({ selectedProjectId: projectId })
  },

  activateProject: (projectId) => {
    console.log('[ProjectStore] Activating project:', projectId)
    const { projects } = get()
    const project = projects.find(p => p.id === projectId)

    set({ activeProjectId: projectId })

    // Save to storage if we have a project
    if (project) {
      window.api.storage.setLastActiveProjectPath(project.path).catch(err => {
        console.error('[ProjectStore] Failed to save last active project:', err)
      })
    }
  },

  // Actions - Tree UI
  toggleNode: (nodeId) => {
    const { expandedNodes } = get()
    const isExpanded = expandedNodes[nodeId] ?? false
    console.log('[ProjectStore] Toggle node:', nodeId, '→', !isExpanded)
    set({ expandedNodes: { ...expandedNodes, [nodeId]: !isExpanded } })
  },

  expandNode: (nodeId) => {
    const { expandedNodes } = get()
    console.log('[ProjectStore] Expand node:', nodeId)
    set({ expandedNodes: { ...expandedNodes, [nodeId]: true } })
  },

  collapseNode: (nodeId) => {
    const { expandedNodes } = get()
    console.log('[ProjectStore] Collapse node:', nodeId)
    set({ expandedNodes: { ...expandedNodes, [nodeId]: false } })
  },

  expandAll: () => {
    const { rootTree } = get()
    if (!rootTree) return

    // Recursively collect all node IDs
    const collectIds = (node: FolderNode): string[] => {
      const ids = [node.id]
      for (const child of node.children) {
        ids.push(...collectIds(child))
      }
      return ids
    }

    const allIds = collectIds(rootTree)
    const expandedNodes: Record<string, boolean> = {}
    allIds.forEach(id => { expandedNodes[id] = true })

    console.log('[ProjectStore] Expand all:', allIds.length, 'nodes')
    set({ expandedNodes })
  },

  collapseAll: () => {
    console.log('[ProjectStore] Collapse all')
    set({ expandedNodes: {} })
  },

  // Actions - Settings
  setSettings: (partial) => {
    const current = get().settings
    const updated = { ...current, ...partial }
    console.log('[ProjectStore] Updating settings:', partial)
    set({ settings: updated })

    // Persist to storage
    window.api.storage.setSettings(partial).catch(err => {
      console.error('[ProjectStore] Failed to save settings:', err)
    })
  },

  // Actions - Sessions
  setSessionRegistry: (registry) => {
    console.log('[ProjectStore] Setting session registry:', Object.keys(registry).length, 'sessions')
    set({ sessionRegistry: registry })
  },

  setSessionForProject: (projectPath, sessionId) => {
    const { sessionRegistry } = get()
    const updated = { ...sessionRegistry, [projectPath]: sessionId }
    set({ sessionRegistry: updated })

    // Persist to storage
    window.api.storage.setSessionRegistry(updated).catch(err => {
      console.error('[ProjectStore] Failed to save session registry:', err)
    })
  },

  // Actions - Initialization
  initialize: async () => {
    const state = get()
    if (state.isInitialized) {
      console.log('[ProjectStore] Already initialized')
      return
    }

    console.log('[ProjectStore] Initializing...')
    set({ isLoading: true, error: null })

    try {
      // Load settings from storage
      const settings = await window.api.storage.getSettings()
      console.log('[ProjectStore] Loaded settings:', settings)

      // Load session registry
      const sessionRegistry = await window.api.storage.getSessionRegistry()
      console.log('[ProjectStore] Loaded session registry:', Object.keys(sessionRegistry).length, 'sessions')

      // Load last active project
      const lastActivePath = await window.api.storage.getLastActiveProjectPath()
      console.log('[ProjectStore] Last active project path:', lastActivePath)

      set({
        settings,
        sessionRegistry,
        isInitialized: true,
        isLoading: false,
      })

      // If we have a root path, scan for projects
      if (settings.projectRootPath) {
        await get().scanProjects()

        // Restore last active project if it exists
        if (lastActivePath) {
          const { projects } = get()
          const lastActiveProject = projects.find(p => p.path === lastActivePath)
          if (lastActiveProject) {
            console.log('[ProjectStore] Restoring last active project:', lastActiveProject.name)
            set({ activeProjectId: lastActiveProject.id })
          }
        }
      } else {
        console.log('[ProjectStore] No project root path configured - skipping scan')
        console.log('[ProjectStore] Configure a root path in settings to discover projects')
      }

      // Subscribe to project updates from main process
      window.api.projects.onProjectsUpdated((projects) => {
        console.log('[ProjectStore] Projects updated from main process:', projects.length)
        set({ projects })
      })

      console.log('[ProjectStore] Initialization complete')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error'
      console.error('[ProjectStore] Initialization failed:', message)
      set({ error: message, isLoading: false })
    }
  },

  scanProjects: async () => {
    console.log('[ProjectStore] Scanning projects...')
    set({ isScanning: true, error: null })

    try {
      const result: ScanResult = await window.api.projects.scan()
      console.log('[ProjectStore] Scan complete:', result.projects.length, 'projects found')

      set({
        projects: result.projects,
        rootTree: result.rootTree,
        lastScannedAt: result.scannedAt,
        isScanning: false,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error'
      console.error('[ProjectStore] Scan failed:', message)
      set({ error: message, isScanning: false })
    }
  },

  // Actions - Error handling
  setError: (error) => {
    set({ error })
  },
}))

// Selector helpers
export const useProjects = () => useProjectStore(state => state.projects)
export const useActiveProject = () => {
  const activeId = useProjectStore(state => state.activeProjectId)
  const projects = useProjectStore(state => state.projects)
  return projects.find(p => p.id === activeId) || null
}
export const useSelectedProject = () => {
  const selectedId = useProjectStore(state => state.selectedProjectId)
  const projects = useProjectStore(state => state.projects)
  return projects.find(p => p.id === selectedId) || null
}
export const useSettings = () => useProjectStore(state => state.settings)
export const useIsInitialized = () => useProjectStore(state => state.isInitialized)
export const useRootTree = () => useProjectStore(state => state.rootTree)
export const useExpandedNodes = () => useProjectStore(state => state.expandedNodes)
export const useSessionRegistry = () => useProjectStore(state => state.sessionRegistry)
