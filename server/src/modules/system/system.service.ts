import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OllamaModelsResponseDto,
  ProviderListResponseDto,
  ProviderSettingsRequestDto,
  SetApiKeyRequestDto,
  SetApiKeyResponseDto,
  SetLlmProviderRequestDto,
  SystemConfigResponseDto,
  SystemInfoResponseDto,
  SystemStatusResponseDto,
} from './dto/system.dto';
import { DatabaseService } from '../database/database.service';
import {
  LLM_PROVIDER_REGISTRY,
  DEFAULT_LLM_PROVIDER,
  getEnvBackedApiKey,
  getDefaultOpenAICompatBaseUrl,
  getLlmProviderMeta,
} from './llm-provider-registry';
import { loadYamlConfig, saveYamlConfig } from '../../config/yaml-config-loader.js';
import { deleteYamlConfigKey } from '../../common/config/persisted-config';
import {
  installRuntimeTool as runRuntimeInstall,
  probeRuntimeTools,
  requiredRuntimeTools,
  type RuntimeEnvironmentReport,
} from './runtime-tools';
import {
  detectLocalProviders,
  findCcSwitchModelsForEndpoint,
  resolveResponsesBase,
  type LocalProviderTarget,
} from './local-provider-detector';
import {
  detectExternalClients,
  registerClaudeCodeMcp,
  registerCodexMcp as doRegisterCodexMcp,
} from './external-integration';
import {
  ImportLocalProviderRequestDto,
  ImportLocalProviderResponseDto,
  LocalProviderListResponseDto,
} from './dto/system.dto';

const ROOT_DIR = process.cwd();

@Injectable()
export class SystemService {
  constructor(
    private readonly db: DatabaseService,
    private readonly configService: ConfigService,
  ) {}

  private modelEnvKey(providerId: string): string {
    return `${providerId.toUpperCase().replace(/-/g, '_')}_MODEL`;
  }

  private resolveProviderApiKey(providerId: string): string {
    return (
      this.db.getConfig(`${providerId}_api_key`)?.value.trim() ||
      (this.configService.get<string>('LLM_API_KEY') ?? process.env.LLM_API_KEY ?? '').trim() ||
      getEnvBackedApiKey(providerId)
    );
  }

