"use client";

import { useState } from "react";
import type { ApplicationLanguage, CV } from "@/lib/cv-types";
import { getATSCopy } from "@/lib/i18n";
import { analyzeCV } from "./ats-analyzer";
import type { ATSSectionReference } from "./ats-types";

type Props = { cv: CV; appLanguage: ApplicationLanguage; onReturnToEditor: () => void; onNavigateToSection: (section: ATSSectionReference) => void };

export default function ATSChecker({ cv, appLanguage, onReturnToEditor, onNavigateToSection }: Props) {
  const [runCount, setRunCount] = useState(0);
  const result = analyzeCV(cv);
  const labels = getATSCopy(appLanguage);
  const interpretation = result.score >= 85 ? labels.strong : result.score >= 65 ? labels.good : labels.improve;
  return <main className="ats-page" data-analysis-run={runCount}>
    <header className="ats-heading"><div><p className="kicker">CVMAKER</p><h1>{labels.title}</h1><p>{labels.description}</p></div><div className="ats-heading-actions"><button className="button-secondary" onClick={onReturnToEditor}>{labels.returnEditor}</button><button className="button-primary" onClick={() => setRunCount(value => value + 1)}>{labels.runAgain}</button></div></header>
    <p className="ats-privacy">{labels.privacy}</p>
    <section className="ats-overview" aria-labelledby="ats-overview-title"><h2 id="ats-overview-title">{labels.overview}</h2><div className="ats-overview-grid"><div className="ats-score-card"><div className="ats-score-ring" style={{ background: `conic-gradient(#7652a5 ${result.score}%, #e9e4ec 0)` }} role="meter" aria-label={labels.score} aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.score}><strong>{result.score}</strong><span>/ 100</span></div><div><h3>{interpretation}</h3><p>{labels.score}</p><small>{result.wordCount} {labels.words}</small></div></div><div className="ats-severity-counts"><div><strong>{result.summary.critical}</strong><span>{labels.critical}</span></div><div><strong>{result.summary.warnings}</strong><span>{labels.warnings}</span></div><div><strong>{result.summary.suggestions}</strong><span>{labels.suggestions}</span></div></div></div></section>
    <section className="ats-categories"><h2>{labels.categories}</h2><div className="ats-category-grid">{result.categories.map(category => <article className="ats-category-card" key={category.id}><div><strong>{labels.category[category.id]}</strong><span>{category.score}/100</span></div><div className="ats-progress" aria-hidden="true"><i style={{ width: `${category.score}%` }} /></div><small>{category.findings.length} {labels.findings.toLowerCase()}</small></article>)}</div></section>
    <section className="ats-findings"><h2>{labels.findings}</h2>{result.categories.map(category => <section className="ats-finding-group" key={category.id}><h3>{labels.category[category.id]} <span>{category.findings.length}</span></h3>{category.findings.length === 0 ? <p className="ats-empty">{labels.noFindings}</p> : category.findings.map(finding => { const copy = labels.rules[finding.ruleId]; return <article className={`ats-finding ats-${finding.severity}`} key={finding.id}><div className="ats-finding-top"><strong>{copy.title}</strong><span>{labels.severity[finding.severity]}</span></div><p>{copy.explanation}</p><p className="ats-recommendation">{copy.recommendation}</p>{finding.sectionRef && <button type="button" className="ats-section-link" onClick={() => onNavigateToSection(finding.sectionRef!)}>{labels.viewSection}: {labels.section[finding.sectionRef]}</button>}</article>; })}</section>)}</section>
    <section className="ats-keywords"><h2>{labels.keywords}</h2>{result.keywords.length ? <ul>{result.keywords.map(item => <li key={`${item.group}:${item.term}`}>{item.term}</li>)}</ul> : <p>{labels.noKeywords}</p>}</section>
    <footer className="ats-footer"><p>{labels.heuristic}</p></footer>
  </main>;
}
