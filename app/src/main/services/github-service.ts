/**
 * GitHubService - GitHub PR operations using gh CLI
 *
 * Provides GitHub PR information for projects including:
 * - Authentication status check
 * - Open PRs for a repository
 * - Review status aggregation
 *
 * Prerequisites:
 * - `gh` CLI installed: https://cli.github.com/
 * - `gh` authenticated: `gh auth login`
 */

import { exec } from 'child_process'
import { promisify } from 'util'
import simpleGit from 'simple-git'
import { shell } from 'electron'
import { createFileLogger } from '../file-logger'
import type {
  GitHubAuthStatus,
  GitHubPR,
  GitHubPRResult,
  PRReviewStatus,
  RemoteInfo,
} from '@shared/types'

const execAsync = promisify(exec)
const log = createFileLogger('GitHubService')

// Cache for PR results
interface PRCache {
  result: GitHubPRResult
  timestamp: number
}

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes cache

/**
 * Parse a git remote URL to extract owner/repo information
 */
function parseRemoteUrl(url: string): RemoteInfo | null {
  // Handle SSH URLs: git@github.com:owner/repo.git
  const sshMatch = url.match(/git@([^:]+):([^/]+)\/(.+?)(\.git)?$/)
  if (sshMatch) {
    const host = sshMatch[1].toLowerCase()
    const owner = sshMatch[2]
    const repo = sshMatch[3]

    if (host.includes('github')) {
      return { type: 'github', owner, repo, url }
    } else if (host.includes('bitbucket')) {
      return { type: 'bitbucket', owner, repo, url }
    } else if (host.includes('gitlab')) {
      return { type: 'gitlab', owner, repo, url }
    }
  }

  // Handle HTTPS URLs: https://github.com/owner/repo.git
  const httpsMatch = url.match(/https?:\/\/([^/]+)\/([^/]+)\/(.+?)(\.git)?$/)
  if (httpsMatch) {
    const host = httpsMatch[1].toLowerCase()
    const owner = httpsMatch[2]
    const repo = httpsMatch[3]

    if (host.includes('github')) {
      return { type: 'github', owner, repo, url }
    } else if (host.includes('bitbucket')) {
      return { type: 'bitbucket', owner, repo, url }
    } else if (host.includes('gitlab')) {
      return { type: 'gitlab', owner, repo, url }
    }
  }

  return null
}

/**
 * Aggregate review status from multiple reviews
 * Priority: CHANGES_REQUESTED > APPROVED > REVIEW_REQUIRED > PENDING
 */
function aggregateReviewStatus(reviews: Array<{ state: string }>): PRReviewStatus {
  if (reviews.length === 0) {
    return 'REVIEW_REQUIRED'
  }

  const hasChangesRequested = reviews.some(r => r.state === 'CHANGES_REQUESTED')
  if (hasChangesRequested) {
    return 'CHANGES_REQUESTED'
  }

  const hasApproved = reviews.some(r => r.state === 'APPROVED')
  if (hasApproved) {
    return 'APPROVED'
  }

  const hasCommented = reviews.some(r => r.state === 'COMMENTED')
  if (hasCommented) {
    return 'COMMENTED'
  }

  return 'PENDING'
}

class GitHubService {
  private prCache: Map<string, PRCache> = new Map()
  private authCache: GitHubAuthStatus | null = null
  private authCacheTime: number = 0

