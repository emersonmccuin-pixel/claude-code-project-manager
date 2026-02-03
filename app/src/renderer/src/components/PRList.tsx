/**
 * PRList - Displays pull requests for the active project
 * Phase 5b: GitHub PRs via gh CLI
 * Phase 5c: Bitbucket PRs via REST API
 *
 * Shows PRs from the appropriate source based on the git remote:
 * - GitHub repos: Shows GitHub PRs with review status
 * - Bitbucket repos: Shows Bitbucket PRs with approval count
 * - Other repos: Shows "Not a supported repository" message
 */

import { useEffect, useState, useCallback } from 'react'
import { useActiveProject } from '../stores/project-store'
import type {
  GitHubPR,
  PRReviewStatus,
  BitbucketPR,
} from '@shared/types'
import './PRList.css'

// ============================================================
// Types for unified PR display
// ============================================================

interface UnifiedPR {
  id: string | number
  title: string
  url: string
  author: string
  isDraft?: boolean
  source: 'github' | 'bitbucket'
  // GitHub-specific
  reviewStatus?: PRReviewStatus
  // Bitbucket-specific
  approvalCount?: number
  commentCount?: number
}

type PRSource = 'github' | 'bitbucket' | 'unknown' | 'loading'

// ============================================================
// Display helpers
// ============================================================

/**
 * Get display text and color class for GitHub review status
 */
function getGitHubStatusDisplay(status: PRReviewStatus): { text: string; className: string } {
  switch (status) {
    case 'APPROVED':
      return { text: '✓ Approved', className: 'pr-status-approved' }
    case 'CHANGES_REQUESTED':
      return { text: '✗ Changes', className: 'pr-status-changes' }
    case 'COMMENTED':
      return { text: '💬 Commented', className: 'pr-status-commented' }
    case 'PENDING':
      return { text: '○ Pending', className: 'pr-status-pending' }
    case 'REVIEW_REQUIRED':
      return { text: '⦿ Review', className: 'pr-status-required' }
    default:
      return { text: '?', className: 'pr-status-unknown' }
  }
}

/**
 * Get display for Bitbucket approval status
 */
function getBitbucketStatusDisplay(approvalCount: number): { text: string; className: string } {
  if (approvalCount >= 2) {
    return { text: `✓ ${approvalCount} approvals`, className: 'pr-status-approved' }
  } else if (approvalCount === 1) {
    return { text: '✓ 1 approval', className: 'pr-status-commented' }
  }
  return { text: '○ No approvals', className: 'pr-status-pending' }
}

/**
 * Convert GitHub PRs to unified format
 */
function toUnifiedPRs(githubPRs: GitHubPR[]): UnifiedPR[] {
  return githubPRs.map(pr => ({
    id: pr.number,
    title: pr.title,
    url: pr.url,
    author: pr.author,
    isDraft: pr.isDraft,
    source: 'github' as const,
    reviewStatus: pr.reviewStatus,
  }))
}

/**
 * Convert Bitbucket PRs to unified format
 */
function toBitbucketUnifiedPRs(bitbucketPRs: BitbucketPR[]): UnifiedPR[] {
  return bitbucketPRs.map(pr => ({
    id: pr.id,
    title: pr.title,
    url: pr.url,
    author: pr.author,
    source: 'bitbucket' as const,
    approvalCount: pr.approvalCount,
    commentCount: pr.commentCount,
  }))
}

// ============================================================
// Bitbucket Login Component (App Password / Access Token)
// ============================================================

interface BitbucketSetupProps {
  onLoginComplete: () => void
}

