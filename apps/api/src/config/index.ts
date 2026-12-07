import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { loadEnv } from "./env.js";

// Load the repository-level .env regardless of the process working directory.
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../../.env") });

export const env = loadEnv();
export { loadEnv } from "./env.js";
export type { Env } from "./env.js";
