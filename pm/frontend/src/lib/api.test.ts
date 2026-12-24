import {
  fetchBoard,
  saveBoard,
  checkAuthApi,
  logoutApi,
  enableGuestMode,
  disableGuestMode,
  createProjectApi,
  fetchProjects,
  deleteProjectApi,
} from "@/lib/api";
import { initialData } from "@/lib/kanban";

describe("api client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("fetches board data successfully", async () => {
    const mockBoardResponse = {
      columns: [{ id: "col-1", title: "Backlog", cardIds: ["card-1"] }],
      cards: { "card-1": { id: "card-1", title: "Test", details: "" } },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockBoardResponse,
    } as Response);

    const result = await fetchBoard("board-test-123");
    expect(result).toEqual(mockBoardResponse);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/board\?project_id=board-test-123/),
      expect.objectContaining({ headers: expect.any(Object) })
    );
  });

  it("saves board data successfully", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
    } as Response);

    const success = await saveBoard(initialData, "board-test-123");
    expect(success).toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/board\?project_id=board-test-123/),
      expect.objectContaining({
        method: "PUT",
      })
    );
  });

  it("propagates errors on fetchBoard network failure", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network disconnect"));
    await expect(fetchBoard("board-test-123")).rejects.toThrow("Network disconnect");
  });

  it("keeps auth token on transient network failure and throws", async () => {
    localStorage.setItem("pm_auth_token", "sess-keep-me");
    global.fetch = vi.fn().mockRejectedValue(new Error("Cold start timeout"));

    await expect(checkAuthApi()).rejects.toThrow("Session verification unavailable");
    expect(localStorage.getItem("pm_auth_token")).toBe("sess-keep-me");
  });

  it("clears token on 401 for the matching token only", async () => {
    localStorage.setItem("pm_auth_token", "sess-expired");
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    } as Response);

    const res = await checkAuthApi();
    expect(res).toEqual({ authenticated: false });
    expect(localStorage.getItem("pm_auth_token")).toBeNull();
  });

  it("always clears local token on logout even when network fails", async () => {
    localStorage.setItem("pm_auth_token", "sess-logout");
    global.fetch = vi.fn().mockRejectedValue(new Error("Offline"));

    await logoutApi();
    expect(localStorage.getItem("pm_auth_token")).toBeNull();
  });

  it("isolates demo projects and boards in localStorage without hitting network", async () => {
    enableGuestMode("Demo Explorer");
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;

    const proj = await createProjectApi("Demo Secondary");
    expect(proj).not.toBeNull();
    expect(await saveBoard(initialData, proj!.id)).toBe(true);

    const projs = await fetchProjects();
    expect(projs.some((p) => p.id === proj!.id)).toBe(true);
    expect(await fetchBoard(proj!.id)).toEqual(initialData);
    expect(await deleteProjectApi(proj!.id)).toBe(true);
    expect(localStorage.getItem(`pm_demo_board_v1:${proj!.id}`)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();

    disableGuestMode();
  });
});
