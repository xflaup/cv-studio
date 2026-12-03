import type { ATSCategoryId, ATSFinding } from "./ats-types";
import { ATS_CATEGORY_ORDER, ATS_CATEGORY_WEIGHTS, ATS_RULES } from "./ats-rules";

export function scoreFindings(findings: ATSFinding[]) {
  const categories = ATS_CATEGORY_ORDER.map(id => {
    const categoryFindings = findings.filter(item => item.category === id);
    const deductions = new Map<string, number>();
    for (const finding of categoryFindings) deductions.set(finding.ruleId, Math.min(ATS_RULES[finding.ruleId].maximumPenalty, (deductions.get(finding.ruleId) ?? 0) + finding.penalty));
    const score = Math.max(0, 100 - [...deductions.values()].reduce((sum, value) => sum + value, 0));
    return { id, score, findings: categoryFindings };
  });
  const weighted = categories.reduce((sum, category) => sum + category.score * ATS_CATEGORY_WEIGHTS[category.id as ATSCategoryId], 0) / 100;
  return { categories, score: Math.round(weighted) };
}
