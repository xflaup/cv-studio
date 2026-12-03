import { isLanguage, type Language } from "./cv-types";

export const APPLICATION_LANGUAGE_KEY = "cvmaker-app-language";
export type PreferenceStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export function loadApplicationLanguage(storage: Pick<PreferenceStorage, "getItem">): Language {
  const stored = storage.getItem(APPLICATION_LANGUAGE_KEY);
  return isLanguage(stored) ? stored : "en";
}
export function saveApplicationLanguage(storage: Pick<PreferenceStorage, "setItem">, language: Language): void {
  storage.setItem(APPLICATION_LANGUAGE_KEY, language);
}
