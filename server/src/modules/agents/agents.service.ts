import { Injectable } from '@nestjs/common';
import {
  AgentInfoDto,
  AgentListResponseDto,
  ClearMemoryRequestDto,
  ClearMemoryResponseDto,
} from './dto/agents.dto';
import { SuperHackbotAgent } from './core/superhackbot-agent';
import { SecurityReActAgent } from './core/security-react-agent';

@Injectable()
export class AgentsService {
  private readonly agentsMap: Record<string, SecurityReActAgent>;

  constructor() {
    const react = new SuperHackbotAgent([]);
    this.agentsMap = {
      superhackbot: react,
      hackbot: react,
    };
  }

  private readonly agentDescriptions: Record<string, [string, string]> = {
    superhackbot: [
      'SuperHackbot',
      '统一安全测试智能体（ReAct，全工具，敏感操作自动执行；关键决策可 ask_user）',
    ],
  };

  listAgents(): AgentListResponseDto {
    const agents: AgentInfoDto[] = Object.entries(this.agentDescriptions).map(
      ([type, [name, description]]) => ({ type, name, description }),
    );
    return { agents };
  }

  clearMemory(body: ClearMemoryRequestDto): ClearMemoryResponseDto {
    const resolved =
      body.agent === 'hackbot' || body.agent === 'secbot-cli' ? 'superhackbot' : body.agent;
    if (resolved) {
      const agent = this.agentsMap[resolved];
      if (!agent) {
        return {
          success: false,
          message: `未知的智能体类型 '${body.agent}'，可选: superhackbot`,
        };
      }
      agent.clearMemory();
      return { success: true, message: `已清空智能体 '${resolved}' 的记忆` };
    }
    for (const agent of new Set(Object.values(this.agentsMap))) {
      agent.clearMemory();
    }
    return { success: true, message: '已清空所有智能体的记忆' };
  }

  getAgent(agentType: string): SecurityReActAgent | undefined {
    if (agentType === 'hackbot' || agentType === 'secbot-cli') {
      return this.agentsMap.superhackbot;
    }
    return this.agentsMap[agentType];
  }
}
