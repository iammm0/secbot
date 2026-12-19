import React, { useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import TextInput from 'ink-text-input';
import { api } from '../api/api.js';
import { useDialog } from '../contexts/DialogContext.js';
import { isInkEscape } from '../contexts/KeybindContext.js';
import { useTheme } from '../contexts/ThemeContext.js';
import { sanitizeInputValue } from '../hooks/mouseFilter.js';

interface NodeEntry {
  id: string;
  workspaceId: string;
  name: string;
  address: string;
  kind: 'local' | 'secbot' | 'ssh';
  status: 'online' | 'offline' | 'unknown';
  error?: string;
}

type Field = 'kind' | 'name' | 'address' | 'username' | 'password' | 'save';
const LABELS: Record<Field, string> = {
  kind: '类型', name: '显示名称', address: '地址', username: '用户名', password: '密码（可选）', save: '连接并添加',
};

export function NodesConfigDialog() {
  const theme = useTheme();
  const { pop } = useDialog();
  const [nodes, setNodes] = useState<NodeEntry[]>([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<'secbot' | 'ssh'>('secbot');
  const [values, setValues] = useState({ name: '', address: '', username: '', password: '' });
  const [field, setField] = useState<Field>('kind');
  const [editing, setEditing] = useState(false);
  const fields: Field[] = kind === 'ssh'
    ? ['kind', 'name', 'address', 'username', 'password', 'save']
    : ['kind', 'name', 'address', 'save'];

  const load = async () => {
    const data = await api.get<{ workspaces: Array<{ nodes: NodeEntry[] }> }>('/api/workspaces');
    const list = data.workspaces.flatMap((workspace) => workspace.nodes);
    setNodes(list);
    setSelected((index) => Math.max(0, Math.min(index, list.length - 1)));
  };

  useEffect(() => {
    void load()
      .catch((err: unknown) => setMessage(err instanceof Error ? err.message : '加载失败'))
      .finally(() => setLoading(false));
  }, []);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
      await load();
      setMessage(success);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!values.name.trim() || !values.address.trim() || (kind === 'ssh' && !values.username.trim())) {
      setMessage('请填写名称、地址和 SSH 用户名。');
      return;
    }
    void run(async () => {
      await api.post('/api/workspaces/local/nodes', {
        kind,
        name: values.name.trim(),
        address: values.address.trim(),
        username: kind === 'ssh' ? values.username.trim() : undefined,
        password: kind === 'ssh' ? values.password || undefined : undefined,
      });
      setAdding(false);
      setValues({ name: '', address: '', username: '', password: '' });
    }, '节点已添加');
  };

  useInput((input, key) => {
    if (isInkEscape(input, key)) {
      if (editing) setEditing(false);
      else if (adding) { setAdding(false); setValues({ name: '', address: '', username: '', password: '' }); }
      else pop();
      return;
    }
    if (loading || busy || editing) return;
    if (adding) {
      if (key.upArrow || key.downArrow) {
        const offset = key.downArrow ? 1 : -1;
        setField(fields[(fields.indexOf(field) + offset + fields.length) % fields.length]);
      } else if (key.return) {
        if (field === 'kind') setKind((current) => current === 'ssh' ? 'secbot' : 'ssh');
        else if (field === 'save') save();
        else setEditing(true);
      }
      return;
    }
    if (key.upArrow || key.downArrow) {
      setSelected((index) => Math.max(0, Math.min(nodes.length - 1, index + (key.downArrow ? 1 : -1))));
    }
    if (input.toLowerCase() === 'a') { setAdding(true); setField('kind'); setMessage(''); }
    const node = nodes[selected];
    if (!node || node.kind === 'local') return;
    const nodePath = `/api/workspaces/${encodeURIComponent(node.workspaceId)}/nodes/${encodeURIComponent(node.id)}`;
    if (input.toLowerCase() === 'r') void run(() => api.post(`${nodePath}/connect`), '已重新连接');
    if (input.toLowerCase() === 'd') void run(() => api.delete(nodePath), '节点已移除');
  });

  const first = Math.max(0, selected - 3);
  return (
    <Box flexDirection="column" gap={1}>
      <Text bold color={theme.primary}>设置 · 节点（/nodes）</Text>
      {loading ? <Text color={theme.textMuted}>加载节点…</Text> : adding ? (
        <Box flexDirection="column">
          <Text bold color={theme.text}>新建节点</Text>
          {fields.map((id) => (
            <Box key={id}>
              <Text color={field === id ? theme.primary : theme.text}>
                {field === id ? '› ' : '  '}{LABELS[id]}{id !== 'save' ? '：' : ''}
                {id === 'kind' ? kind === 'ssh' ? 'SSH 主机' : 'Secbot 节点'
                  : id === 'save' || (editing && field === id) ? ''
                    : id === 'password' ? '*'.repeat(values.password.length) || '（空）' : values[id] || '（空）'}
              </Text>
              {editing && field === id && id !== 'kind' && id !== 'save' ? (
                <TextInput
                  value={values[id]}
                  mask={id === 'password' ? '*' : undefined}
                  onChange={(value) => setValues((current) => ({ ...current, [id]: sanitizeInputValue(value) }))}
                  onSubmit={() => setEditing(false)}
                />
              ) : null}
            </Box>
          ))}
        </Box>
      ) : (
        <Box flexDirection="column">
          {nodes.slice(first, first + 5).map((node, offset) => (
            <Text key={node.id} color={first + offset === selected ? theme.primary : theme.text} wrap="truncate-end">
              {first + offset === selected ? '› ' : '  '}{node.name} · {node.status === 'online' ? '在线' : node.status === 'offline' ? '离线' : '未知'} · {node.address || '本机'}
            </Text>
          ))}
          {nodes.length === 0 ? <Text color={theme.textMuted}>还没有主机节点。</Text> : null}
          {nodes[selected]?.error ? <Text color={theme.warning}>{nodes[selected].error}</Text> : null}
        </Box>
      )}
      {message ? <Text color={theme.warning}>{message}</Text> : null}
      <Text color={theme.textMuted}>
        {busy ? '连接中…' : adding ? '↑↓ 选择 · Enter 编辑 / 确认 · Esc 返回'
          : 'A 新建节点 · ↑↓ 选择 · R 重新连接 · D 移除 · Esc 关闭'}
      </Text>
    </Box>
  );
}
