# Data & State Management Research Findings

*Research conducted: 2026-02-02*
*Stream: 4 - Data & State*
*Covers: Phases 4, 7, 10*

---

## Executive Summary

For the Project Command Center, the recommended architecture is:
- **Storage**: `electron-store` (JSON with atomic writes) for app data; SQLite only if data complexity grows
- **State Management**: Zustand with persist middleware (small footprint, hooks-based, excellent for Electron)
- **IPC Pattern**: Main process owns data storage; renderer subscribes via IPC channels
- **Kanban DnD**: @dnd-kit (actively maintained, flexible, React 19 compatible)

---

## Recommendations

### Storage Strategy: electron-store (JSON)

**Recommendation**: Use `electron-store` for all persistent data (registry, settings, tasks, Kanban boards).

**Rationale**:
1. **Atomic writes out of the box** - Changes are written atomically; crashes won't corrupt data
2. **No native module headaches** - Unlike SQLite, no C++ compilation or `electron-rebuild` required
3. **272K weekly downloads, 4.8K stars** - Well-maintained, stable
4. **Built-in migrations** - Version-keyed migration handlers
5. **Schema validation** - JSON Schema support for data validation
6. **Simple IPC setup** - Access from main process, query from renderer via IPC

**When to consider SQLite instead**:
- Complex relational queries needed (joins across entities)
- Dataset grows beyond thousands of records
- Need full-text search across many fields
- Concurrent write volume becomes a problem

For this app's use cases (project registry ~50-200 projects, quick tasks ~100, Kanban ~500 tasks per project), JSON files are the right choice.

### State Management: Zustand

**Recommendation**: Use Zustand with the `persist` middleware for all React state.

**Rationale**:
1. **Tiny bundle size (~3KB)** - Smaller than Redux Toolkit or Jotai
2. **Zero boilerplate** - No actions, reducers, providers wrapping the app
3. **Hooks-based API** - Natural fit for React 19
4. **Built-in persist middleware** - Sync state to storage automatically
5. **Electron integration libraries exist** - `zutron`, `@zubridge/electron`
6. **Selective subscriptions** - Components re-render only when their slice changes

**Comparison with alternatives**:

| Library | Bundle Size | Boilerplate | Learning Curve | Best For |
|---------|-------------|-------------|----------------|----------|
| **Zustand** | ~3KB | Minimal | Low | This project |
| Redux Toolkit | ~40KB | Moderate | Medium | Large teams, complex business logic |
| Jotai | <1KB | Minimal | Low | Fine-grained atomic state |
| React Context | 0 | High | Low | Simple prop drilling replacement |

### Drag-and-Drop: @dnd-kit

**Recommendation**: Use @dnd-kit for Kanban board drag-and-drop.

**Rationale**:
1. **Actively maintained** - Unlike react-beautiful-dnd (deprecated by Atlassian)
2. **5.3M weekly downloads** - Growing adoption
3. **Modular architecture** - Import only what you need
4. **Hooks-based API** - Better TypeScript support
5. **Customizable** - Collision detection algorithms, drag handles, sensors
6. **Accessibility** - Keyboard and screen reader support

**Alternative considered**: `@hello-pangea/dnd` (fork of react-beautiful-dnd) - Simpler API but less flexible. Use if you need quick implementation and don't need customization.

### IPC Data Pattern: Main Owns Data

**Recommendation**: Main process handles all file I/O; renderer reads/writes via IPC.

**Rationale**:
1. **Security** - Renderer doesn't need `nodeIntegration: true`
2. **Consistency** - Single source of truth in main process
3. **Atomic operations** - Main process can queue writes
4. **File watchers** - Main process runs chokidar, pushes changes to renderer

---

## Gotchas / Warnings

### Storage Gotchas

1. **electron-store is synchronous** - Use for small data; for large datasets, consider async alternatives or batching
2. **No concurrent write handling** - If multiple windows write simultaneously, use a write queue in main process
3. **JSON parsing on every read** - For frequently accessed data, keep in-memory cache synced
4. **Schema migration order matters** - Test migrations thoroughly; no automatic rollback

### State Management Gotchas

