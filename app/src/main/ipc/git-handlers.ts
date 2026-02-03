/**
 * IPC Handlers for Git Status
 *
 * Registers handlers for:
 * - Get git status for a project
 * - Refresh git status (force cache clear)
 */

import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from '../file-logger'
import { gitService } from '../services/git-service'
import type { GitStatus } from '@shared/types'

const log = createFileLogger('GitHandlers')

/**
 * Register all git IPC handlers
 */
export function registerGitHandlers(): void {
  log.info('Registering git IPC handlers')

  // Get git status for a project
  ipcMain.handle(
    IPC_CHANNELS.GIT_GET_STATUS,
    async (_event, projectPath: string): Promise<GitStatus> => {
      log.debug('IPC: GIT_GET_STATUS', { projectPath })
      return gitService.getStatus(projectPath)
    }
  )

  // Force refresh git status (clears cache)
  ipcMain.handle(
    IPC_CHANNELS.GIT_REFRESH,
    async (_event, projectPath: string): Promise<GitStatus> => {
      log.debug('IPC: GIT_REFRESH', { projectPath })
      return gitService.refresh(projectPath)
    }
  )

  log.info('Git IPC handlers registered')
}

/**
 * Initialize git service
 * Call this during app startup
 */
export function initGitService(): void {
  log.info('Git service initialized')
  // No special initialization needed for git service
  // It creates instances on-demand per project
}
