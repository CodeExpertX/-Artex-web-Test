import { describe, expect, it, vi } from "vitest";
import {
  completeNvidiaChat,
  getNvidiaProviderStatus,
  MAX_NVIDIA_OUTPUT_CHARACTERS,
  NvidiaProviderUnavailableError,
  NvidiaRequestTooLargeError,
  NvidiaUpstreamError,
  NVIDIA_MODELS,
} from "@/lib/providers/nvidia";

describe("NVIDIA NIM provider boundary", () => {
  it("reports only safe configuration status and defaults to an allowlisted model", () => {
    expect(getNvidiaProviderStatus({ NODE_ENV: "test" }).ready).toBe(false);

    const configured = getNvidiaProviderStatus({ NODE_ENV: "test", NVIDIA_API_KEY: "server-only-test-key" });
    expect(configured.ready).toBe(true);
    expect(configured.model).toBe("meta/llama-3.3-70b-instruct");
    expect(JSON.stringify(configured)).not.toContain("server-only-test-key");
  });

  it("rejects model ids outside the server-side allowlist", async () => {
    expect(getNvidiaProviderStatus({
      NODE_ENV: "test",
      NVIDIA_API_KEY: "server-only-test-key",
      NVIDIA_MODEL: "https://attacker.invalid/model",
    })).toMatchObject({ ready: false, reason: "unsupported-model" });

    await expect(completeNvidiaChat(
      [{ role: "user", content: "hello" }],
      vi.fn(),
      { NODE_ENV: "test", NVIDIA_API_KEY: "server-only-test-key", NVIDIA_MODEL: "attacker/model" },
    )).rejects.toBeInstanceOf(NvidiaProviderUnavailableError);
  });

  it("bounds both serialized context and persisted assistant output", async () => {
    const env = { NODE_ENV: "test" as const, NVIDIA_API_KEY: "server-only-test-key" };
    const fetcher = vi.fn<typeof fetch>();
    await expect(completeNvidiaChat(
      [{ role: "user", content: "x".repeat(MAX_NVIDIA_OUTPUT_CHARACTERS + 1) }],
      fetcher,
      env,
    )).rejects.toBeInstanceOf(NvidiaRequestTooLargeError);
    const oversizedContext = Array.from({ length: 21 }, (_, index) => ({
      role: index % 2 === 0 ? "user" as const : "assistant" as const,
      content: "漢".repeat(MAX_NVIDIA_OUTPUT_CHARACTERS),
    }));
    await expect(completeNvidiaChat(oversizedContext, fetcher, env))
      .rejects.toBeInstanceOf(NvidiaRequestTooLargeError);
    expect(fetcher).not.toHaveBeenCalled();

    const oversizedOutputFetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: "x".repeat(MAX_NVIDIA_OUTPUT_CHARACTERS + 1) } }],
    }), { status: 200 }));
    await expect(completeNvidiaChat(
      [{ role: "user", content: "hello" }],
      oversizedOutputFetcher,
      env,
    )).rejects.toBeInstanceOf(NvidiaUpstreamError);

    const oversizedBodyFetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("x".repeat(256_001), { status: 200 }),
    );
    await expect(completeNvidiaChat(
      [{ role: "user", content: "hello" }],
      oversizedBodyFetcher,
      env,
    )).rejects.toBeInstanceOf(NvidiaUpstreamError);
  });

  it("sends bounded chat completions only to the fixed NVIDIA endpoint", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: "  Hello from NIM.  " } }],
    }), { status: 200, headers: { "content-type": "application/json" } }));

    const result = await completeNvidiaChat(
      [{ role: "user", content: "hello" }],
      fetcher,
      { NODE_ENV: "test", NVIDIA_API_KEY: "server-only-test-key" },
    );

    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer server-only-test-key");
    const body = JSON.parse(String(init?.body)) as { model: string; max_tokens: number; messages: unknown[] };
    expect(body.model).toBe("meta/llama-3.3-70b-instruct");
    expect(body.max_tokens).toBe(1024);
    expect(body.messages).toEqual([{ role: "user", content: "hello" }]);
    expect(result).toEqual({ content: "Hello from NIM.", model: "meta/llama-3.3-70b-instruct" });
    expect(Object.keys(NVIDIA_MODELS)).toContain(result.model);
  });
});
