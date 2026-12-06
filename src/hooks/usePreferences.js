import { useState } from 'react';
import { getLang, setLang } from '../shared/i18n.js';
import { getTheme, setTheme } from '../shared/theme.js';

/** UI language and theme, persisted. Changing either re-renders the app (strings are read at render). */
export function usePreferences() {
  const [lang, setLangState] = useState(getLang);
  const [theme, setThemeState] = useState(getTheme);
  return {
    lang, theme,
    toggleLang: () => { const l = lang === 'vi' ? 'en' : 'vi'; setLang(l); setLangState(l); },
    toggleTheme: () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); setThemeState(t); },
  };
}