1. **Zustand persist hydration is async** - Component may render before state hydrates; use `onRehydrateStorage` callback
2. **Persist middleware localStorage limit** - Default 5MB in web; not an issue in Electron main process storage
3. **Selector performance** - Use selectors to avoid unnecessary re-renders: `const name = useStore(state => state.name)`
4. **DevTools in production** - Disable Zustand devtools in production builds

### Kanban/DnD Gotchas

1. **@dnd-kit requires SortableContext** - Must wrap sortable items in `<SortableContext items={ids}>`
2. **DragOverlay for smooth dragging** - Use `<DragOverlay>` to render the dragged item; prevents visual glitches
3. **Collision detection** - Default `rectIntersection` may not work for columns; try `closestCenter` or `closestCorners`
4. **Position persistence** - Store task order as array of IDs, not as `position` integers (avoids reindexing entire list)

### IPC Gotchas

1. **Never use `sendSync`** - Blocks renderer; always use `ipcRenderer.invoke` (async)
2. **Don't pass functions over IPC** - Only serializable data crosses process boundary
3. **Validate IPC data** - Sanitize inputs; IPC is a security boundary
4. **Memory leaks** - Remove listeners on window close; use `ipcRenderer.removeListener`

---

## Dependencies on Other Streams

### From Electron Foundation (Stream 1)
- Window management for multi-window state sync
- App data path resolution (`app.getPath('userData')`)
- Preload script patterns for secure IPC exposure

### From Claude SDK (Stream 3)
- Session metadata format for storage
- Session ID management
- Context usage metrics to display in UI

### From External APIs (Stream 5)
- Git status data model
- PR metadata structure
- Credentials storage patterns

---

## Provides to Other Streams

### To All Streams
- Standardized storage service API
- React state management patterns
- IPC channel naming conventions

### To Terminal Layer (Stream 2)
- Session history persistence patterns
- Terminal settings storage

### To Claude SDK (Stream 3)
- Session registry data model
- Project-to-session mappings

### To External APIs (Stream 5)
- Cached API response storage
- Credential storage patterns

---

## Code Patterns / Examples

### 1. Data Storage Service (Main Process)

```typescript
// src/main/services/storage.ts
import Store from 'electron-store';
import { ipcMain } from 'electron';
import {
  ProjectRegistry,
  AppSettings,
  QuickTask,
  KanbanBoard
} from '../../shared/types';

// Schema definition with migrations
const schema = {
  version: { type: 'number', default: 1 },
  settings: {
    type: 'object',
    properties: {
      rootPath: { type: 'string' },
      defaultMode: { type: 'string', enum: ['normal', 'plan', 'dangerous'] },
      theme: { type: 'string', enum: ['light', 'dark'] },
      contextWarningThreshold: { type: 'number', minimum: 0, maximum: 100 }
    },
    default: {
      rootPath: 'E:\\Claude Code Projects',
      defaultMode: 'normal',
      theme: 'dark',
      contextWarningThreshold: 90
    }
  },
  registry: {
    type: 'object',
    default: { projects: {} }
  },
  tasks: {
    type: 'array',
    default: []
  }
} as const;

// Migrations for schema evolution
const migrations = {
  '2': (store: Store) => {
    // Example: Add new field with default
    const settings = store.get('settings') as AppSettings;
    if (!settings.contextWarningThreshold) {
      store.set('settings.contextWarningThreshold', 90);
    }
  },
  '3': (store: Store) => {
    // Example: Rename field
    const registry = store.get('registry') as ProjectRegistry;
    for (const [id, project] of Object.entries(registry.projects)) {
      if ((project as any).repo_type) {
        registry.projects[id].repoType = (project as any).repo_type;
        delete (registry.projects[id] as any).repo_type;
      }
    }
    store.set('registry', registry);
  }
};

// Initialize store
const store = new Store({
  name: 'project-command-center',
  schema,
  migrations,
  beforeEachMigration: (store, context) => {
    console.log(`Migrating from ${context.fromVersion} to ${context.toVersion}`);
  }
});

// IPC Handlers
export function setupStorageIPC() {
  // Settings
  ipcMain.handle('storage:getSettings', () => store.get('settings'));
  ipcMain.handle('storage:setSettings', (_, settings: Partial<AppSettings>) => {
    const current = store.get('settings') as AppSettings;
    store.set('settings', { ...current, ...settings });
    return store.get('settings');
  });

  // Project Registry
  ipcMain.handle('storage:getRegistry', () => store.get('registry'));
  ipcMain.handle('storage:updateProject', (_, projectId: string, data: Partial<Project>) => {
    const registry = store.get('registry') as ProjectRegistry;
    registry.projects[projectId] = { ...registry.projects[projectId], ...data };
    store.set('registry', registry);
    return registry.projects[projectId];
  });

  // Quick Tasks
  ipcMain.handle('storage:getTasks', () => store.get('tasks'));
  ipcMain.handle('storage:setTasks', (_, tasks: QuickTask[]) => {
    store.set('tasks', tasks);
    return tasks;
  });
}

// Notify renderer of changes (for external file changes)
export function notifyChange(channel: string, data: any, window: BrowserWindow) {
  window.webContents.send(`storage:changed:${channel}`, data);
}
```

