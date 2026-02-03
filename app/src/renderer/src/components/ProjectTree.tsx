/**
 * ProjectTree - Main project tree component for left column
 *
 * Displays the hierarchical project tree from the root folder.
 * Handles loading, empty, and error states.
 */

import { useCallback } from 'react'
import { useProjectStore } from '../stores/project-store'
import TreeNode from './TreeNode'
import './ProjectTree.css'

function ProjectTree(): JSX.Element {
  const rootTree = useProjectStore(state => state.rootTree)
  const isScanning = useProjectStore(state => state.isScanning)
  const isLoading = useProjectStore(state => state.isLoading)
  const projects = useProjectStore(state => state.projects)
  const settings = useProjectStore(state => state.settings)
  const expandAll = useProjectStore(state => state.expandAll)
  const collapseAll = useProjectStore(state => state.collapseAll)
  const scanProjects = useProjectStore(state => state.scanProjects)

  const handleExpandAll = useCallback(() => {
    console.log('[ProjectTree] Expanding all nodes')
    expandAll()
  }, [expandAll])

  const handleCollapseAll = useCallback(() => {
    console.log('[ProjectTree] Collapsing all nodes')
    collapseAll()
  }, [collapseAll])

  const handleRescan = useCallback(() => {
    console.log('[ProjectTree] Triggering rescan')
    scanProjects()
  }, [scanProjects])

  // Loading state
  if (isLoading) {
    return (
      <div className="project-tree">
        <div className="project-tree-loading">
          Loading...
        </div>
      </div>
    )
  }

  // No root path configured
  if (!settings.projectRootPath) {
    return (
      <div className="project-tree">
        <div className="project-tree-empty">
          <p>No project folder configured</p>
          <p className="hint">
            Set a root path in DevTools console:
            <code>window.api.projects.setRootPath('C:\\path\\to\\projects')</code>
          </p>
        </div>
      </div>
    )
  }

  // Scanning state
  if (isScanning) {
    return (
      <div className="project-tree">
        <div className="project-tree-loading">
          Scanning for projects...
        </div>
      </div>
    )
  }

  // No projects found
  if (!rootTree || projects.length === 0) {
    return (
      <div className="project-tree">
        <div className="project-tree-empty">
          <p>No projects found</p>
          <p className="hint">
            Projects need .git, package.json, CLAUDE.md, or .claude folder
          </p>
          <button className="project-tree-button" onClick={handleRescan}>
            Rescan
          </button>
        </div>
      </div>
    )
  }

  // Normal tree view
  return (
    <div className="project-tree">
      {/* Toolbar */}
      <div className="project-tree-toolbar">
        <span className="project-tree-count">
          {projects.length} project{projects.length !== 1 ? 's' : ''}
        </span>
        <div className="project-tree-actions">
          <button
            className="project-tree-action"
            onClick={handleExpandAll}
            title="Expand all folders"
          >
            ⊞
          </button>
          <button
            className="project-tree-action"
            onClick={handleCollapseAll}
            title="Collapse all folders"
          >
            ⊟
          </button>
          <button
            className="project-tree-action"
            onClick={handleRescan}
            title="Rescan for projects"
          >
            ↻
          </button>
        </div>
      </div>

      {/* Tree */}
      <div className="project-tree-content" role="tree">
        <TreeNode node={rootTree} depth={0} />
      </div>
    </div>
  )
}

export default ProjectTree
