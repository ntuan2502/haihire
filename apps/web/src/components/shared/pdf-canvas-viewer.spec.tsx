import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PdfCanvasViewer } from "./pdf-canvas-viewer";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params?.count !== undefined ? `${key}:${params.count}` : key,
  }),
}));

const mockRenderCancel = vi.fn();
const mockGetViewport = vi.fn(({ scale }: { scale: number }) => ({
  width: 600 * scale,
  height: 800 * scale,
}));
const mockPageRender = vi.fn(() => ({
  promise: Promise.resolve(),
  cancel: mockRenderCancel,
}));
const mockGetPage = vi.fn().mockResolvedValue({
  getViewport: mockGetViewport,
  render: mockPageRender,
});
const mockCleanup = vi.fn().mockResolvedValue(undefined);
const mockDestroy = vi.fn().mockResolvedValue(undefined);

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(() => ({
    promise: Promise.resolve({
      numPages: 1,
      getPage: mockGetPage,
      cleanup: mockCleanup,
    }),
    destroy: mockDestroy,
  })),
}));

describe("PdfCanvasViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      {} as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders pages in an expandable w-max min-w-full track and scales canvas on zoom without left-edge clipping", async () => {
    render(
      <PdfCanvasViewer
        src="blob:https://example.com/resume.pdf"
        title="Nguyen_Van_A_CV.pdf"
      />,
    );

    const track = await screen.findByTestId("pdf-pages-track");
    expect(track).toHaveClass(
      "w-max",
      "min-w-full",
      "flex",
      "flex-col",
      "items-center",
    );
    expect(track.className).not.toContain("justify-center");

    const canvas = track.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas).toBeInTheDocument();
    expect(canvas.parentElement).toBe(track);

    await waitFor(() => {
      expect(mockPageRender).toHaveBeenCalled();
    });

    const initialWidthPx = Number.parseInt(canvas.style.width, 10);
    expect(initialWidthPx).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "candidates.zoomIn" }));
    expect(screen.getByText("125%")).toBeInTheDocument();

    await waitFor(() => {
      const zoomedWidthPx = Number.parseInt(canvas.style.width, 10);
      expect(zoomedWidthPx).toBeGreaterThan(initialWidthPx);
    });

    fireEvent.click(
      screen.getByRole("button", { name: "candidates.resetZoom" }),
    );
    expect(screen.getByText("100%")).toBeInTheDocument();
  });
});
