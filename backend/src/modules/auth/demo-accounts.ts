import type { Role } from "@maintiq/contracts";

export const DEMO_ORGANIZATION_SLUG = "maintiq-demo-organization";
export const DEMO_LOGIN_ACCOUNT_KEYS = ["admin", "engineer", "analyst"] as const;

export type DemoLoginAccount = (typeof DEMO_LOGIN_ACCOUNT_KEYS)[number];

export const DEMO_LOGIN_ACCOUNTS: Record<DemoLoginAccount, { email: string; fullName: string; role: Role }> = {
  admin: { email: "admin@maintiq.test", fullName: "Demo Administrator", role: "ADMIN" },
  engineer: { email: "engineer@maintiq.test", fullName: "Demo Maintenance Engineer", role: "MAINTENANCE_ENGINEER" },
  analyst: { email: "analyst@maintiq.test", fullName: "Demo Analyst", role: "ANALYST" },
};

export const DEMO_SEED_ACCOUNTS = [
  ...Object.values(DEMO_LOGIN_ACCOUNTS),
  { email: "viewer@maintiq.test", fullName: "Demo Viewer", role: "VIEWER" as const },
];
