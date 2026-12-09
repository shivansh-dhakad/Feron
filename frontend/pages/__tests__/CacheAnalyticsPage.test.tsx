import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CacheAnalyticsPage } from "../CacheAnalyticsPage";

describe("CacheAnalyticsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not display estimated values when Redis measurements are unavailable", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      data: {
        available: false,
        source: "redis",
        message: "Redis cache metrics are unavailable",
      },
      meta: { requestId: "test-request", timestamp: new Date().toISOString() },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <CacheAnalyticsPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Redis cache metrics are unavailable")).toBeTruthy();
    expect(screen.queryByText("0.0%")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
