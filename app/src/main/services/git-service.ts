/**
 * GitService - Git status operations using simple-git
 *
 * Provides git status information for projects including:
 * - Branch name
 * - Staged/unstaged/untracked counts
 * - Ahead/behind remote tracking
 */

import simpleGit, { SimpleGit, StatusResult } from 'simple-git'
import { existsSync } from 'fs'
import { join } from 'path'
import { createFileLogger } from '../file-logger'
import type { GitStatus } from '@shared/types'

const log = createFileLogger('GitService')

// Cache for git status to avoid hammering filesystem
interface StatusCache {
  status: GitStatus
  timestamp: number
}

const CACHE_TTL_MS = 5000 // 5 seconds cache

class GitService {
  private statusCache: Map<string, StatusCache> = new Map()

  /**
   * Check if a directory is a git repository
   */
  isGitRepo(projectPath: string): boolean {
    const gitDir = join(projectPath, '.git')
    return existsSync(gitDir)
  }

  /**
   * Get git status for a project
   */
  async getStatus(projectPath: string, forceRefresh = false): Promise<GitStatus> {
    log.debug('Getting git status', { projectPath, forceRefresh })

    // Check if this is a git repo
    if (!this.isGitRepo(projectPath)) {
      log.debug('Not a git repository', { projectPath })
      return this.createNonGitStatus()
    }

    // Check cache (unless force refresh)
    if (!forceRefresh) {
      const cached = this.statusCache.get(projectPath)
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        log.debug('Returning cached status', { projectPath })
        return cached.status
      }
    }

    try {
      const git: SimpleGit = simpleGit(projectPath)

      // Get status and branch info
      const [statusResult, branchSummary] = await Promise.all([
        git.status(),
        git.branch().catch(() => null), // Branch might fail in some edge cases
      ])

      const status = this.parseStatus(statusResult, branchSummary)

      // Cache the result
      this.statusCache.set(projectPath, {
        status,
        timestamp: Date.now(),
      })

      log.info('Git status fetched', {
        projectPath,
        branch: status.branch,
        staged: status.staged,
        unstaged: status.unstaged,
        untracked: status.untracked,
        ahead: status.ahead,
        behind: status.behind,
      })

      return status
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      log.error('Failed to get git status', {
        projectPath,
        error: errorMessage,
      })

      // Return a status indicating error
      return {
        isGitRepo: true,
        branch: null,
        isDetached: false,
        staged: 0,
        unstaged: 0,
        untracked: 0,
        ahead: 0,
        behind: 0,
        hasRemote: false,
        lastFetched: null,
      }
    }
  }

  /**
   * Force refresh git status (clears cache and fetches)
   */
  async refresh(projectPath: string): Promise<GitStatus> {
    log.info('Refreshing git status', { projectPath })
    return this.getStatus(projectPath, true)
  }

  /**
   * Clear cache for a project (call when project files change)
   */
  clearCache(projectPath: string): void {
    this.statusCache.delete(projectPath)
    log.debug('Cache cleared', { projectPath })
  }

  /**
   * Clear all cached statuses
   */
  clearAllCache(): void {
    this.statusCache.clear()
    log.debug('All cache cleared')
  }

  /**
   * Parse simple-git status result into our GitStatus interface
   */
  private parseStatus(
    status: StatusResult,
    branchSummary: Awaited<ReturnType<SimpleGit['branch']>> | null
  ): GitStatus {
    // Determine if HEAD is detached
    const isDetached = status.current === 'HEAD' || status.current?.startsWith('(HEAD')

    // Get branch name
    let branch = status.current
    if (isDetached) {
      // Try to get a more descriptive name for detached HEAD
      branch = branchSummary?.current || 'HEAD (detached)'
    }

    // Calculate staged count
    const staged =
      status.staged.length +
      status.created.length +
      status.deleted.length +
      status.renamed.length

    // Calculate unstaged count (modified but not staged, plus deleted)
    const unstaged = status.modified.length + status.deleted.length

    // Untracked files
    const untracked = status.not_added.length

    // Ahead/behind tracking
    const ahead = status.ahead || 0
    const behind = status.behind || 0

    // Check if tracking remote
    const hasRemote = status.tracking !== null && status.tracking !== undefined

    return {
      isGitRepo: true,
      branch,
      isDetached,
      staged,
      unstaged,
      untracked,
      ahead,
      behind,
      hasRemote,
      lastFetched: new Date().toISOString(),
    }
  }

  /**
   * Create a status object for non-git directories
   */
  private createNonGitStatus(): GitStatus {
    return {
      isGitRepo: false,
      branch: null,
      isDetached: false,
      staged: 0,
      unstaged: 0,
      untracked: 0,
      ahead: 0,
      behind: 0,
      hasRemote: false,
      lastFetched: null,
    }
  }
}

// Export singleton instance
export const gitService = new GitService()
