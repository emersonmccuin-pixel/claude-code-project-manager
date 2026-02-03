/**
 * FileWatcher - Watches filesystem for new projects
 *
 * Uses chokidar to watch the project root directory and detect:
 * - New folders that could be projects
 * - New project markers (.git, package.json, etc.)
 * - Deleted projects
 */

import chokidar, { FSWatcher } from 'chokidar'
import { dirname, basename } from 'path'
import { createFileLogger } from '../file-logger'
import { checkIfProject } from './project-scanner'
import type { Project, ProjectMarker } from '@shared/types'
import { PROJECT_MARKERS } from '@shared/types'

const log = createFileLogger('FileWatcher')

// Event types emitted by the watcher
export type WatcherEventType = 'project-added' | 'project-removed' | 'project-changed'

export interface WatcherEvent {
  type: WatcherEventType
  project?: Project
  path: string
}

// Callback for watcher events
export type WatcherCallback = (event: WatcherEvent) => void

// Directories to ignore
const IGNORED_PATTERNS = [
  '**/node_modules/**',
  '**/.git/**',
  '**/dist/**',
  '**/build/**',
  '**/out/**',
  '**/.next/**',
  '**/.nuxt/**',
  '**/coverage/**',
  '**/__pycache__/**',
  '**/.venv/**',
  '**/venv/**',
  '**/.cache/**',
]

class FileWatcher {
  private watcher: FSWatcher | null = null
  private rootPath: string | null = null
  private callbacks: Set<WatcherCallback> = new Set()
  private knownProjects: Map<string, Project> = new Map()

  /**
   * Start watching a directory for project changes
   */
  start(rootPath: string, existingProjects: Project[]): void {
    if (this.watcher) {
      log.info('Stopping existing watcher before starting new one')
      this.stop()
    }

    this.rootPath = rootPath
    log.info('Starting file watcher', { rootPath })

    // Initialize known projects
    this.knownProjects.clear()
    for (const project of existingProjects) {
      this.knownProjects.set(project.path, project)
    }
    log.debug('Loaded existing projects', { count: this.knownProjects.size })

    // Create watcher
    // Watch for directory additions and project marker files
    const markerPatterns = PROJECT_MARKERS.map(m => `**/${m}`)

    this.watcher = chokidar.watch([rootPath], {
      ignored: IGNORED_PATTERNS,
      persistent: true,
      ignoreInitial: true,
      depth: 6,
      awaitWriteFinish: {
        stabilityThreshold: 500,
        pollInterval: 100,
      },
    })

    // Handle directory additions (potential new projects)
    this.watcher.on('addDir', (path: string) => {
      log.debug('Directory added', { path })
      this.handleDirectoryChange(path)
    })

    // Handle directory removals (potential project deletion)
    this.watcher.on('unlinkDir', (path: string) => {
      log.debug('Directory removed', { path })
      this.handleDirectoryRemoved(path)
    })

    // Handle file additions (potential marker files)
    this.watcher.on('add', (filePath: string) => {
      const fileName = basename(filePath)
      if (PROJECT_MARKERS.includes(fileName as ProjectMarker)) {
        log.debug('Project marker file added', { filePath, marker: fileName })
        const dirPath = dirname(filePath)
        this.handleDirectoryChange(dirPath)
      }
    })

    // Handle file removals (potential marker file deletion)
    this.watcher.on('unlink', (filePath: string) => {
      const fileName = basename(filePath)
      if (PROJECT_MARKERS.includes(fileName as ProjectMarker)) {
        log.debug('Project marker file removed', { filePath, marker: fileName })
        const dirPath = dirname(filePath)
        this.handleMarkerRemoved(dirPath)
      }
    })

    // Error handling
    this.watcher.on('error', (error: Error) => {
      log.error('File watcher error', { error: error.message, stack: error.stack })
    })

    // Ready event
    this.watcher.on('ready', () => {
      log.info('File watcher ready', { rootPath })
    })
  }

  /**
   * Stop watching
   */
  stop(): void {
    if (this.watcher) {
      log.info('Stopping file watcher')
      this.watcher.close()
      this.watcher = null
      this.rootPath = null
    }
  }

  /**
   * Register a callback for watcher events
   */
  onEvent(callback: WatcherCallback): () => void {
    this.callbacks.add(callback)
    log.debug('Event callback registered', { callbackCount: this.callbacks.size })

    // Return unsubscribe function
    return () => {
      this.callbacks.delete(callback)
      log.debug('Event callback unregistered', { callbackCount: this.callbacks.size })
    }
  }

  /**
   * Emit an event to all registered callbacks
   */
  private emit(event: WatcherEvent): void {
    log.info('Emitting watcher event', { type: event.type, path: event.path })
    for (const callback of this.callbacks) {
      try {
        callback(event)
      } catch (err) {
        log.error('Error in watcher callback', { error: (err as Error).message })
      }
    }
  }

  /**
   * Handle a directory being added or changed
   */
  private handleDirectoryChange(dirPath: string): void {
    const project = checkIfProject(dirPath)

    if (project) {
      const existing = this.knownProjects.get(dirPath)
      if (!existing) {
        // New project discovered
        log.info('New project discovered', { name: project.name, path: project.path, markers: project.markers })
        this.knownProjects.set(dirPath, project)
        this.emit({ type: 'project-added', project, path: dirPath })
      } else if (JSON.stringify(existing.markers) !== JSON.stringify(project.markers)) {
        // Project markers changed
        log.info('Project markers changed', { name: project.name, path: project.path, markers: project.markers })
        this.knownProjects.set(dirPath, project)
        this.emit({ type: 'project-changed', project, path: dirPath })
      }
    }
  }

  /**
   * Handle a directory being removed
   */
  private handleDirectoryRemoved(dirPath: string): void {
    const project = this.knownProjects.get(dirPath)
    if (project) {
      log.info('Project removed', { name: project.name, path: dirPath })
      this.knownProjects.delete(dirPath)
      this.emit({ type: 'project-removed', project, path: dirPath })
    }
  }

  /**
   * Handle a marker file being removed (project might no longer be valid)
   */
  private handleMarkerRemoved(dirPath: string): void {
    const project = checkIfProject(dirPath)
    const existing = this.knownProjects.get(dirPath)

    if (existing && !project) {
      // Was a project, no longer has markers
      log.info('Project lost all markers', { name: existing.name, path: dirPath })
      this.knownProjects.delete(dirPath)
      this.emit({ type: 'project-removed', project: existing, path: dirPath })
    } else if (existing && project) {
      // Still a project but markers changed
      if (JSON.stringify(existing.markers) !== JSON.stringify(project.markers)) {
        log.info('Project markers changed', { name: project.name, path: project.path, oldMarkers: existing.markers, newMarkers: project.markers })
        this.knownProjects.set(dirPath, project)
        this.emit({ type: 'project-changed', project, path: dirPath })
      }
    }
  }

  /**
   * Get currently known projects
   */
  getKnownProjects(): Project[] {
    return Array.from(this.knownProjects.values())
  }

  /**
   * Check if watcher is running
   */
  isRunning(): boolean {
    return this.watcher !== null
  }
}

// Export singleton instance
export const fileWatcher = new FileWatcher()
