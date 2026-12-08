import type { Logger } from "pino";

export interface EmailMessage {
  to: string;
  subject: string;
  actionUrl: string;
  token: string;
  kind: "verification" | "password_reset";
}

export interface Mailer {
  sendVerificationEmail(to: string, fullName: string, verifyUrl: string, token: string): Promise<void>;
  sendPasswordResetEmail(to: string, fullName: string, resetUrl: string, token: string): Promise<void>;
}

export class LoggerMailer implements Mailer {
  constructor(
    private readonly logger: Logger,
    private readonly exposeLinksInLog: boolean,
  ) {}

  async sendVerificationEmail(to: string, _fullName: string, verifyUrl: string): Promise<void> {
    this.logger.info(
      {
        mailKind: "email_verification",
        to,
        ...(this.exposeLinksInLog ? { actionUrl: verifyUrl } : {}),
      },
      "Dispatched email verification message",
    );
  }

  async sendPasswordResetEmail(to: string, _fullName: string, resetUrl: string): Promise<void> {
    this.logger.info(
      {
        mailKind: "password_reset",
        to,
        ...(this.exposeLinksInLog ? { actionUrl: resetUrl } : {}),
      },
      "Dispatched password reset message",
    );
  }
}

export class MemoryMailer implements Mailer {
  readonly sent: EmailMessage[] = [];

  async sendVerificationEmail(to: string, _fullName: string, verifyUrl: string, token: string): Promise<void> {
    this.sent.push({ to, subject: "Verify your MaintIQ email", actionUrl: verifyUrl, token, kind: "verification" });
  }

  async sendPasswordResetEmail(to: string, _fullName: string, resetUrl: string, token: string): Promise<void> {
    this.sent.push({ to, subject: "Reset your MaintIQ password", actionUrl: resetUrl, token, kind: "password_reset" });
  }
}
