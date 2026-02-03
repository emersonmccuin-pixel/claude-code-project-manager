/**
 * BitbucketService - Bitbucket PR operations using App Password auth
 *
 * Provides Bitbucket PR information for projects including:
 * - App password authentication (username + app password)
 * - Open PRs for a repository
 * - PR details including approvals and comments
 */

import simpleGit from 'simple-git'
import { shell } from 'electron'
import { createFileLogger } from '../file-logger'
import { storageService } from './storage-service'
import type {
  BitbucketAuthStatus,
  BitbucketPR,
  BitbucketPRResult,
  RemoteInfo,
} from '@shared/types'

const log = createFileLogger('BitbucketService')

// Bitbucket API base URL
const BITBUCKET_API_BASE = 'https://api.bitbucket.org/2.0'

// Cache for PR results
interface PRCache {
  result: BitbucketPRResult
  timestamp: number
}

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes cache

/**
 * Parse a git remote URL to extract owner/repo information
 * Supports both SSH and HTTPS Bitbucket URLs
 */
function parseRemoteUrl(url: string): RemoteInfo | null {
  // Handle SSH URLs: git@bitbucket.org:workspace/repo.git
  const sshMatch = url.match(/git@([^:]+):([^/]+)\/(.+?)(\.git)?$/)
  if (sshMatch) {
    const host = sshMatch[1].toLowerCase()
    const owner = sshMatch[2]
    const repo = sshMatch[3]

    if (host.includes('bitbucket')) {
      return { type: 'bitbucket', owner, repo, url }
    }
  }

  // Handle HTTPS URLs: https://bitbucket.org/workspace/repo.git
  // Also handle: https://username@bitbucket.org/workspace/repo.git
  const httpsMatch = url.match(/https?:\/\/(?:[^@]+@)?([^/]+)\/([^/]+)\/(.+?)(\.git)?$/)
  if (httpsMatch) {
    const host = httpsMatch[1].toLowerCase()
    const owner = httpsMatch[2]
    const repo = httpsMatch[3]

    if (host.includes('bitbucket')) {
      return { type: 'bitbucket', owner, repo, url }
    }
  }

  return null
}

/**
 * Make an authenticated request to Bitbucket API using Basic auth
 */
async function bitbucketFetch<T>(
  endpoint: string,
  username: string,
  appPassword: string
): Promise<{ data?: T; error?: string; unauthorized?: boolean }> {
  const url = `${BITBUCKET_API_BASE}${endpoint}`

  log.debug('Fetching from Bitbucket API', { endpoint })

  try {
    const basicAuth = Buffer.from(`${username}:${appPassword}`).toString('base64')

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: 'application/json',
      },
    })

    if (!response.ok) {
      if (response.status === 401) {
        return { error: 'Invalid credentials. Please check your username and app password.', unauthorized: true }
      }
      if (response.status === 403) {
        return { error: 'Access denied. Check app password permissions.' }
      }
      if (response.status === 404) {
        return { error: 'Repository not found or no access.' }
      }
      return { error: `Bitbucket API error: ${response.status} ${response.statusText}` }
    }

    const data = await response.json() as T
    return { data }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    log.error('Bitbucket API request failed', { endpoint, error: message })
    return { error: `Network error: ${message}` }
  }
}

// Bitbucket API response types
interface BitbucketUser {
  display_name: string
  nickname: string
  account_id: string
  username: string
}

interface BitbucketBranch {
  name: string
}

interface BitbucketLinks {
  html: { href: string }
}

interface BitbucketPRResponse {
  id: number
  title: string
  state: 'OPEN' | 'MERGED' | 'DECLINED' | 'SUPERSEDED'
  author: BitbucketUser
  source: { branch: BitbucketBranch }
  destination: { branch: BitbucketBranch }
  links: BitbucketLinks
  created_on: string
  updated_on: string
  comment_count: number
  task_count: number
}

interface BitbucketPRListResponse {
  values: BitbucketPRResponse[]
  size: number
  page: number
  pagelen: number
  next?: string
}

interface BitbucketParticipant {
  approved: boolean
  state: string
  role: string
  user: BitbucketUser
}

interface BitbucketPRDetailResponse {
  participants: BitbucketParticipant[]
}

class BitbucketService {
  private prCache: Map<string, PRCache> = new Map()
  private authStatusCache: BitbucketAuthStatus | null = null
  private authStatusCacheTime: number = 0

