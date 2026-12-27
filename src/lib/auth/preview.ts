export function isLocalAuthPreviewEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV === "development" && env.ARTEX_PREVIEW_AUTH_BYPASS === "true";
}
