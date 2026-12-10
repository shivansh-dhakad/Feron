import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

export type AnalyticsFilters = {
  from: string;
  to: string;
  machineId: string;
  line: string;
  criticality: string;
  faultClass: string;
};

export function useAnalyticsFilters(): AnalyticsFilters & {
  setFrom: (value: string) => void;
  setTo: (value: string) => void;
  setMachineId: (value: string) => void;
  setLine: (value: string) => void;
  setCriticality: (value: string) => void;
  setFaultClass: (value: string) => void;
  reset: () => void;
  queryString: string;
  params: URLSearchParams;
} {
  const [searchParams, setSearchParams] = useSearchParams();

  const from = searchParams.get("from") ?? daysAgo(180);
  const to = searchParams.get("to") ?? today();
  const machineId = searchParams.get("machineId") ?? "";
  const line = searchParams.get("line") ?? "";
  const criticality = searchParams.get("criticality") ?? "";
  const faultClass = searchParams.get("faultClass") ?? "";

  const update = useCallback(
    (key: string, value: string) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      }, { replace: true });
    },
    [setSearchParams],
  );

  const queryString = (() => {
    const query = new URLSearchParams();
    if (from) query.set("from", `${from}T00:00:00.000Z`);
    if (to) query.set("to", `${to}T23:59:59.999Z`);
    if (machineId) query.set("machineId", machineId);
    if (line) query.set("line", line);
    if (criticality) query.set("criticality", criticality);
    if (faultClass) query.set("faultClass", faultClass);
    return query.toString();
  })();

  return {
    from,
    to,
    machineId,
    line,
    criticality,
    faultClass,
    setFrom: (value: string) => update("from", value),
    setTo: (value: string) => update("to", value),
    setMachineId: (value: string) => update("machineId", value),
    setLine: (value: string) => update("line", value),
    setCriticality: (value: string) => update("criticality", value),
    setFaultClass: (value: string) => update("faultClass", value),
    reset: () => {
      setSearchParams(new URLSearchParams(), { replace: true });
    },
    queryString,
    params: searchParams,
  };
}