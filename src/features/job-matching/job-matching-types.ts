import type { Language, SectionKey } from "@/lib/cv-types";

export type RequirementGroupId = "technical" | "experience" | "education" | "languages" | "softSkills" | "other";
export type RequirementImportance = "required" | "preferred" | "unspecified";
export type MatchState = "matched" | "partial" | "notFound" | "uncertain";
export type MatchExplanation = "clear-evidence" | "related-evidence" | "no-evidence" | "cannot-assess";
export type Requirement = {
  id: string;
  canonical: string;
  group: RequirementGroupId;
  importance: RequirementImportance;
  wording: string;
  sourceExcerpt: string;
  uncertain: boolean;
  level?: string;
};
export type CVEvidence = { section: SectionKey | "personal"; text: string; related?: boolean };
export type RequirementMatch = Requirement & { state: MatchState; evidence: CVEvidence[]; explanation: MatchExplanation; recommendation: MatchState };
export type MatchScore = { score: number | null; eligibleRequirements: number; excludedUncertain: number; reason?: "no-requirements" | "only-uncertain" };
export type MatchingReport = { requirements: RequirementMatch[]; score: MatchScore; counts: Record<MatchState, number> };
export type JobMatchingLanguage = Language;
