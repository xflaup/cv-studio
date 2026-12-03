import type { CV } from "@/lib/cv-types";
import { languageLabels } from "@/lib/i18n";
import { generateAIText } from "../core/ai-service";
import { AIProviderError } from "../core/ai-errors";
import type { TranslationField, TranslationGenerator, TranslationOptions, TranslationResult } from "./translation-types";

const MAX_PART = 6_000;
const MAX_BATCH = 12_000;
const CONTEXT = {
  profile: "professional profile", experience: "work experience description or job title", education: "education description or qualification", awards: "award description or result", interests: "interest name",
};

export function collectTranslatableFields(cv: CV): TranslationField[] {
  const fields: TranslationField[] = [];
  const add = (path: string[], section: keyof typeof CONTEXT, value: string) => { if (value.trim()) fields.push({ id: path.join("."), path, section, sourceText: value }); };
  add(["profile"], "profile", cv.profile);
  cv.experience.forEach((entry, index) => { add(["experience", String(index), "position"], "experience", entry.position ?? ""); add(["experience", String(index), "description"], "experience", entry.description ?? ""); add(["experience", String(index), "achievements"], "experience", entry.achievements ?? ""); });
  cv.education.forEach((entry, index) => { add(["education", String(index), "degree"], "education", entry.degree ?? ""); add(["education", String(index), "description"], "education", entry.description ?? ""); });
  cv.awards.forEach((entry, index) => { add(["awards", String(index), "result"], "awards", entry.result ?? ""); add(["awards", String(index), "description"], "awards", entry.description ?? ""); });
  cv.interests.forEach((entry, index) => add(["interests", String(index), "name"], "interests", entry.name ?? ""));
  return fields;
}

type TextPart = { id: string; fieldId: string; text: string; separatorAfter: string; section: string };
function splitField(field: TranslationField): TextPart[] {
  const parts: TextPart[] = [];
  let rest = field.sourceText, index = 0;
  while (rest.length > MAX_PART) {
    let breakAt = rest.lastIndexOf(" ", MAX_PART);
    if (breakAt < MAX_PART * 0.6) breakAt = MAX_PART;
    let separatorEnd = breakAt;
    while (separatorEnd < rest.length && /\s/u.test(rest[separatorEnd])) separatorEnd++;
    const text = rest.slice(0, breakAt);
    const separatorAfter = rest.slice(breakAt, separatorEnd);
    parts.push({ id: `${field.id}.__part_${++index}`, fieldId: field.id, text, separatorAfter, section: field.section });
    rest = rest.slice(separatorEnd);
  }
  parts.push({ id: index ? `${field.id}.__part_${index + 1}` : field.id, fieldId: field.id, text: rest, separatorAfter: "", section: field.section });
  return parts;
}

function batches(parts: TextPart[]): TextPart[][] {
  const output: TextPart[][] = [];
  let current: TextPart[] = [], length = 0;
  for (const part of parts) {
    if (current.length && length + part.text.length > MAX_BATCH) { output.push(current); current = []; length = 0; }
    current.push(part); length += part.text.length;
  }
  if (current.length) output.push(current);
  return output;
}

function protectedTokens(value: string): string[] {
  return value.match(/(?:https?:\/\/[^\s]+|www\.[^\s]+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[A-Z]{2,}|\b\d+(?:[.,]\d+)*(?:\s?%|\s?(?:€|\$|£))?)/giu) ?? [];
}
function validateProtectedTokens(source: string, translated: string, id: string): void {
  const resultTokens = protectedTokens(translated);
  for (const token of protectedTokens(source)) {
    const at = resultTokens.indexOf(token);
    if (at < 0) throw new AIProviderError("invalid-response", `Translation changed a protected number or link in ${id}.`);
    resultTokens.splice(at, 1);
  }
}
function cvProtectedValues(cv: CV): string[] {
  const values = [cv.personal.name, ...cv.experience.map(row => row.company), ...cv.education.map(row => row.institution), ...cv.skills.map(row => row.name), ...cv.languages.map(row => row.language), ...cv.certifications.flatMap(row => [row.name, row.issuer]), ...cv.awards.flatMap(row => [row.name, row.organizer])];
  return [...new Set(values.filter(value => value && value.trim().length >= 2))].sort((a, b) => b.length - a.length);
}
function protectValues(text: string, protectedValues: string[], replacements: Map<string, string>): string {
  let protectedText = text;
  for (const value of protectedValues) {
    if (!protectedText.includes(value)) continue;
    let placeholder = replacements.get(value);
    if (!placeholder) { placeholder = `ZXQPROTECTED${String(replacements.size + 1).padStart(4, "0")}QXZ`; replacements.set(value, placeholder); }
    protectedText = protectedText.split(value).join(placeholder);
  }
  return protectedText;
}
function validatePlaceholders(source: string, translated: string): void {
  const expected = source.match(/ZXQPROTECTED\d{4}QXZ/gu) ?? [];
  const actual = translated.match(/ZXQPROTECTED\d{4}QXZ/gu) ?? [];
  const expectedSorted = expected.sort(), actualSorted = actual.sort();
  if (expectedSorted.length !== actualSorted.length || expectedSorted.some((token, index) => token !== actualSorted[index])) throw new AIProviderError("invalid-response", "Translation changed a protected company, institution or proper name.");
}
function validateBatch(raw: string, expected: TextPart[]): Map<string, string> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new AIProviderError("invalid-response", "Translation response was not valid JSON."); }
  if (!parsed || typeof parsed !== "object" || Object.keys(parsed).some(key => key !== "translations") || !Array.isArray((parsed as { translations?: unknown }).translations)) throw new AIProviderError("invalid-response", "Translation response has an invalid structure.");
  const rows = (parsed as { translations: unknown[] }).translations;
  const expectedIds = new Set(expected.map(part => part.id));
  const translated = new Map<string, string>();
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new AIProviderError("invalid-response", "Translation response contains an invalid entry.");
    const value = row as Record<string, unknown>;
    if (Object.keys(value).length !== 2 || typeof value.id !== "string" || typeof value.text !== "string" || !expectedIds.has(value.id) || translated.has(value.id)) throw new AIProviderError("invalid-response", "Translation response contains unexpected or duplicate fields.");
    if (!value.text.trim()) throw new AIProviderError("invalid-response", `Translation is empty for ${value.id}.`);
    translated.set(value.id, value.text);
  }
  if (translated.size !== expected.length) throw new AIProviderError("invalid-response", "Translation response omitted one or more requested fields.");
  return translated;
}

