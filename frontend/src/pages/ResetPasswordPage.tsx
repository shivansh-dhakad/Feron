import { ResetPasswordRequestSchema } from "@maintiq/contracts";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PasswordChecklist } from "../components/auth/PasswordChecklist";
import { Button, Card, Input, PageHeader, ResponsiveContainer } from "../components/ui";
import { ApiClientError } from "../lib/api";

export function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get("token") ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const parsed = ResetPasswordRequestSchema.safeParse({ token, newPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your reset token and new password");
      return;
    }

    setSubmitting(true);
    try {
      const msg = await resetPassword(parsed.data);
      setMessage(msg);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Password reset failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow="Password Recovery"
          title="Reset password"
          description="Set a new password. Completing a password reset revokes all active sessions."
        />

        <Card title="Choose New Password">
          {message ? (
            <div className="stack">
              <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
                <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
                <p className="comparison-item__desc">{message}</p>
              </div>
              <div>
                <Link to="/login" className="btn btn--primary">
                  Sign in with new password
                </Link>
              </div>
            </div>
          ) : (
            <form className="stack" onSubmit={(e) => void handleSubmit(e)} noValidate>
              {error ? (
                <div className="comparison-item" role="alert" style={{ borderColor: "var(--color-danger)" }}>
                  <AlertCircle size={18} color="var(--color-danger)" aria-hidden="true" />
                  <p className="comparison-item__desc" style={{ color: "var(--color-danger)" }}>{error}</p>
                </div>
              ) : null}

              <Input
                label="Reset token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                required
              />

              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter a strong new password"
                required
              />

              <PasswordChecklist password={newPassword} />

              <div className="row" style={{ justifyContent: "space-between" }}>
                <Button
                  type="submit"
                  variant="primary"
                  leadingIcon={<KeyRound size={16} aria-hidden="true" />}
                  loading={submitting}
                >
                  Update password
                </Button>
                <Link to="/login" className="pub-footer__link">
                  Back to sign in
                </Link>
              </div>
            </form>
          )}
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