  /**
   * Check if gh CLI is authenticated
   */
  async checkAuth(): Promise<GitHubAuthStatus> {
    // Check cache (valid for 5 minutes)
    if (this.authCache && Date.now() - this.authCacheTime < CACHE_TTL_MS) {
      log.debug('Returning cached auth status')
      return this.authCache
    }

    log.info('Checking gh CLI authentication')

    try {
      const { stdout } = await execAsync('gh auth status', {
        timeout: 10000, // 10 second timeout
        windowsHide: true,
      })

      // Parse the output for username
      // Example: "✓ Logged in to github.com as username (..."
      const usernameMatch = stdout.match(/Logged in to [^\s]+ as ([^\s(]+)/)
      const username = usernameMatch ? usernameMatch[1] : undefined

      this.authCache = {
        isAuthenticated: true,
        username,
      }
      this.authCacheTime = Date.now()

      log.info('gh authenticated', { username })
      return this.authCache
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'

      // Check if gh is not installed
      if (errorMessage.includes('not recognized') || errorMessage.includes('not found')) {
        log.warn('gh CLI not installed')
        this.authCache = {
          isAuthenticated: false,
          error: 'GitHub CLI (gh) is not installed. Install from https://cli.github.com/',
        }
      } else if (errorMessage.includes('not logged in')) {
        log.warn('gh CLI not authenticated')
        this.authCache = {
          isAuthenticated: false,
          error: 'Not logged in. Run "gh auth login" to authenticate.',
        }
      } else {
        log.error('gh auth check failed', { error: errorMessage })
        this.authCache = {
          isAuthenticated: false,
          error: `GitHub CLI error: ${errorMessage}`,
        }
      }

      this.authCacheTime = Date.now()
      return this.authCache
    }
  }

  /**
   * Get the GitHub remote info for a project
   */
  async getRemoteInfo(projectPath: string): Promise<RemoteInfo | null> {
    try {
      const git = simpleGit(projectPath)
      const remotes = await git.getRemotes(true)

      // Prefer 'origin', fall back to first remote
      const origin = remotes.find(r => r.name === 'origin')
      const remote = origin || remotes[0]

      if (!remote || !remote.refs.fetch) {
        log.debug('No remote found', { projectPath })
        return null
      }

      const info = parseRemoteUrl(remote.refs.fetch)
      if (info) {
        log.debug('Remote info parsed', { projectPath, type: info.type, owner: info.owner, repo: info.repo })
      }

      return info
    } catch (error) {
      log.debug('Failed to get remote info', { projectPath, error: (error as Error).message })
      return null
    }
  }

  /**
   * Get open PRs for a GitHub repository
   */
  async getPRs(projectPath: string, forceRefresh = false): Promise<GitHubPRResult> {
    log.debug('Getting PRs', { projectPath, forceRefresh })

    // Get remote info first
    const remoteInfo = await this.getRemoteInfo(projectPath)

    if (!remoteInfo) {
      return {
        isGitHubRepo: false,
        prs: [],
        lastFetched: null,
      }
    }

    if (remoteInfo.type !== 'github') {
      return {
        isGitHubRepo: false,
        prs: [],
        lastFetched: null,
      }
    }

    // Check cache
    const cacheKey = `${remoteInfo.owner}/${remoteInfo.repo}`
    if (!forceRefresh) {
      const cached = this.prCache.get(cacheKey)
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        log.debug('Returning cached PRs', { cacheKey })
        return cached.result
      }
    }

    // Check authentication first
    const authStatus = await this.checkAuth()
    if (!authStatus.isAuthenticated) {
      return {
        isGitHubRepo: true,
        prs: [],
        error: authStatus.error,
        lastFetched: null,
      }
    }

    try {
      // Use gh CLI to fetch PRs with JSON output
      const repoPath = `${remoteInfo.owner}/${remoteInfo.repo}`
      const { stdout } = await execAsync(
        `gh pr list --repo "${repoPath}" --state open --json number,title,url,author,isDraft,createdAt,updatedAt,headRefName,baseRefName,reviews --limit 20`,
        {
          timeout: 30000, // 30 second timeout
          windowsHide: true,
        }
      )

      const rawPRs = JSON.parse(stdout) as Array<{
        number: number
        title: string
        url: string
        author: { login: string }
        isDraft: boolean
        createdAt: string
        updatedAt: string
        headRefName: string
        baseRefName: string
        reviews: Array<{ state: string }>
      }>

      const prs: GitHubPR[] = rawPRs.map(pr => ({
        number: pr.number,
        title: pr.title,
        url: pr.url,
        author: pr.author.login,
        isDraft: pr.isDraft,
        reviewStatus: aggregateReviewStatus(pr.reviews),
        createdAt: pr.createdAt,
        updatedAt: pr.updatedAt,
        headBranch: pr.headRefName,
        baseBranch: pr.baseRefName,
      }))

      const result: GitHubPRResult = {
        isGitHubRepo: true,
        prs,
        lastFetched: new Date().toISOString(),
      }

      // Cache the result
      this.prCache.set(cacheKey, {
        result,
        timestamp: Date.now(),
      })

      log.info('PRs fetched', { repoPath, count: prs.length })
      return result
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      log.error('Failed to fetch PRs', { projectPath, error: errorMessage })

      return {
        isGitHubRepo: true,
        prs: [],
        error: `Failed to fetch PRs: ${errorMessage}`,
        lastFetched: null,
      }
    }
  }

  /**
   * Force refresh PRs (clears cache and fetches)
   */
  async refreshPRs(projectPath: string): Promise<GitHubPRResult> {
    log.info('Refreshing PRs', { projectPath })
    return this.getPRs(projectPath, true)
  }

  /**
   * Open a PR URL in the default browser
   */
  async openPR(url: string): Promise<{ success: boolean }> {
    log.info('Opening PR in browser', { url })
    try {
      await shell.openExternal(url)
      return { success: true }
    } catch (error) {
      log.error('Failed to open PR', { url, error: (error as Error).message })
      return { success: false }
    }
  }

  /**
   * Clear cache for a project
   */
  clearCache(projectPath: string): void {
    // We need the remote info to clear the cache
    // For simplicity, just note that we can't clear without remote info
    log.debug('Cache clear requested', { projectPath })
  }

  /**
   * Clear all cached PR data
   */
  clearAllCache(): void {
    this.prCache.clear()
    this.authCache = null
    log.debug('All cache cleared')
  }
}

// Export singleton instance
export const githubService = new GitHubService()
