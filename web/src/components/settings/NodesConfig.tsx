import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { AddHostDialog } from '@/components/workspace/AddHostDialog'
import { useWorkspaceStore } from '@/hooks/useWorkspaceStore'
import { DEFAULT_WORKSPACE_ID } from '@/lib/workspaceApi'

export function NodesConfig() {
  const workspaces = useWorkspaceStore()
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  const nodes = workspaces.workspaces.flatMap((workspace) => workspace.nodes)

  const run = async (nodeId: string, action: () => Promise<unknown>) => {
    setPending(nodeId)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-text">节点</h2>
          <p className="mt-1 text-xs text-text-dim">管理 Secbot 节点和 SSH 主机。</p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex shrink-0 items-center gap-1 rounded border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs text-primary hover:bg-primary/15"
        >
          <Icon name="add" size={14} />
          新建节点
        </button>
      </div>
      {error || workspaces.error ? <p role="alert" className="text-xs text-error">{error || workspaces.error}</p> : null}
      {workspaces.loading ? <p className="text-xs text-text-dim">加载节点…</p> : nodes.length === 0 ? (
        <p className="text-xs text-text-dim">还没有主机节点。</p>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border">
          {nodes.map((node) => (
            <div key={node.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <Icon name={node.kind === 'ssh' ? 'link' : node.kind === 'local' ? 'monitor' : 'global'} size={16} className="shrink-0 text-text-dim" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-text">{node.name}</p>
                <p className="mt-1 break-all font-mono text-[11px] text-text-dim">{node.address || '本机'}</p>
                {node.error ? <p className="mt-1 break-words text-[11px] text-warning">{node.error}</p> : null}
              </div>
              <span className="text-[11px] text-text-dim">{node.status === 'online' ? '在线' : node.status === 'offline' ? '离线' : '未知'}</span>
              {node.kind !== 'local' ? (
                <div className="flex shrink-0 gap-2 text-xs">
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => void run(node.id, () => workspaces.connectNode(node.workspaceId, node.id))}
                    className="text-primary hover:underline disabled:opacity-50"
                    aria-label={`重新连接 ${node.name}`}
                  >
                    {pending === node.id ? '处理中…' : '重新连接'}
                  </button>
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => void run(node.id, () => workspaces.removeNode(node.workspaceId, node.id))}
                    className="text-error hover:underline disabled:opacity-50"
                    aria-label={`移除 ${node.name}`}
                  >
                    移除
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {adding ? (
        <AddHostDialog
          onClose={() => setAdding(false)}
          onSubmit={(body) => workspaces.addNode(DEFAULT_WORKSPACE_ID, body).then(() => undefined)}
        />
      ) : null}
    </div>
  )
}
