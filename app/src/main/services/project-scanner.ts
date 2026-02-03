/**
 * ProjectScanner - Discovers projects in the filesystem
 *
 * Scans a root directory recursively to find projects.
 * A folder is considered a project if it contains project markers:
 * - .git (Git repository)
 * - package.json (Node.js project)
 * - CLAUDE.md (Claude Code project)
 * - .claude (Claude Code config directory)
 */

import { readdirSync, statSync, existsSync } from 'fs'
import { join, basename, relative } from 'path'
import { createHash } from 'crypto'
import { createFileLogger } from '../file-logger'
import type {
  Project,
  ProjectMarker,
  FolderNode,
  ScanResult,
} from '@shared/types'
import { PROJECT_MARKERS } from '@shared/types'

const log = createFileLogger('ProjectScanner')

// Directories to skip during scanning
const SKIP_DIRS = new Set([
  // Build/dependency directories
  'node_modules',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  '.cache',
  '.temp',
  '.tmp',
  'target',  // Rust
  'vendor',  // Go/PHP

  // Windows system directories
  'AppData',
  'Application Data',
  'Local Settings',
  'Cookies',
  'NetHood',
  'PrintHood',
  'Recent',
  'SendTo',
  'Start Menu',
  'Templates',
  'My Documents',
  'Documents',
  'Downloads',
  'Desktop',
  'Pictures',
  'Music',
  'Videos',
  'Favorites',
  'Links',
  'Saved Games',
  'Searches',
  'Contacts',
  'OneDrive',
  'Dropbox',
  'Google Drive',

  // npm/cache directories
  'npm-cache',
  '.npm',
  '.nvm',
  '.pyenv',
  '.rbenv',

  // IDE directories
  '.idea',
  '.vscode',
  '.vs',
])

// Maximum depth to scan (prevent runaway recursion)
const MAX_DEPTH = 4

/**
 * Generate a unique ID for a project based on its path
 */
function generateProjectId(path: string): string {
  return createHash('md5').update(path).digest('hex').substring(0, 12)
}

/**
 * Check which project markers exist in a directory
 */
function findMarkers(dirPath: string): ProjectMarker[] {
  const found: ProjectMarker[] = []
  for (const marker of PROJECT_MARKERS) {
    const markerPath = join(dirPath, marker)
    if (existsSync(markerPath)) {
      found.push(marker)
    }
  }
  return found
}

/**
 * Check if a directory should be skipped
 */
function shouldSkip(name: string): boolean {
  return SKIP_DIRS.has(name) || name.startsWith('.')
}

/**
 * Scan a directory recursively for projects
 *
 * @param rootPath - Absolute path to scan
 * @param currentPath - Current directory being scanned
 * @param depth - Current recursion depth
 * @param projects - Array to accumulate found projects
 * @returns FolderNode representing the directory structure
 */
function scanDirectory(
  rootPath: string,
  currentPath: string,
  depth: number,
  projects: Project[]
): FolderNode {
  const name = basename(currentPath)

  const node: FolderNode = {
    id: generateProjectId(currentPath),
    name,
    path: currentPath,
    isProject: false,
    children: [],
  }

  // Check for project markers
  const markers = findMarkers(currentPath)
  if (markers.length > 0) {
    const project: Project = {
      id: generateProjectId(currentPath),
      name,
      path: currentPath,
      markers,
      parentPath: depth > 0 ? join(currentPath, '..') : undefined,
    }
    projects.push(project)
    node.isProject = true
    node.project = project
    // Only log found projects (not every directory scanned)
    log.info('Found project', { name, markers: markers.join(','), depth })
  }

  // Stop if max depth reached
  if (depth >= MAX_DEPTH) {
    return node
  }

  // Scan children
  try {
    const entries = readdirSync(currentPath, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (shouldSkip(entry.name)) continue

      const childPath = join(currentPath, entry.name)
      try {
        // Check if we can access the directory
        statSync(childPath)
        const childNode = scanDirectory(rootPath, childPath, depth + 1, projects)
        node.children.push(childNode)
      } catch {
        // Skip directories we can't access (don't log - too verbose)
      }
    }
  } catch (err) {
    log.warn('Failed to read directory', { path: currentPath, error: (err as Error).message })
  }

  // Sort children alphabetically
  node.children.sort((a, b) => a.name.localeCompare(b.name))

  return node
}

/**
 * Scan for projects starting from a root path
 *
 * @param rootPath - Absolute path to start scanning from
 * @returns ScanResult with projects and folder tree
 */
export function scanProjects(rootPath: string): ScanResult {
  log.info('Starting project scan', { rootPath })
  const startTime = Date.now()

  if (!existsSync(rootPath)) {
    log.error('Root path does not exist', { rootPath })
    return {
      projects: [],
      rootTree: {
        id: 'root',
        name: 'Root',
        path: rootPath,
        isProject: false,
        children: [],
      },
      scannedAt: new Date().toISOString(),
    }
  }

  const projects: Project[] = []
  const rootTree = scanDirectory(rootPath, rootPath, 0, projects)

  const elapsed = Date.now() - startTime
  log.info('Project scan complete', {
    rootPath,
    projectCount: projects.length,
    elapsed: `${elapsed}ms`,
  })

  return {
    projects,
    rootTree,
    scannedAt: new Date().toISOString(),
  }
}

/**
 * Check if a single path is a project
 *
 * @param dirPath - Path to check
 * @returns Project if markers found, null otherwise
 */
export function checkIfProject(dirPath: string): Project | null {
  if (!existsSync(dirPath)) return null

  const markers = findMarkers(dirPath)
  if (markers.length === 0) return null

  return {
    id: generateProjectId(dirPath),
    name: basename(dirPath),
    path: dirPath,
    markers,
  }
}