function BitbucketSetup({ onLoginComplete }: BitbucketSetupProps): JSX.Element {
  const [username, setUsername] = useState('')
  const [appPassword, setAppPassword] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleLogin = async (): Promise<void> => {
    if (!username.trim() || !appPassword.trim()) {
      setError('Username and app password are required')
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      console.log('[PRList] Saving Bitbucket credentials')
      const result = await window.api.bitbucket.setCredentials(username.trim(), appPassword.trim())

      if (result.success) {
        // Verify credentials work
        const authStatus = await window.api.bitbucket.getAuthStatus()
        if (authStatus.isAuthenticated) {
          console.log('[PRList] Bitbucket login successful')
          onLoginComplete()
        } else {
          setError(authStatus.error || 'Invalid credentials')
        }
      } else {
        setError('Failed to save credentials')
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to login'
      console.error('[PRList] Bitbucket login error:', message)
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="pr-bitbucket-setup">
      <div className="pr-bitbucket-setup-title">Connect Bitbucket</div>
      <div className="pr-bitbucket-setup-description">
        Enter your Bitbucket credentials to view PRs.
        <br />
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault()
            window.api.bitbucket.openPR('https://bitbucket.org/account/settings/app-passwords/')
          }}
          className="pr-bitbucket-setup-link"
        >
          Create app password →
        </a>
      </div>
      <input
        type="text"
        placeholder="Bitbucket username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        className="pr-bitbucket-input"
      />
      <input
        type="password"
        placeholder="App password"
        value={appPassword}
        onChange={(e) => setAppPassword(e.target.value)}
        className="pr-bitbucket-input"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && username.trim() && appPassword.trim()) {
            handleLogin()
          }
        }}
      />
      {error && <div className="pr-bitbucket-setup-error">{error}</div>}
      <button
        onClick={handleLogin}
        disabled={isSaving || !username.trim() || !appPassword.trim()}
        className="pr-bitbucket-login-button"
      >
        {isSaving ? 'Connecting...' : 'Connect'}
      </button>
    </div>
  )
}

// ============================================================
// Main PRList Component
// ============================================================

