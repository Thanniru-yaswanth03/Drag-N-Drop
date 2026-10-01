import type { BoardData } from "@/lib/kanban";

export type Project = {
  id: string;
  name: string;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export const getApiUrl = (path: string) => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl) {
    const baseUrl = envUrl.replace(/\/$/, "");
    return `${baseUrl}${path}`;
  }
  if (typeof window !== "undefined") {
    if (
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
      window.location.protocol === "http:"
    ) {
      return `http://127.0.0.1:8000${path}`;
    }

    if (window.location.port === "8001" || window.location.port === "8000") {
      return path;
    }
    return `https://drag-n-drop-28p3.onrender.com${path}`;
  }
  return path;
};

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (typeof localStorage !== "undefined") {
    const token = localStorage.getItem("pm_auth_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["X-Session-Token"] = token;
    }
  }
  return headers;
}

export function getAuthFetchHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (typeof localStorage !== "undefined") {
    const token = localStorage.getItem("pm_auth_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["X-Session-Token"] = token;
    }
  }
  return headers;
}

function checkUnauthorized(response: Response) {
  if (response.status === 401 && typeof localStorage !== "undefined") {
    localStorage.removeItem("pm_auth_token");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pm_auth_unauthorized"));
    }
  }
}

export const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Robust fetch wrapper that guarantees requests will never hang indefinitely
 * when a backend server is sleeping (Render cold start) or unreachable.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  if (init?.signal) {
    init.signal.addEventListener("abort", () => controller.abort());
  }

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function isGuestMode(): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem("pm_guest_mode") === "true";
}

export function enableGuestMode(username: string = "Demo Explorer"): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem("pm_guest_mode", "true");
  localStorage.setItem("pm_guest_user", username);
}

export function disableGuestMode(): void {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem("pm_guest_mode");
  localStorage.removeItem("pm_guest_user");
}

export async function checkBackendHealth(): Promise<{ online: boolean; message?: string }> {
  try {
    const response = await fetchWithTimeout(getApiUrl("/api/health"), {}, 4000);
    if (response.ok) {
      return { online: true };
    }
    return { online: false, message: `Server responded with HTTP ${response.status}` };
  } catch (error: unknown) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    return { online: false, message: isTimeout ? "Server timed out" : "Server unreachable" };
  }
}

export async function registerApi(username: string, password: string) {
  const cleanUsername = username.trim().toLowerCase();
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/auth/register"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: cleanUsername, password }),
      },
      12000
    );
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.success) {
      if (typeof localStorage !== "undefined" && data.token) {
        localStorage.setItem("pm_auth_token", data.token);
        localStorage.removeItem("pm_guest_mode");
      }
      return { success: true, user: data.user || cleanUsername, token: data.token };
    }
    return { success: false, error: data.detail || "Registration failed" };
  } catch (error: unknown) {
    console.error("Error registering user:", error);
    const isTimeout = error instanceof Error && error.name === "AbortError";
    return {
      success: false,
      error: isTimeout
        ? "Server timed out. The cloud backend may be waking up (Render cold start, ~50s). Please retry shortly or explore Demo Mode."
        : "Network error during registration. Cloud server may be sleeping.",
    };
  }
}

export async function loginApi(username: string, password: string) {
  const cleanUsername = username.trim().toLowerCase();
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/auth/login"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: cleanUsername, password }),
      },
      12000
    );
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.success) {
      if (typeof localStorage !== "undefined" && data.token) {
        localStorage.setItem("pm_auth_token", data.token);
        localStorage.removeItem("pm_guest_mode");
      }
      return { success: true, user: data.user || cleanUsername, token: data.token };
    }
    return { success: false, error: data.detail || "Invalid username or password" };
  } catch (error: unknown) {
    console.error("Error logging in:", error);
    const isTimeout = error instanceof Error && error.name === "AbortError";
    return {
      success: false,
      error: isTimeout
        ? "Server timed out. The cloud backend may be waking up (Render cold start, ~50s). Please retry shortly or explore Demo Mode."
        : "Network error during login. Cloud server may be sleeping.",
    };
  }
}

export async function checkAuthApi(): Promise<{ authenticated: boolean; user?: string; isGuest?: boolean }> {
  if (typeof localStorage !== "undefined") {
    if (localStorage.getItem("pm_guest_mode") === "true") {
      const guestUser = localStorage.getItem("pm_guest_user") || "Demo Explorer";
      return { authenticated: true, user: guestUser, isGuest: true };
    }

    const token = localStorage.getItem("pm_auth_token");
    if (!token) {
      // Instant return in 0ms - completely eliminates the initial blank screen bug!
      return { authenticated: false };
    }
  }

  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/auth/me"),
      {
        headers: getAuthFetchHeaders(),
      },
      5000
    );
    checkUnauthorized(response);
    if (response.ok) {
      const data = await response.json();
      return { authenticated: true, user: data.user };
    }
  } catch (error) {
    console.warn("Auth check failed or timed out:", error);
  }
  return { authenticated: false };
}

