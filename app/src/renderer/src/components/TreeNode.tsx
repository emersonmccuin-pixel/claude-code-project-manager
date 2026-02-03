/**
 * TreeNode - Recursive tree node component for project tree
 *
 * Renders a single node in the project tree that can be:
 * - A project (leaf node with markers)
 * - A folder containing other nodes
 *
 * Visual indicators:
 * - ● = active project (currently selected and running)
 * - ○ = has saved session (but not active)
 * - No indicator = never used
 */

import { useCallback, useMemo } from 'react'
import type { FolderNode } from '@shared/types'
import { useProjectStore } from '../stores/project-store'
import './TreeNode.css'

interface TreeNodeProps {
  node: FolderNode
  depth: number
}

function TreeNode({ node, depth }: TreeNodeProps): JSX.Element {
  const selectedProjectId = useProjectStore(state => state.selectedProjectId)
  const activeProjectId = useProjectStore(state => state.activeProjectId)
  const expandedNodes = useProjectStore(state => state.expandedNodes)
  const sessionRegistry = useProjectStore(state => state.sessionRegistry)
  const selectProject = useProjectStore(state => state.selectProject)
  const activateProject = useProjectStore(state => state.activateProject)
  const toggleNode = useProjectStore(state => state.toggleNode)

  const isExpanded = expandedNodes[node.id] ?? (depth === 0) // Root expanded by default
  const hasChildren = node.children.length > 0
  const isSelected = node.isProject && node.project?.id === selectedProjectId
  const isActive = node.isProject && node.project?.id === activeProjectId
  const hasSession = node.isProject && node.project?.path
    ? sessionRegistry[node.project.path] !== undefined
    : false

  // Determine the session indicator
  const sessionIndicator = useMemo(() => {
    if (!node.isProject) return null
    if (isActive) return '●' // Active session
    if (hasSession) return '○' // Has saved session
    return null // Never used
  }, [node.isProject, isActive, hasSession])

  // Handle click on the node row
  const handleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()

    if (node.isProject && node.project) {
      // For projects, select them
      console.log('[TreeNode] Selecting project:', node.project.name)
      selectProject(node.project.id)
    } else if (hasChildren) {
      // For folders with children, toggle expand
      console.log('[TreeNode] Toggling folder:', node.name, '→', !isExpanded)
      toggleNode(node.id)
    }
  }, [node, hasChildren, isExpanded, selectProject, toggleNode])

  // Handle double-click to activate project
  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()

    if (node.isProject && node.project) {
      console.log('[TreeNode] Activating project:', node.project.name)
      activateProject(node.project.id)
    }
  }, [node, activateProject])

  // Handle click on the expand chevron
  const handleChevronClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    if (hasChildren) {
      console.log('[TreeNode] Chevron toggle:', node.name, '→', !isExpanded)
      toggleNode(node.id)
    }
  }, [hasChildren, isExpanded, node, toggleNode])

  return (
    <div className="tree-node">
      <div
        className={`tree-node-row ${isSelected ? 'selected' : ''} ${isActive ? 'active' : ''}`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        role="treeitem"
        aria-expanded={hasChildren ? isExpanded : undefined}
        aria-selected={isSelected}
      >
        {/* Expand/collapse chevron */}
        <span
          className={`tree-node-chevron ${hasChildren ? '' : 'hidden'} ${isExpanded ? 'expanded' : ''}`}
          onClick={handleChevronClick}
        >
          ▶
        </span>

        {/* Folder/project icon */}
        <span className="tree-node-icon">
          {node.isProject ? '📁' : '📂'}
        </span>

        {/* Node name */}
        <span className="tree-node-name" title={node.path}>
          {node.name}
        </span>

        {/* Session indicator */}
        {sessionIndicator && (
          <span
            className={`tree-node-indicator ${isActive ? 'active' : 'session'}`}
            title={isActive ? 'Active session' : 'Has saved session'}
          >
            {sessionIndicator}
          </span>
        )}
      </div>

      {/* Render children if expanded */}
      {hasChildren && isExpanded && (
        <div className="tree-node-children" role="group">
          {node.children.map(child => (
            <TreeNode key={child.id} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

export default TreeNode
