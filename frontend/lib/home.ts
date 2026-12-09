/** The first page a signed-in role should see, and the brand link target. */
export function roleHome(role: string | undefined): string {
  if (role === "ADMIN") return "/admin";
  if (role === "MAINTENANCE_ENGINEER") return "/workspace";
  if (role === "ANALYST") return "/analytics/reliability";
  return "/dashboard";
}
