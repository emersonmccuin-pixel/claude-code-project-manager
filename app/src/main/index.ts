import { app, BrowserWindow } from 'electron'
import { join } from 'path'
import { PTYManager } from './pty-manager'
import { ClaudeManager } from './claude-manager'
import { fileLogger, createFileLogger } from './file-logger'
import { registerStorageHandlers, initStorageServices } from './ipc/storage-handlers'
import { setupProjectHandlers } from './ipc/project-handlers'
import { registerTaskHandlers, initTaskService } from './ipc/task-handlers'
import { registerGitHandlers, initGitService } from './ipc/git-handlers'
import { registerGitHubHandlers, initGitHubService } from './ipc/github-handlers'
import { registerBitbucketHandlers, initBitbucketService } from './ipc/bitbucket-handlers'

const log = createFileLogger('Main')

let mainWindow: BrowserWindow | null = null
let ptyManager: PTYManager | null = null
let claudeManager: ClaudeManager | null = null

// Check if running in development mode
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

function createWindow(): void {
  log.info('Creating main window')

  const preloadPath = join(__dirname, '../preload/index.js')
  log.debug('Preload path', { preloadPath })

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    show: false,
    backgroundColor: '#1e1e1e',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // Required for node-pty access via preload
      preload: preloadPath
    }
  })

  // Log renderer events
  mainWindow.webContents.on('did-start-loading', () => {
    log.debug('Renderer: did-start-loading')
  })

  mainWindow.webContents.on('did-finish-load', () => {
    log.info('Renderer: did-finish-load')
  })

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    log.error('Renderer: did-fail-load', { errorCode, errorDescription })
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log.error('Renderer: render-process-gone', details)
  })

  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    const levelNames = ['DEBUG', 'INFO', 'WARN', 'ERROR']
    log.debug(`Renderer Console [${levelNames[level] || level}]`, { message, line, sourceId })
  })

  mainWindow.on('ready-to-show', () => {
    log.info('Window ready to show')
    mainWindow?.show()
  })

  // Initialize PTY manager with window reference for IPC
  log.info('Initializing PTY manager')
  ptyManager = new PTYManager(mainWindow)
  log.info('PTY manager initialized')

  // Initialize Claude manager for SDK integration
  log.info('Initializing Claude manager')
  claudeManager = new ClaudeManager(mainWindow)
  log.info('Claude manager initialized')

  // Phase 3a: Initialize storage services and register handlers
  log.info('Initializing storage services')
  initStorageServices()
  registerStorageHandlers(mainWindow)
  log.info('Storage services initialized')

  // Phase 3c: Setup project action handlers
  log.info('Setting up project action handlers')
  setupProjectHandlers()
  log.info('Project action handlers setup complete')

  // Phase 4b: Initialize task service and handlers
  log.info('Initializing task service')
  initTaskService()
  registerTaskHandlers()
  log.info('Task service initialized')

  // Phase 5a: Initialize git service and handlers
  log.info('Initializing git service')
  initGitService()
  registerGitHandlers()
  log.info('Git service initialized')

  // Phase 5b: Initialize GitHub service and handlers
  log.info('Initializing GitHub service')
  initGitHubService()
  registerGitHubHandlers()
  log.info('GitHub service initialized')

  // Phase 5c: Initialize Bitbucket service and handlers
  log.info('Initializing Bitbucket service')
  initBitbucketService()
  registerBitbucketHandlers()
  log.info('Bitbucket service initialized')

  // Load the app - HMR for renderer in development
  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    const url = process.env['ELECTRON_RENDERER_URL']
    log.info('Loading renderer from dev server', { url })
    mainWindow.loadURL(url)
  } else {
    const rendererPath = join(__dirname, '../renderer/index.html')
    log.info('Loading renderer from file', { rendererPath })
    mainWindow.loadFile(rendererPath)
  }

  // Open DevTools in development
  if (isDev) {
    log.debug('Opening DevTools')
    mainWindow.webContents.openDevTools()
  }
}

// This method will be called when Electron has finished initialization
app.whenReady().then(() => {
  // Initialize file logger first
  fileLogger.init()

  log.info('=== APPLICATION STARTING ===')
  log.info('Environment', {
    isDev,
    nodeEnv: process.env.NODE_ENV,
    isPackaged: app.isPackaged,
    platform: process.platform,
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    cwd: process.cwd()
  })

  log.info('Electron app ready')

  // Set app user model id for Windows
  app.setAppUserModelId('com.project-command-center')

  createWindow()
  log.info('Window created successfully')

  app.on('activate', function () {
    log.debug('App activate event')
    // On macOS re-create window when dock icon is clicked
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  log.info('All windows closed')
  // Clean up all PTY processes
  ptyManager?.killAll()

  if (process.platform !== 'darwin') {
    log.info('Quitting app')
    app.quit()
  }
})

// Cleanup on app quit
app.on('before-quit', () => {
  log.info('Before quit - cleaning up')
  ptyManager?.killAll()
})

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  log.error('Uncaught exception', {
    message: error.message,
    stack: error.stack
  })
})

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled rejection', { reason })
})
