export type AIErrorCode = "missing-key" | "invalid-config" | "timeout" | "cancelled" | "network" | "http" | "invalid-response" | "model-not-found" | "unsupported";
export class AIProviderError extends Error {
  constructor(readonly code: AIErrorCode, message: string, readonly status?: number) { super(message); this.name = "AIProviderError"; }
}
export function normalizeAIError(error: unknown, signal?: AbortSignal): AIProviderError {
  if (error instanceof AIProviderError) return error;
  if ((error instanceof DOMException && error.name === "TimeoutError") || (signal?.reason instanceof DOMException && signal.reason.name === "TimeoutError")) return new AIProviderError("timeout", "The provider request timed out.");
  if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) return new AIProviderError("cancelled", "The request was cancelled.");
  return new AIProviderError("network", "Could not reach the provider. Check the endpoint, connection and browser access settings.");
}
