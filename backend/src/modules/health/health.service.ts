import type { LivenessData, ReadinessData } from "@maintiq/contracts";
import { runProbe, type DependencyProbe } from "./probes.js";

export interface HealthServiceOptions {
  serviceName: string;
  version: string;
  probes: DependencyProbe[];
  probeTimeoutMs: number;
}

export class HealthService {
  constructor(private readonly opts: HealthServiceOptions) {}

  liveness(): LivenessData {
    return {
      status: "alive",
      service: this.opts.serviceName,
      version: this.opts.version,
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  async readiness(): Promise<ReadinessData> {
    const checks = await Promise.all(
      this.opts.probes.map((p) => runProbe(p, this.opts.probeTimeoutMs)),
    );
    return {
      status: checks.every((c) => c.status === "up") ? "ready" : "not_ready",
      service: this.opts.serviceName,
      version: this.opts.version,
      checks,
    };
  }
}
