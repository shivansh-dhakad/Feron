import { LoginRequestSchema } from "@feron/contracts";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, LogIn, Mail } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { DEMO_LOGIN_OPTIONS, type DemoLoginAccount } from "../auth/demo-accounts";
import { wasSignedOut } from "../auth/logout-redirect";
import { Button, Card, Input, PageHeader, ResponsiveContainer } from "../components/ui";
import { ApiClientError } from "../lib/api";
import { roleHome } from "../lib/home";

export function LoginPage() {
  const { login, loginDemo, resendVerification, isLoading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // A page that sent an unauthenticated visitor here is only restored when the
  // session simply expired. After a deliberate sign out the next user starts at
  // their own role home page instead of the previous user's last page.
  const [signedOut] = useState(wasSignedOut);
  const requestedFrom = (location.state as { from?: string } | null)?.from;
  const from = requestedFrom && !signedOut ? requestedFrom : "/dashboard";

  /** Each role lands on its own home when no protected page sent it here. */
  function landingFor(role: string | undefined): string {
    return from === "/dashboard" ? roleHome(role) : from;
  }

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingDemoAccount, setSubmittingDemoAccount] = useState<DemoLoginAccount | null>(null);
  const [resending, setResending] = useState(false);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated && redirectTo) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTo]);

  async function signIn(input: { email: string; password: string }) {
    setError(null);
    setResendMessage(null);
    setUnverifiedEmail(null);
    setSubmitting(true);
    try {
      const result = await login(input);
      setRedirectTo(landingFor(result.activeOrganization?.role));
    } catch (err) {
      if (err instanceof ApiClientError) {
        const reason =
          err.details && typeof err.details === "object" && "reason" in err.details
            ? (err.details as { reason?: string }).reason
            : undefined;
        if (reason === "EMAIL_NOT_VERIFIED") {
          setUnverifiedEmail(input.email);
        }
        setError(err.message);
      } else {
        setError("Sign in failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = LoginRequestSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your email and password");
      return;
    }
    await signIn(parsed.data);
  }

  async function handleDemoLogin(account: DemoLoginAccount) {
    setError(null);
    setResendMessage(null);
    setUnverifiedEmail(null);
    setSubmitting(true);
    setSubmittingDemoAccount(account);
    try {
      const result = await loginDemo(account);
      setRedirectTo(landingFor(result.activeOrganization?.role));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Demo sign in failed. Please try again.");
    } finally {
      setSubmitting(false);
      setSubmittingDemoAccount(null);
    }
  }

  async function handleResend() {
    if (!unverifiedEmail) return;
    setResending(true);
    setResendMessage(null);
    try {
      const msg = await resendVerification({ email: unverifiedEmail });
      setResendMessage(msg);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to resend verification email.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow="Workspace Access"
          title="Sign in to FERON"
          description="Access organization-scoped diagnostics, technical documentation, and maintenance reports."
        />

        <Card title="Account Sign In">
          {error ? (
            <div className="comparison-item" role="alert" style={{ borderColor: "var(--color-danger)" }}>
              <AlertCircle size={18} color="var(--color-danger)" aria-hidden="true" />
              <div className="stack" style={{ gap: "var(--space-2)" }}>
                <p className="comparison-item__desc" style={{ color: "var(--color-danger)" }}>{error}</p>
                {unverifiedEmail ? (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leadingIcon={<Mail size={15} aria-hidden="true" />}
                      loading={resending}
                      onClick={() => void handleResend()}
                    >
                      Resend verification email
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {resendMessage ? (
            <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
              <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
              <p className="comparison-item__desc">{resendMessage}</p>
            </div>
          ) : null}

          <form className="stack" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <Input
              label="Work email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="engineer@plant-org.com"
              required
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />

            <div className="row" style={{ justifyContent: "space-between" }}>
              <Link to="/forgot-password" className="pub-footer__link">
                Forgot password?
              </Link>
              <Link to="/register" className="pub-footer__link">
                Create organization account
              </Link>
            </div>

            <div className="row">
              <Button
                type="submit"
                variant="primary"
                leadingIcon={<LogIn size={16} aria-hidden="true" />}
                loading={submitting}
                disabled={isLoading}
              >
                Sign in
              </Button>
              <Link to="/" className="btn btn--ghost">
                Back to landing page
              </Link>
            </div>
          </form>

          {import.meta.env.DEV ? (
            <div className="stack" style={{ marginTop: "var(--space-5)" }}>
              <p className="workspace-muted">Or continue with a local demo account</p>
              <div className="row" role="group" aria-label="Demo account sign in" style={{ flexWrap: "wrap" }}>
                {DEMO_LOGIN_OPTIONS.map(({ account, label }) => (
                  <Button
                    key={account}
                    variant="secondary"
                    size="sm"
                    loading={submittingDemoAccount === account}
                    disabled={isLoading || submitting}
                    onClick={() => void handleDemoLogin(account)}
                  >
                    {label} demo
                  </Button>
                ))}
              </div>
              <p className="workspace-muted">Development only. Demo accounts must be seeded locally.</p>
            </div>
          ) : null}
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
