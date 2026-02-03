import { BrowserWindow, ipcMain } from 'electron'
import * as pty from 'node-pty'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from './file-logger'

const log = createFileLogger('PTY')

interface PTYInstance {
  pty: pty.IPty
  tabId: string
}

export class PTYManager {
  private terminals: Map<string, PTYInstance> = new Map()
  private mainWindow: BrowserWindow
  private dataBuffers: Map<string, string[]> = new Map()
  private flushTimers: Map<string, NodeJS.Timeout> = new Map()
  private readonly BATCH_INTERVAL = 16 // ~60fps batching for high throughput

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow
    this.setupIpcHandlers()
    log.info('PTYManager constructed')
  }

  private setupIpcHandlers(): void {
    log.debug('Setting up IPC handlers')

    // Handle spawn requests
    ipcMain.handle(IPC_CHANNELS.PTY_SPAWN, async (_event, tabId: string, shell: string, args: string[], cwd: string) => {
      log.info('IPC: PTY_SPAWN received', { tabId, shell, args, cwd })
      return this.spawn(tabId, shell, args, cwd)
    })

    // Handle write to terminal
    ipcMain.on(IPC_CHANNELS.PTY_WRITE, (_event, tabId: string, data: string) => {
      // Don't log every keystroke - too noisy
      this.write(tabId, data)
    })

    // Handle resize
    ipcMain.on(IPC_CHANNELS.PTY_RESIZE, (_event, tabId: string, cols: number, rows: number) => {
      log.debug('IPC: PTY_RESIZE', { tabId, cols, rows })
      this.resize(tabId, cols, rows)
    })

    // Handle kill
    ipcMain.on(IPC_CHANNELS.PTY_KILL, (_event, tabId: string) => {
      log.info('IPC: PTY_KILL received', { tabId })
      this.kill(tabId)
    })

    log.debug('IPC handlers setup complete')
  }

  spawn(tabId: string, shell: string, args: string[], cwd: string): boolean {
    log.info('Spawning PTY', { tabId, shell, args, cwd })

    try {
      // Kill existing terminal for this tab if any
      if (this.terminals.has(tabId)) {
        log.warn('Existing terminal found for tab, killing first', { tabId })
        this.kill(tabId)
      }

      log.debug('Calling node-pty spawn', {
        shell,
        args,
        options: {
          name: 'xterm-256color',
          cols: 80,
          rows: 24,
          cwd,
          useConpty: true
        }
      })

      const ptyProcess = pty.spawn(shell, args, {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: cwd,
        env: process.env as Record<string, string>,
        useConpty: true // Windows ConPTY - required for Windows 10 1809+
      })

      log.info('PTY spawned successfully', { tabId, pid: ptyProcess.pid })

      // Initialize buffer for this terminal
      this.dataBuffers.set(tabId, [])

      // Handle data output with batching
      let dataCount = 0
      ptyProcess.onData((data: string) => {
        dataCount++
        // Log first few data events and then periodically
        if (dataCount <= 3 || dataCount % 100 === 0) {
          log.debug('PTY data received', {
            tabId,
            dataCount,
            dataLength: data.length,
            preview: data.substring(0, 100).replace(/[\x00-\x1F]/g, '?')
          })
        }
        const buffer = this.dataBuffers.get(tabId)
        if (buffer) {
          buffer.push(data)
          this.scheduleFlush(tabId)
        }
      })

      // Handle exit
      ptyProcess.onExit(({ exitCode }) => {
        log.info('PTY exited', { tabId, exitCode, pid: ptyProcess.pid })
        this.sendToRenderer(IPC_CHANNELS.PTY_EXIT, tabId, exitCode)
        this.terminals.delete(tabId)
        this.dataBuffers.delete(tabId)
        const timer = this.flushTimers.get(tabId)
        if (timer) {
          clearTimeout(timer)
          this.flushTimers.delete(tabId)
        }
      })

      this.terminals.set(tabId, { pty: ptyProcess, tabId })
      log.info('PTY registered in manager', { tabId, totalTerminals: this.terminals.size })
      return true
    } catch (error) {
      log.error('Failed to spawn PTY', {
        tabId,
        shell,
        args,
        cwd,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      })
      return false
    }
  }

  private scheduleFlush(tabId: string): void {
    // If already scheduled, don't schedule again
    if (this.flushTimers.has(tabId)) {
      return
    }

    const timer = setTimeout(() => {
      this.flushBuffer(tabId)
      this.flushTimers.delete(tabId)
    }, this.BATCH_INTERVAL)

    this.flushTimers.set(tabId, timer)
  }

  private flushBuffer(tabId: string): void {
    const buffer = this.dataBuffers.get(tabId)
    if (buffer && buffer.length > 0) {
      const data = buffer.join('')
      buffer.length = 0 // Clear buffer
      this.sendToRenderer(IPC_CHANNELS.PTY_DATA, tabId, data)
    }
  }

  write(tabId: string, data: string): void {
    const instance = this.terminals.get(tabId)
    if (instance) {
      instance.pty.write(data)
    } else {
      log.warn('Write to non-existent terminal', { tabId })
    }
  }

  resize(tabId: string, cols: number, rows: number): void {
    const instance = this.terminals.get(tabId)
    if (instance) {
      log.debug('Resizing PTY', { tabId, cols, rows })
      instance.pty.resize(cols, rows)
    } else {
      log.warn('Resize non-existent terminal', { tabId })
    }
  }

  kill(tabId: string): void {
    log.info('Killing PTY', { tabId })
    const instance = this.terminals.get(tabId)
    if (instance) {
      try {
        instance.pty.kill()
        log.debug('PTY kill signal sent', { tabId })
      } catch (error) {
        log.warn('Error killing PTY (may already be terminated)', {
          tabId,
          error: error instanceof Error ? error.message : String(error)
        })
      }
      this.terminals.delete(tabId)
      this.dataBuffers.delete(tabId)
    } else {
      log.debug('Kill called on non-existent terminal', { tabId })
    }
  }

  killAll(): void {
    log.info('Killing all PTYs', { count: this.terminals.size })
    for (const [tabId] of this.terminals) {
      this.kill(tabId)
    }
  }

  private sendToRenderer(channel: string, ...args: unknown[]): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, ...args)
    } else {
      log.warn('Cannot send to renderer - window destroyed', { channel })
    }
  }
}
