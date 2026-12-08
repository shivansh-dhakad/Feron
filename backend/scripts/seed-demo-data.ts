import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/index.js";
import { getPrisma, disconnectPrisma } from "../src/infra/prisma.js";
import { DEMO_ORGANIZATION_SLUG } from "../src/modules/auth/demo-accounts.js";

type FactoryMachine = {
  id: string;
  machine_type: string;
  rpm: string;
  load_pct: string;
  power_kw: string;
  bearing_model: string;
  sensor_mount: string;
  age_years: string;
  temperature_c: string;
  label: string;
};

function readCsv(filePath: string): FactoryMachine[] {
  const raw = fs.readFileSync(filePath, "utf8").trim();
  const lines = raw.split(/\r?\n/);
  const header = (lines[0] ?? "").split(",");
  return lines.slice(1).map((line) => {
    const values = line.split(",");
    const row: Record<string, string> = {};
    header.forEach((key, index) => {
      if (key) row[key] = values[index] ?? "";
    });
    return row as unknown as FactoryMachine;
  });
}

function sampleRows(rows: FactoryMachine[], count: number): FactoryMachine[] {
  const step = Math.max(1, Math.floor(rows.length / count));
  const picked: FactoryMachine[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rows.length && picked.length < count; i += step) {
    const row = rows[i]!;
    if (!seen.has(row.id)) {
      seen.add(row.id);
      picked.push(row);
    }
  }
  return picked;
}

const MACHINE_TYPE_LABEL: Record<string, string> = {
  pump: "Pump",
  fan: "Fan",
  compressor: "Compressor",
  conveyor_motor: "Conveyor Motor",
};

const BEARING_INFO: Record<string, { bpfo: number; bpfi: number; bsf: number; ftf: number }> = {
  "6205": { bpfo: 3.585, bpfi: 5.415, bsf: 2.357, ftf: 0.398 },
  "6206": { bpfo: 3.572, bpfi: 5.428, bsf: 2.322, ftf: 0.397 },
  "6305": { bpfo: 3.064, bpfi: 4.936, bsf: 2.031, ftf: 0.383 },
  "6308": { bpfo: 3.091, bpfi: 4.909, bsf: 2.004, ftf: 0.386 },
  NU206: { bpfo: 4.18, bpfi: 6.82, bsf: 2.68, ftf: 0.38 },
  "22310": { bpfo: 5.32, bpfi: 7.68, bsf: 2.41, ftf: 0.409 },
};

