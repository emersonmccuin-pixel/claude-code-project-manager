// Phase 3c: IPC handlers for project actions
// Handles opening projects in VS Code and File Explorer

import { ipcMain, shell } from 'electron'
import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from '../file-logger'

const log = createFileLogger('ProjectHandlers')

export function setupProjectHandlers(): void {
  log.info('Setting up project action handlers')

  // Handle opening project in VS Code
  ipcMain.handle(IPC_CHANNELS.PROJECT_OPEN_IN_VSCODE, async (_event, projectPath: string) => {
    log.info('IPC: PROJECT_OPEN_IN_VSCODE', { projectPath })

    if (!existsSync(projectPath)) {
      log.error('Project path does not exist', { projectPath })
      return { success: false, error: 'Project path does not exist' }
    }

    try {
      // Try 'code' command (VS Code CLI)
      const codeProcess = spawn('code', [projectPath], {
        shell: true,
        detached: true,
        stdio: 'ignore'
      })

      codeProcess.unref()

      log.info('VS Code opened successfully', { projectPath })
      return { success: true }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      log.error('Failed to open VS Code', { projectPath, error: err.message })
      return { success: false, error: err.message }
    }
  })

  // Handle opening project in File Explorer
  ipcMain.handle(IPC_CHANNELS.PROJECT_OPEN_IN_EXPLORER, async (_event, projectPath: string) => {
    log.info('IPC: PROJECT_OPEN_IN_EXPLORER', { projectPath })

    if (!existsSync(projectPath)) {
      log.error('Project path does not exist', { projectPath })
      return { success: false, error: 'Project path does not exist' }
    }

    try {
      // Use Electron's shell.openPath to open in native file manager
      const result = await shell.openPath(projectPath)

      if (result) {
        // Non-empty string indicates an error
        log.error('Failed to open explorer', { projectPath, error: result })
        return { success: false, error: result }
      }

      log.info('Explorer opened successfully', { projectPath })
      return { success: true }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      log.error('Failed to open explorer', { projectPath, error: err.message })
      return { success: false, error: err.message }
    }
  })

  log.info('Project action handlers setup complete')
}