### 2. Kanban Board Storage (Separate Files per Project)

```typescript
// src/main/services/kanban-storage.ts
import Store from 'electron-store';
import path from 'path';
import { app, ipcMain } from 'electron';
import { KanbanBoard, KanbanTask, KanbanColumn } from '../../shared/types';

const boardsDir = path.join(app.getPath('userData'), 'boards');

function getBoardStore(projectId: string): Store<KanbanBoard> {
  return new Store<KanbanBoard>({
    name: projectId,
    cwd: boardsDir,
    defaults: {
      projectId,
      columns: [
        { id: 'todo', title: 'To Do', taskIds: [] },
        { id: 'in_progress', title: 'In Progress', taskIds: [] },
        { id: 'review', title: 'Review', taskIds: [] },
        { id: 'done', title: 'Done', taskIds: [] }
      ],
      tasks: {}
    }
  });
}

export function setupKanbanIPC() {
  ipcMain.handle('kanban:getBoard', (_, projectId: string) => {
    const store = getBoardStore(projectId);
    return store.store; // Returns entire store contents
  });

  ipcMain.handle('kanban:addTask', (_, projectId: string, columnId: string, task: Omit<KanbanTask, 'id'>) => {
    const store = getBoardStore(projectId);
    const taskId = `task_${Date.now()}`;
    const newTask: KanbanTask = { ...task, id: taskId };

    // Add task to tasks map
    store.set(`tasks.${taskId}`, newTask);

    // Add task ID to column
    const columns = store.get('columns') as KanbanColumn[];
    const columnIndex = columns.findIndex(c => c.id === columnId);
    columns[columnIndex].taskIds.push(taskId);
    store.set('columns', columns);

    return { task: newTask, columns };
  });

  ipcMain.handle('kanban:moveTask', (_, projectId: string, taskId: string, sourceColumnId: string, destColumnId: string, destIndex: number) => {
    const store = getBoardStore(projectId);
    const columns = store.get('columns') as KanbanColumn[];

    // Remove from source
    const sourceColumn = columns.find(c => c.id === sourceColumnId);
    sourceColumn!.taskIds = sourceColumn!.taskIds.filter(id => id !== taskId);

    // Add to destination at index
    const destColumn = columns.find(c => c.id === destColumnId);
    destColumn!.taskIds.splice(destIndex, 0, taskId);

    store.set('columns', columns);
    return columns;
  });

  ipcMain.handle('kanban:reorderColumn', (_, projectId: string, columnId: string, taskIds: string[]) => {
    const store = getBoardStore(projectId);
    const columns = store.get('columns') as KanbanColumn[];
    const column = columns.find(c => c.id === columnId);
    column!.taskIds = taskIds;
    store.set('columns', columns);
    return columns;
  });
}
```

### 3. Zustand Store with Electron Persistence

