import { describe, expect, it } from 'vitest';
import {
  buildObservationBody,
  formatToolResultRaw,
  summarizeToolOutput,
} from './toolObservation.js';

describe('shared toolObservation helpers', () => {
  it('formats raw tool results cleanly', () => {
    expect(formatToolResultRaw(null)).toBe('');
    expect(formatToolResultRaw('raw text')).toBe('raw text');
    expect(formatToolResultRaw({ port: 80 })).toContain('"port": 80');
  });

  it('summarizes failures, objects, arrays, and long strings', () => {
    expect(summarizeToolOutput('nmap', null, false, 'permission denied')).toContain(
      '未成功：permission denied',
    );
    expect(summarizeToolOutput('nmap', { host: '127.0.0.1', open: 2 }, true)).toBe(
      'host: 127.0.0.1；open: 2',
    );
    expect(summarizeToolOutput('nmap', [1, 2, 3], true)).toBe('返回列表，共 3 项。');
    expect(summarizeToolOutput('nmap', 'a'.repeat(250), true)).toContain('共约 250 字符');
  });

  it('truncates oversized output in observation body', () => {
    const body = buildObservationBody('execute_command', 'x'.repeat(4000), true);
    expect(body).toContain('**要点**');
    expect(body).toContain('**输出（节选）**');
    expect(body).toContain('已截断');
  });
});
