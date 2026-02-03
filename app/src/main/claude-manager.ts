// Claude Manager - IPC handler for Claude Agent SDK
// Similar to PTYManager but for Claude sessions
// Phase 3c: Sessions are keyed by projectPath, not tabId

import { BrowserWindow, ipcMain, app } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { getClaudeService, formatMessageForTerminal } from './services/claude-service'
import { createFileLogger } from './file-logger'
import { join } from 'path'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import type { PermissionMode, ContextUsage } from '@shared/types'

const log = createFileLogger('ClaudeManager')

// Persistence file for session IDs (keyed by project path)
function getSessionsFilePath(): string {
  const userDataPath = app.getPath('userData')
  return join(userDataPath, 'claude-sessions.json')
}

interface ActiveQuery {
  tabId: string
  sessionId?: string
  sessionMode?: PermissionMode  // Mode when session was created - used to detect mode changes
  projectPath: string
  isProcessing: boolean
  permissionMode: PermissionMode
  contextUsage: ContextUsage | null
}

export class ClaudeManager {
  private mainWindow: BrowserWindow
  private activeQueries: Map<string, ActiveQuery> = new Map() // tabId -> query info
  private sessionRegistry: Map<string, string> = new Map() // projectPath -> sessionId
  private modeRegistry: Map<string, PermissionMode> = new Map() // projectPath -> mode

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow
    this.loadSessionsFromDisk()
    this.setupIpcHandlers()
    log.info('ClaudeManager constructed')
  }

  // Load session registry from disk (keyed by project path)
  private loadSessionsFromDisk(): void {
    try {
      const filePath = getSessionsFilePath()
      if (existsSync(filePath)) {
        const data = readFileSync(filePath, 'utf-8')
        const registry = JSON.parse(data) as Record<string, string>
        log.info('Loading sessions from disk', { filePath, count: Object.keys(registry).length })
        for (const [projectPath, sessionId] of Object.entries(registry)) {
          this.sessionRegistry.set(projectPath, sessionId)
        }
      } else {
        log.debug('No sessions file found, starting fresh')
      }
    } catch (error) {
      log.error('Failed to load sessions from disk', { error: String(error) })
    }
  }

  // Save session registry to disk
  private saveSessionsToDisk(): void {
    try {
      const filePath = getSessionsFilePath()
      const dir = join(filePath, '..')
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
      const registry: Record<string, string> = {}
      for (const [projectPath, sessionId] of this.sessionRegistry.entries()) {
        registry[projectPath] = sessionId
      }
      writeFileSync(filePath, JSON.stringify(registry, null, 2), 'utf-8')
      log.debug('Sessions saved to disk', { count: Object.keys(registry).length })
    } catch (error) {
      log.error('Failed to save sessions to disk', { error: String(error) })
    }
  }

  private setupIpcHandlers(): void {
    log.debug('Setting up Claude IPC handlers')

    // Handle starting a new session or resuming
    ipcMain.handle(IPC_CHANNELS.CLAUDE_INIT, async (_event, tabId: string, projectPath: string) => {
      log.info('IPC: CLAUDE_INIT received', { tabId, projectPath })
      return this.initSession(tabId, projectPath)
    })

    // Handle sending a prompt
    ipcMain.handle(IPC_CHANNELS.CLAUDE_SEND_PROMPT, async (_event, tabId: string, prompt: string) => {
      log.info('IPC: CLAUDE_SEND_PROMPT received', { tabId, promptLength: prompt.length })
      return this.sendPrompt(tabId, prompt)
    })

    // Handle getting session info
    ipcMain.handle(IPC_CHANNELS.CLAUDE_GET_SESSION, async (_event, tabId: string) => {
      log.debug('IPC: CLAUDE_GET_SESSION', { tabId })
      return this.getSessionInfo(tabId)
    })

    // Handle clearing session
    ipcMain.on(IPC_CHANNELS.CLAUDE_CLEAR_SESSION, (_event, tabId: string) => {
      log.info('IPC: CLAUDE_CLEAR_SESSION', { tabId })
      this.clearSession(tabId)
    })

    // Phase 4a: Mode and context handlers
    ipcMain.handle(IPC_CHANNELS.CLAUDE_SET_MODE, async (_event, tabId: string, mode: PermissionMode) => {
      log.info('IPC: CLAUDE_SET_MODE', { tabId, mode })
      return this.setMode(tabId, mode)
    })

    ipcMain.handle(IPC_CHANNELS.CLAUDE_GET_MODE, async (_event, tabId: string) => {
      log.debug('IPC: CLAUDE_GET_MODE', { tabId })
      return this.getMode(tabId)
    })

    ipcMain.handle(IPC_CHANNELS.CLAUDE_GET_CONTEXT, async (_event, tabId: string) => {
      log.debug('IPC: CLAUDE_GET_CONTEXT', { tabId })
      return this.getContextUsage(tabId)
    })

    log.debug('Claude IPC handlers setup complete')
  }

  private async initSession(tabId: string, projectPath: string): Promise<{ success: boolean; sessionId?: string; mode?: PermissionMode }> {
    log.info('Initializing Claude session', { tabId, projectPath })

    // Phase 3c: Look up existing session by PROJECT PATH, not tab ID
    const existingSessionId = this.sessionRegistry.get(projectPath)
    // Phase 4a: Look up existing mode for this project
    const existingMode = this.modeRegistry.get(projectPath) || 'default'

    log.debug('Session lookup', {
      projectPath,
      existingSessionId: existingSessionId ? existingSessionId.substring(0, 20) + '...' : 'none',
      mode: existingMode
    })

    const queryInfo: ActiveQuery = {
      tabId,
      sessionId: existingSessionId,
      sessionMode: existingSessionId ? existingMode : undefined,  // Track mode if resuming session
      projectPath,
      isProcessing: false,
      permissionMode: existingMode,
      contextUsage: null
    }

    this.activeQueries.set(tabId, queryInfo)

    // Don't send welcome message here - let the renderer handle it
    // This allows the renderer to show appropriate UI based on session state

    return {
      success: true,
      sessionId: existingSessionId,
      mode: existingMode
    }
  }

  private async sendPrompt(tabId: string, prompt: string): Promise<{ success: boolean; error?: string }> {
    const queryInfo = this.activeQueries.get(tabId)

    if (!queryInfo) {
      log.error('No active query info for tab', { tabId })
      return { success: false, error: 'Session not initialized' }
    }

    if (queryInfo.isProcessing) {
      log.warn('Already processing a query', { tabId })
      return { success: false, error: 'Already processing a query' }
    }

    queryInfo.isProcessing = true

    // Log the mode being used for this prompt
    // Mode can change mid-session - SDK should respect permissionMode on each query
    log.info('Sending prompt with mode', {
      tabId,
      mode: queryInfo.permissionMode,
      hasExistingSession: !!queryInfo.sessionId,
      sessionIdPrefix: queryInfo.sessionId?.substring(0, 20)
    })

    // Echo the prompt back to terminal as user input
    this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, `\x1b[33m> ${prompt}\x1b[0m\r\n\r\n`)

    // Show mode and processing indicator
    const modeLabel = queryInfo.permissionMode === 'plan' ? 'PLAN MODE' :
                      queryInfo.permissionMode === 'acceptEdits' ? 'BYPASS MODE' : 'NORMAL'
    this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, `\x1b[90m[${modeLabel}] Processing...\x1b[0m\r\n`)

    try {
      const service = getClaudeService()

      await service.sendPrompt(
        tabId,
        prompt,
        queryInfo.projectPath,
        queryInfo.sessionId,
        queryInfo.permissionMode,
        {
          onMessage: (msg) => {
            const formatted = formatMessageForTerminal(msg)
            if (formatted) {
              this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, formatted)
            }
          },
          onSessionId: (sessionId) => {
            // Phase 3c: Store session ID by PROJECT PATH, not tab ID
            log.info('Session ID received', { tabId, projectPath: queryInfo.projectPath, sessionId: sessionId.substring(0, 20) + '...', mode: queryInfo.permissionMode })
            queryInfo.sessionId = sessionId
            queryInfo.sessionMode = queryInfo.permissionMode  // Track mode when session was created
            this.sessionRegistry.set(queryInfo.projectPath, sessionId) // Key by project path
            this.saveSessionsToDisk()
            this.sendToRenderer(IPC_CHANNELS.CLAUDE_SESSION_INFO, tabId, { sessionId })
          },
          onError: (error) => {
            log.error('Query error', { tabId, error: error.message })
            this.sendToRenderer(
              IPC_CHANNELS.CLAUDE_DATA,
              tabId,
              `\r\n\x1b[31m[Error: ${error.message}]\x1b[0m\r\n\r\n`
            )
            queryInfo.isProcessing = false
          },
          onComplete: (result) => {
            log.info('Query complete', { tabId, ...result })
            queryInfo.isProcessing = false
            // Show prompt for next input with mode indicator
            this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, this.getModePrompt(queryInfo.permissionMode))
          },
          onContextUpdate: (usage) => {
            log.debug('Context update', { tabId, usage })
            queryInfo.contextUsage = usage
            this.sendToRenderer(IPC_CHANNELS.CLAUDE_CONTEXT_UPDATE, tabId, usage)
          }
        }
      )

      return { success: true }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      log.error('Failed to send prompt', { tabId, error: err.message })
      queryInfo.isProcessing = false
      this.sendToRenderer(
        IPC_CHANNELS.CLAUDE_DATA,
        tabId,
        `\r\n\x1b[31m[Failed: ${err.message}]\x1b[0m\r\n\r\n`
      )
      return { success: false, error: err.message }
    }
  }

  private getSessionInfo(tabId: string): { sessionId?: string; projectPath?: string; isProcessing: boolean } | null {
    const queryInfo = this.activeQueries.get(tabId)
    if (!queryInfo) return null

    return {
      sessionId: queryInfo.sessionId,
      projectPath: queryInfo.projectPath,
      isProcessing: queryInfo.isProcessing
    }
  }

  private clearSession(tabId: string): void {
    log.info('Clearing session', { tabId })
    const queryInfo = this.activeQueries.get(tabId)
    if (queryInfo) {
      // Phase 3c: Clear by project path
      this.sessionRegistry.delete(queryInfo.projectPath)
      queryInfo.sessionId = undefined
      queryInfo.sessionMode = undefined
      queryInfo.contextUsage = null

      // Reset mode to default
      queryInfo.permissionMode = 'default'
      this.modeRegistry.delete(queryInfo.projectPath)

      // Clear the terminal and show fresh start
      // \x1b[2J = clear screen, \x1b[H = cursor to home
      this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, '\x1b[2J\x1b[H')
      this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, '\x1b[36m━━━ Session Cleared ━━━\x1b[0m\r\n')
      this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, '\x1b[90mStarting fresh session...\x1b[0m\r\n\r\n')
      this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, this.getModePrompt('default'))

      // Notify about context reset
      this.sendToRenderer(IPC_CHANNELS.CLAUDE_CONTEXT_UPDATE, tabId, {
        usedTokens: 0,
        maxTokens: 200000,
        percentage: 0,
        lastUpdated: new Date().toISOString()
      })
    }
    this.saveSessionsToDisk()
    getClaudeService().clearSession(tabId)
  }

  // Store session ID for a project path
  setSessionIdForProject(projectPath: string, sessionId: string): void {
    this.sessionRegistry.set(projectPath, sessionId)
    this.saveSessionsToDisk()
  }

  // Get session ID for a project path
  getSessionIdForProject(projectPath: string): string | undefined {
    return this.sessionRegistry.get(projectPath)
  }

  // Get all session mappings (project path -> session ID)
  getSessionRegistry(): Map<string, string> {
    return this.sessionRegistry
  }

  // Load session registry from persistence
  loadSessionRegistry(registry: Record<string, string>): void {
    log.info('Loading session registry', { count: Object.keys(registry).length })
    for (const [projectPath, sessionId] of Object.entries(registry)) {
      this.sessionRegistry.set(projectPath, sessionId)
    }
  }

  private sendToRenderer(channel: string, ...args: unknown[]): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, ...args)
    } else {
      log.warn('Cannot send to renderer - window destroyed', { channel })
    }
  }

  // Phase 4a: Mode management
  private setMode(tabId: string, mode: PermissionMode): { success: boolean } {
    const queryInfo = this.activeQueries.get(tabId)
    if (!queryInfo) {
      log.warn('Cannot set mode - no active query', { tabId, availableQueries: Array.from(this.activeQueries.keys()) })
      return { success: false }
    }

    const previousMode = queryInfo.permissionMode
    log.info('Setting mode', {
      tabId,
      projectPath: queryInfo.projectPath,
      previousMode,
      newMode: mode,
      hasExistingSession: !!queryInfo.sessionId
    })

    queryInfo.permissionMode = mode
    this.modeRegistry.set(queryInfo.projectPath, mode)

    // Also update the service
    getClaudeService().setSessionMode(tabId, mode)

    // Update the terminal prompt to show new mode
    // Clear current line and show new prompt
    this.sendToRenderer(IPC_CHANNELS.CLAUDE_DATA, tabId, '\r\x1b[K' + this.getModePrompt(mode))

    return { success: true }
  }

  private getMode(tabId: string): PermissionMode {
    const queryInfo = this.activeQueries.get(tabId)
    return queryInfo?.permissionMode || 'default'
  }

  private getContextUsage(tabId: string): ContextUsage | null {
    const queryInfo = this.activeQueries.get(tabId)
    return queryInfo?.contextUsage || null
  }

  // Generate prompt string with mode indicator
  private getModePrompt(mode: PermissionMode): string {
    switch (mode) {
      case 'plan':
        return '\x1b[35m(Plan) >\x1b[0m '  // Magenta for plan mode
      case 'acceptEdits':
        return '\x1b[33m(Bypass) >\x1b[0m '  // Yellow for bypass mode
      default:
        return '\x1b[90m>\x1b[0m '  // Gray for normal mode
    }
  }
}