```typescript
// src/renderer/stores/appStore.ts
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { AppSettings, Project, QuickTask } from '../../shared/types';

// Custom storage adapter that uses IPC
const electronStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const data = await window.electronAPI.storage.get(name);
    return data ? JSON.stringify(data) : null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    const data = JSON.parse(value);
    await window.electronAPI.storage.set(name, data);
  },
  removeItem: async (name: string): Promise<void> => {
    await window.electronAPI.storage.remove(name);
  }
};

interface AppState {
  // Settings
  settings: AppSettings;
  setSettings: (settings: Partial<AppSettings>) => void;

  // Active project
  activeProjectId: string | null;
  setActiveProject: (projectId: string | null) => void;

  // Quick tasks
  tasks: QuickTask[];
  addTask: (text: string) => void;
  toggleTask: (id: string) => void;
  removeTask: (id: string) => void;
  reorderTasks: (taskIds: string[]) => void;

  // UI state (not persisted)
  sidebarWidth: number;
  setSidebarWidth: (width: number) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Settings
      settings: {
        rootPath: 'E:\\Claude Code Projects',
        defaultMode: 'normal',
        theme: 'dark',
        contextWarningThreshold: 90
      },
      setSettings: (newSettings) => set((state) => ({
        settings: { ...state.settings, ...newSettings }
      })),

      // Active project
      activeProjectId: null,
      setActiveProject: (projectId) => set({ activeProjectId: projectId }),

      // Quick tasks
      tasks: [],
      addTask: (text) => set((state) => ({
        tasks: [...state.tasks, {
          id: `task_${Date.now()}`,
          text,
          done: false,
          created: new Date().toISOString()
        }]
      })),
      toggleTask: (id) => set((state) => ({
        tasks: state.tasks.map(t =>
          t.id === id ? { ...t, done: !t.done } : t
        )
      })),
      removeTask: (id) => set((state) => ({
        tasks: state.tasks.filter(t => t.id !== id)
      })),
      reorderTasks: (taskIds) => set((state) => {
        const taskMap = new Map(state.tasks.map(t => [t.id, t]));
        return { tasks: taskIds.map(id => taskMap.get(id)!).filter(Boolean) };
      }),

      // UI state
      sidebarWidth: 250,
      setSidebarWidth: (width) => set({ sidebarWidth: width })
    }),
    {
      name: 'app-state',
      storage: createJSONStorage(() => electronStorage),
      partialize: (state) => ({
        // Only persist these fields
        settings: state.settings,
        tasks: state.tasks,
        activeProjectId: state.activeProjectId
        // sidebarWidth intentionally not persisted
      }),
      onRehydrateStorage: () => (state) => {
        console.log('App state hydrated:', state);
      }
    }
  )
);
```

### 4. Project Registry Store

```typescript
// src/renderer/stores/registryStore.ts
import { create } from 'zustand';
import { Project, ProjectRegistry } from '../../shared/types';

interface RegistryState {
  registry: ProjectRegistry;
  isLoading: boolean;
  error: string | null;

  // Actions
  loadRegistry: () => Promise<void>;
  updateProject: (projectId: string, data: Partial<Project>) => Promise<void>;
  addProject: (project: Project) => Promise<void>;
  removeProject: (projectId: string) => Promise<void>;
  scanForProjects: () => Promise<void>;
}

export const useRegistryStore = create<RegistryState>((set, get) => ({
  registry: { rootPath: '', projects: {} },
  isLoading: false,
  error: null,

  loadRegistry: async () => {
    set({ isLoading: true, error: null });
    try {
      const registry = await window.electronAPI.storage.getRegistry();
      set({ registry, isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  },

  updateProject: async (projectId, data) => {
    // Optimistic update
    const prevRegistry = get().registry;
    set((state) => ({
      registry: {
        ...state.registry,
        projects: {
          ...state.registry.projects,
          [projectId]: { ...state.registry.projects[projectId], ...data }
        }
      }
    }));

    try {
      await window.electronAPI.storage.updateProject(projectId, data);
    } catch (err) {
      // Rollback on error
      set({ registry: prevRegistry, error: (err as Error).message });
    }
  },

  addProject: async (project) => {
    const prevRegistry = get().registry;
    set((state) => ({
      registry: {
        ...state.registry,
        projects: { ...state.registry.projects, [project.id]: project }
      }
    }));

    try {
      await window.electronAPI.storage.updateProject(project.id, project);
    } catch (err) {
      set({ registry: prevRegistry, error: (err as Error).message });
    }
  },

  removeProject: async (projectId) => {
    const prevRegistry = get().registry;
    const { [projectId]: _, ...remaining } = get().registry.projects;
    set((state) => ({
      registry: { ...state.registry, projects: remaining }
    }));

    try {
      await window.electronAPI.storage.removeProject(projectId);
    } catch (err) {
      set({ registry: prevRegistry, error: (err as Error).message });
    }
  },

  scanForProjects: async () => {
    set({ isLoading: true });
    try {
      const discovered = await window.electronAPI.projects.scan();
      const registry = get().registry;
      const merged = { ...registry.projects };

      for (const project of discovered) {
        if (!merged[project.id]) {
          merged[project.id] = project;
        }
      }

      set({ registry: { ...registry, projects: merged }, isLoading: false });
      await window.electronAPI.storage.setRegistry({ ...registry, projects: merged });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  }
}));
```

