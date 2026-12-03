import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import type { Response } from "express";
import { streamDocumentToResponse } from "./document-storage.util";

describe("streamDocumentToResponse", () => {
  it("sets Cache-Control: no-store alongside Content-Disposition and Content-Type", () => {
    const setHeader = vi.fn();
    const res = new PassThrough() as unknown as Response & {
      setHeader: ReturnType<typeof vi.fn>;
      headersSent: boolean;
    };
    res.setHeader = setHeader;
    res.headersSent = false;

    const stream = new PassThrough();
    streamDocumentToResponse(res, {
      stream,
      asciiFallback: "resume.pdf",
      encodedFileName: "resume.pdf",
      mimeType: "application/pdf",
    });

    expect(setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(setHeader).toHaveBeenCalledWith(
      "Content-Disposition",
      "attachment; filename=\"resume.pdf\"; filename*=UTF-8''resume.pdf",
    );
    expect(setHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
    stream.end();
  });
});
