import type { CV, Language } from "@/lib/cv-types";
import type { AIProviderConfig } from "../core/ai-types";

export type TranslationField = { id: string; path: string[]; section: string; sourceText: string };
export type TranslationProgress = { done: number; total: number };
export type TranslationResult = { cv: CV; translatedFields: number };
export type TranslationGenerator = (config: AIProviderConfig, request: { system: string; prompt: string; json?: boolean; signal?: AbortSignal; timeoutMs?: number }) => Promise<string>;
export type TranslationOptions = { sourceLanguage: Language; targetLanguage: Language; fields: TranslationField[]; config: AIProviderConfig; signal?: AbortSignal; onProgress?: (progress: TranslationProgress) => void; generate?: TranslationGenerator };
