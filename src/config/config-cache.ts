import { loadConfig } from "./load-config.js";
import type { ForgeworksAIConfig } from "./config-schema.js";

let cachedConfig: ForgeworksAIConfig | null = null;

export function getConfig(): ForgeworksAIConfig {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}

export function resetConfigCache(): void {
  cachedConfig = null;
}