### 5. Kanban Board Component with @dnd-kit

```typescript
// src/renderer/components/KanbanBoard.tsx
import React, { useState, useMemo } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { KanbanColumn } from './KanbanColumn';
import { KanbanCard } from './KanbanCard';
import { useKanbanStore } from '../stores/kanbanStore';

interface KanbanBoardProps {
  projectId: string;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ projectId }) => {
  const { columns, tasks, moveTask, reorderColumn, loadBoard } = useKanbanStore();
  const [activeId, setActiveId] = useState<string | null>(null);

  // Load board data on mount
  React.useEffect(() => {
    loadBoard(projectId);
  }, [projectId, loadBoard]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  );

  const activeTask = activeId ? tasks[activeId] : null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeColumn = findColumnByTaskId(active.id as string);
    const overColumn = findColumnByTaskId(over.id as string) ||
                       columns.find(c => c.id === over.id);

    if (activeColumn && overColumn && activeColumn.id !== overColumn.id) {
      // Moving between columns - handled in onDragEnd
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) return;

    const activeTaskId = active.id as string;
    const overTaskId = over.id as string;

    const sourceColumn = findColumnByTaskId(activeTaskId);
    const destColumn = findColumnByTaskId(overTaskId) ||
                       columns.find(c => c.id === overTaskId);

    if (!sourceColumn || !destColumn) return;

    if (sourceColumn.id === destColumn.id) {
      // Reorder within same column
      const oldIndex = sourceColumn.taskIds.indexOf(activeTaskId);
      const newIndex = sourceColumn.taskIds.indexOf(overTaskId);

      if (oldIndex !== newIndex) {
        const newTaskIds = [...sourceColumn.taskIds];
        newTaskIds.splice(oldIndex, 1);
        newTaskIds.splice(newIndex, 0, activeTaskId);
        reorderColumn(projectId, sourceColumn.id, newTaskIds);
      }
    } else {
      // Move to different column
      const destIndex = destColumn.taskIds.indexOf(overTaskId);
      moveTask(projectId, activeTaskId, sourceColumn.id, destColumn.id, destIndex >= 0 ? destIndex : destColumn.taskIds.length);
    }
  };

  const findColumnByTaskId = (taskId: string) => {
    return columns.find(col => col.taskIds.includes(taskId));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="kanban-board">
        {columns.map((column) => (
          <KanbanColumn
            key={column.id}
            column={column}
            tasks={column.taskIds.map(id => tasks[id]).filter(Boolean)}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? <KanbanCard task={activeTask} isDragging /> : null}
      </DragOverlay>
    </DndContext>
  );
};

// src/renderer/components/KanbanColumn.tsx
import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { KanbanCard } from './KanbanCard';
import { KanbanColumn as ColumnType, KanbanTask } from '../../shared/types';

interface KanbanColumnProps {
  column: ColumnType;
  tasks: KanbanTask[];
}

export const KanbanColumn: React.FC<KanbanColumnProps> = ({ column, tasks }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id
  });

  return (
    <div
      ref={setNodeRef}
      className={`kanban-column ${isOver ? 'column-hover' : ''}`}
    >
      <h3 className="column-title">{column.title}</h3>
      <SortableContext
        items={column.taskIds}
        strategy={verticalListSortingStrategy}
      >
        <div className="column-content">
          {tasks.map((task) => (
            <KanbanCard key={task.id} task={task} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
};

// src/renderer/components/KanbanCard.tsx
import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { KanbanTask } from '../../shared/types';

interface KanbanCardProps {
  task: KanbanTask;
  isDragging?: boolean;
}

export const KanbanCard: React.FC<KanbanCardProps> = ({ task, isDragging }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isSortableDragging ? 0.5 : 1
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`kanban-card ${isDragging ? 'card-dragging' : ''}`}
      {...attributes}
      {...listeners}
    >
      <h4>{task.title}</h4>
      {task.description && <p>{task.description}</p>}
      {task.jiraKey && (
        <span className="jira-badge">{task.jiraKey}</span>
      )}
    </div>
  );
};
```

