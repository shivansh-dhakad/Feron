import { RegisterRequestSchema } from "@maintiq/contracts";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PasswordChecklist } from "../components/auth/PasswordChecklist";
import { Button, Card, Input, PageHeader, ResponsiveContainer } from "../components/ui";
import { ApiClientError } from "../lib/api";

export function RegisterPage() {
  const { register } = useAuth();
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const parsed = RegisterRequestSchema.safeParse({
      fullName,
      organizationName,
      email,
      password,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review your registration details");
      return;
    }

    setSubmitting(true);
    try {
      const res = await register(parsed.data);
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow="Onboarding"
          title="Create your MaintIQ organization"
          description="Register an organization workspace. The founding user receives ADMIN permissions."
        />

        <Card title="Organization Registration">
          {successMsg ? (
            <div className="stack">
              <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
                <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
                <div className="stack" style={{ gap: "var(--space-2)" }}>
                  <h2 className="comparison-item__title">Verify your email address</h2>
                  <p className="comparison-item__desc">{successMsg}</p>
                </div>
              </div>
              <div className="row">
                <Link to="/verify-email" className="btn btn--primary">
                  Enter verification token
                </Link>
                <Link to="/login" className="btn btn--secondary">
                  Go to sign in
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
                label="Full name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jordan Patel"
                required
              />

              <Input
                label="Organization name"
                autoComplete="organization"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="North Plant Reliability"
                required
              />

              <Input
                label="Work email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@northplant.com"
                required
              />

              <Input
                label="Password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                required
              />

              <PasswordChecklist password={password} />

              <div className="row" style={{ justifyContent: "space-between" }}>
                <Button
                  type="submit"
                  variant="primary"
                  leadingIcon={<UserPlus size={16} aria-hidden="true" />}
                  loading={submitting}
                >
                  Create account
                </Button>
                <Link to="/login" className="pub-footer__link">
                  Already have an account? Sign in
                </Link>
              </div>
            </form>
          )}
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
