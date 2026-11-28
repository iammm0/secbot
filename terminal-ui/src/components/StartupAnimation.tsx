import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import figlet from 'figlet';
import { useTheme } from '../contexts/ThemeContext.js';
import { api } from '../api/api.js';

const STARTUP_MESSAGES = [
  '正在初始化 SECBOT...',
  '加载安全能力模块...',
  '准备就绪，即将进入主界面',
];

const WORDMARK = (() => {
  try {
    return figlet.textSync('SECBOT', { font: 'Big', horizontalLayout: 'default' });
  } catch {
    return 'SECBOT';
  }
})();

interface StartupAnimationProps {
  onComplete: () => void;
  duration?: number;
}

export function StartupAnimation({ onComplete, duration = 1200 }: StartupAnimationProps) {
  const theme = useTheme();
  const [progress, setProgress] = useState(0);
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      setProgress(100);
      setTimeout(onComplete, 80);
    };

    const started = Date.now();
    void api.get('/api/health').then(() => {
      const wait = Math.max(0, 320 - (Date.now() - started));
      setTimeout(finish, wait);
    }).catch(() => undefined);

    const progressInterval = setInterval(() => {
      setProgress((value) => (value >= 100 ? 100 : value + 4));
    }, Math.max(16, Math.floor(duration / 25)));

    const messageInterval = setInterval(() => {
      setMessageIndex((index) => (index + 1) % STARTUP_MESSAGES.length);
    }, 350);

    const completeTimeout = setTimeout(finish, duration);

    return () => {
      finished = true;
      clearInterval(progressInterval);
      clearInterval(messageInterval);
      clearTimeout(completeTimeout);
    };
  }, [duration, onComplete]);

  const lines = WORDMARK.split('\n').filter((line) => line.trim().length > 0);
  const progressBarWidth = 28;
  const filledWidth = Math.floor((progress / 100) * progressBarWidth);
  const emptyWidth = progressBarWidth - filledWidth;

  return (
    <Box flexDirection="column" alignItems="center" justifyContent="center" width="100%" height="100%">
      <Box flexDirection="column" marginBottom={1}>
        {lines.map((line, index) => (
          <Text key={index} color={theme.primary} bold>
            {line}
          </Text>
        ))}
      </Box>
      <Box marginBottom={1}>
        <Text color={theme.textMuted}>{STARTUP_MESSAGES[messageIndex]}</Text>
      </Box>
      <Box flexDirection="row">
        <Text color={theme.primary}>{'█'.repeat(filledWidth)}</Text>
        <Text color={theme.border}>{'░'.repeat(emptyWidth)}</Text>
      </Box>
    </Box>
  );
}
