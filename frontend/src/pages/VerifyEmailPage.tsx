import { VerifyEmailRequestSchema } from "@maintiq/contracts";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, MailCheck } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Button, Card, Input, PageHeader, ResponsiveContainer } from "../components/ui";
import { ApiClientError } from "../lib/api";

export function VerifyEmailPage() {
  const { verifyEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";

  const [token, setToken] = useState(initialToken);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!initialToken) return;
    let active = true;
    setSubmitting(true);
    verifyEmail({ token: initialToken })
      .then((msg) => {
        if (active) setStatusMessage(msg);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiClientError ? err.message : "Verification failed.");
        }
      })
      .finally(() => {
        if (active) setSubmitting(false);
      });
    return () => {
      active = false;
    };
  }, [initialToken, verifyEmail]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    const parsed = VerifyEmailRequestSchema.safeParse({ token });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid verification token");
      return;
    }
    setSubmitting(true);
    try {
      const msg = await verifyEmail(parsed.data);
      setStatusMessage(msg);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow="Account Verification"
          title="Verify email address"
          description="Confirm ownership of your email address to activate workspace sign-in."
        />

        <Card title="Email Verification">
          {statusMessage ? (
            <div className="stack">
              <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
                <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
                <p className="comparison-item__desc">{statusMessage}</p>
              </div>
              <div>
                <Link to="/login" className="btn btn--primary">
                  Continue to sign in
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
                label="Verification token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token from your email"
                required
              />

              <div className="row">
                <Button
                  type="submit"
                  variant="primary"
                  leadingIcon={<MailCheck size={16} aria-hidden="true" />}
                  loading={submitting}
                >
                  Verify email
                </Button>
                <Link to="/login" className="btn btn--ghost">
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
