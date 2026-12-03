"use client";

import type { MatchState, RequirementMatch } from "../job-matching-types";
import type { Language, SectionKey } from "@/lib/cv-types";
import { getJobMatchingCopy } from "@/lib/i18n";

const targetSection: Record<RequirementMatch["group"], SectionKey> = { technical: "skills", experience: "experience", education: "education", languages: "languages", softSkills: "profile", other: "profile" };
type Props = { item: RequirementMatch; language: Language; onNavigate: (section: SectionKey) => void };

export default function RequirementFinding({ item, language, onNavigate }: Props) {
  const labels = getJobMatchingCopy(language);
  const statusLabel: Record<MatchState, string> = { matched: labels.matched, partial: labels.partial, notFound: labels.notFound, uncertain: labels.uncertain };
  return <article className={`job-requirement job-${item.state}`}>
    <div className="job-requirement-head"><h4>{item.canonical}{item.level ? ` · ${item.level}` : ""}</h4><div className="job-badges"><span className={`job-importance importance-${item.importance}`}>{labels[item.importance]}</span><span className={`job-state state-${item.state}`}>{statusLabel[item.state]}</span></div></div>
    <p>{labels.explanation[item.explanation]}</p>
    <blockquote><strong>{labels.source}:</strong> {item.sourceExcerpt}</blockquote>
    {item.evidence.length > 0 ? <div className="job-evidence"><strong>{labels.evidence}</strong>{item.evidence.slice(0, 3).map((evidence, index) => <p key={`${evidence.section}-${index}`}><span>{labels.sectionName[evidence.section]}</span> — {evidence.text}</p>)}</div> : <p className="job-no-evidence">{labels.noEvidence}</p>}
    <p className="job-recommendation">{labels.recommendation[item.recommendation]}</p>
    <button className="ats-section-link" type="button" onClick={() => onNavigate(targetSection[item.group])}>{labels.section}: {labels.sectionName[targetSection[item.group]]}</button>
  </article>;
}
