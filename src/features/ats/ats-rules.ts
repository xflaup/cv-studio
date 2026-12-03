import type { ATSCategoryId, ATSRuleDefinition, ATSRuleId } from "./ats-types";

export const ATS_CATEGORY_ORDER: ATSCategoryId[] = ["structure", "completeness", "content", "readability", "keywords"];

export const ATS_CATEGORY_WEIGHTS: Record<ATSCategoryId, number> = {
  structure: 25,
  completeness: 25,
  content: 20,
  readability: 20,
  keywords: 10,
};

// Every deduction is explicit. Repeated instances of one rule are capped so
// a CV with many entries is not punished without limit for the same issue.
export const ATS_RULES: Record<ATSRuleId, ATSRuleDefinition> = {
  name_missing: { category: "structure", severity: "critical", penalty: 50, maximumPenalty: 50 },
  contact_missing: { category: "structure", severity: "critical", penalty: 50, maximumPenalty: 50 },
  email_invalid: { category: "structure", severity: "warning", penalty: 20, maximumPenalty: 20 },
  phone_invalid: { category: "structure", severity: "warning", penalty: 15, maximumPenalty: 15 },
  contact_incomplete: { category: "structure", severity: "suggestion", penalty: 8, maximumPenalty: 8 },
  work_optional: { category: "structure", severity: "suggestion", penalty: 0, maximumPenalty: 0 },
  education_optional: { category: "structure", severity: "suggestion", penalty: 0, maximumPenalty: 0 },
  profile_missing: { category: "completeness", severity: "suggestion", penalty: 12, maximumPenalty: 12 },
  profile_short: { category: "content", severity: "suggestion", penalty: 5, maximumPenalty: 5 },
  profile_generic: { category: "content", severity: "suggestion", penalty: 6, maximumPenalty: 6 },
  work_description_missing: { category: "completeness", severity: "warning", penalty: 6, maximumPenalty: 18 },
  work_description_short: { category: "content", severity: "suggestion", penalty: 4, maximumPenalty: 12 },
  education_incomplete: { category: "completeness", severity: "warning", penalty: 5, maximumPenalty: 15 },
  dates_missing: { category: "completeness", severity: "suggestion", penalty: 3, maximumPenalty: 9 },
  skills_missing: { category: "completeness", severity: "suggestion", penalty: 12, maximumPenalty: 12 },
  certificate_incomplete: { category: "completeness", severity: "suggestion", penalty: 3, maximumPenalty: 9 },
  language_incomplete: { category: "completeness", severity: "suggestion", penalty: 2, maximumPenalty: 6 },
  no_measurable_achievement: { category: "content", severity: "suggestion", penalty: 3, maximumPenalty: 3 },
  paragraph_too_long: { category: "content", severity: "suggestion", penalty: 4, maximumPenalty: 12 },
  duplicate_content: { category: "content", severity: "warning", penalty: 5, maximumPenalty: 10 },
  long_unbroken_string: { category: "readability", severity: "warning", penalty: 6, maximumPenalty: 12 },
  special_symbols: { category: "readability", severity: "suggestion", penalty: 4, maximumPenalty: 4 },
  multicolumn_layout: { category: "readability", severity: "suggestion", penalty: 6, maximumPenalty: 6 },
  photo_used: { category: "readability", severity: "suggestion", penalty: 2, maximumPenalty: 2 },
  small_body_text: { category: "readability", severity: "suggestion", penalty: 5, maximumPenalty: 5 },
  keywords_sparse: { category: "keywords", severity: "suggestion", penalty: 6, maximumPenalty: 6 },
  cv_short: { category: "content", severity: "suggestion", penalty: 4, maximumPenalty: 4 },
  cv_long_context: { category: "content", severity: "suggestion", penalty: 0, maximumPenalty: 0 },
};
