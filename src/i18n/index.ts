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
  return { lang, t: (key, vars) => translate(lang, key, vars) };
}

export type { MessageKey };
