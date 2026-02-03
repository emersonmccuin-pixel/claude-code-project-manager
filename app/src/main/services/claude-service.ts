// Claude Agent SDK Service
// Manages Claude sessions, sends prompts, and streams responses
// Uses dynamic import because the SDK is ESM-only

import { createFileLogger } from '../file-logger'

const log = createFileLogger('ClaudeService')

import type { PermissionMode, ContextUsage } from '@shared/types'

// Type definitions (mirroring SDK types since we can't import them statically)
interface SDKOptions {
  cwd: string
  model: string
  allowedTools: string[]
  permissionMode: string
  maxTurns: number
  resume?: string
}

interface SDKMessage {
  type: string
  subtype?: string
  session_id?: string
  message?: {
    content?: Array<{ type: string; text?: string; name?: string }>
  }
  cost_usd?: number
  num_turns?: number
}

export interface ClaudeSessionInfo {
  sessionId: string
  projectPath: string
  lastActive: string
  permissionMode: PermissionMode
  contextUsage: ContextUsage | null
  totalTurns: number  // Accumulated turns across all queries in this session
}

export interface ClaudeQueryCallbacks {
  onMessage: (msg: SDKMessage) => void
  onSessionId: (id: string) => void
  onError: (error: Error) => void
  onComplete: (result: { sessionId: string; cost: number; turns: number }) => void
  onContextUpdate?: (usage: ContextUsage) => void
}

// Cached dynamic import of SDK
let sdkModule: { query: (params: { prompt: string; options: SDKOptions }) => AsyncIterable<SDKMessage> } | null = null

// Load SDK at runtime using dynamic import
// The SDK is ESM-only, so we must use import() not require()
async function getSDK(): Promise<typeof sdkModule> {
  if (!sdkModule) {
    log.debug('Loading Claude SDK module...')
    try {
      // Use indirect eval to create an import function that bundlers won't analyze
      // This is necessary because @anthropic-ai/claude-agent-sdk is ESM-only
      const sdkPath = '@anthropic-ai/claude-agent-sdk'
      // eslint-disable-next-line no-eval
      const importFn = (0, eval)('p => import(p)')
      const mod = await importFn(sdkPath)
      sdkModule = mod
      log.info('Claude SDK module loaded successfully')
    } catch (error) {
      log.error('Failed to load Claude SDK', { error: String(error) })
      throw error
    }
  }
  return sdkModule
}

export class ClaudeService {
  private activeSessions: Map<string, ClaudeSessionInfo> = new Map()

  constructor() {
    log.info('ClaudeService initialized')
    this.checkAuth()
  }

  private async checkAuth(): Promise<void> {
    // Log auth environment status
    const hasOAuthToken = !!process.env.CLAUDE_CODE_OAUTH_TOKEN
    const hasApiKey = !!process.env.ANTHROPIC_API_KEY

    log.info('Auth status check', {
      hasOAuthToken,
      hasApiKey,
      note: hasApiKey ? 'API key may override OAuth - consider unsetting ANTHROPIC_API_KEY' : 'OK'
    })
  }

  createSessionOptions(projectPath: string, existingSessionId?: string, permissionMode: PermissionMode = 'default'): SDKOptions {
    log.debug('Creating session options', { projectPath, existingSessionId, permissionMode })

    const options: SDKOptions = {
      cwd: projectPath,
      model: 'claude-sonnet-4-5-20250929',
      allowedTools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep', 'LS', 'WebFetch', 'WebSearch'],
      permissionMode,
      maxTurns: 100,
      ...(existingSessionId ? { resume: existingSessionId } : {})
    }

    log.debug('Session options created', {
      cwd: options.cwd,
      model: options.model,
      permissionMode: options.permissionMode,
      resuming: !!existingSessionId
    })

    return options
  }

