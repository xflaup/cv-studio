import { AIProviderError } from "../core/ai-errors";
import { executeProviderRequest, readProxyText } from "../core/ai-request";
import type { AIProvider, AIProviderConfig } from "../core/ai-types";

const endpoint = "https://api.anthropic.com/v1/messages";
function validate(config: AIProviderConfig) { if (!config.model.trim()) throw new AIProviderError("invalid-config", "Enter a model identifier."); if (!config.proxyEndpoint.trim() && !config.apiKey.trim()) throw new AIProviderError("missing-key", "Enter an API key or configure a user-managed proxy."); }
export const anthropicProvider: AIProvider = {
  id: "anthropic", displayName: "Anthropic", capabilities: { textGeneration: true, structuredJson: false, streaming: false, connectionTest: true, requiresApiKey: true },
  async testConnection(config, signal) { validate(config); await this.generateText(config, { system: "Reply with only READY.", prompt: "Connection check", signal, timeoutMs: 30_000 }); },
  async generateText(config, request) {
    validate(config);
    if (config.proxyEndpoint.trim()) return readProxyText(await executeProviderRequest(config, request, { provider: "anthropic", url: endpoint }));
    const headers = { "x-api-key": config.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true", "Content-Type": "application/json" };
    const response = await executeProviderRequest(config, request, { provider: "anthropic", url: endpoint, headers, body: { model: config.model, max_tokens: 8192, system: request.system, messages: [{ role: "user", content: request.prompt }] } });
    try { const data = await response.json() as { content?: Array<{ type?: string; text?: string }> }; const text = data.content?.filter(item => item.type === "text").map(item => item.text ?? "").join(""); if (!text) throw new Error("no text"); return text; } catch { throw new AIProviderError("invalid-response", "The provider returned no text."); }
  },
};
