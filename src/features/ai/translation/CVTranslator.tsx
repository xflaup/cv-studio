"use client";

import { useMemo, useRef, useState } from "react";
import type { ApplicationLanguage, CV, Language } from "@/lib/cv-types";
import { languageLabels, localeList, aiCopy } from "@/lib/i18n";
import ResumePreview from "@/components/ResumePreview";
import { translateCV } from "./cv-translation";
import type { AIProviderConfig } from "../core/ai-types";
import { formatAIDestination, getAIDestination } from "../core/ai-destination";
import { getSecurityCopy } from "@/lib/security-copy";

type Props = { cv: CV; language: ApplicationLanguage; config: AIProviderConfig; enabled: boolean; onCancel: () => void; onSave: (cv: CV) => void };

export default function CVTranslator({ cv, language, config, enabled, onCancel, onSave }: Props) {
  const labels = aiCopy[language];
  const secure = getSecurityCopy(language);
  const targets = useMemo(() => localeList.filter(locale => locale !== cv.language), [cv.language]);
  const [target, setTarget] = useState<Language>(targets.includes("en") ? "en" : targets[0]);
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [translated, setTranslated] = useState<CV | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const aborter = useRef<AbortController | null>(null);
  const destination = formatAIDestination(config, secure);
  const destinationValid = getAIDestination(config).valid;
  const disclosure = config.provider === "ollama" ? secure.ollamaDisclosure : secure.remoteTranslationDisclosure;

  const start = async () => {
    setError(""); setTranslated(null); setProgress({ done: 0, total: 0 });
    aborter.current = new AbortController(); setBusy(true);
    try {
      const result = await translateCV(cv, { targetLanguage: target, config, signal: aborter.current.signal, onProgress: setProgress });
      setTranslated(result.cv);
    } catch (reason) {
      const cancelled = aborter.current.signal.aborted;
      setError(cancelled ? labels.cancel : reason instanceof Error && /invalid|incomplete|unexpected|omitted/i.test(reason.message) ? labels.incomplete : labels.translationFailed);
    } finally { aborter.current = null; setBusy(false); }
  };

  return <main className="ai-settings-page cv-translator">
    <header className="ai-page-heading"><div><p className="kicker">CVMAKER</p><h1>{labels.translateTitle}</h1><p>{labels.translateDescription}</p></div></header>
    {!enabled && <p className="ai-error" role="alert">{labels.noAI}</p>}
    <section className="ai-settings-form" aria-labelledby="translation-title">
      <h2 id="translation-title">{labels.targetLanguage}</h2>
      <label className="ai-field"><span>{labels.targetLanguage}</span><select value={target} disabled={Boolean(translated) || busy} onChange={event => setTarget(event.target.value as Language)}>{targets.map(locale => <option value={locale} key={locale}>{languageLabels[locale].native}</option>)}</select></label>
      {!translated && <div className="translation-disclosure"><h3>{labels.reviewPrivacy}</h3><p>{disclosure.replace("{destination}", destination)}</p><p>{secure.translationFields}</p><label className="ai-toggle"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /><span>{labels.consent}</span></label></div>}
      {progress.total > 0 && !translated && <p role="status">{labels.progress.replace("{done}", String(progress.done)).replace("{total}", String(progress.total))}<progress max={progress.total} value={progress.done} /></p>}
      {error && <p role="alert" className="ai-error">{error}</p>}
      {translated && <><h2>{labels.review}: {languageLabels[target].native}</h2><div className="translation-preview"><ResumePreview cv={translated} /></div></>}
      <div className="ai-status-row"><div>{busy ? <button className="button-secondary" type="button" onClick={() => aborter.current?.abort()}>{labels.cancel}</button> : <button className="button-secondary" type="button" onClick={onCancel}>{labels.cancel}</button>}</div><div>{translated ? <button className="button-primary" type="button" onClick={() => onSave(translated)}>{labels.saveAsNew}</button> : <button className="button-primary" type="button" onClick={() => void start()} disabled={!enabled || !consent || !destinationValid || !config.model.trim() || busy || targets.length === 0}>{labels.startTranslation}</button>}</div></div>
    </section>
  </main>;
}
