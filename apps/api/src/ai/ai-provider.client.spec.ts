import { lookup, type LookupAddress } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ERROR_CODES } from "@haihire/shared";
import { installMockAiHttp } from "../test/helpers/mock-ai-http";
import {
  assertSafeAiEndpointUrl,
  callAiCompletion,
} from "./ai-provider.client";

vi.mock("node:https", () => ({ request: vi.fn() }));
vi.mock("node:http", () => ({ request: vi.fn() }));
vi.mock("node:dns", () => ({ lookup: vi.fn() }));

const lookupAll = vi.mocked(
  lookup as (
    hostname: string,
    options: { all: true },
    callback: (
      error: NodeJS.ErrnoException | null,
      addresses: LookupAddress[],
    ) => void,
  ) => void,
);

describe("ai-provider.client SSRF protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    delete process.env.AI_ALLOWED_INTERNAL_HOSTS;
    vi.restoreAllMocks();
  });

  it("blocks http://, localhost, loopback, private RFC1918, metadata, IPv6-mapped IPv4, internal hosts, and credentials", () => {
    const blockedUrls = [
      "http://api.openai.com/v1",
      "https://localhost/v1",
      "https://127.0.0.1:8080/v1",
      "https://[::1]/v1",
      "https://10.0.0.12/v1",
      "https://172.16.5.10/v1",
      "https://192.168.1.50/v1",
      "https://169.254.169.254/latest/meta-data",
      "https://[::ffff:169.254.169.254]/latest/meta-data",
      "https://redis:6379",
      "https://user:pass@api.openai.com/v1",
    ];

    for (const url of blockedUrls) {
      expect(() => assertSafeAiEndpointUrl(url)).toThrow();
    }
  });

  it("allows valid HTTPS public provider endpoints and explicitly allowlisted internal hosts", () => {
    expect(assertSafeAiEndpointUrl("https://api.openai.com/v1").hostname).toBe(
      "api.openai.com",
    );

    process.env.AI_ALLOWED_INTERNAL_HOSTS = "ollama,localhost";
    expect(assertSafeAiEndpointUrl("http://ollama:11434/v1").hostname).toBe(
      "ollama",
    );
    expect(() =>
      assertSafeAiEndpointUrl("https://169.254.169.254/latest/meta-data"),
    ).toThrow();
  });

  it("pins non-pooled agent: false + public DNS lookup and rejects HTTP 3xx redirects (M-03)", async () => {
    const requestMock = installMockAiHttp(httpsRequest, () => ({
      status: 200,
      body: { choices: [{ message: { content: "ok" } }] },
    }));

    const out = await callAiCompletion({
      provider: "OPENAI",
      modelId: "gpt-6.2-sol",
      apiKey: "sk-test",
      systemPrompt: "sys",
      userPrompt: "usr",
    });

    expect(out).toBe("ok");
    const options = requestMock.mock.calls[0]?.[1] as {
      agent?: unknown;
      lookup?: LookupFunction;
    };
    expect(options?.agent).toBe(false);
    expect(typeof options?.lookup).toBe("function");

    // Verify socket-level DNS rebinding check rejects mixed/private answers
    lookupAll.mockImplementation((_hostname, _opts, cb) => {
      cb(null, [
        { address: "1.1.1.1", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ]);
    });
    const lookupCb = vi.fn();
    options?.lookup?.("api.openai.com", { all: true }, lookupCb);
    expect(lookupCb).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Target AI endpoint host resolves to a non-public address.",
      }),
      "",
    );

    // Reject HTTP 3xx redirects immediately without following Location
    installMockAiHttp(httpsRequest, () => ({
      status: 302,
      body: "",
    }));
    await expect(
      callAiCompletion({
        provider: "OPENAI",
        modelId: "gpt-6.2-sol",
        apiKey: "sk-test",
        systemPrompt: "sys",
        userPrompt: "usr",
      }),
    ).rejects.toThrow("AI provider endpoint attempted an HTTP redirect.");

    // Allowlisted internal HTTP host uses http.request without public-only lookup
    process.env.AI_ALLOWED_INTERNAL_HOSTS = "ollama";
    const httpMock = installMockAiHttp(httpRequest, () => ({
      status: 200,
      body: { choices: [{ message: { content: "local-ok" } }] },
    }));
    const localOut = await callAiCompletion({
      provider: "OPENAI_COMPATIBLE",
      baseUrl: "http://ollama:11434/v1",
      modelId: "llama3",
      systemPrompt: "sys",
      userPrompt: "usr",
    });
    expect(localOut).toBe("local-ok");
    const localOpts = httpMock.mock.calls[0]?.[1] as {
      agent?: unknown;
      lookup?: LookupFunction;
    };
    expect(localOpts?.agent).toBe(false);
    expect(localOpts?.lookup).toBeUndefined();
    expect(APP_ERROR_CODES.VALIDATION_ERROR).toBeDefined();
  });
});
