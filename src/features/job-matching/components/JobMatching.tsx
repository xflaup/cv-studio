"use client";

import { useState, type FormEvent } from "react";
import type { ApplicationLanguage, CV, SectionKey } from "@/lib/cv-types";
import { getJobMatchingCopy } from "@/lib/i18n";
import { REQUIREMENT_GROUPS } from "../matching-dictionaries";
import { analyzeJobMatch } from "../matching-engine";
import type { MatchingReport } from "../job-matching-types";
import JobDescriptionInput from "./JobDescriptionInput";
import MatchingOverview from "./MatchingOverview";
import RequirementGroup from "./RequirementGroup";

type Props = { cv: CV; appLanguage: ApplicationLanguage; onReturnToEditor: () => void; onNavigateToSection: (section: SectionKey) => void };

export default function JobMatching({ cv, appLanguage, onReturnToEditor, onNavigateToSection }: Props) {
  const labels = getJobMatchingCopy(appLanguage);
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [report, setReport] = useState<MatchingReport | null>(null);

  function runAnalysis() {
    if (!description.trim()) { setError(labels.emptyError); setReport(null); return; }
    try { setReport(analyzeJobMatch(cv, description)); setError(""); }
    catch { setError(labels.longError); setReport(null); }
  }
  function handleAnalyze(event: FormEvent<HTMLFormElement>) { event.preventDefault(); runAnalysis(); }
  function clearAll() { setTitle(""); setCompany(""); setDescription(""); setError(""); setReport(null); }
  function editDescription() { document.getElementById("job-description-input")?.scrollIntoView({ behavior: "smooth", block: "center" }); document.getElementById("job-description-input")?.focus(); }

  return <main className="job-matching-page">
    <header className="job-matching-heading"><div><p className="kicker">CVMAKER</p><h1>{labels.title}</h1><p>{labels.description}</p></div><div className="job-matching-heading-actions"><button className="button-secondary" type="button" onClick={onReturnToEditor}>{labels.returnEditor}</button>{report && <button className="button-secondary" type="button" onClick={clearAll}>{labels.clearAnalysis}</button>}</div></header>
    <p className="job-matching-privacy">{labels.privacy}</p>
    <div id="job-input-panel"><JobDescriptionInput language={appLanguage} title={title} company={company} description={description} error={error} onTitle={setTitle} onCompany={setCompany} onDescription={value => { setDescription(value); setReport(null); }} onError={setError} onAnalyze={handleAnalyze} onClear={clearAll} /></div>
    {report && <section className="matching-results" aria-live="polite">
      <div className="matching-result-actions"><button className="button-secondary" type="button" onClick={editDescription}>{labels.edit}</button><button className="button-primary" type="button" onClick={runAnalysis}>{labels.analyzeAgain}</button></div>
      <MatchingOverview report={report} language={appLanguage} title={title} company={company} />
      {report.requirements.length > 0 && <div className="matching-groups">{REQUIREMENT_GROUPS.map(group => <RequirementGroup key={group} group={group} matches={report.requirements.filter(item => item.group === group)} language={appLanguage} onNavigate={onNavigateToSection} />)}</div>}
    </section>}
    <footer className="ats-footer"><p>{labels.notPrediction}</p><span>{labels.runAgainHint}</span></footer>
  </main>;
}

