import { getAIProvider, validateProviderConfig } from "./ai-registry";
import type { AIProviderConfig, AIRequest } from "./ai-types";

export async function testAIConnection(config: AIProviderConfig, signal?: AbortSignal): Promise<void> {
  validateProviderConfig(config);
  await getAIProvider(config.provider).testConnection(config, signal);
}
export async function generateAIText(config: AIProviderConfig, request: AIRequest): Promise<string> {
  validateProviderConfig(config);
  return getAIProvider(config.provider).generateText(config, request);
}
