import { CheckCircle2, Circle } from "lucide-react";
import { PASSWORD_MIN_LENGTH } from "@maintiq/contracts";

const RULES = [
  { label: `At least ${PASSWORD_MIN_LENGTH} characters`, test: (p: string) => p.length >= PASSWORD_MIN_LENGTH },
  { label: "One uppercase letter (A-Z)", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter (a-z)", test: (p: string) => /[a-z]/.test(p) },
  { label: "One digit (0-9)", test: (p: string) => /\d/.test(p) },
  { label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul
      aria-label="Password policy requirements"
      style={{
        listStyle: "none",
        margin: 0,
        padding: "var(--space-3)",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--color-border)",
        background: "var(--color-bg)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-1)",
      }}
    >
      {RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li
            key={rule.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2)",
              fontSize: "var(--text-xs)",
              fontFamily: "var(--font-mono)",
              color: met ? "var(--color-success)" : "var(--color-text-muted)",
            }}
          >
            {met ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