export async function logoutApi(): Promise<boolean> {
  try {
    await fetchWithTimeout(
      getApiUrl("/api/auth/logout"),
      {
        method: "POST",
        headers: getAuthHeaders(),
      },
      3000
    );
  } catch (error) {
    console.error("Error logging out:", error);
  }
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("pm_auth_token");
    localStorage.removeItem("pm_guest_mode");
    localStorage.removeItem("pm_guest_user");
  }
  return true;
}

export async function fetchProjects(): Promise<Project[]> {
  if (isGuestMode()) {
    return [{ id: "proj-demo-1", name: "Main Project (Demo)" }];
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/projects"),
      {
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    if (!response.ok) {
      throw new Error(`Failed to fetch projects: ${response.statusText}`);
    }
    return await response.json();
  } catch (error) {
    console.error("Error fetching projects:", error);
    throw error;
  }
}

export async function createProjectApi(name: string): Promise<Project | null> {
  if (isGuestMode()) {
    return { id: `proj-demo-${Date.now()}`, name };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/projects"),
      {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ name }),
      },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      return await response.json();
    }
  } catch (error) {
    console.error("Error creating project:", error);
  }
  return null;
}

export async function updateProjectApi(
  projectId: string,
  name: string
): Promise<Project | null> {
  if (isGuestMode()) {
    return { id: projectId, name };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/projects/${encodeURIComponent(projectId)}`),
      {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ name }),
      },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      return await response.json();
    }
  } catch (error) {
    console.error("Error updating project:", error);
  }
  return null;
}

export async function deleteProjectApi(projectId: string): Promise<boolean> {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/projects/${encodeURIComponent(projectId)}`),
      {
        method: "DELETE",
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error deleting project:", error);
    return false;
  }
}

export async function fetchBoard(projectId?: string): Promise<BoardData | null> {
  if (isGuestMode()) {
    return null; // Fallback to pre-seeded local board data
  }
  try {
    let path = "/api/board";
    if (projectId) {
      path += `?project_id=${encodeURIComponent(projectId)}`;
    }
    const response = await fetchWithTimeout(
      getApiUrl(path),
      {
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    if (!response.ok) {
      throw new Error(`Failed to fetch board: ${response.statusText}`);
    }
    const data = await response.json();
    return {
      columns: data.columns || [],
      cards: data.cards || {},
    };
  } catch (error) {
    console.error("Error fetching board:", error);
    throw error;
  }
}

export async function saveBoard(
  boardData: BoardData,
  projectId?: string
): Promise<boolean> {
  if (isGuestMode()) {
    return true;
  }
  try {
    let path = "/api/board";
    if (projectId) {
      path += `?project_id=${encodeURIComponent(projectId)}`;
    }
    const response = await fetchWithTimeout(
      getApiUrl(path),
      {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify(boardData),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error saving board:", error);
    return false;
  }
}

export async function createCardApi(
  columnId: string,
  title: string,
  details: string,
  extraFields?: {
    description?: string;
    priority?: "high" | "medium" | "low";
    dueDate?: string | null;
    tags?: string[];
    assignee?: string | null;
  }
) {
  if (isGuestMode()) {
    return {
      id: `card-demo-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      columnId,
      title,
      details,
      description: details,
      priority: extraFields?.priority || "medium",
      dueDate: extraFields?.dueDate || null,
      tags: extraFields?.tags || [],
      assignee: extraFields?.assignee || null,
    };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/cards"),
      {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ columnId, title, details, ...extraFields }),
      },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      const data = await response.json();
      return data.card;
    }
  } catch (error) {
    console.error("Error creating card via API:", error);
  }
  return null;
}

export async function updateCardApi(
  cardId: string,
  cardData: {
    title?: string;
    details?: string;
    description?: string;
    priority?: "high" | "medium" | "low";
    dueDate?: string | null;
    tags?: string[];
    assignee?: string | null;
  }
) {
  if (isGuestMode()) {
    return { id: cardId, ...cardData };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/cards/${encodeURIComponent(cardId)}`),
      {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify(cardData),
      },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      const data = await response.json();
      return data.card;
    }
  } catch (error) {
    console.error("Error updating card via API:", error);
  }
  return null;
}

export async function deleteCardApi(cardId: string) {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/cards/${encodeURIComponent(cardId)}`),
      {
        method: "DELETE",
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error deleting card via API:", error);
    return false;
  }
}

export async function moveCardApi(cardId: string, columnId: string, position: number = 0) {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/cards/${encodeURIComponent(cardId)}/move`),
      {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ columnId, position }),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error moving card via API:", error);
    return false;
  }
}

