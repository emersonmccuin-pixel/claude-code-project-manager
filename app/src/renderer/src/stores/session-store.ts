/**
 * Zustand store for Claude session controls state
 * Phase 4a: Mode toggle and context gauge
 *
 * Manages:
 * - Permission mode per project
 * - Context usage tracking
 * - Integration with Claude API
 */

import { create } from 'zustand'
import type { PermissionMode, ContextUsage } from '@shared/types'

interface SessionState {
  // Current mode for the active Claude tab
  mode: PermissionMode
  contextUsage: ContextUsage | null
  isProcessing: boolean

  // Actions
  setMode: (mode: PermissionMode) => void
  setContextUsage: (usage: ContextUsage | null) => void
  setIsProcessing: (processing: boolean) => void

  // API integration
  updateModeFromApi: (tabId: string, mode: PermissionMode) => Promise<void>
  clearContext: (tabId: string) => void

  // Reset state when switching projects
  reset: () => void
}

export const useSessionStore = create<SessionState>((set) => ({
  // Initial state
  mode: 'default',
  contextUsage: null,
  isProcessing: false,

  // Actions
  setMode: (mode) => {
    console.log('[SessionStore] Setting mode:', mode)
    set({ mode })
  },

  setContextUsage: (usage) => {
    console.log('[SessionStore] Setting context usage:', usage?.percentage, '%')
    set({ contextUsage: usage })
  },

  setIsProcessing: (processing) => {
    set({ isProcessing: processing })
  },

  // API integration - update mode via IPC
  updateModeFromApi: async (tabId, mode) => {
    console.log('[SessionStore] Updating mode via API:', { tabId, mode })
    try {
      const result = await window.api.claude.setMode(tabId, mode)
      if (result.success) {
        set({ mode })
      } else {
        console.error('[SessionStore] Failed to set mode')
      }
    } catch (error) {
      console.error('[SessionStore] Error setting mode:', error)
    }
  },

  clearContext: (tabId) => {
    console.log('[SessionStore] Clearing context for tab:', tabId)
    window.api.claude.clearSession(tabId)
    set({ contextUsage: null, mode: 'default' })
  },

  // Reset when switching projects
  reset: () => {
    console.log('[SessionStore] Resetting session state')
    set({
      mode: 'default',
      contextUsage: null,
      isProcessing: false
    })
  }
}))

// Selector helpers
export const useMode = () => useSessionStore(state => state.mode)
export const useContextUsage = () => useSessionStore(state => state.contextUsage)
export const useIsProcessing = () => useSessionStore(state => state.isProcessing)
