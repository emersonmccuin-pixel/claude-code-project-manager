// File-based logger for debugging
// Writes to app data directory so Claude can read and diagnose issues

import { app } from 'electron'
import { join } from 'path'
import { writeFileSync, appendFileSync, existsSync, mkdirSync } from 'fs'

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR'

class FileLogger {
  private logPath: string
  private initialized = false

  constructor() {
    // Will be set properly after app is ready
    this.logPath = ''
  }

  init(): void {
    if (this.initialized) return

    const userDataPath = app.getPath('userData')
    const logsDir = join(userDataPath, 'logs')

    // Ensure logs directory exists
    if (!existsSync(logsDir)) {
      mkdirSync(logsDir, { recursive: true })
    }

    // Create log file with timestamp
    const date = new Date().toISOString().split('T')[0]
    this.logPath = join(logsDir, `app-${date}.log`)

    // Write header
    const header = `\n${'='.repeat(80)}\nSession started: ${new Date().toISOString()}\nLog file: ${this.logPath}\n${'='.repeat(80)}\n`
    appendFileSync(this.logPath, header)

    this.initialized = true

    // Log the log file location to console so user knows where it is
    console.log(`[FileLogger] Logging to: ${this.logPath}`)
  }

  private write(level: LogLevel, context: string, message: string, data?: unknown): void {
    if (!this.initialized) {
      // Queue or just console log before init
      console.log(`[${level}] [${context}] ${message}`, data || '')
      return
    }

    const timestamp = new Date().toISOString()
    let line = `[${timestamp}] [${level}] [${context}] ${message}`

    if (data !== undefined) {
      try {
        line += '\n  Data: ' + JSON.stringify(data, null, 2).split('\n').join('\n  ')
      } catch {
        line += '\n  Data: [Circular or non-serializable]'
      }
    }

    line += '\n'

    // Write to file
    try {
      appendFileSync(this.logPath, line)
    } catch (err) {
      console.error('Failed to write to log file:', err)
    }

    // Also write to console with colors
    const colors: Record<LogLevel, string> = {
      DEBUG: '\x1b[36m',
      INFO: '\x1b[32m',
      WARN: '\x1b[33m',
      ERROR: '\x1b[31m'
    }
    console.log(`${colors[level]}[${timestamp.split('T')[1].slice(0, -1)}] [${level}] [${context}] ${message}\x1b[0m`, data !== undefined ? data : '')
  }

  debug(context: string, message: string, data?: unknown): void {
    this.write('DEBUG', context, message, data)
  }

  info(context: string, message: string, data?: unknown): void {
    this.write('INFO', context, message, data)
  }

  warn(context: string, message: string, data?: unknown): void {
    this.write('WARN', context, message, data)
  }

  error(context: string, message: string, data?: unknown): void {
    this.write('ERROR', context, message, data)
  }

  getLogPath(): string {
    return this.logPath
  }
}

// Singleton instance
export const fileLogger = new FileLogger()

// Helper to create context-specific loggers
export function createFileLogger(context: string) {
  return {
    debug: (message: string, data?: unknown) => fileLogger.debug(context, message, data),
    info: (message: string, data?: unknown) => fileLogger.info(context, message, data),
    warn: (message: string, data?: unknown) => fileLogger.warn(context, message, data),
    error: (message: string, data?: unknown) => fileLogger.error(context, message, data)
  }
}
