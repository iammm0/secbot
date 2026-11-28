export const DEFAULT_SESSION_LABEL = '新建对话'
export const MESSAGE_PLACEHOLDER = '给 SecBot 发消息，输入 / 唤起命令'
export const THINKING_PLACEHOLDER = '思考中…'
export const PAUSED_PLACEHOLDER = '补充说明并继续原任务'
export const PAUSE_BUTTON = '暂停'
export const CONTINUE_BUTTON = '继续任务'
export const PAUSED_BANNER = '任务已暂停。可以补充说明后继续，未完成的步骤会从中断处接着做。'
export const RECENT_CHATS = '最近对话'
export const NEW_CHAT = '新对话'
export const WORKBENCH_KICKER = 'Secbot'
export const WORKBENCH_TITLE = '授权范围内的安全工作台'
export const WORKBENCH_LEAD = '写下目标、授权范围，以及你希望留下的结果。工作会沿着探索、规划、执行和报告推进。'

export const WORKBENCH_EXAMPLES = [
  {
    id: 'host',
    label: '摸底已授权主机',
    prompt: '在我有书面授权的主机上，梳理开放端口和对应服务，并标出需要优先确认的风险。',
  },
  {
    id: 'deps',
    label: '检查工作区依赖',
    prompt: '检查当前工作区依赖中已知的高优先级漏洞，按影响面排序，只给出需要人工确认的项。',
  },
  {
    id: 'findings',
    label: '整理优先处理清单',
    prompt: '把最近一次扫描里的发现整理成一份优先处理清单，保留证据和需要人工确认的原因。',
  },
] as const
