import { AIProviderError, normalizeAIError } from "./ai-errors";
import type { AIProviderConfig, AIRequest } from "./ai-types";

export type ProviderRequest = { provider: AIProviderConfig["provider"]; url: string; headers?: Record<string, string>; body?: unknown; method?: "GET" | "POST" };

function safeEndpoint(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw new AIProviderError("invalid-config", "Enter a valid provider or proxy endpoint."); }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname))) throw new AIProviderError("invalid-config", "Use HTTPS, or HTTP only for a local endpoint.");
  if (url.username || url.password || url.search || url.hash) throw new AIProviderError("invalid-config", "Endpoints cannot contain credentials, query strings or fragments.");
  return url;
}

export async function executeProviderRequest(config: AIProviderConfig, request: AIRequest, direct: ProviderRequest): Promise<Response> {
  if (direct.provider === "ollama" && config.proxyEndpoint.trim()) throw new AIProviderError("invalid-config", "A proxy cannot be used with Ollama. Clear the proxy and configure the Ollama endpoint.");
  const controller = new AbortController();
  const timeoutMs = request.timeoutMs ?? 30_000;
  const timer = setTimeout(() => controller.abort(new DOMException("Timeout", "TimeoutError")), timeoutMs);
  const abort = () => controller.abort(request.signal?.reason);
  request.signal?.addEventListener("abort", abort, { once: true });
  try {
    let response: Response;
    if (config.proxyEndpoint.trim()) {
      const url = safeEndpoint(config.proxyEndpoint.trim());
      response = await fetch(url.toString(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: direct.provider, model: config.model, system: request.system, prompt: request.prompt, responseFormat: request.json ? "json" : "text" }), signal: controller.signal });
    } else {
      const url = safeEndpoint(direct.url);
      response = await fetch(url.toString(), { method: direct.method ?? "POST", headers: direct.headers, ...(direct.body === undefined ? {} : { body: JSON.stringify(direct.body) }), signal: controller.signal });
    }
    if (!response.ok) throw new AIProviderError("http", response.status === 401 || response.status === 403 ? "The provider rejected the credentials or access configuration." : `The provider returned an error (${response.status}).`, response.status);
    return response;
  } catch (error) { throw normalizeAIError(error, controller.signal.aborted ? controller.signal : request.signal); }
  finally { clearTimeout(timer); request.signal?.removeEventListener("abort", abort); }
}

export async function readProxyText(response: Response): Promise<string> {
  try {
    const data = await response.json() as { text?: unknown };
    if (typeof data.text !== "string") throw new Error("bad response");
    return data.text;
  } catch { throw new AIProviderError("invalid-response", "The configured proxy must return JSON with a string `text` property."); }
}
