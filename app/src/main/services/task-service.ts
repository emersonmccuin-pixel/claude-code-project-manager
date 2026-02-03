/**
 * TaskService - Quick Tasks storage using electron-store
 *
 * Stores global task list (not per-project) in:
 * %APPDATA%/project-command-center/tasks.json
 */

import Store from 'electron-store'
import { app } from 'electron'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { createFileLogger } from '../file-logger'
import type { QuickTask } from '@shared/types'

const log = createFileLogger('TaskService')

interface TaskStoreSchema {
  tasks: QuickTask[]
}

const storeSchema = {
  tasks: {
    type: 'array' as const,
    items: {
      type: 'object' as const,
      properties: {
        id: { type: 'string' as const },
        text: { type: 'string' as const },
        done: { type: 'boolean' as const },
        created: { type: 'string' as const },
      },
    },
    default: [],
  },
}

class TaskService {
  private store: Store<TaskStoreSchema>
  private initialized = false

  constructor() {
    this.store = new Store<TaskStoreSchema>({
      name: 'tasks',
      schema: storeSchema,
      cwd: join(app.getPath('userData')),
    })
  }

  init(): void {
    if (this.initialized) return

    log.info('Initializing TaskService', {
      storePath: this.store.path,
    })

    const tasks = this.getAll()
    this.initialized = true
    log.info('TaskService initialized', {
      taskCount: tasks.length,
      completedCount: tasks.filter(t => t.done).length,
    })
  }

  /**
   * Get all tasks
   */
  getAll(): QuickTask[] {
    const tasks = this.store.get('tasks', [])
    log.debug('Getting all tasks', { count: tasks.length })
    return tasks
  }

  /**
   * Add a new task
   */
  add(text: string): QuickTask {
    const task: QuickTask = {
      id: randomUUID(),
      text: text.trim(),
      done: false,
      created: new Date().toISOString(),
    }

    const tasks = this.getAll()
    tasks.push(task)
    this.store.set('tasks', tasks)

    log.info('Task added', { id: task.id, text: task.text })
    return task
  }

  /**
   * Toggle task done state
   */
  toggle(id: string): QuickTask | null {
    const tasks = this.getAll()
    const task = tasks.find(t => t.id === id)

    if (!task) {
      log.warn('Task not found for toggle', { id })
      return null
    }

    task.done = !task.done
    this.store.set('tasks', tasks)

    log.info('Task toggled', { id, done: task.done })
    return task
  }

  /**
   * Delete a task
   */
  delete(id: string): boolean {
    const tasks = this.getAll()
    const index = tasks.findIndex(t => t.id === id)

    if (index === -1) {
      log.warn('Task not found for delete', { id })
      return false
    }

    tasks.splice(index, 1)
    this.store.set('tasks', tasks)

    log.info('Task deleted', { id })
    return true
  }

  /**
   * Update task text
   */
  update(id: string, text: string): QuickTask | null {
    const tasks = this.getAll()
    const task = tasks.find(t => t.id === id)

    if (!task) {
      log.warn('Task not found for update', { id })
      return null
    }

    task.text = text.trim()
    this.store.set('tasks', tasks)

    log.info('Task updated', { id, text: task.text })
    return task
  }

  /**
   * Get store path (for debugging)
   */
  getStorePath(): string {
    return this.store.path
  }
}

// Export singleton instance
export const taskService = new TaskService()
