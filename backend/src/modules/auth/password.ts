import { PasswordSchema } from "@maintiq/contracts";
import argon2 from "argon2";
import { AppError } from "../../lib/errors.js";

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
} as const;

// Pre-computed Argon2id hash used to equalize response time when an email does not exist.
let dummyHashPromise: Promise<string> | undefined;

function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = argon2.hash("MaintIQ-Dummy-Timing-Guard-9!xQ", ARGON2_OPTIONS);
  }
  return dummyHashPromise;
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string | null | undefined, plain: string): Promise<boolean> {
  if (!hash) {
    await argon2.verify(await getDummyHash(), plain).catch(() => false);
    return false;
  }
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

export function assertPasswordPolicy(password: string, email?: string): void {
  const parsed = PasswordSchema.safeParse(password);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Password does not meet policy requirements", parsed.error.issues);
  }
  if (email) {
    const localPart = email.split("@")[0]?.trim().toLowerCase();
    if (localPart && localPart.length >= 3 && password.toLowerCase().includes(localPart)) {
      throw new AppError("VALIDATION_ERROR", "Password must not contain your email username");
    }
  }
}
