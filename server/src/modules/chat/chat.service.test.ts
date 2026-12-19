import { describe, expect, it, vi } from 'vitest';
import { ChatService } from './chat.service';

describe('ChatService QA routing', () => {
  function createService(): ChatService {
    const contextAssembler = {
      updateFocusFromInput: vi.fn(),
      getStoreSnapshot: vi.fn().mockReturnValue({ focus: [], unresolved: [] }),
      summarizeForRouter: vi.fn().mockReturnValue({
        pinnedFacts: [],
        sessionFocus: [],
        unresolved: [],
        pausedTask: null,
        recentMessages: [],
      }),
      build: vi.fn().mockResolvedValue({
        contextBlock: 'ctx',
        debug: {
          modelName: 'test-model',
          contextWindow: 8192,
          promptBudget: 4096,
          usedTokens: 128,
          reservedTokens: 512,
          focus: [],
          pinned: 0,
        },
      }),
      rememberTurn: vi.fn().mockResolvedValue(undefined),
      applyPatch: vi.fn(),
      getPausedTask: vi.fn().mockReturnValue(null),
      setPausedTask: vi.fn(),
      clearPausedTask: vi.fn(),
    };
    const agentFactory = {
      createQAAgent: vi.fn().mockReturnValue({ answerAdaptive: vi.fn() }),
      createPlannerAgent: vi.fn().mockReturnValue({}),
      createSummaryAgent: vi.fn().mockReturnValue({}),
      createIntentRouter: vi.fn().mockReturnValue({ classify: vi.fn() }),
      createExploreAgent: vi.fn().mockReturnValue({}),
      createHackbot: vi.fn().mockReturnValue({}),
      createSuperhackbot: vi.fn().mockReturnValue({}),
      getToolCatalogCompact: vi.fn().mockReturnValue('Core Security(1): nmap_scan'),
      getDefinitionUsageParts: vi.fn().mockReturnValue([]),
    };
    const databaseService = {
      saveConversation: vi.fn(),
      getConversations: vi.fn().mockReturnValue([]),
      getLatestConversation: vi.fn().mockReturnValue(null),
      bindWorkspaceSession: vi.fn(),
      saveSessionContextUsage: vi.fn(),
      getSessionContextUsage: vi.fn().mockReturnValue(null),
      getConversationHistoryPage: vi.fn().mockReturnValue({ conversations: [] }),
    };
    const preferences = {
      getCustomInstructions: vi.fn().mockReturnValue(''),
    };
    const executionRouter = {
      resolve: vi.fn().mockReturnValue({ kind: 'local', nodeId: 'local-host' }),
      proxyChat: vi.fn(),
    };

    return new ChatService(
      agentFactory as never,
      databaseService as never,
      contextAssembler as never,
      preferences as never,
      executionRouter as never,
    );
  }

  it('uses answerAdaptive for routed QA requests', async () => {
    const service = createService();
    const qaAgent = {
      answerAdaptive: vi.fn().mockResolvedValue('live qa answer'),
    };
    const intentRouter = {
      classify: vi.fn().mockResolvedValue({
        intent: 'qa',
        confidence: 0.95,
        needsExplore: false,
        needsReport: false,
        focus: [],
        directResponse: 'stale direct response',
        clarifyQuestion: null,
        rationale: 'qa',
      }),
    };

    Object.assign(service as object, {
      qaAgent,
      intentRouter,
    });

    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    const response = await service.handleMessage(
      { message: '最新漏洞情况', mode: 'agent', agent: 'hackbot' },
      (event, data) => events.push({ event, data }),
    );

    expect(response).toBe('live qa answer');
    expect(qaAgent.answerAdaptive).toHaveBeenCalledTimes(1);
    expect(qaAgent.answerAdaptive).toHaveBeenCalledWith(
      '最新漏洞情况',
      expect.any(Array),
      'ctx',
      expect.any(Function),
    );
    expect(events.some((item) => item.event === 'response')).toBe(true);
    const database = (
      service as unknown as {
        databaseService: {
          saveConversation: ReturnType<typeof vi.fn>;
          saveSessionContextUsage: ReturnType<typeof vi.fn>;
        };
      }
    ).databaseService;
    const saved = JSON.parse(database.saveSessionContextUsage.mock.calls[0][1]);
    expect(saved.model).toBe('test-model');
    expect(saved.checkpoints).toHaveLength(1);
    expect(saved.checkpoints[0].stage).toBe('context_build');
    const turn = JSON.parse(database.saveConversation.mock.calls[0][0].metadata);
    expect(turn.contextUsage).toEqual(saved);
    expect(events.find((item) => item.event === 'context_usage')?.data.checkpoints).toEqual(
      saved.checkpoints,
    );
  });

  it('returns session statistics even without messages after an interrupted turn', () => {
    const service = createService();
    const database = (
      service as unknown as {
        databaseService: {
          getSessionContextUsage: ReturnType<typeof vi.fn>;
        };
      }
    ).databaseService;
    database.getSessionContextUsage.mockReturnValue(JSON.stringify({ usedTokens: 42 }));
    expect(service.getPersistedSessionHistory('s1', {})).toMatchObject({
      conversations: [],
      contextUsage: { usedTokens: 42 },
    });
    database.getSessionContextUsage.mockReturnValue('{invalid');
    expect(service.getPersistedSessionHistory('s1', {}).contextUsage).toBeNull();
  });

  it('keeps phase checkpoints separate across turns and sessions', async () => {
    const service = createService();
    Object.assign(service, {
      qaAgent: { answerAdaptive: vi.fn().mockResolvedValue('answer') },
      intentRouter: {
        classify: vi.fn().mockResolvedValue({
          intent: 'qa',
          confidence: 1,
          needsExplore: false,
          needsReport: false,
          focus: [],
        }),
      },
    });
    const database = (
      service as unknown as {
        databaseService: {
          saveConversation: ReturnType<typeof vi.fn>;
          saveSessionContextUsage: ReturnType<typeof vi.fn>;
        };
      }
    ).databaseService;
    await service.handleMessage({
      message: 'first',
      session_id: 's1',
      mode: 'agent',
      agent: 'hackbot',
    });
    await service.handleMessage({
      message: 'second',
      session_id: 's1',
      mode: 'agent',
      agent: 'hackbot',
    });
    await service.handleMessage({
      message: 'other',
      session_id: 's2',
      mode: 'agent',
      agent: 'hackbot',
    });
    expect(database.saveSessionContextUsage.mock.calls.map(([id]) => id)).toEqual([
      's1',
      's1',
      's2',
    ]);
    for (const [turn] of database.saveConversation.mock.calls) {
      expect(JSON.parse(turn.metadata).contextUsage.checkpoints).toHaveLength(1);
    }
  });

  it('uses answerAdaptive for routed QA sync requests', async () => {
    const service = createService();
    const qaAgent = {
      answerAdaptive: vi.fn().mockResolvedValue('sync live qa answer'),
    };
    const intentRouter = {
      classify: vi.fn().mockResolvedValue({
        intent: 'qa',
        confidence: 0.95,
        needsExplore: false,
        needsReport: false,
        focus: [],
        directResponse: null,
        clarifyQuestion: null,
        rationale: 'qa',
      }),
    };

    Object.assign(service as object, { qaAgent, intentRouter });

    const response = await service.chatSync({
      message: '最新出的零日',
      mode: 'agent',
      agent: 'hackbot',
    });

    expect(response).toEqual({ response: 'sync live qa answer', agent: 'qa' });
    expect(qaAgent.answerAdaptive).toHaveBeenCalledWith('最新出的零日', expect.any(Array));
  });
});
