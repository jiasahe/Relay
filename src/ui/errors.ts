/** Turns server error codes into plain-language messages (both languages). Unknown codes get a generic message. */
import { DICTS } from './i18n';
type T = (k: string, p?: Record<string, string | number>) => string;
export function errorText(t: T, code?: string): string {
  return code && `err.${code}` in DICTS.en ? t(`err.${code}`) : t('err.generic');
}
