"use client";

import type { ClipboardEvent, FormEvent } from "react";
import type { Language } from "@/lib/cv-types";
import { MAX_JOB_DESCRIPTION_LENGTH } from "../matching-dictionaries";
import { getJobMatchingCopy } from "@/lib/i18n";

type Props = {
  language: Language;
  title: string;
  company: string;
  description: string;
  error: string;
  onTitle: (value: string) => void;
  onCompany: (value: string) => void;
  onDescription: (value: string) => void;
  onError: (value: string) => void;
  onAnalyze: (event: FormEvent<HTMLFormElement>) => void;
  onClear: () => void;
};

export default function JobDescriptionInput({ language, title, company, description, error, onTitle, onCompany, onDescription, onError, onAnalyze, onClear }: Props) {
  const labels = getJobMatchingCopy(language);
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const paste = event.clipboardData.getData("text");
    const target = event.currentTarget;
    const resultingLength = target.value.length - (target.selectionEnd - target.selectionStart) + paste.length;
    if (resultingLength > MAX_JOB_DESCRIPTION_LENGTH) { event.preventDefault(); onError(labels.longError); }
  };
  return <form className="job-input-card" onSubmit={onAnalyze}>
    <div className="job-meta-fields"><label>{labels.jobTitle}<input type="text" maxLength={160} value={title} onChange={event => onTitle(event.target.value)} /></label><label>{labels.company}<input type="text" maxLength={160} value={company} onChange={event => onCompany(event.target.value)} /></label></div>
    <label htmlFor="job-description-input" className="job-description-label">{labels.descriptionLabel}<span>{labels.descriptionHint}</span></label>
    <textarea id="job-description-input" aria-required="true" maxLength={MAX_JOB_DESCRIPTION_LENGTH} value={description} onChange={event => { onDescription(event.target.value); if (error) onError(""); }} onPaste={handlePaste} placeholder={labels.placeholder} aria-describedby="job-description-count job-description-limit" aria-invalid={Boolean(error)} />
    <div className="job-input-meta"><span id="job-description-limit">{labels.maxLength}</span><span id="job-description-count">{description.length.toLocaleString(language === "sk" ? "sk-SK" : "en-GB")} / {MAX_JOB_DESCRIPTION_LENGTH.toLocaleString(language === "sk" ? "sk-SK" : "en-GB")} {labels.characters}</span></div>
    {error && <p className="job-input-error" role="alert">{error}</p>}
    <div className="job-input-actions"><button className="button-secondary" type="button" onClick={onClear}>{labels.clear}</button><button className="button-primary" type="submit">{labels.analyze}</button></div>
  </form>;
}
