/**
 * IPC Handlers for Storage and Project operations
 *
 * Registers handlers for:
 * - Settings get/set
 * - Projects get
 * - Session registry get/set
 * - Project scanning
 * - Root path configuration
 */

import { ipcMain, BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from '../file-logger'
import { storageService } from '../services/storage-service'
import { scanProjects } from '../services/project-scanner'
import { fileWatcher } from '../services/file-watcher'
import type { AppSettings, Project, SessionRegistry, ScanResult } from '@shared/types'

const log = createFileLogger('StorageHandlers')

/**
 * Register all storage and project IPC handlers
 */
export function registerStorageHandlers(mainWindow: BrowserWindow): void {
  log.info('Registering storage IPC handlers')

  // ============================================================
  // Settings handlers
  // ============================================================

  ipcMain.handle(IPC_CHANNELS.STORAGE_GET_SETTINGS, async (): Promise<AppSettings> => {
    log.debug('IPC: STORAGE_GET_SETTINGS')
    return storageService.getSettings()
  })

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_SET_SETTINGS,
    async (_event, settings: Partial<AppSettings>): Promise<void> => {
      log.debug('IPC: STORAGE_SET_SETTINGS', { settings })
      storageService.setSettings(settings)
    }
  )

  // ============================================================
  // Projects handlers
  // ============================================================

  ipcMain.handle(IPC_CHANNELS.STORAGE_GET_PROJECTS, async (): Promise<Project[]> => {
    log.debug('IPC: STORAGE_GET_PROJECTS')
    return storageService.getProjects()
  })

  // ============================================================
  // Session registry handlers
  // ============================================================

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_GET_SESSION_REGISTRY,
    async (): Promise<SessionRegistry> => {
      log.debug('IPC: STORAGE_GET_SESSION_REGISTRY')
      return storageService.getSessionRegistry()
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_SET_SESSION_REGISTRY,
    async (_event, registry: SessionRegistry): Promise<void> => {
      log.debug('IPC: STORAGE_SET_SESSION_REGISTRY', { count: Object.keys(registry).length })
      storageService.setSessionRegistry(registry)
    }
  )

  // ============================================================
  // Last active project handlers
  // ============================================================

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_GET_LAST_ACTIVE,
    async (): Promise<string | undefined> => {
      log.debug('IPC: STORAGE_GET_LAST_ACTIVE')
      return storageService.getLastActiveProjectPath()
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_SET_LAST_ACTIVE,
    async (_event, path: string): Promise<void> => {
      log.debug('IPC: STORAGE_SET_LAST_ACTIVE', { path })
      storageService.setLastActiveProjectPath(path)
    }
  )

  // ============================================================
  // Project scanning handlers
  // ============================================================

  ipcMain.handle(IPC_CHANNELS.PROJECTS_SCAN, async (): Promise<ScanResult> => {
    log.info('IPC: PROJECTS_SCAN')
    const rootPath = storageService.getSettings().projectRootPath
    if (!rootPath) {
      log.warn('No project root path configured')
      return {
        projects: [],
        rootTree: {
          id: 'root',
          name: 'Root',
          path: '',
          isProject: false,
          children: [],
        },
        scannedAt: new Date().toISOString(),
      }
    }

    const result = scanProjects(rootPath)

    // Save discovered projects to storage
    storageService.setProjects(result.projects)

    // Start/restart file watcher with new projects
    fileWatcher.start(rootPath, result.projects)

    // Notify renderer of scan results (send both events for compatibility)
    mainWindow.webContents.send(IPC_CHANNELS.PROJECTS_SCAN_RESULT, result)
    mainWindow.webContents.send(IPC_CHANNELS.PROJECTS_UPDATED, result.projects)

    log.info('Scan complete', { projectCount: result.projects.length })

    return result
  })

  ipcMain.handle(IPC_CHANNELS.PROJECTS_GET_ROOT_PATH, async (): Promise<string> => {
    log.debug('IPC: PROJECTS_GET_ROOT_PATH')
    return storageService.getSettings().projectRootPath
  })

  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_SET_ROOT_PATH,
    async (_event, path: string): Promise<void> => {
      log.info('IPC: PROJECTS_SET_ROOT_PATH', { path })
      storageService.setSettings({ projectRootPath: path })

      // Trigger a rescan with new path
      const result = scanProjects(path)
      storageService.setProjects(result.projects)

      // Restart file watcher with new path
      fileWatcher.start(path, result.projects)

      // Notify renderer (send both events for compatibility)
      mainWindow.webContents.send(IPC_CHANNELS.PROJECTS_SCAN_RESULT, result)
      mainWindow.webContents.send(IPC_CHANNELS.PROJECTS_UPDATED, result.projects)

      log.info('Root path set and scan complete', {
        path,
        projectCount: result.projects.length
      })
    }
  )

  // ============================================================
  // File watcher event forwarding
  // ============================================================

  fileWatcher.onEvent((event) => {
    log.info('File watcher event', { type: event.type, path: event.path })

    // Update storage with latest projects
    const projects = fileWatcher.getKnownProjects()
    storageService.setProjects(projects)

    // Notify renderer of project changes
    mainWindow.webContents.send(IPC_CHANNELS.PROJECTS_UPDATED, projects)
  })

  log.info('Storage IPC handlers registered')
}

/**
 * Initialize storage services
 * Call this during app startup
 */
export function initStorageServices(): void {
  log.info('Initializing storage services')
  storageService.init()
  log.info('Storage services initialized', {
    storePath: storageService.getStorePath(),
  })
}
