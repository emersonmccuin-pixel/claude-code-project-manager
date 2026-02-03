/**
 * QuickTasks - Global todo list panel
 *
 * Features:
 * - Add new tasks
 * - Toggle task done state
 * - Delete tasks
 * - Tasks persist globally (not per-project)
 */

import { useState, useEffect, useCallback, useRef, type KeyboardEvent } from 'react'
import type { QuickTask } from '@shared/types'
import './QuickTasks.css'

function QuickTasks(): JSX.Element {
  const [tasks, setTasks] = useState<QuickTask[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [newTaskText, setNewTaskText] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Load tasks on mount
  useEffect(() => {
    console.log('[QuickTasks] Loading tasks...')
    window.api.tasks.getAll()
      .then((loadedTasks) => {
        console.log('[QuickTasks] Tasks loaded:', loadedTasks.length)
        setTasks(loadedTasks)
        setIsLoading(false)
      })
      .catch((err) => {
        console.error('[QuickTasks] Failed to load tasks:', err)
        setIsLoading(false)
      })
  }, [])

  // Focus input when adding starts
  useEffect(() => {
    if (isAdding && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isAdding])

  const handleAddClick = useCallback(() => {
    setIsAdding(true)
  }, [])

  const handleAddTask = useCallback(async () => {
    const text = newTaskText.trim()
    if (!text) {
      setIsAdding(false)
      setNewTaskText('')
      return
    }

    console.log('[QuickTasks] Adding task:', text)
    try {
      const newTask = await window.api.tasks.add(text)
      setTasks((prev) => [...prev, newTask])
      setNewTaskText('')
      setIsAdding(false)
      console.log('[QuickTasks] Task added:', newTask.id)
    } catch (err) {
      console.error('[QuickTasks] Failed to add task:', err)
    }
  }, [newTaskText])

  const handleInputKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleAddTask()
    } else if (e.key === 'Escape') {
      setIsAdding(false)
      setNewTaskText('')
    }
  }, [handleAddTask])

  const handleToggle = useCallback(async (id: string) => {
    console.log('[QuickTasks] Toggling task:', id)
    try {
      const updatedTask = await window.api.tasks.toggle(id)
      if (updatedTask) {
        setTasks((prev) =>
          prev.map((t) => (t.id === id ? updatedTask : t))
        )
        console.log('[QuickTasks] Task toggled:', id, 'done:', updatedTask.done)
      }
    } catch (err) {
      console.error('[QuickTasks] Failed to toggle task:', err)
    }
  }, [])

  const handleDelete = useCallback(async (id: string) => {
    console.log('[QuickTasks] Deleting task:', id)
    try {
      const success = await window.api.tasks.delete(id)
      if (success) {
        setTasks((prev) => prev.filter((t) => t.id !== id))
        console.log('[QuickTasks] Task deleted:', id)
      }
    } catch (err) {
      console.error('[QuickTasks] Failed to delete task:', err)
    }
  }, [])

  if (isLoading) {
    return (
      <div className="quick-tasks">
        <div className="quick-tasks-loading">Loading tasks...</div>
      </div>
    )
  }

  return (
    <div className="quick-tasks">
      {/* Task list */}
      <div className="task-list">
        {tasks.length === 0 && !isAdding && (
          <div className="task-empty">
            <p className="empty-text">No tasks yet</p>
            <p className="empty-hint">Click + to add your first task</p>
          </div>
        )}

        {tasks.map((task) => (
          <div
            key={task.id}
            className={`task-item ${task.done ? 'task-done' : ''}`}
          >
            <input
              type="checkbox"
              className="task-checkbox"
              checked={task.done}
              onChange={() => handleToggle(task.id)}
              title={task.done ? 'Mark as incomplete' : 'Mark as complete'}
            />
            <span className="task-text">{task.text}</span>
            <button
              className="task-delete"
              onClick={() => handleDelete(task.id)}
              title="Delete task"
            >
              ×
            </button>
          </div>
        ))}

        {/* Add task input */}
        {isAdding && (
          <div className="task-add-form">
            <input
              ref={inputRef}
              type="text"
              className="task-input"
              placeholder="Enter task..."
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              onKeyDown={handleInputKeyDown}
              onBlur={handleAddTask}
            />
          </div>
        )}
      </div>

      {/* Add button */}
      {!isAdding && (
        <button
          className="task-add-button"
          onClick={handleAddClick}
          title="Add new task"
        >
          <span className="add-icon">+</span>
          Add Task
        </button>
      )}
    </div>
  )
}

export default QuickTasks
