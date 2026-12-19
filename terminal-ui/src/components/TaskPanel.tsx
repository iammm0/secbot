import React from "react";
import { contextStageLabel } from "../chat/contextUsage.js";
import { Box, Text } from "ink";
import { useTheme } from "../contexts/ThemeContext.js";
import {
  CONTEXT,
  MORE_ITEMS,
  NO_TASKS,
  NO_TOOLS,
  PLAN,
  TASKS,
  TOOLS,
} from "../render/copy.js";
import type {
  ContextUsageSnapshot,
  StreamState,
  StreamTimelineItem,
  TodoItemData,
} from "../chat/types.js";

type PanelStatus = "pending" | "success" | "error" | "warning" | "info";

interface TaskPanelTodo {
  content: string;
  status: PanelStatus;
}

interface TaskPanelTool {
  label: string;
  status: PanelStatus;
  detail?: string;
}

export interface TaskPanelSnapshot {
  todos: TaskPanelTodo[];
  tools: TaskPanelTool[];
  contextUsage: ContextUsageSnapshot | null;
}

interface TaskPanelProps {
  snapshot: TaskPanelSnapshot;
  width: number;
}

const MAX_TODOS = 9;
const MAX_TOOLS = 8;

function formatTokenCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < 1_000) return String(Math.floor(n));
  if (n < 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (n < 1_000_000) return `${Math.floor(n / 1_000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

function toPanelStatus(status?: string): PanelStatus {
  if (!status) return "pending";
  const lower = status.toLowerCase();
  if (lower === "done" || lower === "completed" || lower === "完成") {
    return "success";
  }
  if (lower === "in_progress" || lower === "running" || lower === "进行中") {
    return "info";
  }
  if (lower === "timed_out" || lower === "timeout" || lower === "超时" || lower === "paused" || lower === "暂停") {
    return "warning";
  }
  if (
    lower === "failed" ||
    lower === "error" ||
    lower === "cancelled" ||
    lower === "失败"
  ) {
    return "error";
  }
  return "pending";
}

function truncate(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, Math.max(1, max - 3))}...`;
}

function mapTodo(todo: TodoItemData): TaskPanelTodo {
  return {
    content: todo.content,
    status: toPanelStatus(todo.status),
  };
}

function toolFromTimeline(item: StreamTimelineItem): TaskPanelTool | null {
  if (item.type === "action") {
    let status: PanelStatus = "pending";
    if (item.status === "done") {
      status = item.success === false ? "error" : "success";
    } else if (item.progress?.status === "possibly_stuck") {
      status = "warning";
    } else if (item.progress?.status === "quiet") {
      status = "info";
    }
    return {
      label: item.tool || item.title || "tool",
      status,
      detail: item.error || item.body,
    };
  }

  if (item.type === "observation") {
    return {
      label: item.tool || item.title || "observation",
      status: item.error ? "error" : "info",
      detail: item.error || item.title,
    };
  }

  if (item.type === "browser_event") {
    const steps = item.browserSteps ?? [];
    const hasError = steps.some(
      (step) => step.kind === "action_error" || step.kind === "sensitive_denied",
    );
    return {
      label: "browser",
      status: hasError ? "error" : item.status === "done" ? "success" : "pending",
      detail: steps.length > 0 ? `${steps.length} steps` : item.title,
    };
  }

  return null;
}

export function buildTaskPanelSnapshot(streamState: StreamState): TaskPanelSnapshot {
  const timelineTodos = streamState.timeline
    .filter((item) => item.type === "planning")
    .flatMap((item) => item.todos ?? []);
  const todos = (timelineTodos.length > 0
    ? timelineTodos
    : streamState.planning?.todos ?? []
  ).map(mapTodo);

  const timelineTools = streamState.timeline
    .map(toolFromTimeline)
    .filter((item): item is TaskPanelTool => Boolean(item));
  const fallbackTools = streamState.actions.map((action) => ({
    label: action.tool,
    status:
      action.result === undefined
        ? "pending"
        : action.success === false
          ? "error"
          : "success",
    detail: action.error,
  } satisfies TaskPanelTool));
  const tools = (timelineTools.length > 0 ? timelineTools : fallbackTools).slice(
    -MAX_TOOLS,
  );

  return {
    todos,
    tools,
    contextUsage: streamState.contextUsage,
  };
}