### 6. Preload Script for Secure IPC

```typescript
// src/main/preload.ts
import { contextBridge, ipcRenderer } from 'electron';

// Expose safe API to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  storage: {
    // Settings
    getSettings: () => ipcRenderer.invoke('storage:getSettings'),
    setSettings: (settings: any) => ipcRenderer.invoke('storage:setSettings', settings),

    // Registry
    getRegistry: () => ipcRenderer.invoke('storage:getRegistry'),
    updateProject: (id: string, data: any) => ipcRenderer.invoke('storage:updateProject', id, data),
    removeProject: (id: string) => ipcRenderer.invoke('storage:removeProject', id),
    setRegistry: (registry: any) => ipcRenderer.invoke('storage:setRegistry', registry),

    // Tasks
    getTasks: () => ipcRenderer.invoke('storage:getTasks'),
    setTasks: (tasks: any) => ipcRenderer.invoke('storage:setTasks', tasks),

    // Generic get/set for Zustand persist
    get: (key: string) => ipcRenderer.invoke('storage:get', key),
    set: (key: string, value: any) => ipcRenderer.invoke('storage:set', key, value),
    remove: (key: string) => ipcRenderer.invoke('storage:remove', key)
  },

  kanban: {
    getBoard: (projectId: string) => ipcRenderer.invoke('kanban:getBoard', projectId),
    addTask: (projectId: string, columnId: string, task: any) =>
      ipcRenderer.invoke('kanban:addTask', projectId, columnId, task),
    moveTask: (projectId: string, taskId: string, from: string, to: string, index: number) =>
      ipcRenderer.invoke('kanban:moveTask', projectId, taskId, from, to, index),
    reorderColumn: (projectId: string, columnId: string, taskIds: string[]) =>
      ipcRenderer.invoke('kanban:reorderColumn', projectId, columnId, taskIds)
  },

  projects: {
    scan: () => ipcRenderer.invoke('projects:scan')
  },

  // Subscribe to main process events
  onStorageChange: (channel: string, callback: (data: any) => void) => {
    const handler = (_: any, data: any) => callback(data);
    ipcRenderer.on(`storage:changed:${channel}`, handler);
    return () => ipcRenderer.removeListener(`storage:changed:${channel}`, handler);
  }
});

// Type definitions for renderer
declare global {
  interface Window {
    electronAPI: {
      storage: {
        getSettings: () => Promise<any>;
        setSettings: (settings: any) => Promise<any>;
        getRegistry: () => Promise<any>;
        updateProject: (id: string, data: any) => Promise<any>;
        removeProject: (id: string) => Promise<void>;
        setRegistry: (registry: any) => Promise<void>;
        getTasks: () => Promise<any[]>;
        setTasks: (tasks: any[]) => Promise<any[]>;
        get: (key: string) => Promise<any>;
        set: (key: string, value: any) => Promise<void>;
        remove: (key: string) => Promise<void>;
      };
      kanban: {
        getBoard: (projectId: string) => Promise<any>;
        addTask: (projectId: string, columnId: string, task: any) => Promise<any>;
        moveTask: (projectId: string, taskId: string, from: string, to: string, index: number) => Promise<any>;
        reorderColumn: (projectId: string, columnId: string, taskIds: string[]) => Promise<any>;
      };
      projects: {
        scan: () => Promise<any[]>;
      };
      onStorageChange: (channel: string, callback: (data: any) => void) => () => void;
    };
  }
}
```

### 7. Project Discovery with chokidar

