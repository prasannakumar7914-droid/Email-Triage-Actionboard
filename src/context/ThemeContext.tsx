import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'triagepulse_theme';

export interface ChartThemeColors {
  grid: string;
  axisTick: string;
  axisLabel: string;
  tooltipStyle: React.CSSProperties;
  tooltipItemStyle: React.CSSProperties;
  tooltipLabelStyle: React.CSSProperties;
  legendText: string;
  primaryBlue: string;
  secondaryBlue: string;
  accentOrange: string;
  successGreen: string;
  dangerRed: string;
  warningAmber: string;
  mutedSlate: string;
}

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  chartColors: ChartThemeColors;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark') return 'dark';
    return 'light';
  } catch {
    return 'light';
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage quota/privacy errors
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const isDark = theme === 'dark';

  const chartColors = useMemo<ChartThemeColors>(
    () => ({
      grid: isDark ? '#1e293b' : '#e2e8f0',
      axisTick: isDark ? '#94a3b8' : '#64748b',
      axisLabel: isDark ? '#cbd5e1' : '#334155',
      tooltipStyle: {
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
        borderRadius: '10px',
        fontSize: '12px',
        color: isDark ? '#f8fafc' : '#0f172a',
        boxShadow: isDark
          ? '0 10px 25px rgba(2, 6, 23, 0.65)'
          : '0 4px 12px rgba(15, 23, 42, 0.08)',
      },
      tooltipItemStyle: {
        color: isDark ? '#e2e8f0' : '#1e293b',
      },
      tooltipLabelStyle: {
        color: isDark ? '#f8fafc' : '#0f172a',
        fontWeight: 600,
      },
      legendText: isDark ? '#cbd5e1' : '#475569',
      primaryBlue: isDark ? '#60a5fa' : '#2563eb',
      secondaryBlue: isDark ? '#38bdf8' : '#3b82f6',
      accentOrange: isDark ? '#fb923c' : '#f97316',
      successGreen: isDark ? '#34d399' : '#16a34a',
      dangerRed: isDark ? '#f87171' : '#ef4444',
      warningAmber: isDark ? '#fbbf24' : '#eab308',
      mutedSlate: isDark ? '#64748b' : '#94a3b8',
    }),
    [isDark],
  );

  const value = useMemo(
    () => ({ theme, isDark, setTheme, toggleTheme, chartColors }),
    [theme, isDark, setTheme, toggleTheme, chartColors],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
