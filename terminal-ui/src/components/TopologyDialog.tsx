import React, { useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { api } from '../api/api.js';
import { useDialog } from '../contexts/DialogContext.js';
import { isInkEscape } from '../contexts/KeybindContext.js';
import { useTheme } from '../contexts/ThemeContext.js';

interface TopologyNode {
  id: string;
  workspaceId: string;
  name: string;
  kind: 'local' | 'ssh' | 'secbot';
  address: string;
  status: 'online' | 'offline' | 'unknown';
  hostname?: string;
  ip?: string;
  username?: string;
  osType?: string;
  openPorts?: number[];
  services?: Record<string, string>;
  probedAt?: string;
  error?: string;
}

interface TopologyWorkspace {
  id: string;
  name: string;
  nodes: TopologyNode[];
}

export function TopologyDialog() {
  const theme = useTheme();
  const { pop } = useDialog();
  const [workspaces, setWorkspaces] = useState<TopologyWorkspace[]>([]);
  const [nodeIndex, setNodeIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState('');
  const nodes = workspaces.flatMap((workspace) => workspace.nodes);
  const node = nodes[nodeIndex];

  useEffect(() => {
    let cancelled = false;
    void api.get<{ workspaces: TopologyWorkspace[] }>('/api/workspaces')
      .then((data) => { if (!cancelled) setWorkspaces(data.workspaces); })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载失败');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const probe = async () => {
    if (!node || probing) return;
    setProbing(true);
    setError('');
    try {
      const next = await api.post<{ node: TopologyNode }>(
        `/api/workspaces/${encodeURIComponent(node.workspaceId)}/nodes/${encodeURIComponent(node.id)}/probe`,
      );
      setWorkspaces((current) => current.map((item) => item.id === node.workspaceId
        ? { ...item, nodes: item.nodes.map((entry) => entry.id === node.id ? next.node : entry) }
        : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : '探测失败');
    } finally {
      setProbing(false);
    }
  };

  useInput((input, key) => {
    if (isInkEscape(input, key)) { pop(); return; }
    if (loading) return;
    if (key.upArrow || key.downArrow) {
      setNodeIndex((current) => Math.max(0, Math.min(nodes.length - 1, current + (key.downArrow ? 1 : -1))));
      setExpanded(false);
    }
    if (key.return && node) setExpanded((current) => !current);
    if (input.toLowerCase() === 'p' && expanded) void probe();
  });

  const firstVisible = Math.max(0, nodeIndex - 3);
  const ports = node?.openPorts ?? [];

  return (
    <Box flexDirection="column" gap={1}>
      <Text bold color={theme.primary}>网络环境 · {nodes.length} 个节点</Text>
      {loading ? <Text color={theme.textMuted}>加载网络环境…</Text> : (
        <>
          <Box flexDirection="column">
            {nodes.slice(firstVisible, firstVisible + 4).map((item, index) => (
              <Text key={item.id} color={index + firstVisible === nodeIndex ? theme.primary : theme.text}>
                {index + firstVisible === nodeIndex ? '› ' : '  '}[{item.kind === 'local' ? 'Secbot · 本机' : item.name}]
              </Text>
            ))}
          </Box>
          <Text color={theme.textMuted}>
            {nodes.length === 0 ? '尚未识别到节点'
              : nodes.length === 1 && nodes[0]?.kind === 'local' ? '当前仅识别到 Secbot 本机'
                : `已识别 ${nodes.length} 个节点${nodes.length > 1 ? ' · 连接关系待识别' : ''}`}
          </Text>
          {node ? <Text color={theme.textMuted}>{expanded ? '▾' : '▸'} 节点详情</Text> : null}
          {expanded && node ? (
            <Box flexDirection="column" paddingLeft={2}>
              <Text>主机：{node.hostname || node.name}</Text>
              <Text>IP / 地址：{node.ip || node.address || '—'}</Text>
              <Text>用户：{node.username || '—'} · 系统：{node.osType || '—'}</Text>
              <Text>状态：{node.status === 'online' ? '在线' : node.status === 'offline' ? '离线' : '未知'}</Text>
              <Text wrap="truncate-end">开放端口：{ports.length > 0
                ? ports.map((port) => `${port}${node.services?.[String(port)] ? `/${node.services[String(port)]}` : ''}`).join('、')
                : node.probedAt ? '未发现开放端口' : '尚未探测'}</Text>
              {node.error ? <Text color={theme.warning}>{node.error}</Text> : null}
            </Box>
          ) : null}
        </>
      )}
      {error ? <Text color={theme.warning}>{error}</Text> : null}
      <Text color={theme.textMuted}>
        ↑↓ 节点 · Enter 展开/收起详情{expanded ? ' · P 探测' : ''} · Esc 关闭
        {probing ? ' · 探测中…' : ''}
      </Text>
    </Box>
  );
}
