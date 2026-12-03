import type { MatchScore, RequirementImportance, RequirementMatch } from "./job-matching-types";

// Required / preferred / unspecified requirements receive 70% / 20% / 10%.
// Missing groups' weight is redistributed in proportion to the base weights of
// groups that exist. Within each group, all requirements receive equal weight.
// Uncertain items are excluded from both numerator and denominator.
const BASE: Record<RequirementImportance, number> = { required: 70, preferred: 20, unspecified: 10 };
const VALUE = { matched: 1, partial: 0.5, notFound: 0 } as const;

export function calculateMatchingScore(matches: RequirementMatch[]): MatchScore {
  if (matches.length === 0) return { score: null, eligibleRequirements: 0, excludedUncertain: 0, reason: "no-requirements" };
  const eligible = matches.filter(item => item.state !== "uncertain");
  const excludedUncertain = matches.length - eligible.length;
  if (eligible.length === 0) return { score: null, eligibleRequirements: 0, excludedUncertain, reason: "only-uncertain" };
  const activeImportance = new Set(matches.map(item => item.importance));
  const baseTotal = [...activeImportance].reduce((sum, item) => sum + BASE[item], 0);
  const weights = new Map([...activeImportance].map(item => [item, BASE[item] * (100 / baseTotal)]));
  let numerator = 0, denominator = 0;
  for (const importance of activeImportance) {
    const group = matches.filter(item => item.importance === importance);
    const groupEligible = group.filter(item => item.state !== "uncertain");
    if (!groupEligible.length) continue;
    const perRequirementWeight = (weights.get(importance) ?? 0) / group.length;
    for (const item of groupEligible) {
      const weight = perRequirementWeight;
      denominator += weight;
      numerator += weight * (item.state === "matched" || item.state === "partial" || item.state === "notFound" ? VALUE[item.state] : 0);
    }
  }
  return { score: denominator ? Math.round((numerator / denominator) * 100) : null, eligibleRequirements: eligible.length, excludedUncertain, ...(!denominator ? { reason: "only-uncertain" as const } : {}) };
}
