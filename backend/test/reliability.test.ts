import { describe, expect, it } from "vitest";
import {
  detectChangePoint,
  heuristicRiskScore,
  standardDeviation,
} from "../src/modules/analytics/reliability.routes.js";

describe("reliability analytics helpers", () => {
  it("keeps the risk score inside 0 to 100 and ranks worse signals higher", () => {
    const low = heuristicRiskScore({ recentFlagRate: 0, flaggedTotal: 0, criticality: 3, recency: 0, openCase: false });
    const high = heuristicRiskScore({ recentFlagRate: 1, flaggedTotal: 6, criticality: 5, recency: 1, openCase: true });
    expect(low).toBeGreaterThanOrEqual(0);
    expect(high).toBeLessThanOrEqual(100);
    expect(high).toBeGreaterThan(low);
  });

  it("finds a mean shift in a weekly flag series", () => {
    const result = detectChangePoint([1, 1, 1, 2, 5, 5, 5, 5]);
    expect(result).not.toBeNull();
    expect(result?.index).toBe(4);
    expect(result?.after).toBeGreaterThan(result?.before ?? 0);
  });

  it("returns no change point for short or stable series", () => {
    expect(detectChangePoint([1, 2])).toBeNull();
    expect(detectChangePoint([3, 3, 3, 3, 3, 3, 3, 3])).toBeNull();
  });

  it("computes a population standard deviation", () => {
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2, 5);
    expect(standardDeviation([4])).toBe(0);
  });
});
