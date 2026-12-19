import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { NodeSurfacePanel } from '@/components/workspace/NodeSurfacePanel'
import type { WorkspaceNode } from '@/lib/workspaceApi'

interface Props {
  workspaceId: string
  nodes: WorkspaceNode[]
  selectedNode: WorkspaceNode | null
  loading: boolean
  error: string | null
  onSelect: (node: WorkspaceNode) => void
  onProbed: () => void
}

export function NetworkTopologyPanel({ workspaceId, nodes, selectedNode, loading, error, onSelect, onProbed }: Props) {
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null)
  const onlyLocal = nodes.length === 1 && nodes[0]?.kind === 'local'
  const detailsOpen = selectedNode !== null && expandedNodeId === selectedNode.id

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
      <header className="flex items-center justify-between text-xs">
        <h2 className="font-medium text-text">网络环境</h2>
        <span className="font-mono text-[11px] text-text-dim">{nodes.length} 个节点</span>
      </header>
      {error ? <p role="alert" className="mt-3 break-words text-xs text-warning">{error}</p> : null}
      {loading ? (
        <p className="py-6 text-center text-xs text-text-dim">加载网络环境…</p>
      ) : nodes.length === 0 ? (
        <p className="py-6 text-center text-xs text-text-dim">尚未识别到节点</p>
      ) : (
        <>
          <div
            role="group"
            aria-label="已识别的网络节点"
            className={`grid gap-3 py-6 ${nodes.length === 1 ? 'grid-cols-1 justify-items-center' : 'grid-cols-2'}`}
          >
            {nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                aria-pressed={node.id === selectedNode?.id}
                aria-label={`查看 ${node.kind === 'local' ? 'Secbot 本机' : node.name} 详情`}
                onClick={() => {
                  onSelect(node)
                  setExpandedNodeId(node.id)
                }}
                className={`flex w-full min-w-0 max-w-40 flex-col items-center rounded-xl border px-3 py-4 text-center transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-primary ${
                  node.id === selectedNode?.id ? 'border-primary/40 bg-primary/5' : 'border-border'
                }`}
              >
                <span className="relative mb-2 text-primary">
                  <Icon name={node.kind === 'local' ? 'monitor' : node.kind === 'ssh' ? 'link' : 'global'} size={24} />
                  <span
                    title={node.status === 'online' ? '在线' : node.status === 'offline' ? '离线' : '状态未知'}
                    className={`absolute -right-1 bottom-0 h-2 w-2 rounded-full border border-bg ${
                      node.status === 'online' ? 'bg-primary' : node.status === 'offline' ? 'bg-error' : 'bg-text-dim/40'
                    }`}
                  />
                </span>
                <span className="w-full truncate text-xs font-medium text-text" title={node.name}>
                  {node.kind === 'local' ? 'Secbot' : node.name}
                </span>
                <span className="mt-1 w-full truncate font-mono text-[10px] text-text-dim">
                  {node.kind === 'local' ? '本机' : node.ip || node.address}
                </span>
              </button>
            ))}
          </div>
          <p className="mb-4 text-center text-[11px] text-text-dim">
            {onlyLocal ? '当前仅识别到 Secbot 本机' : `已识别 ${nodes.length} 个节点${nodes.length > 1 ? ' · 连接关系待识别' : ''}`}
          </p>
        </>
      )}
      {selectedNode ? (
        <section className="rounded-lg border border-border">
          <button
            type="button"
            aria-expanded={detailsOpen}
            aria-controls="topology-node-details"
            onClick={() => setExpandedNodeId(detailsOpen ? null : selectedNode.id)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-hover"
          >
            <span className={`text-text-dim transition-transform ${detailsOpen ? 'rotate-90' : ''}`} aria-hidden="true">›</span>
            <span className="shrink-0 text-text">节点详情</span>
            <span className="min-w-0 flex-1 truncate text-right text-[11px] text-text-dim" title={selectedNode.name}>
              {selectedNode.kind === 'local' ? 'Secbot 本机' : selectedNode.name}
            </span>
          </button>
          <div id="topology-node-details" hidden={!detailsOpen}>
            {detailsOpen ? (
              <NodeSurfacePanel key={selectedNode.id} workspaceId={workspaceId} node={selectedNode} onProbed={onProbed} />
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  )
}
