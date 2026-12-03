import { AIProviderError } from "../core/ai-errors";
import { executeProviderRequest, readProxyText } from "../core/ai-request";
import type { AIProvider, AIProviderConfig } from "../core/ai-types";

function base(config: AIProviderConfig) { return config.endpoint.trim().replace(/\/+$/, "") || "http://localhost:11434"; }
function validate(config: AIProviderConfig) { if (!config.model.trim()) throw new AIProviderError("invalid-config", "Enter a model name installed in Ollama."); try { new URL(base(config)); } catch { throw new AIProviderError("invalid-config", "Enter a valid Ollama endpoint."); } }
export const ollamaProvider: AIProvider = {
  id: "ollama", displayName: "Ollama (local)", capabilities: { textGeneration: true, structuredJson: true, streaming: false, connectionTest: true, requiresApiKey: false },
  async testConnection(config, signal) {
    validate(config);
    const response = await executeProviderRequest(config, { system: "", prompt: "", signal, timeoutMs: 8_000 }, { provider: "ollama", url: `${base(config)}/api/tags`, method: "GET" });
    const data = await response.json() as { models?: Array<{ name?: string; model?: string }> };
    if (!data.models) throw new AIProviderError("invalid-response", "Ollama returned an unsupported model list.");
    const selected = data.models.some(item => item.name === config.model || item.model === config.model);
    if (!selected) throw new AIProviderError("model-not-found", "The selected model is not installed. Pull it in Ollama or choose an available model.");
  },
  async generateText(config, request) {
    validate(config);
    if (config.proxyEndpoint.trim()) return readProxyText(await executeProviderRequest(config, request, { provider: "ollama", url: `${base(config)}/api/chat` }));
    const response = await executeProviderRequest(config, request, { provider: "ollama", url: `${base(config)}/api/chat`, headers: { "Content-Type": "application/json" }, body: { model: config.model, stream: false, format: request.json ? "json" : undefined, messages: [{ role: "system", content: request.system }, { role: "user", content: request.prompt }] } });
    try { const data = await response.json() as { message?: { content?: string } }; if (!data.message?.content) throw new Error("no text"); return data.message.content; } catch { throw new AIProviderError("invalid-response", "Ollama returned no text. Check the model and endpoint."); }
  },
};