  private readSavedModelCatalog(providerId: string): string[] {
    const raw = this.db.getConfig(`${providerId}_model_catalog`)?.value?.trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return [...new Set(parsed.map((item) => String(item).trim()).filter(Boolean))];
    } catch {
      return [];
    }
  }

  private mergeModelList(...groups: Array<string[] | string | null | undefined>): string[] {
    const ids = new Set<string>();
    for (const group of groups) {
      if (!group) continue;
      const items = Array.isArray(group) ? group : [group];
      for (const item of items) {
        const trimmed = String(item).trim();
        if (trimmed) ids.add(trimmed);
      }
    }
    return [...ids].sort((a, b) => a.localeCompare(b));
  }

  private async catalogModelsForProvider(
    providerId: string,
    baseUrl: string | null,
    target: LocalProviderTarget,
  ): Promise<string[]> {
    const saved = this.readSavedModelCatalog(providerId);
    if (!baseUrl) return saved;
    const live = await findCcSwitchModelsForEndpoint(baseUrl, target);
    return this.mergeModelList(saved, live);
  }

  private resolveProviderBaseUrl(providerId: string): string | null {
    const meta = getLlmProviderMeta(providerId);
    if (!meta) return null;
    return this.resolveConfigSource(
      `${providerId}_base_url`,
      meta.baseUrlEnv,
      getDefaultOpenAICompatBaseUrl(providerId) ?? null,
    );
  }

  async listProviderModels(providerId: string): Promise<{
    models: string[];
    base_url: string | null;
    error?: string;
  }> {
    const id = providerId.trim().toLowerCase();
    const meta = getLlmProviderMeta(id);
    if (!meta) throw new NotFoundException(`Unknown provider: ${providerId}`);

    if (id === 'ollama') {
      return this.listOllamaModels().then((result) => ({
        models: result.models.map((model) => model.name),
        base_url: result.baseUrl,
        ...(result.error ? { error: result.error } : {}),
      }));
    }

    if (id === 'codex') {
      // Codex Responses 无 /models；合并 SQLite 目录、cc-switch modelCatalog 与当前模型。
      const baseUrl = this.resolveProviderBaseUrl(id);
      if (!baseUrl) {
        return { models: [], base_url: null, error: '请先配置接口地址' };
      }
      const model = this.resolveConfigSource(`${id}_model`, 'CODEX_MODEL', null);
      const models = this.mergeModelList(
        await this.catalogModelsForProvider(id, baseUrl, 'codex'),
        model,
      );
      if (models.length === 0) {
        return {
          models: [],
          base_url: baseUrl,
          error: 'Responses 中转不提供模型列表，请直接在设置中填写模型名或从 cc-switch 重新导入',
        };
      }
      return { models, base_url: baseUrl };
    }

    const baseUrl = this.resolveProviderBaseUrl(id);
    const apiKey = this.resolveProviderApiKey(id);
    if (!baseUrl) {
      return { models: [], base_url: null, error: '请先配置接口地址' };
    }
    if (!apiKey) {
      return { models: [], base_url: baseUrl, error: '请先配置 API Key' };
    }

    const normalized = baseUrl.replace(/\/+$/, '');
    const candidateRoots = normalized.endsWith('/v1')
      ? [normalized]
      : [normalized, `${normalized}/v1`];

    try {
      let lastStatus = 0;
      for (const root of candidateRoots) {
        const res = await fetch(`${root}/models`, {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        lastStatus = res.status;
        if (!res.ok) continue;
        const payload = (await res.json()) as { data?: Array<{ id?: string }> };
        const models = this.mergeModelList(
          (payload.data ?? []).map((item) => item.id?.trim() ?? '').filter(Boolean),
          await this.catalogModelsForProvider(id, baseUrl, 'custom'),
          this.resolveConfigSource(`${id}_model`, this.modelEnvKey(id), null),
        );
        return { models, base_url: baseUrl };
      }
      const catalogFallback = this.mergeModelList(
        await this.catalogModelsForProvider(id, baseUrl, 'custom'),
        this.resolveConfigSource(`${id}_model`, this.modelEnvKey(id), null),
      );
      if (catalogFallback.length > 0) {
        return { models: catalogFallback, base_url: baseUrl };
      }
      return {
        models: [],
        base_url: baseUrl,
        error: `模型探测失败：HTTP ${lastStatus || '未知'}（该地址可能不提供 OpenAI 兼容的 /models 接口，可直接在下方填写模型名）`,
      };
    } catch {
      const catalogFallback = this.mergeModelList(
        await this.catalogModelsForProvider(id, baseUrl, 'custom'),
        this.resolveConfigSource(`${id}_model`, this.modelEnvKey(id), null),
      );
      if (catalogFallback.length > 0) {
        return { models: catalogFallback, base_url: baseUrl };
      }
      return {
        models: [],
        base_url: baseUrl,
        error: '模型探测失败：无法连接接口地址（可直接在下方填写模型名）',
      };
    }
  }

  private resolveConfigSource(
    key: string,
    envKey: string,
    defaultValue: string | null,
  ): string | null {
    // 优先级 1: SQLite（运行中修改）
    const dbItem = this.db.getConfig(key);
    if (dbItem && dbItem.value.trim() !== '') {
      return dbItem.value;
    }
    // 优先级 2: config.yaml（用户默认值模板）
    const yamlVal = this.getYamlValue(key);
    if (yamlVal && yamlVal.trim() !== '') {
      return yamlVal;
    }
    // 优先级 3: .env（兼容回退）
    const envVal = this.configService.get<string>(envKey) ?? process.env[envKey] ?? '';
    if (envVal.trim() !== '') {
      return envVal;
    }
    return defaultValue;
  }

  /** 从 config.yaml 读取值（dot-notation key） */
  private getYamlValue(sqliteKey: string): string | null {
    try {
      const { flat } = loadYamlConfig(ROOT_DIR);
      // SQLite key 转 YAML dot-notation: llm_provider -> llm.provider
      const dotKey = sqliteKey.replace(/_/g, '.');
      return flat[dotKey] ?? null;
    } catch {
      return null;
    }
  }

  /** 将 SQLite 中的值同步写回 config.yaml */
  private syncSqliteToYaml(sqliteKey: string, value: string): void {
    try {
      // SQLite key 转 YAML dot-notation
      const parts = sqliteKey.split('_');
      const dotKey = parts.join('.');

      // 读取当前 YAML
      const { flat } = loadYamlConfig(ROOT_DIR);
      flat[dotKey] = value;

      // 重建嵌套对象
      const nested: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(flat)) {
        const keys = key.split('.');
        let current = nested;
        for (let i = 0; i < keys.length - 1; i++) {
          if (!current[keys[i]] || typeof current[keys[i]] !== 'object') {
            current[keys[i]] = {};
          }
          current = current[keys[i]] as Record<string, unknown>;
        }
        current[keys[keys.length - 1]] = val;
      }

      saveYamlConfig(ROOT_DIR, nested);
    } catch {
      // YAML 写入失败不阻断主流程
    }
  }

  /** 将 SQLite 键对应的 YAML 影子值一并删除，避免重启后旧配置复活 */
  private deleteSqliteFromYaml(sqliteKey: string): boolean {
    return deleteYamlConfigKey(sqliteKey, ROOT_DIR);
  }

  async info(): Promise<SystemInfoResponseDto> {
    // 占位：简单依赖 Node.js/os 信息，领域迁移时再增强
    const os = await import('os');
    const hostname = os.hostname();
    const userInfo = os.userInfo();
    return {
      osType: os.type(),
      osName: os.platform(),
      osVersion: os.version?.() ?? '',
      osRelease: os.release(),
      architecture: os.arch(),
      processor: os.cpus()?.[0]?.model ?? '',
      nodeVersion: process.version,
      hostname,
      username: userInfo.username,
    };
  }

  async config(): Promise<SystemConfigResponseDto> {
    const llmProvider =
      this.resolveConfigSource('llm_provider', 'LLM_PROVIDER', null) ?? DEFAULT_LLM_PROVIDER;
    const ollamaModel =
      this.resolveConfigSource('ollama_model', 'OLLAMA_MODEL', null) ?? 'llama3.2';
    const ollamaBaseUrl =
      this.resolveConfigSource('ollama_base_url', 'OLLAMA_BASE_URL', null) ??
      'http://localhost:11434';
    const deepseekModel = this.resolveConfigSource('deepseek_model', 'DEEPSEEK_MODEL', null);
    const deepseekBaseUrl = this.resolveConfigSource(
      'deepseek_base_url',
      'DEEPSEEK_BASE_URL',
      null,
    );

    const meta = getLlmProviderMeta(llmProvider);
    let currentProviderModel: string | null = null;
    let currentProviderBaseUrl: string | null = null;

    if (llmProvider === 'ollama') {
      currentProviderModel = ollamaModel;
      currentProviderBaseUrl = ollamaBaseUrl;
    } else if (meta) {
      const mk = `${llmProvider}_model`;
      const defaultModel =
        llmProvider === 'deepseek' ? 'deepseek-chat' : (process.env.LLM_MODEL ?? '').trim() || null;
      currentProviderModel = this.resolveConfigSource(
        mk,
        this.modelEnvKey(llmProvider),
        defaultModel,
      );
      const bk = `${llmProvider}_base_url`;
      const defBase = getDefaultOpenAICompatBaseUrl(llmProvider) ?? null;
      currentProviderBaseUrl = this.resolveConfigSource(bk, meta.baseUrlEnv, defBase);
    }

    return {
      llmProvider,
      ollamaModel,
      ollamaBaseUrl,
      deepseekModel,
      deepseekBaseUrl,
      currentProviderModel,
      currentProviderBaseUrl,
    };
  }

  async listOllamaModels(): Promise<OllamaModelsResponseDto> {
    const baseUrl =
      this.resolveConfigSource('ollama_base_url', 'OLLAMA_BASE_URL', null) ??
      'http://localhost:11434';
    try {
      const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/tags`);
      if (!res.ok) {
        return {
          models: [],
          baseUrl,
          error: `无法连接 Ollama：HTTP ${res.status}`,
          pullingModel: null,
        };
      }
      const payload = (await res.json()) as {
        models?: Array<{
          name?: string;
          size?: number;
          modified_at?: string;
          details?: { parameter_size?: string; family?: string };
        }>;
      };
      return {
        models: (payload.models ?? [])
          .map((model) => ({
            name: model.name ?? '',
            size: model.size ?? null,
            modifiedAt: model.modified_at ?? null,
            parameterSize: model.details?.parameter_size ?? null,
            family: model.details?.family ?? null,
          }))
          .filter((model) => model.name),
        baseUrl,
        pullingModel: null,
      };
    } catch {
      return {
        models: [],
        baseUrl,
        error: `无法连接 Ollama（${baseUrl}）。请确认本机已启动 ollama serve。`,
        pullingModel: null,
      };
    }
  }

  async listProviders(): Promise<ProviderListResponseDto> {
    const hasDbKey = (providerId: string): boolean => !!this.db.getConfig(`${providerId}_api_key`);
    const hasDbBaseUrl = (providerId: string): boolean =>
      !!this.db.getConfig(`${providerId}_base_url`);

    const hasEnvKey = (envKey: string): boolean =>
      !!(this.configService.get<string>(envKey) ?? process.env[envKey] ?? '').trim();
    const hasEnvBase = (envKey: string): boolean =>
      !!(this.configService.get<string>(envKey) ?? process.env[envKey] ?? '').trim();

    const providers = LLM_PROVIDER_REGISTRY.map((meta) => {
      const configured = meta.needsApiKey
        ? hasDbKey(meta.id) || !!(meta.apiKeyEnv && hasEnvKey(meta.apiKeyEnv))
        : true;
      const dbOrEnvBase =
        hasDbBaseUrl(meta.id) || (meta.baseUrlEnv ? hasEnvBase(meta.baseUrlEnv) : false);
      const hasDefaultGateway = !!meta.defaultOpenAICompatBaseUrl;
      const hasBaseUrl =
        meta.id === 'ollama' || dbOrEnvBase || hasDefaultGateway || !meta.needsBaseUrl;
      return {
        id: meta.id,
        name: meta.name,
        needsApiKey: meta.needsApiKey,
        configured,
        needsBaseUrl: meta.needsBaseUrl,
        hasBaseUrl,
        group: meta.group,
        compatHint: meta.compatHint,
      };
    });

    return { providers };
  }

  async setApiKey(body: SetApiKeyRequestDto): Promise<SetApiKeyResponseDto> {
    const provider = body.provider.trim().toLowerCase();
    if (!provider) {
      return {
        success: false,
        message: 'provider 不能为空',
      };
    }
    const keyName = `${provider}_api_key`;
    const baseName = `${provider}_base_url`;
    const hasBaseUrlField = body.baseUrl !== undefined;
    const key = body.apiKey.trim();

    let msg = '';

    // 仅更新 Base URL 时（TUI 第二步会传空 apiKey），不要误删已有 Key
    if (key) {
      this.db.saveConfig(keyName, key, 'api_keys', `${provider} API Key`);
      this.syncSqliteToYaml(keyName, key);
      msg = `已保存 ${provider} API Key`;
    } else if (!hasBaseUrlField) {
      const deleted = this.db.deleteConfig(keyName);
      this.deleteSqliteFromYaml(keyName);
      msg = deleted ? `已删除 ${provider} 的 API Key` : `${provider} 的 API Key 已为空`;
    }

    if (hasBaseUrlField) {
      const base = (body.baseUrl ?? '').trim();
      if (base) {
        this.db.saveConfig(baseName, base, 'api_keys', `${provider} Base URL`);
        this.syncSqliteToYaml(baseName, base);
        msg = msg ? `${msg}，已更新接口地址` : `已更新 ${provider} Base URL`;
      } else {
        this.db.deleteConfig(baseName);
        this.deleteSqliteFromYaml(baseName);
        msg = msg ? `${msg}，已清除接口地址` : `已清除 ${provider} Base URL`;
      }
    }

    return {
      success: true,
      message: msg || '未做更改',
    };
  }

  async getProviderDetail(providerId: string): Promise<{
    provider: string;
    model: string | null;
    base_url: string | null;
  }> {
    const id = providerId.trim().toLowerCase();
    const meta = getLlmProviderMeta(id);
    if (!meta) {
      throw new NotFoundException(`Unknown provider: ${providerId}`);
    }

    if (id === 'ollama') {
      return {
        provider: id,
        model: this.resolveConfigSource('ollama_model', 'OLLAMA_MODEL', null) ?? 'llama3.2',
        base_url:
          this.resolveConfigSource('ollama_base_url', 'OLLAMA_BASE_URL', null) ??
          'http://localhost:11434',
      };
    }

    const mk = `${id}_model`;
    const bk = `${id}_base_url`;
    const defaultModel = id === 'deepseek' ? 'deepseek-chat' : null;
    const model = this.resolveConfigSource(mk, this.modelEnvKey(id), defaultModel);
    const defBase = getDefaultOpenAICompatBaseUrl(id) ?? null;
    const base_url = this.resolveConfigSource(bk, meta.baseUrlEnv, defBase);

    return { provider: id, model, base_url };
  }

  async setLlmProvider(body: SetLlmProviderRequestDto): Promise<SetApiKeyResponseDto> {
    const id = body.llm_provider.trim().toLowerCase();
    if (!getLlmProviderMeta(id)) {
      return { success: false, message: `未知的推理后端: ${body.llm_provider}` };
    }
    this.db.saveConfig('llm_provider', id, 'llm', '当前推理后端');
    this.syncSqliteToYaml('llm_provider', id);
    return { success: true, message: `已切换为 ${id}` };
  }

  async setProviderSettings(body: ProviderSettingsRequestDto): Promise<SetApiKeyResponseDto> {
    const id = body.provider.trim().toLowerCase();
    if (!getLlmProviderMeta(id)) {
      return { success: false, message: `未知的推理后端: ${body.provider}` };
    }
    if (body.model === undefined && body.base_url === undefined) {
      return { success: false, message: '请提供 model 或 base_url' };
    }

    if (body.model !== undefined) {
      const v = body.model.trim();
      const key = `${id}_model`;
      if (v) {
        this.db.saveConfig(key, v, 'llm', `${id} 默认模型`);
        this.syncSqliteToYaml(key, v);
      } else {
        this.db.deleteConfig(key);
        this.deleteSqliteFromYaml(key);
      }
    }

    if (body.base_url !== undefined) {
      const v = body.base_url.trim();
      const key = `${id}_base_url`;
      if (v) {
        this.db.saveConfig(key, v, 'llm', `${id} API 地址`);
        this.syncSqliteToYaml(key, v);
      } else {
        this.db.deleteConfig(key);
        this.deleteSqliteFromYaml(key);
      }
    }

    return { success: true, message: '已保存设置' };
  }

  async status(): Promise<SystemStatusResponseDto> {
    const os = await import('os');
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const cpus = os.cpus();
    const load = os.loadavg?.()[0] ?? 0;

    return {
      cpu: {
        count: cpus.length,
        percent: load,
        freqCurrent: cpus[0]?.speed ?? 0,
      },
      memory: {
        totalGb: +(total / 1024 ** 3).toFixed(2),
        usedGb: +(used / 1024 ** 3).toFixed(2),
        availableGb: +(free / 1024 ** 3).toFixed(2),
        percent: +((used / total) * 100).toFixed(2),
      },
      disks: [],
    };
  }

  runtimeEnvironment(): Promise<RuntimeEnvironmentReport> {
    return probeRuntimeTools();
  }

  installRuntimeTool(tool: string) {
    const name = tool.trim().toLowerCase();
    const allowed = requiredRuntimeTools().some((item) => item.id === name);
    if (!allowed) {
      return {
        success: false,
        result: null,
        error: `不在初始化安装清单中: ${name}`,
      };
    }
    return runRuntimeInstall(name);
  }

  /** 探测本机已配置的模型代理（cc-switch / Claude Code / Codex），仅读不写，Key 一律脱敏 */
  async listLocalProviders(): Promise<LocalProviderListResponseDto> {
    const isImported = (
      target: LocalProviderTarget,
      baseUrl: string,
      apiKey?: string,
      model?: string | null,
    ): boolean => {
      const stored = this.db.getConfig(`${target}_base_url`)?.value.trim() ?? '';
      const storedKey = this.db.getConfig(`${target}_api_key`)?.value.trim() ?? '';
      const storedModel = this.db.getConfig(`${target}_model`)?.value.trim() ?? '';
      return (
        stored !== '' &&
        stored.replace(/\/+$/, '') === baseUrl.replace(/\/+$/, '') &&
        (!apiKey || storedKey === apiKey) &&
        (!model || storedModel === model)
      );
    };
    const candidates = (await detectLocalProviders(isImported)).map((candidate) => ({
      id: candidate.id,
      source: candidate.source,
      sourceLabel: candidate.sourceLabel,
      app: candidate.app,
      targetProvider: candidate.targetProvider,
      baseUrl: candidate.baseUrl,
      model: candidate.model,
      maskedApiKey: candidate.maskedApiKey,
      hasApiKey: candidate.hasApiKey,
      wireApi: candidate.wireApi,
      isCurrent: candidate.isCurrent,
      alreadyImported: candidate.alreadyImported,
    }));
    return { candidates };
  }

  /** 按候选 ID 重新探测本机配置并导入 secbot（完整 Key 不出服务端），可选切换为当前后端 */
  async importLocalProvider(
    body: ImportLocalProviderRequestDto,
  ): Promise<ImportLocalProviderResponseDto> {
    const candidates = await detectLocalProviders(() => false);
    const candidate = candidates.find((item) => item.id === body.candidateId);
    if (!candidate) {
      return { success: false, message: '未找到该本机代理配置，请重新探测后再试' };
    }
    const provider = candidate.targetProvider;
    const meta = getLlmProviderMeta(provider);
    if (!meta) {
      return { success: false, message: `未知的推理后端: ${provider}` };
    }

    // codex（Responses 中转）：校验并把 base 归一化到真实可用的 Responses 端点
    let baseUrl = candidate.baseUrl;
    if (provider === 'codex' && candidate.apiKey) {
      baseUrl = await resolveResponsesBase(candidate.baseUrl, candidate.apiKey);
    }

    const keyResult = await this.setApiKey({
      provider,
      apiKey: candidate.apiKey,
      baseUrl,
    });
    if (!keyResult.success) return keyResult;

    if (candidate.model?.trim()) {
      const modelResult = await this.setProviderSettings({
        provider,
        model: candidate.model.trim(),
      });
      if (!modelResult.success) return modelResult;
    }

    if (candidate.models?.length) {
      this.db.saveConfig(
        `${provider}_model_catalog`,
        JSON.stringify(this.mergeModelList(candidate.models)),
        'llm',
        'cc-switch 导入的 modelCatalog',
      );
    }

    const activate = body.activate ?? true;
    if (activate) {
      const activationResult = await this.setLlmProvider({ llm_provider: provider });
      if (!activationResult.success) return activationResult;
    }
    return {
      success: true,
      message: activate
        ? `已导入本机代理并切换为 ${provider}`
        : `已导入本机代理配置（${provider}）`,
    };
  }

  /** 外部集成状态：Claude Code / Codex 是否已装、secbot MCP 是否已注册、ACP 命令 */
  externalIntegrationStatus() {
    return detectExternalClients();
  }

  registerClaudeMcp() {
    return registerClaudeCodeMcp();
  }

  registerCodexMcp() {
    return doRegisterCodexMcp();
  }
}
