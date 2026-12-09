import type { AIProvider, AIProviderConfig, AIProviderId } from "./ai-types";
import { AIProviderError } from "./ai-errors";
import { anthropicProvider } from "../providers/anthropic";
import { geminiProvider } from "../providers/gemini";
import { ollamaProvider } from "../providers/ollama";
import { openAIProvider } from "../providers/openai";

export const AI_PROVIDERS: Record<AIProviderId, AIProvider> = { openai: openAIProvider, anthropic: anthropicProvider, gemini: geminiProvider, ollama: ollamaProvider };
export function getAIProvider(provider: AIProviderId): AIProvider { return AI_PROVIDERS[provider]; }
export function validateProviderConfig(config: AIProviderConfig): void {
  if (!config.model.trim()) throw new AIProviderError("invalid-config", "Enter a model identifier.");
  if (config.provider === "ollama" && config.proxyEndpoint.trim()) throw new AIProviderError("invalid-config", "A proxy cannot be used with Ollama. Clear the proxy and configure the Ollama endpoint.");
  if (config.provider !== "ollama" && !config.proxyEndpoint.trim() && !config.apiKey.trim()) throw new AIProviderError("missing-key", "Enter an API key or configure a user-managed proxy.");
  if (config.provider === "ollama") {
    let url: URL;
    try { url = new URL(config.endpoint || "http://localhost:11434"); } catch { throw new AIProviderError("invalid-config", "Enter a valid Ollama endpoint."); }
    if (!/^https?:$/.test(url.protocol)) throw new AIProviderError("invalid-config", "The Ollama endpoint must use HTTP or HTTPS.");
  }
  if (config.proxyEndpoint.trim()) {
    let proxy: URL;
    try { proxy = new URL(config.proxyEndpoint); } catch { throw new AIProviderError("invalid-config", "Enter a valid proxy endpoint."); }
    const local = ["localhost", "127.0.0.1", "::1"].includes(proxy.hostname);
    if (proxy.protocol !== "https:" && !(local && proxy.protocol === "http:")) throw new AIProviderError("invalid-config", "Use HTTPS for remote proxy endpoints.");
  }
}
