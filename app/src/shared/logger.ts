// Simple logging utility for debugging
// Works in both main and renderer processes

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const COLORS = {
  debug: '\x1b[36m',  // cyan
  info: '\x1b[32m',   // green
  warn: '\x1b[33m',   // yellow
  error: '\x1b[31m',  // red
  reset: '\x1b[0m'
}

class Logger {
  private context: string
  private enabled: boolean = true

  constructor(context: string) {
    this.context = context
  }

  private format(level: LogLevel, message: string, data?: unknown): string {
    const timestamp = new Date().toISOString().split('T')[1].slice(0, -1) // HH:MM:SS.mmm
    const prefix = `[${timestamp}] [${level.toUpperCase()}] [${this.context}]`
    return data !== undefined
      ? `${prefix} ${message} ${JSON.stringify(data, null, 2)}`
      : `${prefix} ${message}`
  }

  debug(message: string, data?: unknown): void {
    if (!this.enabled) return
    console.log(COLORS.debug + this.format('debug', message, data) + COLORS.reset)
  }

  info(message: string, data?: unknown): void {
    if (!this.enabled) return
    console.log(COLORS.info + this.format('info', message, data) + COLORS.reset)
  }

  warn(message: string, data?: unknown): void {
    if (!this.enabled) return
    console.warn(COLORS.warn + this.format('warn', message, data) + COLORS.reset)
  }

  error(message: string, data?: unknown): void {
    // Errors always log regardless of enabled state
    console.error(COLORS.error + this.format('error', message, data) + COLORS.reset)
  }

  enable(): void {
    this.enabled = true
  }

  disable(): void {
    this.enabled = false
  }
}

// Factory function to create loggers with context
export function createLogger(context: string): Logger {
  return new Logger(context)
}

// Pre-built loggers for common contexts
export const mainLogger = createLogger('Main')
export const ptyLogger = createLogger('PTY')
export const ipcLogger = createLogger('IPC')
export const rendererLogger = createLogger('Renderer')
export const terminalLogger = createLogger('Terminal')
