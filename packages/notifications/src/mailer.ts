import nodemailer from "nodemailer";

/**
 * Envoi d'e-mails par SMTP.
 * - En local : Mailpit (smtp://localhost:1025), interface sur http://localhost:8025.
 * - En production : n'importe quel fournisseur SMTP (Resend, Postmark, Brevo…).
 */
export function createMailer(config: { SMTP_URL: string; EMAIL_FROM: string }) {
	const transport = nodemailer.createTransport(config.SMTP_URL);
	return {
		send(message: {
			to: string;
			subject: string;
			text: string;
			html?: string;
		}) {
			return transport.sendMail({ from: config.EMAIL_FROM, ...message });
		},
	};
}

export type Mailer = ReturnType<typeof createMailer>;
