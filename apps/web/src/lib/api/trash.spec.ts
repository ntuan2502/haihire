import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { trashApi } from "./trash";

vi.mock("./client", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe("trashApi client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests /trash without type param when type is omitted or 'all'", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { items: [], total: 0 } });

    await expect(trashApi.list()).resolves.toEqual({ items: [], total: 0 });
    expect(api.get).toHaveBeenCalledWith("/trash", { params: undefined });

    await trashApi.list("all");
    expect(api.get).toHaveBeenLastCalledWith("/trash", { params: undefined });
  });

  it("passes explicit type query parameter when filtering trash entities", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { items: [{ id: "job-1" }], total: 1 },
    });

    await trashApi.list("job");
    expect(api.get).toHaveBeenCalledWith("/trash", { params: { type: "job" } });

    await trashApi.list({ type: "job", page: 2, limit: 20 });
    expect(api.get).toHaveBeenLastCalledWith("/trash", {
      params: { type: "job", page: 2, limit: 20 },
    });
  });

  it("posts restore request to /trash/:entityType/:id/restore", async () => {
    vi.mocked(api.post).mockResolvedValue({
      data: { id: "cand-1", entityType: "candidate", restored: true },
    });

    await expect(trashApi.restore("candidate", "cand-1")).resolves.toEqual({
      id: "cand-1",
      entityType: "candidate",
      restored: true,
    });
    expect(api.post).toHaveBeenCalledWith("/trash/candidate/cand-1/restore");
  });
});
