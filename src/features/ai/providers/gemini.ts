import { AIProviderError, normalizeAIError } from "../core/ai-errors";
import { executeProviderRequest, readProxyText } from "../core/ai-request";
import type { AIProvider, AIProviderConfig } from "../core/ai-types";

const endpoint = "https://generativelanguage.googleapis.com/v1beta";
function validate(config: AIProviderConfig) { if (!config.model.trim()) throw new AIProviderError("invalid-config", "Enter a model identifier."); if (!config.proxyEndpoint.trim() && !config.apiKey.trim()) throw new AIProviderError("missing-key", "Enter an API key or configure a user-managed proxy."); }
function modelPath(model: string) { return model.startsWith("models/") ? model : `models/${model}`; }
function readText(data: unknown) { const candidates = data && typeof data === "object" ? (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }).candidates : undefined; const text = candidates?.flatMap(item => item.content?.parts ?? []).map(part => part.text).find(Boolean); if (!text) throw new AIProviderError("invalid-response", "The provider returned no text."); return text; }
export const geminiProvider: AIProvider = {
  id: "gemini", displayName: "Google Gemini", capabilities: { textGeneration: true, structuredJson: true, streaming: false, connectionTest: true, requiresApiKey: true },
  async testConnection(config, signal) {
    validate(config);
    if (config.proxyEndpoint.trim()) { await this.generateText(config, { system: "Reply only READY.", prompt: "Connection check", signal }); return; }
    const response = await executeProviderRequest(config, { system: "", prompt: "", signal }, { provider: "gemini", url: `${endpoint}/${modelPath(config.model)}`, method: "GET", headers: { "x-goog-api-key": config.apiKey } });
    const data = await response.json() as { name?: string };
    if (!data.name) throw new AIProviderError("invalid-response", "The provider did not return model details.");
  },
  async generateText(config, request) {
    validate(config);
    if (config.proxyEndpoint.trim()) return readProxyText(await executeProviderRequest(config, request, { provider: "gemini", url: `${endpoint}/${modelPath(config.model)}:generateContent` }));
    const url = `${endpoint}/${modelPath(config.model)}:generateContent`;
    const response = await executeProviderRequest(config, request, { provider: "gemini", url, headers: { "x-goog-api-key": config.apiKey, "Content-Type": "application/json" }, body: { systemInstruction: { parts: [{ text: request.system }] }, contents: [{ role: "user", parts: [{ text: request.prompt }] }], generationConfig: { maxOutputTokens: 8192, ...(request.json ? { responseMimeType: "application/json" } : {}) } } });
    try { return readText(await response.json()); } catch (error) { if (error instanceof AIProviderError) throw error; throw normalizeAIError(error, request.signal); }
  },
};
