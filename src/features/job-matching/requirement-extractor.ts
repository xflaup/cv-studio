import { normalizeATSText } from "../ats/ats-utils";
import { IMPORTANCE_INDICATORS, MAX_JOB_DESCRIPTION_LENGTH, REQUIREMENT_DICTIONARY } from "./matching-dictionaries";
import { parseJobDescription } from "./job-description-parser";
import type { Requirement, RequirementGroupId, RequirementImportance } from "./job-matching-types";

const phraseText = (value: string) => normalizeATSText(value).replace(/(?<=[\p{L}\p{N}])[.,;:!?](?=\s|$)/gu, " ").replace(/\s+/g, " ").trim();
const phraseMatches = (text: string, phrase: string) => {
  const haystack = ` ${phraseText(text)} `;
  const needle = ` ${phraseText(phrase)} `;
  return haystack.includes(needle);
};
function isOnlyPartOfLongerAlias(entryCanonical: string, sentence: string): boolean {
  if (entryCanonical !== "SQL") return false;
  const normalized = ` ${phraseText(sentence)} `;
  return normalized.includes(" postgre sql ") && !normalized.replaceAll(" postgre sql ", " ").includes(" sql ");
}
const classifyImportance = (sentence: string): RequirementImportance => {
  const value = normalizeATSText(sentence);
  const required = IMPORTANCE_INDICATORS.required.some(phrase => phraseMatches(value, phrase));
  const preferred = IMPORTANCE_INDICATORS.preferred.some(phrase => phraseMatches(value, phrase));
  if (required && !preferred) return "required";
  if (preferred && !required) return "preferred";
  return "unspecified";
};
const importanceRank: Record<RequirementImportance, number> = { unspecified: 0, preferred: 1, required: 2 };
function explicitLanguageLevel(sentence: string, aliases: string[]): string | undefined {
  const proficiency = /^(?:\s|\(|:|[-–—])*(?:(?:at\s+)?(?:level|proficiency|úroveň|úrovni|na\s+úrovni)\s*)?(A1|A2|B1|B2|C1|C2|fluent|native|professional|advanced|intermediate|začiatočník|pokročil\w*|plynule)\b/iu;
  for (const alias of aliases) {
    const position = sentence.toLocaleLowerCase().indexOf(alias.toLocaleLowerCase());
    if (position < 0) continue;
    const tail = sentence.slice(position + alias.length, position + alias.length + 36);
    const match = tail.match(proficiency);
    if (match) return match[1];
  }
  return undefined;
}

export function extractRequirements(description: string): Requirement[] {
  if (description.length > MAX_JOB_DESCRIPTION_LENGTH) throw new RangeError(`Job description exceeds ${MAX_JOB_DESCRIPTION_LENGTH} characters.`);
  if (!description.trim()) return [];
  const sentences = parseJobDescription(description);
  const unique = new Map<string, Requirement>();
  const add = (canonical: string, group: RequirementGroupId, sentence: string, sourceExcerpt: string, uncertain = false, level?: string) => {
    const importance = classifyImportance(sentence);
    const id = `${group}:${normalizeATSText(canonical).replace(/\s+/g, "-")}`;
    const existing = unique.get(id);
    if (existing) {
      if (importanceRank[importance] > importanceRank[existing.importance] || (level && !existing.level)) unique.set(id, { ...existing, importance: importanceRank[importance] > importanceRank[existing.importance] ? importance : existing.importance, sourceExcerpt, ...(level ? { level } : {}) });
      return;
    }
    unique.set(id, { id, canonical, group, importance, wording: level ? `${canonical} (${level})` : canonical, sourceExcerpt: sourceExcerpt.slice(0, 260), uncertain, ...(level ? { level } : {}) });
  };
  for (const sentence of sentences) {
    const matchedEntries = REQUIREMENT_DICTIONARY.filter(entry => [entry.canonical, ...entry.aliases].some(alias => phraseMatches(sentence.text, alias)));
    for (const entry of matchedEntries) {
      if (!isOnlyPartOfLongerAlias(entry.canonical, sentence.text)) {
        const level = entry.group === "languages" ? explicitLanguageLevel(sentence.text, [entry.canonical, ...entry.aliases]) : undefined;
        add(entry.canonical, entry.group, sentence.text, sentence.text, false, level);
      }
    }
    for (const match of sentence.text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+)?experience\b/giu)) {
      add(`${match[1]} years of experience`, "experience", sentence.text, sentence.text);
    }
    if (/(?:work authorization|right to work|eligible to work|security clearance|ochota cestovať|oprávnenie pracovať)/iu.test(sentence.text)) {
      const phrase = sentence.text.match(/(?:work authorization|right to work|eligible to work|security clearance|ochota cestovať|oprávnenie pracovať)/iu)?.[0] ?? "Other requirement";
      add(phrase, "other", sentence.text, sentence.text, true);
    }
    const degree = sentence.text.match(/\b(?:bachelor(?:'s)?|master(?:'s)?|ph\.?d\.?|doctorate|bakalársk\w*|magistersk\w*)\b/iu);
    if (degree && !REQUIREMENT_DICTIONARY.some(entry => entry.group === "education" && [entry.canonical, ...entry.aliases].some(alias => phraseMatches(sentence.text, alias)))) {
      add(degree[0], "education", sentence.text, sentence.text);
    }
  }
  return [...unique.values()];
}
