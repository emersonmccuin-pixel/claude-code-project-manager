/**
 * LeftColumn - Left sidebar containing the project tree
 *
 * Phase 3b: Now shows actual project tree instead of placeholder
 */

import ProjectTree from './ProjectTree'
import './LeftColumn.css'

interface LeftColumnProps {
  collapsed: boolean
}

function LeftColumn({ collapsed }: LeftColumnProps): JSX.Element {
  return (
    <div className={`left-column ${collapsed ? 'collapsed' : ''}`}>
      <div className="column-header">
        Projects
      </div>
      <div className="column-content">
        <ProjectTree />
      </div>
    </div>
  )
}

export default LeftColumn
