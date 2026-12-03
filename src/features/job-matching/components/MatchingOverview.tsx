"use client";

import type { Language } from "@/lib/cv-types";
import { getJobMatchingCopy } from "@/lib/i18n";
import type { MatchingReport } from "../job-matching-types";

type Props = { report: MatchingReport; language: Language; title: string; company: string };
export default function MatchingOverview({ report, language, title, company }: Props) {
  const labels = getJobMatchingCopy(language);
  const interpretation = report.score.score === null ? labels.noScore : report.score.score >= 90 ? labels.veryStrong : report.score.score >= 75 ? labels.good : report.score.score >= 60 ? labels.moderate : labels.limited;
  return <section className="matching-overview">
    <div className="matching-overview-title"><div><p className="kicker">{labels.reportTitle}</p><h2>{title || labels.title}{company ? ` · ${company}` : ""}</h2></div>{report.score.score !== null && <div className="matching-score" role="meter" aria-label={labels.scoreLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={report.score.score}><strong>{report.score.score}</strong><span>/ 100</span></div>}</div>
    <h3>{interpretation}</h3>
    {report.score.reason && <p className="matching-no-score">{report.score.reason === "no-requirements" ? labels.noRequirements : labels.onlyUncertain}</p>}
    <div className="matching-count-grid">{(["matched", "partial", "notFound", "uncertain"] as const).map(state => <div key={state}><strong>{report.counts[state]}</strong><span>{labels[state]}</span></div>)}<div><strong>{report.requirements.length}</strong><span>{labels.total}</span></div></div>
    {report.score.excludedUncertain > 0 && <p className="matching-excluded">{report.score.excludedUncertain} {labels.excluded}</p>}
    <p className="matching-disclaimer">{labels.notPrediction}</p>
  </section>;
}
