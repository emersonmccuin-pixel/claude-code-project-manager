/**
 * IPC Handlers for Bitbucket PRs
 *
 * Registers handlers for:
 * - Get authentication status
 * - Set credentials (username + app password)
 * - Logout (clear credentials)
 * - Get PRs for a Bitbucket repository
 * - Refresh PRs (force cache clear)
 * - Open PR in browser
 */

import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from '../file-logger'
import { bitbucketService } from '../services/bitbucket-service'
import { storageService } from '../services/storage-service'
import type { BitbucketAuthStatus, BitbucketPRResult } from '@shared/types'

const log = createFileLogger('BitbucketHandlers')

/**
 * Register all Bitbucket IPC handlers
 */
export function registerBitbucketHandlers(): void {
  log.info('Registering Bitbucket IPC handlers')

  // Get authentication status
  ipcMain.handle(
    IPC_CHANNELS.BITBUCKET_GET_AUTH_STATUS,
    async (): Promise<BitbucketAuthStatus> => {
      log.debug('IPC: BITBUCKET_GET_AUTH_STATUS')
      return bitbucketService.getAuthStatus()
    }
  )

  // Set credentials (username + app password)
  ipcMain.handle(
    IPC_CHANNELS.BITBUCKET_SET_CREDENTIALS,
    async (_event, username: string, appPassword: string): Promise<{ success: boolean }> => {
      log.debug('IPC: BITBUCKET_SET_CREDENTIALS', { username })
      try {
        storageService.setBitbucketCredentials(username, appPassword)
        // Clear any cached auth status
        bitbucketService.clearAllCache()
        return { success: true }
      } catch (error) {
        log.error('Failed to set credentials', { error: (error as Error).message })
        return { success: false }
      }
    }
  )

  // Logout (clear credentials)
  ipcMain.handle(
    IPC_CHANNELS.BITBUCKET_LOGOUT,
    async (): Promise<{ success: boolean }> => {
      log.debug('IPC: BITBUCKET_LOGOUT')
      return bitbucketService.logout()
    }
  )

  // Get PRs for a project
  ipcMain.handle(
    IPC_CHANNELS.BITBUCKET_GET_PRS,
    async (_event, projectPath: string): Promise<BitbucketPRResult> => {
      log.debug('IPC: BITBUCKET_GET_PRS', { projectPath })
      return bitbucketService.getPRs(projectPath)
    }
  )

  // Force refresh PRs (clears cache)
  ipcMain.handle(
    IPC_CHANNELS.BITBUCKET_REFRESH_PRS,
    async (_event, projectPath: string): Promise<BitbucketPRResult> => {
      log.debug('IPC: BITBUCKET_REFRESH_PRS', { projectPath })
      return bitbucketService.refreshPRs(projectPath)
    }
  )

  // Open PR in browser
  ipcMain.handle(
    IPC_CHANNELS.BITBUCKET_OPEN_PR,
    async (_event, url: string): Promise<{ success: boolean }> => {
      log.debug('IPC: BITBUCKET_OPEN_PR', { url })
      return bitbucketService.openPR(url)
    }
  )

  log.info('Bitbucket IPC handlers registered')
}

/**
 * Initialize Bitbucket service
 * Call this during app startup
 */
export function initBitbucketService(): void {
  log.info('Bitbucket service initialized')
}