  async sendPrompt(
    tabId: string,
    prompt: string,
    projectPath: string,
    existingSessionId: string | undefined,
    permissionMode: PermissionMode,
    callbacks: ClaudeQueryCallbacks
  ): Promise<void> {
    log.info('Sending prompt to Claude', {
      tabId,
      promptLength: prompt.length,
      projectPath,
      existingSessionId,
      permissionMode
    })

    try {
      // Get SDK via dynamic import
      const sdk = await getSDK()
      if (!sdk) {
        throw new Error('Failed to load Claude SDK')
      }

      const options = this.createSessionOptions(projectPath, existingSessionId, permissionMode)

      log.debug('Starting SDK query', { tabId, options: { ...options, cwd: options.cwd } })

      const q = sdk.query({ prompt, options })

      let sessionId = existingSessionId || ''
      let totalCost = 0
      let totalTurns = 0
      let messageCount = 0

      for await (const message of q) {
        messageCount++

        // Log message types (not content, too verbose)
        if (messageCount <= 5 || messageCount % 20 === 0) {
          log.debug('SDK message received', {
            tabId,
            messageCount,
            type: message.type,
            subtype: message.subtype
          })
        }

        // Capture session ID from init message
        if (message.type === 'system' && message.subtype === 'init') {
          if (message.session_id) {
            sessionId = message.session_id
            log.info('Session ID captured', { tabId, sessionId })
            callbacks.onSessionId(sessionId)

            // Store session info with mode (or get existing to preserve accumulated turns)
            const existing = this.activeSessions.get(tabId)
            this.activeSessions.set(tabId, {
              sessionId,
              projectPath,
              lastActive: new Date().toISOString(),
              permissionMode,
              contextUsage: existing?.contextUsage || null,
              totalTurns: existing?.totalTurns || 0
            })
          }
        }

        // Track result message for cost/turns and estimate context usage
        if (message.type === 'result') {
          totalCost = message.cost_usd || 0
          totalTurns = message.num_turns || 0
          if (message.session_id) {
            sessionId = message.session_id
          }

          // Get existing session to accumulate turns
          const sessionInfo = this.activeSessions.get(tabId)
          const previousTurns = sessionInfo?.totalTurns || 0
          const accumulatedTurns = previousTurns + totalTurns

          log.info('Result message received', {
            tabId,
            cost_usd: totalCost,
            query_turns: totalTurns,
            previous_turns: previousTurns,
            accumulated_turns: accumulatedTurns
          })

          // Estimate context usage based on accumulated turns
          // Each turn uses roughly 2-5% of context on average
          // This is a rough estimate - actual context tracking would need SDK support
          const maxTokens = 200000
          // Use turns as primary indicator - each turn ~3% average, accumulates
          const estimatedPercentage = Math.min(accumulatedTurns * 3, 100)
          const estimatedTokens = Math.round((estimatedPercentage / 100) * maxTokens)

          const contextUsage: ContextUsage = {
            usedTokens: estimatedTokens,
            maxTokens,
            percentage: estimatedPercentage,
            lastUpdated: new Date().toISOString()
          }

          log.info('Context usage calculated', {
            tabId,
            accumulated_turns: accumulatedTurns,
            percentage: estimatedPercentage,
            tokens: estimatedTokens
          })

          // Update session info with context usage and accumulated turns
          if (sessionInfo) {
            sessionInfo.contextUsage = contextUsage
            sessionInfo.totalTurns = accumulatedTurns
            sessionInfo.lastActive = new Date().toISOString()
          }

          // Notify about context update
          if (callbacks.onContextUpdate) {
            log.debug('Sending context update callback', { tabId, usage: contextUsage })
            callbacks.onContextUpdate(contextUsage)
          }
        }

        // Forward all messages to callback
        callbacks.onMessage(message)
      }

      log.info('SDK query completed', {
        tabId,
        sessionId,
        totalMessages: messageCount,
        cost: totalCost,
        turns: totalTurns
      })

      callbacks.onComplete({
        sessionId,
        cost: totalCost,
        turns: totalTurns
      })
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      log.error('SDK query failed', {
        tabId,
        error: err.message,
        stack: err.stack
      })
      callbacks.onError(err)
    }
  }

  getSessionInfo(tabId: string): ClaudeSessionInfo | undefined {
    return this.activeSessions.get(tabId)
  }

  clearSession(tabId: string): void {
    log.info('Clearing session', { tabId })
    this.activeSessions.delete(tabId)
  }

  getAllSessions(): Map<string, ClaudeSessionInfo> {
    return this.activeSessions
  }

  // Phase 4a: Mode and context methods
  setSessionMode(tabId: string, mode: PermissionMode): void {
    log.info('Setting session mode', { tabId, mode })
    const sessionInfo = this.activeSessions.get(tabId)
    if (sessionInfo) {
      sessionInfo.permissionMode = mode
    }
  }

  getSessionMode(tabId: string): PermissionMode {
    const sessionInfo = this.activeSessions.get(tabId)
    return sessionInfo?.permissionMode || 'default'
  }

  getContextUsage(tabId: string): ContextUsage | null {
    const sessionInfo = this.activeSessions.get(tabId)
    return sessionInfo?.contextUsage || null
  }
}

// Format SDK message for terminal display
export function formatMessageForTerminal(message: SDKMessage): string {
  const type = message.type
  const subtype = message.subtype

  switch (type) {
    case 'system':
      if (subtype === 'init') {
        return '\x1b[90m[Session initialized]\x1b[0m\r\n'
      }
      return ''

    case 'assistant': {
      if (!message.message?.content) return ''

      let output = ''
      for (const block of message.message.content) {
        if (block.type === 'text' && block.text) {
          // Convert newlines to terminal format
          output += block.text.replace(/\n/g, '\r\n')
        }
        if (block.type === 'tool_use' && block.name) {
          output += `\r\n\x1b[36m> Using tool: ${block.name}\x1b[0m\r\n`
        }
      }
      return output
    }

    case 'user': {
      // Usually tool results - we can show a brief indicator
      return '\x1b[90m[...]\x1b[0m'
    }

    case 'result': {
      const cost = message.cost_usd?.toFixed(4) || '0'
      const turns = message.num_turns || 0
      return `\r\n\x1b[32m[Done: ${turns} turns, $${cost}]\x1b[0m\r\n\r\n`
    }

    default:
      return ''
  }
}

// Singleton instance
let serviceInstance: ClaudeService | null = null

export function getClaudeService(): ClaudeService {
  if (!serviceInstance) {
    serviceInstance = new ClaudeService()
  }
  return serviceInstance
}
