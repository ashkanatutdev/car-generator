// Interface copy, one file per language under ./locales (the assembly manual stays in English).
// The language comes from Atomm (atomm.app.getLocale), read once at start; English fills any gap.
import { en, type Dict, type PartName, type UiKey } from './locales/en';
import { zh } from './locales/zh';
import { zhHant } from './locales/zh-hant';
import { de } from './locales/de';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { it } from './locales/it';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { ru } from './locales/ru';
import { uk } from './locales/uk';
import { sl } from './locales/sl';
import { th } from './locales/th';
import { pl } from './locales/pl';
import { cs } from './locales/cs';
import { id } from './locales/id';
import { vi } from './locales/vi';
import { ptBR } from './locales/pt-BR';

export type { Dict, UiKey };
export type Lang = 'en' | 'zh' | 'zh-hant' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'ko' | 'ru' | 'uk' | 'sl' | 'th' | 'pl' | 'cs' | 'id' | 'vi' | 'pt-BR';
type Vars = Record<string, string | number>;

export const DICTIONARIES: Record<Lang, Dict> = {
  en, zh, 'zh-hant': zhHant, de, es, fr, it, ja, ko, ru, uk, sl, th, pl, cs, id, vi, 'pt-BR': ptBR,
};
// Traditional Chinese under its region codes too; any Portuguese as Brazilian Portuguese
const ALIASES: Record<string, Lang> = {
  'zh-tw': 'zh-hant', 'zh-hk': 'zh-hant', 'zh-mo': 'zh-hant', 'zh-hans': 'zh', 'zh-cn': 'zh',
  'pt': 'pt-BR', 'pt-br': 'pt-BR', 'pt-pt': 'pt-BR',
};
// codes in any case: pt-BR, pt-br and PT-BR all match
const BY_LOWER = Object.fromEntries(Object.keys(DICTIONARIES).map((k) => [k.toLowerCase(), k as Lang])) as Record<string, Lang>;

let lang: Lang = 'en';
let current: Dict = en;

export function resolveLang(code: string): Lang {
  const c = String(code || 'en').trim().toLowerCase().replaceAll('_', '-');
  if (c in BY_LOWER) return BY_LOWER[c];
  if (c in ALIASES) return ALIASES[c];
  const base = c.split('-')[0];
  return BY_LOWER[base] ?? ALIASES[base] ?? 'en';
}

export function setLocale(code: string) {
  lang = resolveLang(code);
  current = DICTIONARIES[lang];
}
export const getLang = () => lang;

export const fill = (s: string, vars?: Vars) => {
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
};

/** interface copy */
export const t = (key: UiKey, vars?: Vars) => fill(current.ui[key] ?? en.ui[key], vars);

/** a car's name and the real car it is drawn after */
export function carText(id: string, d: Dict = current) {
  const own = d.cars[id], base = en.cars[id];
  return {
    name: (fallback: string) => own?.name ?? base?.name ?? fallback,
    style: (fallback: string) => own?.style ?? base?.style ?? fallback,
  };
}
export const sizeLabel = (d: Dict = current) => d.sizeLength ?? en.sizeLength;
export const optionName = (key: string, fallback: string, d: Dict = current) => d.options[key] ?? en.options[key] ?? fallback;
export const paintName = (key: string, fallback: string, d: Dict = current) => d.paint[key] ?? en.paint[key] ?? fallback;

/** a part name as the cars write it (English) in the given language */
export function partName(name: string, d: Dict = current) {
  if (d === en) return name;
  const own = d.parts[name];
  if (own) return own;
  // "Left front fender": the base part in the language's pattern for a left or right part
  const m = /^(Left|Right) (.+)$/.exec(name);
  if (m) {
    const b = m[2].charAt(0).toUpperCase() + m[2].slice(1);
    return fill(m[1] === 'Left' ? d.side.left : d.side.right, { p: d.parts[b] ?? b });
  }
  return name;
}

export const materialName = (id: string, d: Dict = current) => (d.materials as Record<string, string>)[id] ?? id;
export const finishName = (id: string, fallback: string, d: Dict = current) => (d.finishes as Record<string, string>)[id] ?? fallback;

export type { PartName };