function PRList(): JSX.Element {
  const activeProject = useActiveProject()
  const [prSource, setPrSource] = useState<PRSource>('loading')
  const [unifiedPRs, setUnifiedPRs] = useState<UnifiedPR[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsBitbucketSetup, setNeedsBitbucketSetup] = useState(false)

  // Determine source and fetch PRs when project changes
  useEffect(() => {
    if (!activeProject) {
      setPrSource('unknown')
      setUnifiedPRs([])
      setError(null)
      setNeedsBitbucketSetup(false)
      return
    }

    const fetchPRs = async (): Promise<void> => {
      setIsLoading(true)
      setError(null)
      setNeedsBitbucketSetup(false)
      setPrSource('loading')

      try {
        // Try GitHub first
        console.log('[PRList] Checking for GitHub PRs:', activeProject.path)
        const githubResult = await window.api.github.getPRs(activeProject.path)

        if (githubResult.isGitHubRepo) {
          console.log('[PRList] GitHub repo detected, PRs:', githubResult.prs.length)
          setPrSource('github')

          if (githubResult.error) {
            setError(githubResult.error)
            setUnifiedPRs([])
          } else {
            setUnifiedPRs(toUnifiedPRs(githubResult.prs))
          }
          return
        }

        // Try Bitbucket
        console.log('[PRList] Checking for Bitbucket PRs:', activeProject.path)
        const bitbucketResult = await window.api.bitbucket.getPRs(activeProject.path)

        if (bitbucketResult.isBitbucketRepo) {
          console.log('[PRList] Bitbucket repo detected, PRs:', bitbucketResult.prs.length)
          setPrSource('bitbucket')

          if (bitbucketResult.error) {
            // Check if it's an auth/credentials error - show setup UI
            if (bitbucketResult.error.includes('not configured') ||
                bitbucketResult.error.includes('Not logged in') ||
                bitbucketResult.error.includes('not logged in') ||
                bitbucketResult.error.includes('OAuth setup required')) {
              setNeedsBitbucketSetup(true)
              setUnifiedPRs([])
            } else {
              setError(bitbucketResult.error)
              setUnifiedPRs([])
            }
          } else {
            setUnifiedPRs(toBitbucketUnifiedPRs(bitbucketResult.prs))
          }
          return
        }

        // Neither GitHub nor Bitbucket
        console.log('[PRList] Not a supported repository')
        setPrSource('unknown')
        setUnifiedPRs([])
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to get PRs'
        console.error('[PRList] Error:', message)
        setError(message)
        setPrSource('unknown')
        setUnifiedPRs([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchPRs()
  }, [activeProject?.path])

  // Handle manual refresh
  const handleRefresh = useCallback(async () => {
    if (!activeProject) return

    setIsLoading(true)
    setError(null)

    try {
      if (prSource === 'github') {
        console.log('[PRList] Refreshing GitHub PRs:', activeProject.path)
        const result = await window.api.github.refreshPRs(activeProject.path)
        if (result.error) {
          setError(result.error)
        } else {
          setUnifiedPRs(toUnifiedPRs(result.prs))
        }
      } else if (prSource === 'bitbucket') {
        console.log('[PRList] Refreshing Bitbucket PRs:', activeProject.path)
        const result = await window.api.bitbucket.refreshPRs(activeProject.path)
        if (result.error) {
          setError(result.error)
        } else {
          setUnifiedPRs(toBitbucketUnifiedPRs(result.prs))
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to refresh PRs'
      console.error('[PRList] Refresh error:', message)
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [activeProject, prSource])

  // Handle PR click - open in browser
  const handlePRClick = useCallback(async (pr: UnifiedPR) => {
    console.log('[PRList] Opening PR:', pr.url)
    if (pr.source === 'github') {
      await window.api.github.openPR(pr.url)
    } else {
      await window.api.bitbucket.openPR(pr.url)
    }
  }, [])

  // Handle Bitbucket login complete
  const handleLoginComplete = useCallback(() => {
    setNeedsBitbucketSetup(false)
    if (activeProject) {
      // Re-fetch PRs
      handleRefresh()
    }
  }, [activeProject, handleRefresh])

  // No project active
  if (!activeProject) {
    return (
      <div className="pr-list pr-list-empty">
        <div className="pr-list-message">
          Activate a project to see PRs
        </div>
      </div>
    )
  }

  // Loading state (first load)
  if (isLoading && prSource === 'loading') {
    return (
      <div className="pr-list pr-list-loading">
        <div className="pr-list-spinner" />
        <span>Checking for PRs...</span>
      </div>
    )
  }

  // Bitbucket needs setup
  if (needsBitbucketSetup && prSource === 'bitbucket') {
    return (
      <div className="pr-list">
        <div className="pr-list-header">
          <span className="pr-list-title">
            <span className="pr-source-icon pr-source-bitbucket">⚙</span>
            Pull Requests
          </span>
        </div>
        <BitbucketSetup onLoginComplete={handleLoginComplete} />
      </div>
    )
  }

  // Not a supported repo type
  if (prSource === 'unknown') {
    return (
      <div className="pr-list pr-list-not-github">
        <span className="pr-list-not-github-icon">○</span>
        <span className="pr-list-not-github-text">Not a GitHub or Bitbucket repository</span>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="pr-list pr-list-error">
        <span className="pr-list-error-icon">!</span>
        <span className="pr-list-error-text">{error}</span>
        <button
          className="pr-list-refresh-button"
          onClick={handleRefresh}
          title="Retry"
        >
          ↻
        </button>
      </div>
    )
  }

  // Render PR list
  return (
    <div className="pr-list">
      {/* Header with source indicator and refresh button */}
      <div className="pr-list-header">
        <span className="pr-list-title">
          <span className={`pr-source-icon pr-source-${prSource}`}>
            {prSource === 'github' ? '⬡' : '⚙'}
          </span>
          Pull Requests
          {unifiedPRs.length > 0 && (
            <span className="pr-list-count">({unifiedPRs.length})</span>
          )}
        </span>
        <button
          className={`pr-list-refresh-button ${isLoading ? 'spinning' : ''}`}
          onClick={handleRefresh}
          disabled={isLoading}
          title="Refresh PRs"
        >
          ↻
        </button>
      </div>

      {/* PR items */}
      {unifiedPRs.length === 0 ? (
        <div className="pr-list-empty-state">
          No open pull requests
        </div>
      ) : (
        <div className="pr-list-items">
          {unifiedPRs.map(pr => {
            // Get appropriate status display
            const statusDisplay = pr.source === 'github' && pr.reviewStatus
              ? getGitHubStatusDisplay(pr.reviewStatus)
              : getBitbucketStatusDisplay(pr.approvalCount || 0)

            return (
              <div
                key={`${pr.source}-${pr.id}`}
                className="pr-item"
                onClick={() => handlePRClick(pr)}
                title={`${pr.title}\nBy ${pr.author}`}
              >
                <div className="pr-item-main">
                  <span className="pr-item-number">#{pr.id}</span>
                  <span className="pr-item-title">{pr.title}</span>
                  {pr.isDraft && <span className="pr-item-draft">Draft</span>}
                </div>
                <div className="pr-item-meta">
                  <span className={`pr-item-status ${statusDisplay.className}`}>
                    {statusDisplay.text}
                  </span>
                  {pr.source === 'bitbucket' && pr.commentCount !== undefined && pr.commentCount > 0 && (
                    <span className="pr-item-comments">💬 {pr.commentCount}</span>
                  )}
                  <span className="pr-item-author">{pr.author}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default PRList
