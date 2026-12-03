"use client";

import type { Language, SectionKey } from "@/lib/cv-types";
import { getJobMatchingCopy } from "@/lib/i18n";
import type { RequirementGroupId, RequirementMatch } from "../job-matching-types";
import RequirementFinding from "./RequirementFinding";

type Props = { group: RequirementGroupId; matches: RequirementMatch[]; language: Language; onNavigate: (section: SectionKey) => void };
export default function RequirementGroup({ group, matches, language, onNavigate }: Props) {
  const labels = getJobMatchingCopy(language);
  if (!matches.length) return null;
  return <section className="matching-requirement-group"><h3>{labels.group[group]} <span>{matches.length}</span></h3><div className="matching-requirement-list">{matches.map(item => <RequirementFinding key={item.id} item={item} language={language} onNavigate={onNavigate} />)}</div></section>;
}
