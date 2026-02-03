/**
 * IPC Handlers for GitHub PRs
 *
 * Registers handlers for:
 * - Check gh CLI authentication
 * - Get PRs for a GitHub repository
 * - Refresh PRs (force cache clear)
 * - Open PR in browser
 */

import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from '../file-logger'
import { githubService } from '../services/github-service'
import type { GitHubAuthStatus, GitHubPRResult } from '@shared/types'

const log = createFileLogger('GitHubHandlers')

/**
 * Register all GitHub IPC handlers
 */
export function registerGitHubHandlers(): void {
  log.info('Registering GitHub IPC handlers')

  // Check gh CLI authentication
  ipcMain.handle(
    IPC_CHANNELS.GITHUB_CHECK_AUTH,
    async (): Promise<GitHubAuthStatus> => {
      log.debug('IPC: GITHUB_CHECK_AUTH')
      return githubService.checkAuth()
    }
  )

  // Get PRs for a project
  ipcMain.handle(
    IPC_CHANNELS.GITHUB_GET_PRS,
    async (_event, projectPath: string): Promise<GitHubPRResult> => {
      log.debug('IPC: GITHUB_GET_PRS', { projectPath })
      return githubService.getPRs(projectPath)
    }
  )

  // Force refresh PRs (clears cache)
  ipcMain.handle(
    IPC_CHANNELS.GITHUB_REFRESH_PRS,
    async (_event, projectPath: string): Promise<GitHubPRResult> => {
      log.debug('IPC: GITHUB_REFRESH_PRS', { projectPath })
      return githubService.refreshPRs(projectPath)
    }
  )

  // Open PR in browser
  ipcMain.handle(
    IPC_CHANNELS.GITHUB_OPEN_PR,
    async (_event, url: string): Promise<{ success: boolean }> => {
      log.debug('IPC: GITHUB_OPEN_PR', { url })
      return githubService.openPR(url)
    }
  )

  log.info('GitHub IPC handlers registered')
}

/**
 * Initialize GitHub service
 * Call this during app startup
 */
export function initGitHubService(): void {
  log.info('GitHub service initialized')
  // No special initialization needed
  // Auth check happens on first request
}
