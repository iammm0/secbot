import { useEffect, useState } from 'react'
import {
  fetchNodeSurface,
  probeWorkspaceNode,
  type NodeSurfacePreview,
  type WorkspaceNode,
} from '@/lib/workspaceApi'

interface Props {
  workspaceId: string
  node: WorkspaceNode
  onProbed?: (node: WorkspaceNode) => void
}

export function NodeSurfacePanel({ workspaceId, node, onProbed }: Props) {
  const [preview, setPreview] = useState<NodeSurfacePreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [probing, setProbing] = useState(false)
  const [error, setError] = useState('')
  const current = preview?.node ?? node
  const ports = current.openPorts ?? []

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setPreview(null)
    setError('')
    void fetchNodeSurface(workspaceId, node.id)
      .then((next) => { if (!cancelled) setPreview(next) })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载详情失败')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [workspaceId, node.id])

  const probe = async () => {
    setProbing(true)
    setError('')
    try {
      const next = await probeWorkspaceNode(workspaceId, node.id)
      setPreview(next)
      onProbed?.(next.node)
    } catch (err) {
      setError(err instanceof Error ? err.message : '探测失败')
    } finally {
      setProbing(false)
    }
  }

  return (
    <div className="space-y-3 border-t border-border px-3 py-3 text-xs">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
        <dt className="text-text-dim">主机</dt>
        <dd className="break-all text-text">{current.hostname || current.name}</dd>
        <dt className="text-text-dim">IP / 地址</dt>
        <dd className="break-all font-mono text-text">{current.ip || current.address || '—'}</dd>
        <dt className="text-text-dim">用户</dt>
        <dd className="break-all text-text">{current.username || '—'}</dd>
        <dt className="text-text-dim">系统</dt>
        <dd className="break-words text-text">{current.osType || '—'}</dd>
        <dt className="text-text-dim">状态</dt>
        <dd className="text-text">{current.status === 'online' ? '在线' : current.status === 'offline' ? '离线' : '未知'}</dd>
      </dl>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-text-dim">开放端口{current.probedAt ? ` · ${ports.length}` : ''}</span>
        <button
          type="button"
          disabled={probing || loading}
          onClick={() => void probe()}
          className="rounded-md border border-border px-2 py-1 text-primary hover:bg-hover disabled:opacity-50"
        >
          {probing ? '探测中…' : '探测节点'}
        </button>
      </div>
      {loading ? <p className="text-text-dim">加载详情…</p> : ports.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="开放端口和服务">
          {ports.map((port) => (
            <li key={port} className="rounded bg-hover px-2 py-1 font-mono text-[11px] text-text">
              {port}{current.services?.[String(port)] ? ` / ${current.services[String(port)]}` : ''}
            </li>
          ))}
        </ul>
      ) : <p className="text-[11px] text-text-dim">{current.probedAt ? '未发现开放端口' : '尚未探测'}</p>}
      {current.probedAt ? (
        <p className="break-words text-[10px] text-text-dim">最近探测：{new Date(current.probedAt).toLocaleString('zh-CN')}</p>
      ) : null}
      {preview?.attackChain.length ? (
        <details className="border-t border-border pt-3">
          <summary className="cursor-pointer text-[11px] text-text-dim">攻击链预览</summary>
          <p className="mt-2 text-[11px] text-text-dim">基于已探测服务的模拟路径。</p>
          <ol className="mt-2 space-y-2">
            {preview.attackChain.map((step) => (
              <li key={step.id}>
                <div className="text-text">{step.label}</div>
                <p className="mt-0.5 break-words text-[11px] text-text-dim">{step.detail}</p>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {error || current.error ? <p role="alert" className="break-words text-[11px] text-warning">{error || current.error}</p> : null}
    </div>
  )
}
