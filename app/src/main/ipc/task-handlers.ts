/**
 * IPC Handlers for Quick Tasks
 *
 * Registers handlers for:
 * - Get all tasks
 * - Add task
 * - Toggle task done state
 * - Delete task
 * - Update task text
 */

import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import { createFileLogger } from '../file-logger'
import { taskService } from '../services/task-service'
import type { QuickTask } from '@shared/types'

const log = createFileLogger('TaskHandlers')

/**
 * Register all task IPC handlers
 */
export function registerTaskHandlers(): void {
  log.info('Registering task IPC handlers')

  // Get all tasks
  ipcMain.handle(IPC_CHANNELS.TASKS_GET_ALL, async (): Promise<QuickTask[]> => {
    log.debug('IPC: TASKS_GET_ALL')
    return taskService.getAll()
  })

  // Add a new task
  ipcMain.handle(
    IPC_CHANNELS.TASKS_ADD,
    async (_event, text: string): Promise<QuickTask> => {
      log.debug('IPC: TASKS_ADD', { text })
      return taskService.add(text)
    }
  )

  // Toggle task done state
  ipcMain.handle(
    IPC_CHANNELS.TASKS_TOGGLE,
    async (_event, id: string): Promise<QuickTask | null> => {
      log.debug('IPC: TASKS_TOGGLE', { id })
      return taskService.toggle(id)
    }
  )

  // Delete a task
  ipcMain.handle(
    IPC_CHANNELS.TASKS_DELETE,
    async (_event, id: string): Promise<boolean> => {
      log.debug('IPC: TASKS_DELETE', { id })
      return taskService.delete(id)
    }
  )

  // Update task text
  ipcMain.handle(
    IPC_CHANNELS.TASKS_UPDATE,
    async (_event, id: string, text: string): Promise<QuickTask | null> => {
      log.debug('IPC: TASKS_UPDATE', { id, text })
      return taskService.update(id, text)
    }
  )

  log.info('Task IPC handlers registered')
}

/**
 * Initialize task service
 * Call this during app startup
 */
export function initTaskService(): void {
  log.info('Initializing task service')
  taskService.init()
  log.info('Task service initialized', {
    storePath: taskService.getStorePath(),
  })
}
