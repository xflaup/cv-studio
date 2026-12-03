import type { CV } from "@/lib/cv-types";
import { extractRequirements } from "./requirement-extractor";
import { matchRequirements } from "./requirement-matcher";
import { calculateMatchingScore } from "./matching-score";
import type { MatchState, MatchingReport } from "./job-matching-types";

export function analyzeJobMatch(cv: CV, description: string): MatchingReport {
  const requirements = extractRequirements(description);
  const matches = matchRequirements(cv, requirements);
  const counts: Record<MatchState, number> = { matched: 0, partial: 0, notFound: 0, uncertain: 0 };
  for (const match of matches) counts[match.state] += 1;
  return { requirements: matches, score: calculateMatchingScore(matches), counts };
}
