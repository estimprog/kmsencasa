import { useCallback } from 'react';
import { useSettingsStore } from '@/store/useSettingsStore';
import { es, type MessageKey } from './es';
import { en } from './en';

export type Lang = 'es' | 'en';

const dictionaries: Record<Lang, Partial<Record<MessageKey, string>>> = { es, en };

/** Traduce una clave; si el idioma no la tiene, cae al castellano. */
export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  let text = dictionaries[lang][key] ?? es[key];
  if (vars) {
    // split/join en vez de replaceAll (ES2021; el target es ES2020).
    for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value));
  }
  return text;
}

export function useI18n(): {
  lang: Lang;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
} {
  const lang = useSettingsStore(s => s.settings.language) as Lang;
  // `t` es estable mientras no cambie el idioma: evita reiniciar debounces y
  // efectos que lo tengan como dependencia.
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );
  return { lang, t };
}

export type { MessageKey };
