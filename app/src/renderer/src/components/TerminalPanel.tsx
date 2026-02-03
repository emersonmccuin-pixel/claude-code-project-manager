import { useEffect, useRef, useCallback } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'
import { CanvasAddon } from '@xterm/addon-canvas'
import type { TerminalTab } from '@shared/types'
import '@xterm/xterm/css/xterm.css'
import './TerminalPanel.css'

interface TerminalPanelProps {
  tab: TerminalTab
  isActive: boolean
}

function TerminalPanel({ tab, isActive }: TerminalPanelProps): JSX.Element {
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const resizeObserverRef = useRef<ResizeObserver | null>(null)
  const initializedRef = useRef(false)

  // Debounced fit function
  const debouncedFit = useCallback(() => {
    let timeout: NodeJS.Timeout | null = null
    return () => {
      if (timeout) clearTimeout(timeout)
      timeout = setTimeout(() => {
        if (fitAddonRef.current && xtermRef.current) {
          try {
            fitAddonRef.current.fit()
            const { cols, rows } = xtermRef.current
            window.api.terminal.resize(tab.id, cols, rows)
          } catch (e) {
            console.warn('Fit failed:', e)
          }
        }
      }, 100)
    }
  }, [tab.id])

  useEffect(() => {
    if (!terminalRef.current || initializedRef.current) return

    initializedRef.current = true

    // Create terminal instance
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

    // Initial fit
    setTimeout(() => {
      fitAddon.fit()
      const { cols, rows } = terminal

      // Spawn PTY process
      const shell = tab.shell || 'powershell.exe'
      const args = tab.args || []
      const cwd = tab.cwd || '.'
      window.api.terminal.spawn(tab.id, shell, args, cwd).then(success => {
        if (success) {
          window.api.terminal.resize(tab.id, cols, rows)
        } else {
          terminal.writeln('\x1b[31mFailed to spawn terminal process\x1b[0m')
        }
      })
    }, 100)

    // Handle user input
    terminal.onData(data => {
      window.api.terminal.write(tab.id, data)
    })

    // Handle copy/paste keyboard shortcuts
    terminal.attachCustomKeyEventHandler((event) => {
      // Ctrl+Shift+C - Copy
      if (event.ctrlKey && event.shiftKey && event.key === 'C') {
        const selection = terminal.getSelection()
        if (selection) {
          navigator.clipboard.writeText(selection)
        }
        return false // Prevent default
      }
      // Ctrl+Shift+V - Paste
      if (event.ctrlKey && event.shiftKey && event.key === 'V') {
        navigator.clipboard.readText().then(text => {
          if (text) {
            window.api.terminal.write(tab.id, text)
          }
        })
        return false // Prevent default
      }
      // Ctrl+C without selection - send interrupt signal (default behavior)
      // Ctrl+V without shift - let it pass through normally
      return true
    })

    // Handle incoming data from PTY
    const unsubscribeData = window.api.terminal.onData((tabId, data) => {
      if (tabId === tab.id && terminal) {
        terminal.write(data)
      }
    })

    // Handle PTY exit
    const unsubscribeExit = window.api.terminal.onExit((tabId, exitCode) => {
      if (tabId === tab.id && terminal) {
        terminal.writeln(`\r\n\x1b[33mProcess exited with code ${exitCode}\x1b[0m`)
      }
    })

    // Set up resize observer
    const fit = debouncedFit()
    resizeObserverRef.current = new ResizeObserver(() => {
      fit()
    })
    resizeObserverRef.current.observe(terminalRef.current)

    // Cleanup - Note: In Phase 1 with static tabs, we keep everything alive.
    // React StrictMode double-invokes effects. If we unsubscribe listeners here,
    // the second effect run skips (due to initializedRef) and we lose the listeners.
    // For static tabs that never close, skipping cleanup entirely is fine.
    return () => {
      // Don't unsubscribe, don't kill PTY, don't dispose terminal
      // This prevents StrictMode from breaking the terminal
      // When app closes, everything gets cleaned up automatically
    }
  }, [tab.id, tab.shell, tab.args, tab.cwd, debouncedFit])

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
      // Copy selection on right-click
      navigator.clipboard.writeText(selection)
      terminal.clearSelection()
    } else {
      // Paste on right-click if no selection
      navigator.clipboard.readText().then(text => {
        if (text) {
          window.api.terminal.write(tab.id, text)
        }
      })
    }
  }, [tab.id])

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

export default TerminalPanel
