"use client";

import { useRef, useState } from "react";
import type { ApplicationLanguage } from "@/lib/cv-types";
import { aiCopy } from "@/lib/i18n";
import { testAIConnection } from "../core/ai-service";
import type { AIProviderConfig, AIProviderId, AIProviderStatus } from "../core/ai-types";
import { formatAIDestination, getAIDestination, switchAIProvider } from "../core/ai-destination";
import { getSecurityCopy } from "@/lib/security-copy";

type Props = { language: ApplicationLanguage; config: AIProviderConfig; enabled: boolean; onConfig: (config: AIProviderConfig) => void; onEnabled: (enabled: boolean) => void };
const providers: Array<{ id: AIProviderId; name: string }> = [{ id: "openai", name: "OpenAI" }, { id: "anthropic", name: "Anthropic" }, { id: "gemini", name: "Google Gemini" }, { id: "ollama", name: "Ollama (local)" }];

export default function AISettings({ language, config, enabled, onConfig, onEnabled }: Props) {
  const labels = aiCopy[language];
  const secure = getSecurityCopy(language);
  const [status, setStatus] = useState<AIProviderStatus>("not-configured");
  const [message, setMessage] = useState("");
  const [testConsent, setTestConsent] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const update = (patch: Partial<AIProviderConfig>) => { onConfig({ ...config, ...patch }); setTestConsent(false); setStatus("ready"); setMessage(""); };
  const test = async () => {
    setStatus("connecting"); setMessage(""); controller.current = new AbortController();
    try { await testAIConnection(config, controller.current.signal); setStatus("connected"); setMessage(labels.connectionSuccess); }
    catch { setStatus(controller.current.signal.aborted ? "ready" : "connection-failed"); setMessage(labels.statusError); }
    finally { controller.current = null; }
  };
  const clearCredentials = () => { update({ apiKey: "" }); setStatus("not-configured"); };
  const configured = Boolean(config.model.trim() && (config.provider === "ollama" || config.apiKey.trim() || config.proxyEndpoint.trim()));
  const visibleStatus: AIProviderStatus = status === "connected" || status === "connecting" || status === "connection-failed" ? status : configured ? "ready" : "not-configured";
  return <main className="ai-settings-page">
    <header className="ai-page-heading"><div><p className="kicker">CVMAKER</p><h1>{labels.settingsTitle}</h1><p>{labels.settingsDescription}</p></div></header>
    <section className="ai-settings-form" aria-labelledby="ai-settings-title"><h2 id="ai-settings-title">{labels.provider}</h2>
      <label className="ai-toggle"><input type="checkbox" checked={enabled} onChange={event => onEnabled(event.target.checked)} /><span>{labels.enable}</span></label>
      <label className="ai-field"><span>{labels.provider}</span><select value={config.provider} onChange={event => { onConfig(switchAIProvider(config, event.target.value as AIProviderId)); setTestConsent(false); setStatus("ready"); setMessage(""); }}>{providers.map(provider => <option value={provider.id} key={provider.id}>{provider.name}</option>)}</select></label>
      <label className="ai-field"><span>{labels.model}</span><input value={config.model} onChange={event => update({ model: event.target.value })} autoComplete="off" /><small>{labels.modelHint}</small></label>
      {config.provider !== "ollama" && <label className="ai-field"><span>{labels.apiKey}</span><input type="password" value={config.apiKey} onChange={event => update({ apiKey: event.target.value })} autoComplete="new-password" spellCheck={false} /><small>{labels.keyHint}</small></label>}
      {config.provider === "ollama" && <label className="ai-field"><span>{labels.endpoint}</span><input type="url" value={config.endpoint} onChange={event => update({ endpoint: event.target.value })} autoComplete="url" /><small>{labels.ollamaHelp}</small></label>}
      {config.provider !== "ollama" && <label className="ai-field"><span>{labels.proxyEndpoint}</span><input type="url" value={config.proxyEndpoint} onChange={event => update({ proxyEndpoint: event.target.value })} autoComplete="url" /><small>{labels.proxyHint}</small></label>}
      <p className="ai-destination" role="status">{formatAIDestination(config, secure)}</p>
      <label className="ai-toggle"><input type="checkbox" checked={testConsent} onChange={event => setTestConsent(event.target.checked)} /><span>{secure.testConsent.replace("{destination}", formatAIDestination(config, secure))}</span></label>
      <div className="ai-status-row"><strong className={`ai-status status-${visibleStatus}`}>{labels.statuses[visibleStatus]}</strong><div>{visibleStatus === "connecting" ? <button className="button-secondary" type="button" onClick={() => controller.current?.abort()}>{labels.cancel}</button> : <button className="button-primary" type="button" onClick={() => void test()} disabled={!configured || !testConsent || !getAIDestination(config).valid}>{labels.testConnection}</button>}{config.apiKey && <button className="button-secondary" type="button" onClick={clearCredentials}>{labels.clearCredentials}</button>}</div></div>
      {message && <p role="status" className={visibleStatus === "connection-failed" ? "ai-error" : "ai-success"}>{message}</p>}
    </section>
    <aside className="ai-privacy-panel"><h2>{labels.privacyTitle}</h2><p>{config.provider === "ollama" ? labels.localInfo : labels.remoteWarning}</p>{config.provider === "ollama" && <p>{labels.localInfo}</p>}</aside>
  </main>;
}
