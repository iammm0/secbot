import { createRootRoute, Outlet, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { BootEnvironment } from '@/components/BootEnvironment'
import { SecbotPet } from '@/components/SecbotPet'
import { SettingsDrawer } from '@/components/SettingsDrawer'
import { SlashResultDialog } from '@/components/SlashResultDialog'
import { TitleBar } from '@/components/TitleBar'
import { UpdateBanner } from '@/components/UpdateBanner'
import {
  SLASH_EVENT,
  emitOpenSettings,
  type SlashRun,
} from '@/lib/slashCommands'

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  const navigate = useNavigate()
  const [slashDialog, setSlashDialog] = useState<Extract<SlashRun, { kind: 'dialog' }> | null>(null)

  useEffect(() => {
    const onSlash = (event: Event) => {
      const run = (event as CustomEvent<SlashRun>).detail
      if (!run) return
      if (run.kind === 'settings') {
        emitOpenSettings(run.tab)
        return
      }
      if (run.kind === 'navigate') {
        void navigate({ to: run.to })
        return
      }
      setSlashDialog(run)
    }
    window.addEventListener(SLASH_EVENT, onSlash)
    return () => {
      window.removeEventListener(SLASH_EVENT, onSlash)
    }
  }, [navigate])

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <TitleBar />
      <BootEnvironment />
      <UpdateBanner />
      <div className="min-h-0 flex-1 overflow-hidden">
        <Outlet />
      </div>
      <SettingsDrawer />
      {slashDialog ? (
        <SlashResultDialog title={slashDialog.title} load={slashDialog.load} onClose={() => setSlashDialog(null)} />
      ) : null}
      <SecbotPet />
    </div>
  )
}
