import { useEffect } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { SETTINGS_TABS, emitOpenSettings, type SettingsTabId } from '@/lib/slashCommands'

type SettingsSearch = { tab?: SettingsTabId }

function parseTab(value: unknown): SettingsTabId {
  return typeof value === 'string' && (SETTINGS_TABS as readonly string[]).includes(value)
    ? (value as SettingsTabId)
    : 'model'
}

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): SettingsSearch => ({
    tab: parseTab(search.tab),
  }),
  component: SettingsPage,
})

function SettingsPage() {
  const navigate = useNavigate()
  const { tab = 'model' } = Route.useSearch()

  useEffect(() => {
    emitOpenSettings(tab)
    void navigate({ to: '/', replace: true })
  }, [navigate, tab])

  return null
}
