import type { SectionKey } from "@/lib/cv-types";

export type ATSCategoryId = "structure" | "completeness" | "content" | "readability" | "keywords";
export type ATSSeverity = "critical" | "warning" | "suggestion";
export type ATSSectionReference = "personal" | SectionKey;
export type ATSRuleId =
  | "name_missing" | "contact_missing" | "email_invalid" | "phone_invalid" | "contact_incomplete"
  | "work_optional" | "education_optional" | "profile_missing" | "profile_short" | "profile_generic"
  | "work_description_missing" | "work_description_short" | "education_incomplete" | "dates_missing"
  | "skills_missing" | "certificate_incomplete" | "language_incomplete" | "no_measurable_achievement"
  | "paragraph_too_long" | "duplicate_content" | "long_unbroken_string" | "special_symbols"
  | "multicolumn_layout" | "photo_used" | "small_body_text" | "keywords_sparse" | "cv_short" | "cv_long_context";

export type ATSRuleDefinition = {
  category: ATSCategoryId;
  severity: ATSSeverity;
  penalty: number;
  maximumPenalty: number;
};

export type ATSFinding = {
  id: string;
  ruleId: ATSRuleId;
  category: ATSCategoryId;
  severity: ATSSeverity;
  penalty: number;
  sectionRef?: ATSSectionReference;
  fieldRef?: string;
};

export type ATSKeyword = { term: string; group: "technical" | "professional" | "industry" | "languages" };
export type ATSKeywordComparison = { matched: ATSKeyword[]; missing: ATSKeyword[] };

export type ATSCategoryResult = {
  id: ATSCategoryId;
  score: number;
  findings: ATSFinding[];
};

export type ATSAnalysisResult = {
  score: number;
  categories: ATSCategoryResult[];
  findings: ATSFinding[];
  summary: { critical: number; warnings: number; suggestions: number };
  keywords: ATSKeyword[];
  wordCount: number;
  rulesVersion: 1;
};
