import type { AIProviderConfig } from "./ai-types";

const providerEndpoints: Record<AIProviderConfig["provider"], string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1/messages",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  ollama: "http://localhost:11434",
};

export type AIDestination = {
  kind: "provider" | "proxy" | "ollama";
  endpoint: string;
  host: string;
  isLocal: boolean;
  valid: boolean;
};

export function switchAIProvider(config: AIProviderConfig, provider: AIProviderConfig["provider"]): AIProviderConfig {
  return { ...config, provider, apiKey: "", proxyEndpoint: "" };
}

function normalizedEndpoint(raw: string): { endpoint: string; host: string; isLocal: boolean; valid: boolean } {
  try {
    const url = new URL(raw);
    const isLocal = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    const validProtocol = url.protocol === "https:" || (url.protocol === "http:" && isLocal);
    const valid = validProtocol && !url.username && !url.password && !url.search && !url.hash;
    return { endpoint: `${url.origin}${url.pathname.replace(/\/$/u, "")}`, host: url.host, isLocal, valid };
  } catch {
    return { endpoint: raw.trim(), host: raw.trim(), isLocal: false, valid: false };
  }
}

export function getAIDestination(config: AIProviderConfig): AIDestination {
  if (config.proxyEndpoint.trim()) {
    const parsed = normalizedEndpoint(config.proxyEndpoint.trim());
    return { kind: "proxy", ...parsed, valid: parsed.valid && config.provider !== "ollama" };
  }
  if (config.provider === "ollama") {
    const base = config.endpoint.trim().replace(/\/+$/u, "") || providerEndpoints.ollama;
    return { kind: "ollama", ...normalizedEndpoint(base) };
  }
  return { kind: "provider", ...normalizedEndpoint(providerEndpoints[config.provider]) };
}

export function formatAIDestination(config: AIProviderConfig, copy: {
  recipientProvider: string;
  recipientProxy: string;
  recipientOllamaLocal: string;
  recipientOllamaRemote: string;
  recipientOllamaProxyBlocked: string;
}): string {
  const destination = getAIDestination(config);
  const template = destination.kind === "proxy"
    ? config.provider === "ollama" ? copy.recipientOllamaProxyBlocked : copy.recipientProxy
    : destination.kind === "ollama"
      ? destination.isLocal ? copy.recipientOllamaLocal : copy.recipientOllamaRemote
      : copy.recipientProvider;
  return template
    .replace("{provider}", config.provider === "gemini" ? "Google Gemini" : config.provider === "ollama" ? "Ollama" : config.provider === "openai" ? "OpenAI" : "Anthropic")
    .replace("{host}", destination.endpoint || "—");
}
