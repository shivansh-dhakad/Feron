import { ForgotPasswordRequestSchema } from "@maintiq/contracts";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Button, Card, Input, PageHeader, ResponsiveContainer } from "../components/ui";
import { ApiClientError } from "../lib/api";

export function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const parsed = ForgotPasswordRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }

    setSubmitting(true);
    try {
      const msg = await forgotPassword(parsed.data);
      setMessage(msg);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to process request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow="Password Recovery"
          title="Forgot password"
          description="Request a single-use password reset link for your MaintIQ account."
        />

        <Card title="Reset Request">
          <form className="stack" onSubmit={(e) => void handleSubmit(e)} noValidate>
            {error ? (
              <div className="comparison-item" role="alert" style={{ borderColor: "var(--color-danger)" }}>
                <AlertCircle size={18} color="var(--color-danger)" aria-hidden="true" />
                <p className="comparison-item__desc" style={{ color: "var(--color-danger)" }}>{error}</p>
              </div>
            ) : null}

            {message ? (
              <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
                <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
                <p className="comparison-item__desc">{message}</p>
              </div>
            ) : null}

            <Input
              label="Work email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="engineer@plant-org.com"
              required
            />

            <div className="row" style={{ justifyContent: "space-between" }}>
              <Button
                type="submit"
                variant="primary"
                leadingIcon={<Mail size={16} aria-hidden="true" />}
                loading={submitting}
              >
                Send reset link
              </Button>
              <Link to="/login" className="pub-footer__link">
                Back to sign in
              </Link>
            </div>
          </form>
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