  /**
   * Get current authentication status
   */
  async getAuthStatus(): Promise<BitbucketAuthStatus> {
    // Check cache (valid for 5 minutes)
    if (this.authStatusCache && Date.now() - this.authStatusCacheTime < CACHE_TTL_MS) {
      log.debug('Returning cached auth status')
      return this.authStatusCache
    }

    log.info('Checking Bitbucket authentication status')

    const credentials = storageService.getBitbucketCredentials()

    if (!credentials.configured || !credentials.username || !credentials.appPassword) {
      this.authStatusCache = {
        isAuthenticated: false,
        error: 'Not logged in to Bitbucket',
      }
      this.authStatusCacheTime = Date.now()
      return this.authStatusCache
    }

    // Verify credentials by fetching user info
    const result = await bitbucketFetch<BitbucketUser>(
      '/user',
      credentials.username,
      credentials.appPassword
    )

    if (result.error) {
      log.warn('Bitbucket auth check failed', { error: result.error })
      this.authStatusCache = {
        isAuthenticated: false,
        error: result.error,
      }
    } else {
      log.info('Bitbucket authenticated', { username: result.data?.display_name })
      this.authStatusCache = {
        isAuthenticated: true,
        username: result.data?.display_name || credentials.username,
      }
    }

    this.authStatusCacheTime = Date.now()
    return this.authStatusCache
  }

  /**
   * Logout - clear stored credentials
   */
  async logout(): Promise<{ success: boolean }> {
    log.info('Logging out of Bitbucket')
    storageService.clearBitbucketCredentials()
    this.authStatusCache = null
    this.prCache.clear()
    return { success: true }
  }

  /**
   * Get the Bitbucket remote info for a project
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
      if (info && info.type === 'bitbucket') {
        log.debug('Remote info parsed', { projectPath, type: info.type, owner: info.owner, repo: info.repo })
      }

      return info
    } catch (error) {
      log.debug('Failed to get remote info', { projectPath, error: (error as Error).message })
      return null
    }
  }

  /**
   * Get open PRs for a Bitbucket repository
   */
  async getPRs(projectPath: string, forceRefresh = false): Promise<BitbucketPRResult> {
    log.debug('Getting PRs', { projectPath, forceRefresh })

    // Get remote info first
    const remoteInfo = await this.getRemoteInfo(projectPath)

    if (!remoteInfo) {
      return {
        isBitbucketRepo: false,
        prs: [],
        lastFetched: null,
      }
    }

    if (remoteInfo.type !== 'bitbucket') {
      return {
        isBitbucketRepo: false,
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
    const authStatus = await this.getAuthStatus()
    if (!authStatus.isAuthenticated) {
      return {
        isBitbucketRepo: true,
        prs: [],
        error: authStatus.error || 'Not logged in to Bitbucket',
        lastFetched: null,
      }
    }

    const credentials = storageService.getBitbucketCredentials()

    try {
      // Fetch open PRs
      const endpoint = `/repositories/${remoteInfo.owner}/${remoteInfo.repo}/pullrequests?state=OPEN`
      const listResult = await bitbucketFetch<BitbucketPRListResponse>(
        endpoint,
        credentials.username,
        credentials.appPassword
      )

      if (listResult.error) {
        return {
          isBitbucketRepo: true,
          prs: [],
          error: listResult.error,
          lastFetched: null,
        }
      }

      const rawPRs = listResult.data?.values || []

      // Get approval counts for each PR (parallel requests)
      const prsWithApprovals = await Promise.all(
        rawPRs.map(async (pr) => {
          // Fetch participants to count approvals
          const detailEndpoint = `/repositories/${remoteInfo.owner}/${remoteInfo.repo}/pullrequests/${pr.id}`
          const detailResult = await bitbucketFetch<BitbucketPRDetailResponse>(
            detailEndpoint,
            credentials.username,
            credentials.appPassword
          )

          const approvalCount = detailResult.data?.participants?.filter(p => p.approved).length || 0

          return {
            id: pr.id,
            title: pr.title,
            url: pr.links.html.href,
            author: pr.author.display_name || pr.author.nickname,
            state: pr.state,
            createdAt: pr.created_on,
            updatedAt: pr.updated_on,
            sourceBranch: pr.source.branch.name,
            destinationBranch: pr.destination.branch.name,
            commentCount: pr.comment_count,
            taskCount: pr.task_count,
            approvalCount,
          } satisfies BitbucketPR
        })
      )

      const result: BitbucketPRResult = {
        isBitbucketRepo: true,
        prs: prsWithApprovals,
        lastFetched: new Date().toISOString(),
      }

      // Cache the result
      this.prCache.set(cacheKey, {
        result,
        timestamp: Date.now(),
      })

      log.info('PRs fetched', { repoPath: cacheKey, count: prsWithApprovals.length })
      return result
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      log.error('Failed to fetch PRs', { projectPath, error: errorMessage })

      return {
        isBitbucketRepo: true,
        prs: [],
        error: `Failed to fetch PRs: ${errorMessage}`,
        lastFetched: null,
      }
    }
  }

  /**
   * Force refresh PRs (clears cache and fetches)
   */
  async refreshPRs(projectPath: string): Promise<BitbucketPRResult> {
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
   * Clear all cached PR data
   */
  clearAllCache(): void {
    this.prCache.clear()
    this.authStatusCache = null
    log.debug('All cache cleared')
  }
}

// Export singleton instance
export const bitbucketService = new BitbucketService()