```typescript
// src/main/services/project-scanner.ts
import * as fs from 'fs';
import * as path from 'path';
import chokidar from 'chokidar';
import { ipcMain, BrowserWindow } from 'electron';
import { Project } from '../../shared/types';

const SKIP_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', '__pycache__', 'venv'];
const PROJECT_MARKERS = ['.git', 'CLAUDE.md', 'package.json', 'pyproject.toml'];

export async function scanDirectory(rootPath: string): Promise<Project[]> {
  const projects: Project[] = [];

  async function scan(dir: string, depth: number = 0) {
    if (depth > 5) return; // Limit depth

    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      const dirName = path.basename(dir);

      // Skip known non-project directories
      if (SKIP_DIRS.includes(dirName)) return;

      // Check if this is a project
      const isProject = PROJECT_MARKERS.some(marker =>
        entries.some(e => e.name === marker)
      );

      if (isProject) {
        const hasGit = entries.some(e => e.name === '.git');
        const stat = await fs.promises.stat(dir);

        projects.push({
          id: Buffer.from(dir).toString('base64url'),
          name: path.basename(dir),
          path: dir,
          lastActive: stat.mtime,
          repoType: hasGit ? 'local' : undefined
        });

        // Don't scan subdirectories of a project
        return;
      }

      // Recurse into subdirectories
      for (const entry of entries) {
        if (entry.isDirectory() && !SKIP_DIRS.includes(entry.name)) {
          await scan(path.join(dir, entry.name), depth + 1);
        }
      }
    } catch (err) {
      // Permission denied or other error - skip
      console.warn(`Cannot scan ${dir}:`, err);
    }
  }

  await scan(rootPath);
  return projects;
}

// Watch for new projects
let watcher: chokidar.FSWatcher | null = null;

export function startProjectWatcher(rootPath: string, mainWindow: BrowserWindow) {
  if (watcher) {
    watcher.close();
  }

  watcher = chokidar.watch(rootPath, {
    ignored: /(node_modules|\.git|dist|build)/,
    persistent: true,
    depth: 5,
    ignoreInitial: true
  });

  watcher.on('addDir', async (dirPath) => {
    // Check if new directory is a project
    try {
      const entries = await fs.promises.readdir(dirPath);
      const isProject = PROJECT_MARKERS.some(marker => entries.includes(marker));

      if (isProject) {
        const stat = await fs.promises.stat(dirPath);
        const project: Project = {
          id: Buffer.from(dirPath).toString('base64url'),
          name: path.basename(dirPath),
          path: dirPath,
          lastActive: stat.mtime
        };

        mainWindow.webContents.send('storage:changed:newProject', project);
      }
    } catch (err) {
      // Ignore errors
    }
  });
}

export function stopProjectWatcher() {
  if (watcher) {
    watcher.close();
    watcher = null;
  }
}

export function setupScannerIPC() {
  ipcMain.handle('projects:scan', async () => {
    const settings = await ipcMain.handle('storage:getSettings');
    return scanDirectory(settings.rootPath);
  });
}
```

---

## Data Models / Type Definitions

```typescript
// src/shared/types.ts

// App Settings
export interface AppSettings {
  rootPath: string;
  defaultMode: 'normal' | 'plan' | 'dangerous';
  theme: 'light' | 'dark';
  contextWarningThreshold: number;
  autoRefreshInterval?: number; // ms
}

// Project
export interface Project {
  id: string;
  name: string;
  path: string;
  sessionId?: string;
  lastActive?: Date | string;
  repoType?: 'github' | 'bitbucket' | 'local';
  repoUrl?: string;
}

export interface ProjectRegistry {
  rootPath: string;
  projects: Record<string, Project>;
}

// Quick Tasks
export interface QuickTask {
  id: string;
  text: string;
  done: boolean;
  created: string; // ISO date
}

// Kanban
export interface KanbanTask {
  id: string;
  title: string;
  description?: string;
  projectId: string;
  jiraKey?: string;
  created: string;
  updated: string;
}

export interface KanbanColumn {
  id: string;
  title: string;
  taskIds: string[]; // Order matters - array position = visual position
}

export interface KanbanBoard {
  projectId: string;
  columns: KanbanColumn[];
  tasks: Record<string, KanbanTask>; // taskId -> task
}

// Session
export interface Session {
  id: string;
  projectId: string;
  projectPath: string;
  lastActive: string;
  lastContext?: string; // Summary of what was being worked on
}

export interface SessionRegistry {
  sessions: Record<string, Session>; // sessionId -> session
  projectSessions: Record<string, string>; // projectId -> sessionId
}
```

---

## Updates to Implementation Guide

### Phase 4: Project Tree & Registry

**Add to Tasks:**
1. Install `electron-store`: `npm install electron-store`
2. Install `chokidar` for file watching: `npm install chokidar`
3. Create storage service in main process (`src/main/services/storage.ts`)
4. Create preload script with secure IPC exposure
5. Create Zustand registry store in renderer
6. Implement project scanner with depth limiting
7. Add file watcher for new project detection

