import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { getData } from "./workspace";
import { useAnalyticsFilters } from "./analyticsFilters";
import { ReliabilitySchema, type Data } from "../pages/ReliabilityAnalyticsPage";

export function useReliabilityData() {
  const { activeOrganization } = useAuth();
  const orgId = activeOrganization?.organizationId;
  const filters = useAnalyticsFilters();
  const query = useQuery({
    queryKey: ["reliability", orgId, filters.queryString],
    queryFn: ({ signal }) => getData(`/analytics/reliability?${filters.queryString}`, ReliabilitySchema, signal),
  });
  return { filters, query, data: query.data as Data | undefined, orgId };
}