function setWhitelistedField(cv: CV, field: TranslationField, text: string): void {
  const [section, rawIndex, key] = field.path;
  if (section === "profile" && field.path.length === 1) { cv.profile = text; return; }
  if (!["experience", "education", "awards", "interests"].includes(section) || !/^\d+$/.test(rawIndex ?? "")) throw new AIProviderError("invalid-response", "Translation field is outside the allowed CV field list.");
  const rows = cv[section as "experience" | "education" | "awards" | "interests"];
  const row = rows[Number(rawIndex)];
  const allowedFields: Record<string, string[]> = { experience: ["position", "description", "achievements"], education: ["degree", "description"], awards: ["result", "description"], interests: ["name"] };
  if (!row || !(allowedFields[section] ?? []).includes(key ?? "")) throw new AIProviderError("invalid-response", "Translation field is outside the allowed CV field list.");
  row[key] = text;
}

export async function translateCV(source: CV, options: Omit<TranslationOptions, "sourceLanguage" | "fields">): Promise<TranslationResult> {
  const fields = collectTranslatableFields(source);
  return translateFieldsToCV(source, fields, { ...options, sourceLanguage: source.language });
}

export async function translateFieldsToCV(source: CV, fields: TranslationField[], options: Omit<TranslationOptions, "fields">): Promise<TranslationResult> {
  if (options.targetLanguage === options.sourceLanguage) throw new AIProviderError("invalid-config", "Choose a target language different from the source language.");
  const allowlisted = collectTranslatableFields(source);
  const allowlistById = new Map(allowlisted.map(field => [field.id, field]));
  if (fields.some(field => { const allowed = allowlistById.get(field.id); return !allowed || allowed.path.join("/") !== field.path.join("/") || allowed.sourceText !== field.sourceText; })) throw new AIProviderError("invalid-config", "Translation fields do not match the source CV allowlist.");
  const protectedValues = cvProtectedValues(source);
  const replacements = new Map<string, string>();
  const preparedFields = fields.map(field => ({ ...field, sourceText: protectValues(field.sourceText, protectedValues, replacements) }));
  const parts = preparedFields.flatMap(splitField);
  const requestBatches = batches(parts);
  const translate = options.generate ?? generateAIText as TranslationGenerator;
  const translations = new Map<string, string>();
  let done = 0;
  for (const batch of requestBatches) {
    if (options.signal?.aborted) throw new AIProviderError("cancelled", "The request was cancelled.");
    const targetName = languageLabels[options.targetLanguage].native;
    const sourceName = languageLabels[options.sourceLanguage].native;
    const prompt = `Translate each supplied field from ${sourceName} to ${targetName}. Preserve every fact, expertise level, URL, email, number, date, and identifier exactly. Keep every ZXQPROTECTED0000QXZ-style token exactly as written; never translate, remove, or duplicate it. Do not invent experience, exaggerate qualifications, remove important information, change numerical facts, or shorten content. Translate only natural-language text. Return exactly one JSON object with the shape {"translations":[{"id":"the supplied id","text":"translated text"}]}. Include every supplied id exactly once; include no other keys or fields.\n\nFields:\n${JSON.stringify(batch.map(part => ({ id: part.id, context: CONTEXT[part.section as keyof typeof CONTEXT], text: part.text })))}`;
    const system = "You are a professional CV translator. Follow the supplied structured response contract exactly. Never invent or embellish candidate facts.";
    let raw: string;
    try { raw = await translate(options.config, { system, prompt, json: true, signal: options.signal, timeoutMs: 120_000 }); }
    catch (error) { if (options.signal?.aborted) throw new AIProviderError("cancelled", "The request was cancelled."); throw error; }
    const batchResult = validateBatch(raw, batch);
    for (const part of batch) {
      const text = batchResult.get(part.id)!;
      validatePlaceholders(part.text, text);
      validateProtectedTokens(part.text, text, part.fieldId);
      translations.set(part.id, text + part.separatorAfter);
      done++;
      options.onProgress?.({ done, total: parts.length });
    }
  }
  if (translations.size !== parts.length) throw new AIProviderError("invalid-response", "Translation did not complete all text parts.");
  const combined = new Map<string, string>();
  for (const part of parts) combined.set(part.fieldId, (combined.get(part.fieldId) ?? "") + translations.get(part.id));
  const translated = structuredClone(source);
  for (const field of fields) {
    const value = combined.get(field.id);
    if (typeof value !== "string") throw new AIProviderError("invalid-response", `Translation missing for ${field.id}.`);
    let restored = value;
    for (const [protectedValue, placeholder] of replacements) restored = restored.split(placeholder).join(protectedValue);
    setWhitelistedField(translated, field, restored);
  }
  translated.language = options.targetLanguage;
  return { cv: translated, translatedFields: fields.length };
}
