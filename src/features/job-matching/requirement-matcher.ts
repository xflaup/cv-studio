import type { CV } from "@/lib/cv-types";
import { normalizeATSText } from "../ats/ats-utils";
import { recommendationFor } from "./recommendation-generator";
import { REQUIREMENT_DICTIONARY } from "./matching-dictionaries";
import type { CVEvidence, MatchExplanation, MatchState, Requirement, RequirementMatch } from "./job-matching-types";

const phraseText = (value: string) => normalizeATSText(value).replace(/(?<=[\p{L}\p{N}])[.,;:!?](?=\s|$)/gu, " ").replace(/\s+/g, " ").trim();
const hasPhrase = (text: string, phrase: string): boolean => {
  const haystack = ` ${phraseText(text)} `;
  return haystack.includes(` ${phraseText(phrase)} `);
};
const exactLevel = (value: string, required?: string) => {
  if (!required) return true;
  const rank: Record<string, number> = { a1: 1, beginner: 1, beginnerish: 1, a2: 2, b1: 3, intermediate: 3, b2: 4, advanced: 5, c1: 5, fluent: 6, c2: 6, native: 7, professional: 7 };
  const requiredRank = rank[normalizeATSText(required)];
  const match = value.match(/\b(A1|A2|B1|B2|C1|C2|beginner|intermediate|advanced|fluent|native|professional)\b/iu);
  if (!match || !requiredRank) return false;
  return (rank[normalizeATSText(match[0])] ?? 0) >= requiredRank;
};

export function collectCVEvidence(cv: CV): CVEvidence[] {
  const evidence: CVEvidence[] = [];
  const add = (section: CVEvidence["section"], text: string) => { if (text.trim()) evidence.push({ section, text: text.trim() }); };
  if (cv.visibility.profile) add("profile", cv.profile);
  if (cv.visibility.experience) cv.experience.forEach(entry => add("experience", Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value).filter(Boolean).join(" · ")));
  if (cv.visibility.education) cv.education.forEach(entry => add("education", Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value).filter(Boolean).join(" · ")));
  if (cv.visibility.skills) cv.skills.forEach(skill => add("skills", [skill.name, skill.category, skill.level].filter(Boolean).join(" · ")));
  if (cv.visibility.languages) cv.languages.forEach(language => add("languages", Object.entries(language).filter(([key]) => key !== "id").map(([, value]) => value).filter(Boolean).join(" · ")));
  if (cv.visibility.certifications) cv.certifications.forEach(entry => add("certifications", Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value).filter(Boolean).join(" · ")));
  if (cv.visibility.awards) cv.awards.forEach(entry => add("awards", Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value).filter(Boolean).join(" · ")));
  if (cv.visibility.interests) cv.interests.forEach(entry => add("interests", Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value).filter(Boolean).join(" · ")));
  if (cv.visibility.drivingLicense) add("drivingLicense", cv.drivingLicense.join(" · "));
  return evidence;
}

function decide(requirement: Requirement, cv: CV, evidence: CVEvidence[]): { state: MatchState; evidence: CVEvidence[]; explanation: MatchExplanation } {
  if (requirement.uncertain) return { state: "uncertain", evidence: [], explanation: "cannot-assess" };
  const aliases = REQUIREMENT_DICTIONARY.find(item => item.canonical === requirement.canonical)?.aliases ?? [];
  const terms = [requirement.canonical, ...aliases];
  const matches = evidence.filter(item => terms.some(term => hasPhrase(item.text, term)));
  if (requirement.group === "languages" && matches.length && requirement.level) {
    const levelMatch = matches.filter(item => exactLevel(item.text, requirement.level));
    if (levelMatch.length) return { state: "matched", evidence: levelMatch, explanation: "clear-evidence" };
    return { state: "partial", evidence: matches, explanation: "related-evidence" };
  }
  if (requirement.group === "experience" && /\d+ years of experience/.test(requirement.canonical)) {
    const yearCount = Number(requirement.canonical.match(/\d+/)?.[0] ?? 0);
    const explicit = evidence.filter(item => item.section === "experience" && [...item.text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/giu)].some(match => Number(match[1]) >= yearCount));
    if (explicit.length) return { state: "matched", evidence: explicit, explanation: "clear-evidence" };
    const related = evidence.filter(item => item.section === "experience");
    if (related.length) return { state: "partial", evidence: related.slice(0, 2), explanation: "related-evidence" };
  }
  if (matches.length) return { state: "matched", evidence: matches, explanation: "clear-evidence" };
  const relatedTerms = REQUIREMENT_DICTIONARY.find(item => item.canonical === requirement.canonical)?.related ?? [];
  const relatedMatches = evidence.filter(item => relatedTerms.some(term => hasPhrase(item.text, term)));
  if (relatedMatches.length) return { state: "partial", evidence: relatedMatches, explanation: "related-evidence" };
  if (requirement.group === "education" && evidence.some(item => item.section === "education")) return { state: "partial", evidence: evidence.filter(item => item.section === "education").slice(0, 2), explanation: "related-evidence" };
  if (requirement.group === "experience" && evidence.some(item => item.section === "experience")) return { state: "partial", evidence: evidence.filter(item => item.section === "experience").slice(0, 2), explanation: "related-evidence" };
  return { state: "notFound", evidence: [], explanation: "no-evidence" };
}

export function matchRequirements(cv: CV, requirements: Requirement[]): RequirementMatch[] {
  const evidence = collectCVEvidence(cv);
  return requirements.map(requirement => {
    const decision = decide(requirement, cv, evidence);
    return { ...requirement, ...decision, recommendation: recommendationFor(decision.state) };
  });
}
