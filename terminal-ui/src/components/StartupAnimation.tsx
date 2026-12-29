import React, { useEffect } from 'react';
import { Box, Text } from 'ink';
import figlet from 'figlet';
import { useTheme } from '../contexts/ThemeContext.js';
import { api } from '../api/api.js';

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

  useEffect(() => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onComplete();
    };

    const started = Date.now();
    void api.get('/health').then(() => {
      const wait = Math.max(0, 320 - (Date.now() - started));
      setTimeout(finish, wait);
    }).catch(() => undefined);

    const completeTimeout = setTimeout(finish, duration);

    return () => {
      finished = true;
      clearTimeout(completeTimeout);
    };
  }, [duration, onComplete]);

  const lines = WORDMARK.split('\n').filter((line) => line.trim().length > 0);

  return (
    <Box flexDirection="column" alignItems="center" justifyContent="center" width="100%" height="100%">
      <Box flexDirection="column">
        {lines.map((line, index) => (
          <Text key={index} color={theme.primary} bold>
            {line}
          </Text>
        ))}
      </Box>
    </Box>
  );
}
