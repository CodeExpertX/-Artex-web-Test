export const NVIDIA_MODELS = {
  "meta/llama-3.3-70b-instruct": "Llama 3.3 70B Instruct",
  "nvidia/llama-3.1-nemotron-70b-instruct": "Llama 3.1 Nemotron 70B Instruct",
} as const;

export type NvidiaModelId = keyof typeof NVIDIA_MODELS;

export type NvidiaProviderStatus = {
  ready: boolean;
  model: NvidiaModelId;
  modelLabel: string;
  reason?: "missing-api-key" | "unsupported-model";
};

const DEFAULT_MODEL: NvidiaModelId = "meta/llama-3.3-70b-instruct";

export function readNvidiaModel(env: NodeJS.ProcessEnv): { model: NvidiaModelId; supported: boolean } {
  const configured = env.NVIDIA_MODEL?.trim() || DEFAULT_MODEL;
  if (Object.hasOwn(NVIDIA_MODELS, configured)) {
    return { model: configured as NvidiaModelId, supported: true };
  }
  return { model: DEFAULT_MODEL, supported: false };
}

export function getNvidiaProviderStatus(env: NodeJS.ProcessEnv = process.env): NvidiaProviderStatus {
  const apiKey = env.NVIDIA_API_KEY?.trim();
  const { model, supported } = readNvidiaModel(env);
  const reason = !supported ? "unsupported-model" : !apiKey ? "missing-api-key" : undefined;

  return {
    ready: !reason,
    model,
    modelLabel: NVIDIA_MODELS[model],
    ...(reason ? { reason } : {}),
  };
}