function statusIcon(status: PanelStatus): string {
  if (status === "success") return "●";
  if (status === "error") return "✗";
  if (status === "warning") return "!";
  if (status === "info") return "◐";
  return "○";
}

function statusColor(status: PanelStatus, theme: ReturnType<typeof useTheme>) {
  if (status === "success") return theme.success;
  if (status === "error") return theme.error;
  if (status === "warning") return theme.warning;
  if (status === "info") return theme.secondary;
  return theme.textMuted;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Box marginTop={1}>
      <Text color={theme.secondary} bold wrap="truncate">
        {children}
      </Text>
    </Box>
  );
}

export function TaskPanel({ snapshot, width }: TaskPanelProps) {
  const theme = useTheme();
  const visibleTodos = snapshot.todos.slice(0, MAX_TODOS);
  const hiddenTodos = Math.max(0, snapshot.todos.length - visibleTodos.length);
  const usage = snapshot.contextUsage;
  const pct = usage ? Math.round(Math.min(1, Math.max(0, usage.ratio)) * 100) : 0;
  const ctxColor =
    pct >= 90 ? theme.error : pct >= 70 ? theme.warning : theme.secondary;

  return (
    <Box
      flexDirection="column"
      flexShrink={0}
      width={width}
      minWidth={width}
      borderStyle="single"
      borderColor={theme.border}
      paddingLeft={1}
      paddingRight={1}
    >
      <Text color={theme.success} bold wrap="truncate">
        {TASKS}
      </Text>

      <SectionTitle>{PLAN}</SectionTitle>
      {visibleTodos.length === 0 ? (
        <Text color={theme.textMuted} dimColor wrap="truncate">
          {NO_TASKS}
        </Text>
      ) : (
        visibleTodos.map((todo, index) => {
          const color = statusColor(todo.status, theme);
          const dim = todo.status === "pending";
          const active = todo.status === "info";
          return (
            <Text key={`${todo.content}-${index}`} color={color} dimColor={dim} bold={active} wrap="truncate">
              {statusIcon(todo.status)} {truncate(todo.content, width - 6)}
            </Text>
          );
        })
      )}
      {hiddenTodos > 0 ? (
        <Text color={theme.textMuted} dimColor wrap="truncate">
          {MORE_ITEMS(hiddenTodos)}
        </Text>
      ) : null}

      <SectionTitle>{TOOLS}</SectionTitle>
      {snapshot.tools.length === 0 ? (
        <Text color={theme.textMuted} dimColor wrap="truncate">
          {NO_TOOLS}
        </Text>
      ) : (
        snapshot.tools.map((tool, index) => {
          const color = statusColor(tool.status, theme);
          const dim = tool.status === "pending";
          const detail = tool.detail ? ` · ${truncate(tool.detail, 18)}` : "";
          return (
            <Text key={`${tool.label}-${index}`} color={color} dimColor={dim} wrap="truncate">
              {statusIcon(tool.status)} {truncate(tool.label, 14)}
              <Text color={theme.textMuted} dimColor>
                {detail}
              </Text>
            </Text>
          );
        })
      )}

      <SectionTitle>{CONTEXT}</SectionTitle>
      {usage ? (
        <>
          <Text color={ctxColor} wrap="truncate">
            ctx {pct}% {formatTokenCount(usage.usedTokens)}/
            {formatTokenCount(
              usage.contextWindow > 0 ? usage.contextWindow : usage.promptBudget,
            )}
          </Text>
          <Text color={theme.textMuted} dimColor wrap="truncate">
            {usage.model ?? "model?"}
          </Text>
          {(usage.parts ?? []).slice(0, 8).map((part) => (
            <Text key={part.id} color={theme.textMuted} dimColor wrap="truncate">
              {part.label} {formatTokenCount(part.tokens)}
            </Text>
          ))}
          {(usage.checkpoints?.length ?? 0) > 0 ? (
            <Text color={theme.secondary} wrap="truncate">阶段快照（估算）</Text>
          ) : null}
          {(usage.checkpoints ?? []).slice(-4).map((checkpoint, index) => (
            <Text key={index} color={theme.textMuted} dimColor wrap="truncate">
              {contextStageLabel(checkpoint.stage)} {formatTokenCount(checkpoint.usedTokens)}
            </Text>
          ))}
        </>
      ) : (
        <Text color={theme.textMuted} dimColor wrap="truncate">
          ctx --
        </Text>
      )}
    </Box>
  );
}
