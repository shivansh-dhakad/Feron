import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getPermissionsForRole, type AuthStateData, type Role } from "@feron/contracts";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthProvider";
import { ProtectedRoute } from "../../auth/ProtectedRoute";
import { App } from "../../App";
import { ThemeProvider } from "../../theme/ThemeProvider";

const META = { requestId: "req-test-1", timestamp: "2026-12-07T12:00:00.000Z" };

function makeAuthState(role: Role = "ADMIN", email = "engineer@plant.com"): AuthStateData {
  const orgId = "11111111-1111-4111-8111-111111111111";
  return {
    user: {
      id: "22222222-2222-4222-8222-222222222222",
      email,
      fullName: "Jordan Patel",
      emailVerified: true,
      createdAt: "2026-12-07T10:00:00.000Z",
    },
    activeOrganization: {
      organizationId: orgId,
      organizationName: "North Plant",
      organizationSlug: "north-plant-1",
      role,
      permissions: [...getPermissionsForRole(role)],
      isActive: true,
    },
    memberships: [
      {
        organizationId: orgId,
        organizationName: "North Plant",
        organizationSlug: "north-plant-1",
        role,
        permissions: [...getPermissionsForRole(role)],
        isActive: true,
      },
    ],
    session: {
      id: "33333333-3333-4333-8333-333333333333",
      expiresAt: "2026-12-07T20:00:00.000Z",
      lastActivityAt: "2026-12-07T12:00:00.000Z",
      createdAt: "2026-12-07T12:00:00.000Z",
      ipAddress: "127.0.0.1",
      userAgent: "vitest",
      isCurrent: true,
    },
    csrfToken: "csrf-test-token-value-1234",
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Authentication and RBAC frontend", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("redirects unauthenticated users from protected /profile route to /login", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "Authentication required" }, meta: META }, 401),
    );

    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /sign in to feron/i })).toBeInTheDocument();
    });
  });

  it("protects the authenticated operations dashboard", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "Authentication required" }, meta: META }, 401),
    );
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <App />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /sign in to feron/i })).toBeInTheDocument();
    });
  });

  it("signs in with entered credentials, navigates to /profile, and never stores tokens in localStorage", async () => {
    const authState = makeAuthState("ADMIN");
    const user = userEvent.setup();
    let loginBody: Record<string, unknown> | undefined;
    let hasLoggedIn = false;
    const requestUrls: string[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      requestUrls.push(url);
      if (url.endsWith("/auth/me")) {
        if (hasLoggedIn) {
          return jsonResponse({ success: true, data: authState, meta: META });
        }
        return jsonResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "No session" }, meta: META }, 401);
      }
      if (url.endsWith("/auth/csrf")) {
        return jsonResponse({ success: true, data: { csrfToken: "csrf-test-token-value-1234" }, meta: META });
      }
      if (url.endsWith("/auth/login")) {
        hasLoggedIn = true;
        loginBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonResponse({ success: true, data: authState, meta: META });
      }
      if (url.endsWith("/auth/sessions")) {
        return jsonResponse({ success: true, data: { sessions: [authState.session] }, meta: META });
      }
      return jsonResponse({ success: false, error: { code: "NOT_FOUND", message: "Not found" }, meta: META }, 404);
    });

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <App />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/work email/i), "admin@feron.test");
    await user.type(screen.getByLabelText(/password/i), "Local-Only-Strong-2026!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(loginBody).toEqual({
        email: "admin@feron.test",
        password: "Local-Only-Strong-2026!",
      });
    });
    await waitFor(() => expect(requestUrls.some((url) => url.endsWith("/auth/sessions"))).toBe(true));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /user profile & active sessions/i })).toBeInTheDocument();
    });

    expect(screen.getByRole("combobox", { name: /active organization/i })).toHaveTextContent(/north plant/i);
    expect(localStorage.length).toBe(0);
  });

  it("directly signs in to the selected local demo role without a password", async () => {
    const authState = makeAuthState("MAINTENANCE_ENGINEER", "engineer@feron.test");
    const user = userEvent.setup();
    let demoLoginBody: Record<string, unknown> | undefined;
    let hasLoggedIn = false;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/auth/me")) {
        return hasLoggedIn
          ? jsonResponse({ success: true, data: authState, meta: META })
          : jsonResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "No session" }, meta: META }, 401);
      }
      if (url.endsWith("/auth/csrf")) {
        return jsonResponse({ success: true, data: { csrfToken: "csrf-test-token-value-1234" }, meta: META });
      }
      if (url.endsWith("/auth/demo-login")) {
        hasLoggedIn = true;
        demoLoginBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonResponse({ success: true, data: authState, meta: META });
      }
      if (url.endsWith("/auth/sessions")) {
        return jsonResponse({ success: true, data: { sessions: [authState.session] }, meta: META });
      }
      return jsonResponse({ success: false, error: { code: "NOT_FOUND", message: "Not found" }, meta: META }, 404);
    });

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <App />
      </MemoryRouter>,
    );

    const engineerButton = screen.getByRole("button", { name: "Engineer demo" });
    await waitFor(() => expect(engineerButton).toBeEnabled());
    await user.click(engineerButton);

    await waitFor(() => expect(demoLoginBody).toEqual({ account: "engineer" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /user profile & active sessions/i })).toBeInTheDocument();
    });
    expect(localStorage.length).toBe(0);
  });

  it("renders registration password policy checklist, forgot password, reset password, unauthorized, and forbidden pages", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "No session" }, meta: META }, 401),
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={["/register"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /create your feron organization/i })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: /password policy requirements/i })).toBeInTheDocument();
    unmount();

    const f1 = render(
      <MemoryRouter initialEntries={["/forgot-password"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /forgot password/i })).toBeInTheDocument();
    f1.unmount();

    const r1 = render(
      <MemoryRouter initialEntries={["/reset-password?token=1234567890abcdef"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /reset password/i })).toBeInTheDocument();
    r1.unmount();

    const u1 = render(
      <MemoryRouter initialEntries={["/unauthorized"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /authentication required \(401\)/i })).toBeInTheDocument();
    u1.unmount();

    render(
      <MemoryRouter initialEntries={["/forbidden"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /access forbidden \(403\)/i })).toBeInTheDocument();
  });

  it("hides admin member-management and audit controls from VIEWER role on /organization", async () => {
    const viewerState = makeAuthState("VIEWER");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/auth/me")) {
        return jsonResponse({ success: true, data: viewerState, meta: META });
      }
      if (url.endsWith("/org/members")) {
        return jsonResponse({
          success: true,
          data: {
            organizationId: viewerState.activeOrganization.organizationId,
            organizationName: "North Plant",
            members: [
              {
                membershipId: "44444444-4444-4444-8444-444444444444",
                userId: viewerState.user.id,
                email: viewerState.user.email,
                fullName: viewerState.user.fullName,
                emailVerified: true,
                role: "VIEWER",
                createdAt: "2026-12-07T10:00:00.000Z",
              },
            ],
          },
          meta: META,
        });
      }
      return jsonResponse({ success: false, error: { code: "FORBIDDEN", message: "Forbidden" }, meta: META }, 403);
    });

    render(
      <MemoryRouter initialEntries={["/organization"]}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /north plant/i })).toBeInTheDocument();
    });

    expect(screen.queryByRole("heading", { name: /add verified user to organization/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /organization audit log/i })).not.toBeInTheDocument();
  });

  it("renders ForbiddenPage (403) when ProtectedRoute requires a permission the user lacks", async () => {
    const viewerState = makeAuthState("VIEWER");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ success: true, data: viewerState, meta: META }),
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter>
        <ThemeProvider>
          <QueryClientProvider client={qc}>
            <AuthProvider>
              <ProtectedRoute requiredPermission="settings:manage_members">
                <div>Admin Secret Area</div>
              </ProtectedRoute>
            </AuthProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /access forbidden \(403\)/i })).toBeInTheDocument();
    });
    expect(screen.queryByText("Admin Secret Area")).not.toBeInTheDocument();
  });

  it("reports registration validation errors without sending invalid credentials", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "No session" }, meta: META }, 401),
    );

    render(
      <MemoryRouter initialEntries={["/register"]}>
        <App />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith("/auth/register"))).toBe(false);
  });
});