async function main(): Promise<void> {
  if (env.NODE_ENV !== "development") {
    throw new Error("Demo data can only be seeded when NODE_ENV=development");
  }

  const csvPath = path.resolve(
    "C:/Users/shiva/Downloads/factory_doctor_round1/data/train/train_machines.csv",
  );
  const allRows = readCsv(csvPath);
  const sampled = sampleRows(allRows, 30);

  const prisma = getPrisma(env.DATABASE_URL);
  try {
    const organization = await prisma.organization.upsert({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      create: { name: "FERON Demo Organization", slug: DEMO_ORGANIZATION_SLUG },
      update: { name: "FERON Demo Organization" },
    });

    const membership = await prisma.organizationMembership.findFirst({
      where: { organizationId: organization.id },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
    if (!membership) {
      throw new Error("Seed demo accounts first (npm run db:seed:demo) before seeding demo data");
    }
    const creatorId = membership.userId;

    // Reset existing demo data for a clean, idempotent seed.
    await prisma.$transaction(async (tx) => {
      await tx.investigationEvidence.deleteMany({
        where: { investigation: { organizationId: organization.id } },
      });
      await tx.investigation.deleteMany({ where: { organizationId: organization.id } });
      await tx.maintenanceCase.deleteMany({ where: { organizationId: organization.id } });
      await tx.diagnostic.deleteMany({ where: { organizationId: organization.id } });
      await tx.sensorUpload.deleteMany({ where: { organizationId: organization.id } });
      await tx.machine.deleteMany({ where: { organizationId: organization.id } });
      await tx.documentChunk.deleteMany({
        where: { document: { organizationId: organization.id } },
      });
      await tx.document.deleteMany({ where: { organizationId: organization.id } });
      await tx.report.deleteMany({ where: { organizationId: organization.id } });
    });

    // Machines
    const machineIds: string[] = [];
    for (const row of sampled) {
      const typeLabel = MACHINE_TYPE_LABEL[row.machine_type] ?? row.machine_type;
      const name = `${typeLabel} ${row.id}`;
      const criticality =
        row.label === "bearing_fault" || row.label === "misalignment" ? 4 : row.label === "looseness" ? 5 : 3;
      const machine = await prisma.machine.create({
        data: {
          organizationId: organization.id,
          name,
          externalId: row.id,
          category: "ELECTRIC_MOTOR",
          manufacturer: "Factory Doctor Motors",
          model: `${typeLabel} Motor ${row.bearing_model}`,
          serialNumber: `SN-${row.id}`,
          location: `${typeLabel} line - ${row.sensor_mount === "bearing_housing" ? "Bay A" : "Bay B"}`,
          criticality,
          metadata: {
            machineType: row.machine_type,
            rpm: Number(row.rpm),
            loadPct: Number(row.load_pct),
            powerKw: Number(row.power_kw),
            bearingModel: row.bearing_model,
            sensorMount: row.sensor_mount,
            ageYears: Number(row.age_years),
            temperatureC: Number(row.temperature_c),
            faultLabel: row.label,
            source: "factory_doctor_round1",
          },
        },
      });
      machineIds.push(machine.id);
    }

    // Manuals / documents
    const bearings = Object.keys(BEARING_INFO);
    for (const model of bearings) {
      const info = BEARING_INFO[model]!;
      const title = `Maintenance Manual - Bearing ${model}`;
      const document = await prisma.document.create({
        data: {
          organizationId: organization.id,
          uploadedById: creatorId,
          title,
          documentType: "manual",
          version: 1,
          ingestionStatus: "READY",
          metadata: { bearingModel: model, source: "factory_doctor_round1" },
        },
      });
      const chunks = [
        `Bearing ${model} fault frequencies (orders of running speed): BPFO ${info.bpfo}x, BPFI ${info.bpfi}x, BSF ${info.bsf}x, FTF ${info.ftf}x. Inspect the envelope spectrum around 400-1000 Hz for repeating knocks.`,
        `Installation and lubrication guidance for bearing ${model}: verify shaft alignment within 0.05 mm, torque mounting bolts to specification, and re-grease every 2000 operating hours. Replace if pitting or spalling is observed.`,
        `Troubleshooting ${model}: a cracked outer race produces sharp knocks at BPFO; an inner-race defect modulates at 1x; ball defects appear at 2x BSF with FTF amplitude modulation. Confirm with vibration and temperature trend.`,
      ];
      await prisma.documentChunk.createMany({
        data: chunks.map((content, index) => ({
          documentId: document.id,
          chunkIndex: index,
          content,
          tokenCount: content.split(/\s+/).length,
          metadata: { bearingModel: model },
        })),
      });
    }

    const guideTitle = "Factory Doctor Vibration Analysis Guide";
    const guide = await prisma.document.create({
      data: {
        organizationId: organization.id,
        uploadedById: creatorId,
        title: guideTitle,
        documentType: "manual",
        version: 1,
        ingestionStatus: "READY",
        metadata: { source: "factory_doctor_round1" },
      },
    });
    const guideChunks = [
      "Vibration sampling: 2048 samples per second for one second. FFT bin k corresponds to k Hz. Measure amplitudes at 1X, 2X, 3X ... 10X of running speed (rpm/60) and at half-orders.",
      "Fault signatures: imbalance shows strong 1X; misalignment shows strong 2X with 3X; bearing faults show sharp repeating knocks in the envelope spectrum at BPFO/BPFI/BSF/FTF; looseness shows many harmonics and half-orders with a clipped waveform.",
      "Sensor mount matters: bearing_housing mounts give clearer knock signals; motor_base mounts attenuate high-frequency content. Bearing faults on motor_base mounts are harder to detect and may rely on temperature trends.",
      "Machine types have different normal vibration levels: fans shake more than compressors. Combine spectral features with machine_type, load_pct and sensor_mount.",
    ];
    await prisma.documentChunk.createMany({
      data: guideChunks.map((content, index) => ({
        documentId: guide.id,
        chunkIndex: index,
        content,
        tokenCount: content.split(/\s+/).length,
      })),
    });

    // Maintenance cases + diagnostics for a subset
    for (let i = 0; i < sampled.length; i++) {
      const row = sampled[i]!;
      const machineId = machineIds[i]!;
      if (row.label === "healthy") continue;

      const occurred = new Date(Date.now() - (i + 1) * 86_400_000);
      await prisma.maintenanceCase.create({
        data: {
          organizationId: organization.id,
          machineId,
          title: `${MACHINE_TYPE_LABEL[row.machine_type]} vibration investigation - ${row.label}`,
          description: `Machine ${row.id} reported ${row.label} signature. RPM ${row.rpm}, load ${row.load_pct}%, bearing ${row.bearing_model}, mount ${row.sensor_mount}, temperature ${row.temperature_c} C.`,
          resolution:
            row.label === "bearing_fault"
              ? "Replaced damaged bearing and re-aligned shaft. Vibration returned to baseline."
              : row.label === "misalignment"
                ? "Re-aligned motor and driven equipment; re-torqued coupling bolts."
                : row.label === "imbalance"
                  ? "Cleaned impeller and rebalanced rotor to ISO G2.5."
                  : "Tightened loose foundation bolts and repaired cracked base plate.",
          status: i % 3 === 0 ? "OPEN" : "RESOLVED",
          occurredAt: occurred,
          ...(i % 3 !== 0 ? { resolvedAt: new Date(occurred.getTime() + 7 * 86_400_000) } : {}),
        },
      });

      if (i % 2 === 0) {
        await prisma.diagnostic.create({
          data: {
            organizationId: organization.id,
            machineId,
            createdById: creatorId,
            status: "COMPLETED",
            faultClass: row.label,
            confidence: 0.85 + (i % 5) * 0.03,
            result: {
              predictedFault: row.label,
              confidence: 0.85 + (i % 5) * 0.03,
              source: "factory_doctor_round1",
            },
            completedAt: new Date(),
          },
        });
      }
    }

    console.info(`Seeded ${sampled.length} machines, ${bearings.length + 1} manuals, and demo cases/diagnostics into ${DEMO_ORGANIZATION_SLUG}`);
  } finally {
    await disconnectPrisma();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