export async function updateColumnApi(columnId: string, title: string) {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/columns/${encodeURIComponent(columnId)}`),
      {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ title }),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error updating column via API:", error);
    return false;
  }
}

export async function clearColumnApi(columnId: string) {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/columns/${encodeURIComponent(columnId)}/clear`),
      {
        method: "POST",
        headers: getAuthHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error clearing column via API:", error);
    return false;
  }
}

export type ActivityItem = {
  id: string;
  projectId: string;
  userId: string;
  actionType: string;
  entityType: string;
  entityId: string;
  message: string;
  details?: Record<string, unknown>;
  createdAt?: string | null;
};

export async function fetchProjectActivity(projectId: string): Promise<ActivityItem[]> {
  if (isGuestMode()) {
    return [
      {
        id: "act-demo-1",
        projectId,
        userId: "demo",
        actionType: "init",
        entityType: "project",
        entityId: projectId,
        message: "Project opened in Demo Mode",
        createdAt: new Date().toISOString(),
      },
    ];
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/projects/${encodeURIComponent(projectId)}/activity`),
      { headers: getAuthFetchHeaders() },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      const data = await response.json();
      return data.activities || [];
    }
  } catch (error) {
    console.error("Error fetching project activity:", error);
  }
  return [];
}

export type ProjectMember = {
  id: string;
  username: string;
  role: "owner" | "admin" | "member" | "viewer";
  createdAt?: string | null;
};

export async function fetchProjectMembers(
  projectId: string
): Promise<{ members: ProjectMember[]; userRole: string }> {
  if (isGuestMode()) {
    return {
      members: [{ id: "mem-demo", username: "Demo Explorer", role: "owner" }],
      userRole: "owner",
    };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/projects/${encodeURIComponent(projectId)}/members`),
      { headers: getAuthFetchHeaders() },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      const data = await response.json();
      return {
        members: data.members || [],
        userRole: data.userRole || "viewer",
      };
    }
  } catch (error) {
    console.error("Error fetching project members:", error);
  }
  return { members: [], userRole: "viewer" };
}

export async function addProjectMemberApi(
  projectId: string,
  targetUsername: string,
  role: string
) {
  if (isGuestMode()) {
    return { success: true, member: { id: `mem-${Date.now()}`, username: targetUsername, role } };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/projects/${encodeURIComponent(projectId)}/members`),
      {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ username: targetUsername, role }),
      },
      8000
    );
    checkUnauthorized(response);
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.success) {
      return { success: true, member: data };
    }
    return { success: false, error: data.detail || "Failed to add member" };
  } catch (error) {
    console.error("Error adding project member:", error);
    return { success: false, error: "Network error" };
  }
}

export async function removeProjectMemberApi(
  projectId: string,
  targetUsername: string
) {
  if (isGuestMode()) {
    return { success: true };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(
        `/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(targetUsername)}`
      ),
      {
        method: "DELETE",
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.success) {
      return { success: true };
    }
    return { success: false, error: data.detail || "Failed to remove member" };
  } catch (error) {
    console.error("Error removing member:", error);
    return { success: false, error: "Network error" };
  }
}

export type NotificationItem = {
  id: string;
  projectId?: string | null;
  type: "due_soon" | "assigned" | "invited" | "system";
  title: string;
  message: string;
  isRead: boolean;
  createdAt?: string | null;
};

export async function fetchNotificationsApi(): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
  if (isGuestMode()) {
    return { notifications: [], unreadCount: 0 };
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/notifications"),
      {
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    if (response.ok) {
      const data = await response.json();
      return {
        notifications: data.notifications || [],
        unreadCount: data.unreadCount || 0,
      };
    }
  } catch (error) {
    console.error("Error fetching notifications:", error);
  }
  return { notifications: [], unreadCount: 0 };
}

export async function markNotificationReadApi(notificationId: string) {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/api/notifications/${encodeURIComponent(notificationId)}/read`),
      {
        method: "PUT",
        headers: getAuthFetchHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error marking notification read:", error);
    return false;
  }
}

export async function markAllNotificationsReadApi() {
  if (isGuestMode()) {
    return true;
  }
  try {
    const response = await fetchWithTimeout(
      getApiUrl("/api/notifications/read-all"),
      {
        method: "POST",
        headers: getAuthHeaders(),
      },
      8000
    );
    checkUnauthorized(response);
    return response.ok;
  } catch (error) {
    console.error("Error marking all read:", error);
    return false;
  }
}
