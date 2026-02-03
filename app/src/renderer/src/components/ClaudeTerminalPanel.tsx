// ClaudeTerminalPanel - Terminal display for Claude Agent SDK
// Uses xterm.js for display but sends input to Claude SDK instead of PTY
// Phase 3c: Supports project switching - reinitializes session when active project changes

import { useEffect, useRef, useCallback, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'
import { CanvasAddon } from '@xterm/addon-canvas'
import type { TerminalTab } from '@shared/types'
import { useActiveProject, useProjectStore } from '../stores/project-store'
import '@xterm/xterm/css/xterm.css'
import './TerminalPanel.css'

interface ClaudeTerminalPanelProps {
  tab: TerminalTab
  isActive: boolean
}

function ClaudeTerminalPanel({ tab, isActive }: ClaudeTerminalPanelProps): JSX.Element {
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const resizeObserverRef = useRef<ResizeObserver | null>(null)
  const initializedRef = useRef(false)
  const currentProjectPathRef = useRef<string | null>(null)

  // Input buffer for collecting user input until Enter is pressed
  const inputBufferRef = useRef<string>('')
  const [isProcessing, setIsProcessing] = useState(false)

  // Get active project from store
  const activeProject = useActiveProject()
  const setSessionForProject = useProjectStore(state => state.setSessionForProject)
  const sessionRegistry = useProjectStore(state => state.sessionRegistry)

  // Debounced fit function
  const debouncedFit = useCallback(() => {
    let timeout: NodeJS.Timeout | null = null
    return () => {
      if (timeout) clearTimeout(timeout)
      timeout = setTimeout(() => {
        if (fitAddonRef.current && xtermRef.current) {
          try {
            fitAddonRef.current.fit()
          } catch (e) {
            console.warn('Fit failed:', e)
          }
        }
      }, 100)
    }
  }, [])

  // Initialize terminal once
  useEffect(() => {
    if (!terminalRef.current || initializedRef.current) return

    initializedRef.current = true
    console.log('[ClaudeTerminalPanel] Initializing terminal')

    // Create terminal instance with same theme as regular terminal
    const terminal = new Terminal({
      theme: {
        background: '#1e1e1e',
        foreground: '#cccccc',
        cursor: '#ffffff',
        cursorAccent: '#1e1e1e',
        selectionBackground: 'rgba(255, 255, 255, 0.3)',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#ffffff'
      },
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace",
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: 'block',
      allowTransparency: false,
      scrollback: 10000
    })

    xtermRef.current = terminal

    // Create fit addon
    const fitAddon = new FitAddon()
    fitAddonRef.current = fitAddon
    terminal.loadAddon(fitAddon)

    // Open terminal in container
    terminal.open(terminalRef.current)

    // Try WebGL, fall back to Canvas
    try {
      const webglAddon = new WebglAddon()
      webglAddon.onContextLoss(() => {
        webglAddon.dispose()
      })
      terminal.loadAddon(webglAddon)
    } catch (e) {
      console.warn('WebGL not available, using Canvas fallback')
      try {
        terminal.loadAddon(new CanvasAddon())
      } catch (canvasError) {
        console.warn('Canvas addon also failed:', canvasError)
      }
    }

    // Initial fit and welcome message
    setTimeout(() => {
      fitAddon.fit()
      terminal.writeln('\x1b[36m╔══════════════════════════════════════════╗\x1b[0m')
      terminal.writeln('\x1b[36m║     Project Command Center - Claude      ║\x1b[0m')
      terminal.writeln('\x1b[36m╚══════════════════════════════════════════╝\x1b[0m')
      terminal.writeln('')
      terminal.writeln('\x1b[90mDouble-click a project in the tree to activate it.\x1b[0m')
      terminal.writeln('')
    }, 100)

    // Handle user input - buffer until Enter
    terminal.onData(data => {
      // Don't accept input while processing
      if (isProcessing) return

      const code = data.charCodeAt(0)

      // Enter key - submit prompt
      if (data === '\r' || data === '\n') {
        const prompt = inputBufferRef.current.trim()
        if (prompt) {
          terminal.write('\r\n') // Move to new line
          inputBufferRef.current = ''
          setIsProcessing(true)

          window.api.claude.sendPrompt(tab.id, prompt).then(result => {
            if (!result.success) {
              terminal.writeln(`\x1b[31m[Error: ${result.error}]\x1b[0m`)
              setIsProcessing(false)
            }
            // Processing state will be cleared by the response completion
          }).catch(err => {
            terminal.writeln(`\x1b[31m[Error: ${err.message}]\x1b[0m`)
            setIsProcessing(false)
          })
        } else {
          terminal.write('\r\n> ')
        }
        return
      }

      // Backspace
      if (data === '\x7f' || code === 8) {
        if (inputBufferRef.current.length > 0) {
          inputBufferRef.current = inputBufferRef.current.slice(0, -1)
          // Move cursor back, write space, move cursor back again
          terminal.write('\b \b')
        }
        return
      }

      // Ctrl+C - cancel current input
      if (data === '\x03') {
        inputBufferRef.current = ''
        terminal.write('^C\r\n> ')
        return
      }

      // Ctrl+L - clear screen
      if (data === '\x0c') {
        terminal.clear()
        terminal.write('> ' + inputBufferRef.current)
        return
      }

      // Regular printable characters
      if (code >= 32) {
        inputBufferRef.current += data
        terminal.write(data)
      }
    })

    // Handle copy/paste keyboard shortcuts
    terminal.attachCustomKeyEventHandler((event) => {
      // Ctrl+Shift+C - Copy
      if (event.ctrlKey && event.shiftKey && event.key === 'C') {
        const selection = terminal.getSelection()
        if (selection) {
          navigator.clipboard.writeText(selection)
        }
        return false
      }
      // Ctrl+Shift+V - Paste
      if (event.ctrlKey && event.shiftKey && event.key === 'V') {
        navigator.clipboard.readText().then(text => {
          if (text && !isProcessing) {
            // Add pasted text to buffer and display
            inputBufferRef.current += text
            terminal.write(text)
          }
        })
        return false
      }
      return true
    })

    // Handle incoming data from Claude SDK
    window.api.claude.onData((tabId, data) => {
      if (tabId === tab.id && terminal) {
        terminal.write(data)
        // Check if this is the completion indicator (ends with prompt)
        if (data.includes('[Done:')) {
          setIsProcessing(false)
        }
      }
    })

    // Handle session info updates - save to store
    window.api.claude.onSessionInfo((tabId, info) => {
      if (tabId === tab.id && currentProjectPathRef.current) {
        console.log('[ClaudeTerminalPanel] Session ID received:', info.sessionId)
        setSessionForProject(currentProjectPathRef.current, info.sessionId)
      }
    })

    // Set up resize observer
    const fit = debouncedFit()
    resizeObserverRef.current = new ResizeObserver(() => {
      fit()
    })
    resizeObserverRef.current.observe(terminalRef.current)

    // Cleanup - same approach as TerminalPanel
    // For static tabs, we keep everything alive
    return () => {
      // Don't cleanup - React StrictMode workaround
    }
  }, [tab.id, debouncedFit, isProcessing, setSessionForProject])

  // Handle project activation - initialize or switch sessions
  useEffect(() => {
    const terminal = xtermRef.current
    if (!terminal || !initializedRef.current) return

    const newProjectPath = activeProject?.path || null

    // Skip if same project
    if (newProjectPath === currentProjectPathRef.current) return

    console.log('[ClaudeTerminalPanel] Project changed:', currentProjectPathRef.current, '→', newProjectPath)

    // Update current project ref
    currentProjectPathRef.current = newProjectPath

    // Clear terminal and reset state
    terminal.clear()
    inputBufferRef.current = ''
    setIsProcessing(false)

    if (!newProjectPath) {
      // No project active
      terminal.writeln('\x1b[90mNo project active.\x1b[0m')
      terminal.writeln('\x1b[90mDouble-click a project in the tree to activate it.\x1b[0m')
      return
    }

    // Show switching message
    terminal.writeln(`\x1b[36m━━━ Activating: ${activeProject?.name} ━━━\x1b[0m`)
    terminal.writeln(`\x1b[90m${newProjectPath}\x1b[0m`)
    terminal.writeln('')

    // Check if we have an existing session for this project
    const existingSessionId = sessionRegistry[newProjectPath]

    // Initialize Claude session for this project
    window.api.claude.init(tab.id, newProjectPath).then(result => {
      if (result.success) {
        if (existingSessionId) {
          terminal.writeln('\x1b[32m[Resuming previous session...]\x1b[0m')
        } else {
          terminal.writeln('\x1b[32m[Starting new session...]\x1b[0m')
        }
        terminal.writeln('')
        // Show mode-aware prompt
        const mode = result.mode || 'default'
        if (mode === 'plan') {
          terminal.write('\x1b[35m(Plan) >\x1b[0m ')
        } else if (mode === 'acceptEdits') {
          terminal.write('\x1b[33m(Bypass) >\x1b[0m ')
        } else {
          terminal.write('> ')
        }
      } else {
        terminal.writeln('\x1b[31m[Failed to initialize Claude session]\x1b[0m')
      }
    }).catch(err => {
      terminal.writeln(`\x1b[31m[Error: ${err.message}]\x1b[0m`)
    })
  }, [activeProject, tab.id, sessionRegistry])

  // Focus terminal when active
  useEffect(() => {
    if (isActive && xtermRef.current) {
      xtermRef.current.focus()
    }
  }, [isActive])

  const wrapperClass = `terminal-panel-wrapper${isActive ? '' : ' inactive'}`

  // Handle right-click for copy/paste
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    const terminal = xtermRef.current
    if (!terminal) return

    const selection = terminal.getSelection()
    if (selection) {
      navigator.clipboard.writeText(selection)
      terminal.clearSelection()
    } else {
      navigator.clipboard.readText().then(text => {
        if (text && !isProcessing) {
          inputBufferRef.current += text
          terminal.write(text)
        }
      })
    }
  }, [isProcessing])

  return (
    <div className={wrapperClass}>
      <div
        className="terminal-panel"
        ref={terminalRef}
        onContextMenu={handleContextMenu}
      />
    </div>
  )
}

export default ClaudeTerminalPanel