**Update registry storage location:**
```
%APPDATA%\project-command-center\config.json  # Main config (electron-store)
%APPDATA%\project-command-center\boards\       # Per-project Kanban boards
```

**Schema migration strategy:**
- Use electron-store's built-in migrations
- Test migrations before releases
- Keep migration functions idempotent

### Phase 6: Status Bar & Controls (Settings)

**Add to Tasks:**
1. Settings stored in electron-store under `settings` key
2. Use Zustand for settings state in renderer
3. Settings changes immediately persisted via IPC
4. Add settings version for future migrations

### Phase 7: Quick Tasks Panel

**Add to Tasks:**
1. Use Zustand store with persist middleware for tasks
2. Task reordering: store as ordered array of IDs
3. Optimistic updates with rollback on IPC failure
4. Consider adding drag-to-reorder with @dnd-kit (same library as Kanban)

**Data model update:**
```typescript
// Tasks stored as array (order preserved)
// NOT as Record<id, task> - that loses order
tasks: QuickTask[]
```

### Phase 10: Kanban Board

**Add to Tasks:**
1. Install @dnd-kit: `npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`
2. Separate storage file per project board
3. Task order stored as `taskIds: string[]` in each column
4. Use `closestCorners` collision detection for columns
5. Implement `DragOverlay` for smooth drag experience

**Key architectural decisions:**
- Tasks stored in flat map: `tasks: Record<string, KanbanTask>`
- Columns store only task IDs, not full task objects
- Moving task = remove ID from source column array, add to dest column array
- No position integers - array order IS the position

**Performance considerations:**
- For large boards (500+ tasks), consider virtualized list rendering
- Batch IPC calls when moving multiple tasks
- Debounce persistence during rapid drag operations

---

## Dependencies to Install

```bash
# Storage
npm install electron-store

# State management
npm install zustand

# File watching
npm install chokidar

# Drag and drop
npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
```

---

## References

### Storage
- [electron-store GitHub](https://github.com/sindresorhus/electron-store)
- [electron-store alternatives comparison](https://www.astrolytics.io/blog/electron-store-alternatives)
- [Electron Data Persistence Tutorial](https://10xdev.blog/electron-data-persistence/)
- [Station's data persistence lessons](https://medium.com/getstation/what-we-learned-from-data-persistence-in-our-growing-electron-app-72c9ad19fce)

### State Management
- [Zustand Official Docs](https://zustand.docs.pmnd.rs/)
- [State Management in 2025 Comparison](https://dev.to/hijazi313/state-management-in-2025-when-to-use-context-redux-zustand-or-jotai-2d2k)
- [Zustand vs Redux vs Jotai](https://betterstack.com/community/guides/scaling-nodejs/zustand-vs-redux-toolkit-vs-jotai/)
- [Zustand Persist Middleware](https://zustand.docs.pmnd.rs/integrations/persisting-store-data)

### Drag and Drop
- [@dnd-kit Official Site](https://dndkit.com/)
- [Build Kanban with dnd-kit - LogRocket](https://blog.logrocket.com/build-kanban-board-dnd-kit-react/)
- [react-dnd-kit-tailwind-shadcn-ui Example](https://github.com/Georgegriff/react-dnd-kit-tailwind-shadcn-ui)
- [Top 5 DnD Libraries 2026](https://puckeditor.com/blog/top-5-drag-and-drop-libraries-for-react)

### IPC Patterns
- [Electron IPC Official Docs](https://www.electronjs.org/docs/latest/tutorial/ipc)
- [electron-better-ipc](https://github.com/sindresorhus/electron-better-ipc)
- [IPC Best Practices Guide](https://blog.logrocket.com/handling-interprocess-communications-in-electron-applications-like-a-pro/)

### React Patterns
- [React useOptimistic Hook](https://react.dev/reference/react/useOptimistic)
- [TanStack Query Optimistic Updates](https://tanstack.com/query/v4/docs/framework/react/guides/optimistic-updates)

### File Watching
- [chokidar GitHub](https://github.com/paulmillr/chokidar)
- [Electron File Watching Guide](https://ourcodeworld.com/articles/read/160/watch-files-and-directories-with-electron-framework)
