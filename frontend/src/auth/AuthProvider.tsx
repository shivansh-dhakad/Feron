import {
  AuthResponseSchema,
  MessageResponseSchema,
  RegisterResponseSchema,
  type AuthStateData,
  type ForgotPasswordRequest,
  type LoginRequest,
  type OrganizationMembershipSummary,
  type Permission,
  type RegisterData,
  type RegisterRequest,
  type ResendVerificationRequest,
  type ResetPasswordRequest,
  type UpdateProfileRequest,
  type UserProfile,
  type VerifyEmailRequest,
} from "@feron/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { ApiClientError, apiGet, apiMutate, setCsrfToken } from "../lib/api";
import type { DemoLoginAccount } from "./demo-accounts";
import { clearSignedOut, markSignedOut } from "./logout-redirect";

export const authKeys = {
  me: ["auth", "me"] as const,
  sessions: ["auth", "sessions"] as const,
  members: ["org", "members"] as const,
  auditLogs: ["org", "audit-logs"] as const,
  settings: ["org", "settings"] as const,
};

interface AuthContextValue {
  auth: AuthStateData | null;
  user: UserProfile | null;
  activeOrganization: OrganizationMembershipSummary | null;
  memberships: OrganizationMembershipSummary[];
  isLoading: boolean;
  isAuthenticated: boolean;
  hasPermission: (permission: Permission) => boolean;
  login: (input: LoginRequest) => Promise<AuthStateData>;
  loginDemo: (account: DemoLoginAccount) => Promise<AuthStateData>;
  register: (input: RegisterRequest) => Promise<RegisterData>;
  verifyEmail: (input: VerifyEmailRequest) => Promise<string>;
  resendVerification: (input: ResendVerificationRequest) => Promise<string>;
  forgotPassword: (input: ForgotPasswordRequest) => Promise<string>;
  resetPassword: (input: ResetPasswordRequest) => Promise<string>;
  logout: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<AuthStateData>;
  updateProfile: (input: UpdateProfileRequest) => Promise<AuthStateData>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchCurrentSession(signal?: AbortSignal): Promise<AuthStateData | null> {
  try {
    const res = await apiGet("/auth/me", { schema: AuthResponseSchema, signal });
    setCsrfToken(res.data.csrfToken);
    return res.data;
  } catch (err) {
    if (err instanceof ApiClientError && (err.status === 401 || err.kind === "network")) {
      return null;
    }
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: auth = null, isPending, refetch } = useQuery({
    queryKey: authKeys.me,
    queryFn: ({ signal }) => fetchCurrentSession(signal),
    retry: false,
    staleTime: 30_000,
  });

  const applyAuth = useCallback(
    (next: AuthStateData | null) => {
      setCsrfToken(next?.csrfToken ?? null);
      queryClient.setQueryData(authKeys.me, next);
    },
    [queryClient],
  );

  const login = useCallback(
    async (input: LoginRequest): Promise<AuthStateData> => {
      const res = await apiMutate("POST", "/auth/login", { schema: AuthResponseSchema, body: input });
      clearSignedOut();
      await queryClient.cancelQueries({ queryKey: authKeys.me });
      applyAuth(res.data);
      await queryClient.invalidateQueries({ queryKey: ["org"] });
      return res.data;
    },
    [applyAuth, queryClient],
  );

  const loginDemo = useCallback(
    async (account: DemoLoginAccount): Promise<AuthStateData> => {
      const res = await apiMutate("POST", "/auth/demo-login", {
        schema: AuthResponseSchema,
        body: { account },
      });
      clearSignedOut();
      await queryClient.cancelQueries({ queryKey: authKeys.me });
      applyAuth(res.data);
      await queryClient.invalidateQueries({ queryKey: ["org"] });
      return res.data;
    },
    [applyAuth, queryClient],
  );

  const register = useCallback(async (input: RegisterRequest): Promise<RegisterData> => {
    const res = await apiMutate("POST", "/auth/register", { schema: RegisterResponseSchema, body: input });
    return res.data;
  }, []);

  const verifyEmail = useCallback(async (input: VerifyEmailRequest): Promise<string> => {
    const res = await apiMutate("POST", "/auth/verify-email", { schema: MessageResponseSchema, body: input });
    return res.data.message;
  }, []);

  const resendVerification = useCallback(async (input: ResendVerificationRequest): Promise<string> => {
    const res = await apiMutate("POST", "/auth/resend-verification", { schema: MessageResponseSchema, body: input });
    return res.data.message;
  }, []);

  const forgotPassword = useCallback(async (input: ForgotPasswordRequest): Promise<string> => {
    const res = await apiMutate("POST", "/auth/forgot-password", { schema: MessageResponseSchema, body: input });
    return res.data.message;
  }, []);

  const resetPassword = useCallback(
    async (input: ResetPasswordRequest): Promise<string> => {
      const res = await apiMutate("POST", "/auth/reset-password", { schema: MessageResponseSchema, body: input });
      applyAuth(null);
      return res.data.message;
    },
    [applyAuth],
  );

  const logout = useCallback(async (): Promise<void> => {
    markSignedOut();
    try {
      await apiMutate("POST", "/auth/logout", { schema: MessageResponseSchema });
    } finally {
      applyAuth(null);
      queryClient.removeQueries({ queryKey: ["auth", "sessions"] });
      queryClient.removeQueries({ queryKey: ["org"] });
    }
  }, [applyAuth, queryClient]);

  const switchOrganization = useCallback(
    async (organizationId: string): Promise<AuthStateData> => {
      const res = await apiMutate("POST", "/auth/switch-organization", {
        schema: AuthResponseSchema,
        body: { organizationId },
      });
      applyAuth(res.data);
      await queryClient.invalidateQueries({ queryKey: ["org"] });
      return res.data;
    },
    [applyAuth, queryClient],
  );

  const updateProfile = useCallback(
    async (input: UpdateProfileRequest): Promise<AuthStateData> => {
      const res = await apiMutate("PATCH", "/auth/profile", {
        schema: AuthResponseSchema,
        body: input,
      });
      applyAuth(res.data);
      return res.data;
    },
    [applyAuth],
  );

  const refreshAuth = useCallback(async (): Promise<void> => {
    await refetch();
  }, [refetch]);

  const hasPermission = useCallback(
    (permission: Permission): boolean => {
      if (!auth) return false;
      return auth.activeOrganization.permissions.includes(permission);
    },
    [auth],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      auth,
      user: auth?.user ?? null,
      activeOrganization: auth?.activeOrganization ?? null,
      memberships: auth?.memberships ?? [],
      isLoading: isPending,
      isAuthenticated: Boolean(auth),
      hasPermission,
      login,
      loginDemo,
      register,
      verifyEmail,
      resendVerification,
      forgotPassword,
      resetPassword,
      logout,
      switchOrganization,
      updateProfile,
      refreshAuth,
    }),
    [
      auth,
      isPending,
      hasPermission,
      login,
      loginDemo,
      register,
      verifyEmail,
      resendVerification,
      forgotPassword,
      resetPassword,
      logout,
      switchOrganization,
      updateProfile,
      refreshAuth,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
