import { EventEmitter } from "node:events";
import type { ClientRequest, IncomingMessage } from "node:http";
import { vi } from "vitest";

export interface MockAiResponseSpec {
  status: number;
  body?: unknown;
}

export type MockAiResponder = (
  url: string,
  options: Record<string, unknown>,
  body: string,
) => MockAiResponseSpec | Error | Promise<MockAiResponseSpec | Error>;

export function installMockAiHttp(
  requestFn: unknown,
  responder: MockAiResponder,
) {
  const requestMock = vi.mocked(
    requestFn as (
      url: URL | string,
      options: Record<string, unknown>,
      onResponse?: (res: IncomingMessage) => void,
    ) => ClientRequest,
  );
  requestMock.mockImplementation(((
    url: URL | string,
    options: Record<string, unknown>,
    onResponse?: (res: IncomingMessage) => void,
  ) => {
    const outbound = new EventEmitter();
    const destroy = vi.fn();
    const end = vi.fn((rawBody?: string | Buffer) => {
      const body =
        typeof rawBody === "string"
          ? rawBody
          : rawBody
            ? rawBody.toString("utf8")
            : "";
      void Promise.resolve()
        .then(() => responder(String(url), options, body))
        .then(
          (outcome) => {
            if (outcome instanceof Error) {
              outbound.emit("error", outcome);
              return;
            }
            const res = new EventEmitter() as IncomingMessage & {
              statusCode: number;
              destroy: ReturnType<typeof vi.fn>;
            };
            res.statusCode = outcome.status;
            res.destroy = destroy;
            onResponse?.(res);
            if (outcome.status >= 300 && outcome.status < 400) {
              return;
            }
            const serialized =
              typeof outcome.body === "string"
                ? outcome.body
                : outcome.body !== undefined
                  ? JSON.stringify(outcome.body)
                  : "";
            queueMicrotask(() => {
              if (serialized.length > 0) {
                res.emit("data", Buffer.from(serialized, "utf8"));
              }
              res.emit("end");
            });
          },
          (err: unknown) => {
            outbound.emit(
              "error",
              err instanceof Error ? err : new Error(String(err)),
            );
          },
        );
    });
    return Object.assign(outbound, {
      end,
      destroy,
    }) as unknown as ClientRequest;
  }) as never);
  return requestMock;
}
