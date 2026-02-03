/**
 * StorageService - Persistent storage using electron-store
 *
 * Handles all persistent data for the application:
 * - App settings (theme, layout preferences, root path)
 * - Project registry (discovered projects)
 * - Session registry (project -> sessionId mapping)
 */

import Store from 'electron-store'
import { app } from 'electron'
import { join } from 'path'
import { createFileLogger } from '../file-logger'
import type { AppSettings, Project, SessionRegistry, StoreSchema, BitbucketCredentials } from '@shared/types'

const log = createFileLogger('StorageService')

// Default settings
const DEFAULT_SETTINGS: AppSettings = {
  projectRootPath: '', // Empty by default - user must configure in settings
  theme: 'dark',
  leftColumnWidth: 250,
  leftColumnCollapsed: false,
}

// electron-store schema for type validation
const storeSchema = {
  settings: {
    type: 'object' as const,
    properties: {
      projectRootPath: { type: 'string' as const },
      theme: { type: 'string' as const, enum: ['dark', 'light'] },
      leftColumnWidth: { type: 'number' as const },
      leftColumnCollapsed: { type: 'boolean' as const },
    },
    default: DEFAULT_SETTINGS,
  },
  projects: {
    type: 'array' as const,
    items: {
      type: 'object' as const,
    },
    default: [],
  },
  sessionRegistry: {
    type: 'object' as const,
    default: {},
  },
  lastActiveProjectPath: {
    type: 'string' as const,
  },
  // Phase 5c: Bitbucket credentials (App Password)
  bitbucketCredentials: {
    type: 'object' as const,
    properties: {
      username: { type: 'string' as const },
      appPassword: { type: 'string' as const },
      configured: { type: 'boolean' as const },
    },
    default: { username: '', appPassword: '', configured: false },
  },
}

class StorageService {
  private store: Store<StoreSchema>
  private initialized = false

  constructor() {
    // Create store with schema
    this.store = new Store<StoreSchema>({
      name: 'config',
      schema: storeSchema,
      // Store in %APPDATA%/project-command-center/
      cwd: join(app.getPath('userData')),
    })
  }

  /**
   * Initialize the storage service
   * Does NOT auto-set root path - user must configure it
   */
  init(): void {
    if (this.initialized) return

    log.info('Initializing StorageService', {
      storePath: this.store.path,
    })

    // Log current state (root path may be empty on first run)
    const settings = this.getSettings()
    this.initialized = true
    log.info('StorageService initialized', {
      projectRootPath: settings.projectRootPath || '(not configured)',
      projectCount: this.getProjects().length,
      sessionCount: Object.keys(this.getSessionRegistry()).length,
    })
  }

  // ============================================================
  // Settings
  // ============================================================

  getSettings(): AppSettings {
    const settings = this.store.get('settings', DEFAULT_SETTINGS)
    log.debug('Getting settings', { settings })
    return settings
  }

  setSettings(partial: Partial<AppSettings>): void {
    const current = this.getSettings()
    const updated = { ...current, ...partial }
    log.info('Updating settings', { changed: Object.keys(partial), updated })
    this.store.set('settings', updated)
  }

  // ============================================================
  // Projects
  // ============================================================

  getProjects(): Project[] {
    const projects = this.store.get('projects', [])
    log.debug('Getting projects', { count: projects.length })
    return projects
  }

  setProjects(projects: Project[]): void {
    log.info('Saving projects', { count: projects.length })
    this.store.set('projects', projects)
  }

  updateProject(project: Project): void {
    const projects = this.getProjects()
    const index = projects.findIndex(p => p.id === project.id)
    if (index >= 0) {
      projects[index] = project
    } else {
      projects.push(project)
    }
    this.setProjects(projects)
    log.debug('Project updated', { id: project.id, name: project.name })
  }

  // ============================================================
  // Session Registry
  // ============================================================

  getSessionRegistry(): SessionRegistry {
    const registry = this.store.get('sessionRegistry', {})
    log.debug('Getting session registry', { count: Object.keys(registry).length })
    return registry
  }

  setSessionRegistry(registry: SessionRegistry): void {
    log.info('Saving session registry', { count: Object.keys(registry).length })
    this.store.set('sessionRegistry', registry)
  }

  getSessionIdForProject(projectPath: string): string | undefined {
    const registry = this.getSessionRegistry()
    return registry[projectPath]
  }

  setSessionIdForProject(projectPath: string, sessionId: string): void {
    const registry = this.getSessionRegistry()
    registry[projectPath] = sessionId
    this.setSessionRegistry(registry)
    log.debug('Session ID saved for project', { projectPath, sessionId })
  }

  // ============================================================
  // Last Active Project
  // ============================================================

  getLastActiveProjectPath(): string | undefined {
    const path = this.store.get('lastActiveProjectPath')
    log.debug('Getting last active project path', { path })
    return path
  }

  setLastActiveProjectPath(path: string): void {
    log.info('Setting last active project path', { path })
    this.store.set('lastActiveProjectPath', path)
  }

  // ============================================================
  // Bitbucket Credentials (Phase 5c - App Password)
  // ============================================================

  getBitbucketCredentials(): BitbucketCredentials {
    const creds = this.store.get('bitbucketCredentials', {
      username: '',
      appPassword: '',
      configured: false,
    })
    log.debug('Getting Bitbucket credentials', { hasCredentials: creds.configured })
    return creds
  }

  setBitbucketCredentials(username: string, appPassword: string): void {
    log.info('Setting Bitbucket credentials', { username })
    this.store.set('bitbucketCredentials', {
      username,
      appPassword,
      configured: !!(username && appPassword),
    })
  }

  clearBitbucketCredentials(): void {
    log.info('Clearing Bitbucket credentials')
    this.store.set('bitbucketCredentials', {
      username: '',
      appPassword: '',
      configured: false,
    })
  }

  // ============================================================
  // Store Path (for debugging)
  // ============================================================

  getStorePath(): string {
    return this.store.path
  }
}

// Export singleton instance
export const storageService = new StorageService()
