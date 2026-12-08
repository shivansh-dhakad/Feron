import { useQuery } from "@tanstack/react-query";
import { Activity, Gauge, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button, Card, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { apiGet } from "../lib/api";

const CacheMetricSchema = z.object({
  category: z.string(),
  hits: z.number(),
  misses: z.number(),
  errors: z.number(),
  evictions: z.number(),
  hitRate: z.number(),
  missRate: z.number(),
  requestVolume: z.number(),
  averageCacheLatencyMs: z.number(),
  avoidedProviderCalls: z.number(),
});
const CacheDataSchema = z.object({
  available: z.boolean(),
  source: z.literal("redis"),
  hasMeasurements: z.boolean().optional(),
  range: z.enum(["1h", "24h", "7d", "30d"]).optional(),
  collectedAt: z.string().optional(),
  totals: CacheMetricSchema.omit({ category: true }).optional(),
  categories: z.array(CacheMetricSchema).optional(),
  message: z.string().optional(),
});
const TimeBucketSchema = z.object({
  timestamp: z.string(),
  hits: z.number(),
  misses: z.number(),
  requestVolume: z.number(),
  averageCacheLatencyMs: z.number(),
});
const TimeSeriesDataSchema = z.object({
  available: z.boolean(),
  source: z.literal("redis"),
  range: z.enum(["1h", "24h", "7d", "30d"]).optional(),
  buckets: z.array(TimeBucketSchema).optional(),
  message: z.string().optional(),
});
const CacheResponseSchema = z.object({ success: z.literal(true), data: CacheDataSchema });
const TimeSeriesResponseSchema = z.object({ success: z.literal(true), data: TimeSeriesDataSchema });
type Range = "1h" | "24h" | "7d" | "30d";

const RANGE_LABELS: Record<Range, string> = {
  "1h": "Last hour",
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
};
const CATEGORY_LABELS: Record<string, string> = {
  embedding: "Embeddings",
  dense_retrieval: "Dense retrieval",
  hybrid_retrieval: "Hybrid retrieval",
  llm_response: "LLM responses",
  machine_metadata: "Machine metadata",
  dashboard_stats: "Dashboard statistics",
};

function percentage(value: number): string {
  return `${value.toFixed(1)}%`;
}

function latency(value: number): string {
  return `${value.toFixed(2)} ms`;
}

function LatencyChart({ buckets }: { buckets: z.infer<typeof TimeBucketSchema>[] }) {
  const measured = buckets.filter((bucket) => bucket.requestVolume > 0);
  if (measured.length === 0) {
    return <p className="cache-analytics__empty">No Redis cache latency samples were recorded in this period.</p>;
  }
  const peakLatency = Math.max(...measured.map((bucket) => bucket.averageCacheLatencyMs));
  const scale = Math.max(peakLatency, 1);
  const points = measured
    .map((bucket, index) => {
      const x = measured.length === 1 ? 50 : (index / (measured.length - 1)) * 100;
      const y = 100 - (bucket.averageCacheLatencyMs / scale) * 90;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div>
      <svg className="cache-analytics__chart" viewBox="0 0 100 100" role="img" aria-label="Average Redis cache latency trend">
        <polyline points={points} fill="none" stroke="var(--chart-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="cache-analytics__chart-meta">
        <span>{new Date(measured[0]!.timestamp).toLocaleString()}</span>
        <span>Peak bucket: {latency(peakLatency)}</span>
        <span>{new Date(measured[measured.length - 1]!.timestamp).toLocaleString()}</span>
      </div>
    </div>
  );
}

export function CacheAnalyticsPage() {
  const [range, setRange] = useState<Range>("24h");
  const summary = useQuery({
    queryKey: ["analytics", "cache", range],
    queryFn: async ({ signal }) =>
      (await apiGet(`/analytics/cache?range=${range}`, { schema: CacheResponseSchema, signal })).data,
    staleTime: 15_000,
  });
  const timeseries = useQuery({
    queryKey: ["analytics", "cache-timeseries", range],
    queryFn: async ({ signal }) =>
      (await apiGet(`/analytics/cache/timeseries?range=${range}`, { schema: TimeSeriesResponseSchema, signal })).data,
    staleTime: 15_000,
  });

  const refresh = () => {
    void summary.refetch();
    void timeseries.refetch();
  };
  const data = summary.data;
  const totals = data?.totals;

  return (
    <ResponsiveContainer>
      <PageHeader
        eyebrow="Analytics"
        title="Cache performance"
        description="Redis cache activity measured for your active organization."
        actions={
          <>
            <label className="field cache-analytics__range">
              <span className="field__label">Time range</span>
              <select className="control" value={range} onChange={(event) => setRange(event.target.value as Range)}>
                {Object.entries(RANGE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <Button
              variant="secondary"
              leadingIcon={<RefreshCw size={16} aria-hidden="true" />}
              loading={summary.isFetching || timeseries.isFetching}
              onClick={refresh}
            >
              Refresh
            </Button>
          </>
        }
      />

      {summary.isPending || timeseries.isPending ? (
        <LoadingIndicator label="Loading Redis cache analytics" />
      ) : summary.error || timeseries.error ? (
        <Card>
          <ErrorState
            title="Cache analytics unavailable"
            description="Redis cache measurements could not be loaded. Try again shortly."
            action={<Button variant="secondary" onClick={refresh}>Try again</Button>}
          />
        </Card>
      ) : !data?.available ? (
        <Card>
          <div className="cache-analytics__empty" role="status">
            <Activity size={24} aria-hidden="true" />
            <p>{data?.message ?? "Redis cache metrics are unavailable. No non-Redis estimates are shown."}</p>
          </div>
        </Card>
      ) : !data.hasMeasurements ? (
        <Card>
          <div className="cache-analytics__empty" role="status">
            <Activity size={24} aria-hidden="true" />
            <p>No Redis cache activity has been collected in this period.</p>
          </div>
        </Card>
      ) : (
        <div className="stack">
          <div className="grid grid--2 cache-analytics__overview">
            <Card>
              <div className="cache-analytics__metric">
                <TrendingUp size={20} aria-hidden="true" />
                <span>Hit rate</span>
                <strong>{percentage(totals?.hitRate ?? 0)}</strong>
                <small>{totals?.hits ?? 0} hits</small>
              </div>
            </Card>
            <Card>
              <div className="cache-analytics__metric">
                <TrendingDown size={20} aria-hidden="true" />
                <span>Miss rate</span>
                <strong>{percentage(totals?.missRate ?? 0)}</strong>
                <small>{totals?.misses ?? 0} misses</small>
              </div>
            </Card>
            <Card>
              <div className="cache-analytics__metric">
                <Activity size={20} aria-hidden="true" />
                <span>Request volume</span>
                <strong>{totals?.requestVolume ?? 0}</strong>
                <small>{totals?.errors ?? 0} cache errors excluded</small>
              </div>
            </Card>
            <Card>
              <div className="cache-analytics__metric">
                <Gauge size={20} aria-hidden="true" />
                <span>Average cache latency</span>
                <strong>{latency(totals?.averageCacheLatencyMs ?? 0)}</strong>
                <small>{totals?.avoidedProviderCalls ?? 0} provider calls avoided</small>
              </div>
            </Card>
          </div>

          <Card title="Cache category breakdown">
            {data.categories && data.categories.length > 0 ? (
              <ul className="cache-analytics__categories">
                {data.categories.map((category) => (
                  <li key={category.category}>
                    <div className="cache-analytics__category-head">
                      <strong>{CATEGORY_LABELS[category.category] ?? category.category}</strong>
                      <span>{category.requestVolume} requests · {percentage(category.hitRate)} hit rate</span>
                    </div>
                    <div className="cache-analytics__bar" aria-label={`${percentage(category.hitRate)} hit rate`}>
                      <span style={{ width: `${Math.min(100, Math.max(0, category.hitRate))}%` }} />
                    </div>
                    <small>{category.hits} hits · {category.misses} misses · {latency(category.averageCacheLatencyMs)} avg latency</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cache-analytics__empty">No Redis cache activity has been collected in this period.</p>
            )}
          </Card>

          <Card title="Latency trend">
            {timeseries.data?.available ? (
              <LatencyChart buckets={timeseries.data.buckets ?? []} />
            ) : (
              <p className="cache-analytics__empty">{timeseries.data?.message ?? "Redis latency trend is unavailable."}</p>
            )}
          </Card>
          <p className="cache-analytics__source">
            Source: Redis activity · {data.collectedAt ? `updated ${new Date(data.collectedAt).toLocaleString()}` : "timestamp unavailable"}
          </p>
        </div>
      )}
    </ResponsiveContainer>
  );
}
