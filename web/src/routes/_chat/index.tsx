import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { nanoid } from 'nanoid'
import { ChatInput } from '@/components/ChatInput'
import { useSessionStore } from '@/hooks/useSessionStore'
import { useWorkspaceStore } from '@/hooks/useWorkspaceStore'
import { MESSAGE_PLACEHOLDER } from '@/lib/copy'

export const Route = createFileRoute('/_chat/')({
  component: HomeView,
})

function HomeView() {
  const navigate = useNavigate()
  const { addSession } = useSessionStore()
  const workspaces = useWorkspaceStore()

  const handleSubmit = (message: string) => {
    const id = nanoid(10)
    addSession(id)
    void workspaces.bindSession(id, workspaces.activeId)
    navigate({ to: '/session/$id', params: { id }, search: { prompt: message } })
  }

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center px-5 pb-10">
      <div className="w-full max-w-3xl">
        <ChatInput
          onSubmit={handleSubmit}
          placeholder={MESSAGE_PLACEHOLDER}
          autoFocus
        />
      </div>
    </main>
  )
}
