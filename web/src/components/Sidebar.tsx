import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { nanoid } from 'nanoid'
import { Icon } from '@/components/Icon'
import { useSessionStore, type SessionEntry } from '@/hooks/useSessionStore'
import { useWorkspaceStore } from '@/hooks/useWorkspaceStore'
import { useSidebarStore } from '@/hooks/useSidebarStore'
import { fetchChatSessions } from '@/lib/chatApi'

function collapseIfMobile() {
  if (window.matchMedia('(max-width: 767px)').matches) {
    useSidebarStore.setLeftOpen(false)
  }
}

export function Sidebar() {
  const { leftOpen } = useSidebarStore()
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { id?: string }
  const { sessions, addSession, removeSession, renameSession, reorderSessions, hydrateFromServer } = useSessionStore()
  const workspaces = useWorkspaceStore()

  useEffect(() => {
    let cancelled = false
    void fetchChatSessions()
      .then((payload) => {
        if (!cancelled) hydrateFromServer(payload.sessions ?? [])
      })
      .catch(() => {
        /* sidebar still works from local cache */
      })
    return () => { cancelled = true }
  }, [hydrateFromServer])

  const newChat = () => {
    const id = nanoid(10)
    addSession(id)
    void workspaces.bindSession(id).catch(() => { /* chat still opens locally */ })
    void navigate({ to: '/session/$id', params: { id } })
    collapseIfMobile()
  }

  const selectSession = (id: string) => {
    const workspaceId = workspaces.sessionWorkspace.get(id)
    if (workspaceId) workspaces.setActiveId(workspaceId)
    void navigate({ to: '/session/$id', params: { id } })
    collapseIfMobile()
  }

  const handleRemoveSession = (id: string) => {
    const remaining = sessions.filter((session) => session.id !== id)
    removeSession(id)
    if (params.id === id) {
      if (remaining[0]) selectSession(remaining[0].id)
      else void navigate({ to: '/' })
    }
  }

  return (
    <>
      {leftOpen ? (
        <div
          className="fixed inset-x-0 bottom-0 top-11 z-40 bg-overlay md:hidden"
          onClick={() => useSidebarStore.setLeftOpen(false)}
        />
      ) : null}
      <aside
        id="chat-sidebar"
        aria-label="对话列表"
        aria-hidden={!leftOpen}
        inert={!leftOpen}
        className={`fixed bottom-0 top-11 z-50 flex shrink-0 flex-col overflow-hidden border-border bg-bg/95 backdrop-blur-sm transition-[width,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:relative md:inset-auto md:h-full md:bg-bg/80 md:backdrop-blur-none ${
          leftOpen ? 'w-64 translate-x-0 border-r' : 'w-0 -translate-x-full border-r-0'
        }`}
      >
        <div className="flex h-full w-64 min-w-64 flex-col">
          <button
            type="button"
            onClick={newChat}
            className="mx-2 mt-3 flex items-center justify-center gap-1 rounded border border-primary/30 px-2 py-1.5 font-mono text-xs text-primary transition-colors duration-200 hover:bg-primary/10"
          >
            <Icon name="add" className="shrink-0" />
            新建对话
          </button>
          <div className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-1 pb-2">
            {sessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                active={session.id === params.id}
                onSelect={selectSession}
                onRename={renameSession}
                onRemove={handleRemoveSession}
                onReorder={reorderSessions}
              />
            ))}
          </div>
        </div>
      </aside>
    </>
  )
}

function SessionRow({
  session,
  active,
  onSelect,
  onRename,
  onRemove,
  onReorder,
}: {
  session: SessionEntry
  active: boolean
  onSelect: (id: string) => void
  onRename: (id: string, label: string) => void
  onRemove: (id: string) => void
  onReorder: (draggedId: string, targetId: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(session.label)
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editing) setDraft(session.label)
  }, [session.label, editing])

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const commitRename = () => {
    const next = draft.trim()
    setEditing(false)
    if (!next || next === session.label) {
      setDraft(session.label)
      return
    }
    onRename(session.id, next)
  }

  return (
    <div
      draggable={!editing}
      onDragStart={(event) => {
        if (editing) {
          event.preventDefault()
          return
        }
        setDragging(true)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', session.id)
      }}
      onDragEnd={() => {
        setDragging(false)
        setDragOver(false)
      }}
      onDragOver={(event) => {
        if (editing) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragOver(false)
        const draggedId = event.dataTransfer.getData('text/plain')
        if (draggedId) onReorder(draggedId, session.id)
      }}
      className={`group flex cursor-pointer items-center rounded px-2 py-1.5 font-mono text-xs transition-colors duration-200 gap-1 ${
        active
          ? 'bg-primary/10 text-primary'
          : 'text-text-dim hover:bg-hover hover:text-text'
      } ${dragging ? 'opacity-40' : ''} ${dragOver ? 'ring-1 ring-primary/40' : ''}`}
      onClick={() => {
        if (!editing) onSelect(session.id)
      }}
      onDoubleClick={(event) => {
        event.stopPropagation()
        setDraft(session.label)
        setEditing(true)
      }}
    >
      <span
        className="shrink-0 cursor-grab text-text-dim opacity-0 transition-opacity group-hover:opacity-70 active:cursor-grabbing"
        title="拖动排序"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <Icon name="row-vertical" size={12} />
      </span>
      {editing ? (
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commitRename}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commitRename()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setDraft(session.label)
              setEditing(false)
            }
          }}
          className="min-w-0 flex-1 rounded border border-primary/40 bg-bg px-1.5 py-0.5 text-xs text-text outline-none"
        />
      ) : (
        <span className="min-w-0 flex-1 truncate" title="双击重命名">
          {session.label}
        </span>
      )}
      {!editing ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            setDraft(session.label)
            setEditing(true)
          }}
          className="text-text-dim opacity-0 transition-opacity duration-200 hover:text-text group-hover:opacity-100"
          aria-label="重命名会话"
          title="重命名"
        >
          <Icon name="edit-2" size={12} />
        </button>
      ) : null}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          onRemove(session.id)
        }}
        className="text-error opacity-0 transition-opacity duration-200 hover:text-error/80 group-hover:opacity-100 focus:opacity-100"
        aria-label="删除会话"
        title="删除"
      >
        <Icon name="close-circle" size={14} />
      </button>
    </div>
  )
}

