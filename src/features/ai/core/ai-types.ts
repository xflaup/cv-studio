export type AIProviderId = "openai" | "anthropic" | "gemini" | "ollama";
export type AIProviderConfig = { provider: AIProviderId; model: string; apiKey: string; endpoint: string; proxyEndpoint: string };
export type AIRequest = { system: string; prompt: string; json?: boolean; signal?: AbortSignal; timeoutMs?: number };
export type AICapabilities = { textGeneration: boolean; structuredJson: boolean; streaming: boolean; connectionTest: boolean; requiresApiKey: boolean };
export type AIProvider = {
  id: AIProviderId;
  displayName: string;
  capabilities: AICapabilities;
  testConnection(config: AIProviderConfig, signal?: AbortSignal): Promise<void>;
  generateText(config: AIProviderConfig, request: AIRequest): Promise<string>;
};
export type AIProviderStatus = "not-configured" | "ready" | "connecting" | "connected" | "connection-failed" | "unsupported";
