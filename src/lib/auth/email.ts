import { createTransport } from "nodemailer";
import type { ArtexServerConfig } from "@/lib/env";

export type VerificationEmailMessage = {
  email: string;
  verificationUrl: string;
  token: string;
};

export type VerificationEmailSender = (message: VerificationEmailMessage) => Promise<void>;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

export function createVerificationEmailSender(config: ArtexServerConfig): VerificationEmailSender {
  const secureTransport = config.smtpUrl?.startsWith("smtps:") ?? false;
  const transporter = config.smtpUrl
    ? createTransport({
        url: config.smtpUrl,
        secure: secureTransport,
        ...(!secureTransport ? { requireTLS: true } : {}),
        tls: { rejectUnauthorized: true },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      })
    : null;

  return async ({ email, verificationUrl }) => {
    if (!transporter || !config.emailFrom) {
      throw new Error("Email verification delivery is not configured.");
    }

    const safeUrl = escapeHtml(verificationUrl);
    await transporter.sendMail({
      from: config.emailFrom,
      to: email,
      subject: "Verify your Artex email address",
      text: `Verify your Artex email address by opening this link: ${verificationUrl}`,
      html: `<p>Verify your Artex email address:</p><p><a href="${safeUrl}">Verify email</a></p><p>This link expires after one hour. If you did not create an Artex account, you can ignore this message.</p>`,
    });
  };
}
