import { AIProviderError, normalizeAIError } from "../core/ai-errors";
import { executeProviderRequest, readProxyText } from "../core/ai-request";
import type { AIProvider, AIProviderConfig } from "../core/ai-types";

const endpoint = "https://api.openai.com/v1";
function validate(config: AIProviderConfig) {
  if (!config.model.trim()) throw new AIProviderError("invalid-config", "Enter a model identifier.");
  if (!config.proxyEndpoint.trim() && !config.apiKey.trim()) throw new AIProviderError("missing-key", "Enter an API key or configure a user-managed proxy.");
}
function outputText(data: unknown): string {
  if (!data || typeof data !== "object") throw new AIProviderError("invalid-response", "The provider returned an unsupported response.");
  const value = data as { output_text?: unknown; output?: Array<{ content?: Array<{ text?: unknown }> }> };
  if (typeof value.output_text === "string") return value.output_text;
  const text = value.output?.flatMap(item => item.content ?? []).map(item => item.text).find((item): item is string => typeof item === "string");
  if (text) return text;
  throw new AIProviderError("invalid-response", "The provider returned no text.");
}
export const openAIProvider: AIProvider = {
  id: "openai", displayName: "OpenAI", capabilities: { textGeneration: true, structuredJson: true, streaming: false, connectionTest: true, requiresApiKey: true },
  async testConnection(config, signal) {
    validate(config);
    if (config.proxyEndpoint.trim()) { await this.generateText(config, { system: "Reply with the single word READY.", prompt: "Connection check", signal, timeoutMs: 30_000 }); return; }
    const request = { provider: "openai" as const, url: `${endpoint}/models`, method: "GET" as const, headers: { Authorization: `Bearer ${config.apiKey}` } };
    const response = await executeProviderRequest(config, { system: "", prompt: "", signal }, request);
    const data = await response.json() as { data?: Array<{ id?: string }> };
    if (!data.data?.some(item => item.id === config.model)) throw new AIProviderError("model-not-found", "The configured model was not listed for this account.");
  },
  async generateText(config, request) {
    validate(config);
    if (config.proxyEndpoint.trim()) return readProxyText(await executeProviderRequest(config, request, { provider: "openai", url: "https://api.openai.com/v1/responses" }));
    const response = await executeProviderRequest(config, request, { provider: "openai", url: `${endpoint}/responses`, headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" }, body: { model: config.model, input: [{ role: "system", content: [{ type: "input_text", text: request.system }] }, { role: "user", content: [{ type: "input_text", text: request.prompt }] }], max_output_tokens: 8192, ...(request.json ? { text: { format: { type: "json_object" } } } : {}) } });
    try { return outputText(await response.json()); } catch (error) { throw normalizeAIError(error, request.signal); }
  },
};
