"use client";

import { Input } from "@journal-trading/ui/components/input";
import { Label } from "@journal-trading/ui/components/label";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import z from "zod";

import { authClient } from "@/lib/auth-client";

const submit =
	"bg-primary text-primary-foreground hover:bg-primary/90 h-12 w-full rounded-[10px] text-[15px] font-semibold transition disabled:opacity-60";
const field = "bg-background/70 h-11 rounded-lg";

/** Étape 1 : on demande l'e-mail et on envoie le lien. */
export function ForgotPasswordForm() {
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	const [sent, setSent] = useState(false);

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		const parsed = z.email().safeParse(email.trim());
		if (!parsed.success) {
			setError("Adresse e-mail invalide");
			return;
		}
		setError(null);
		setSending(true);
		const { error: apiError } = await authClient.requestPasswordReset({
			email: parsed.data,
			redirectTo: `${window.location.origin}/reinitialiser`,
		});
		setSending(false);
		if (apiError) {
			toast.error("L'envoi n'a pas abouti. Réessaie dans un instant.");
			return;
		}
		// Même message que le compte existe ou non : on ne révèle pas qui est inscrit.
		setSent(true);
	}

	return (
		<div>
			<h1 className="text-center text-2xl font-extrabold tracking-tight">
				Mot de passe oublié
			</h1>
			{sent ? (
				<div className="mt-4 text-center">
					<p className="text-sm leading-relaxed">
						Si un compte existe avec{" "}
						<span className="font-semibold">{email}</span>, tu vas recevoir un
						e-mail avec un lien pour choisir un nouveau mot de passe. Il est
						valable 1 heure.
					</p>
					<p className="text-muted-foreground mt-3 text-xs">
						Pense à regarder dans les spams.
					</p>
				</div>
			) : (
				<>
					<p className="text-muted-foreground mt-1 text-center text-sm">
						Indique ton e-mail : on t'envoie un lien pour en choisir un nouveau.
					</p>
					<form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
						<div className="space-y-1.5">
							<Label htmlFor="reset-email">E-mail</Label>
							<Input
								id="reset-email"
								type="email"
								autoComplete="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								className={field}
								aria-invalid={!!error}
							/>
							{error && <p className="text-destructive text-xs">{error}</p>}
						</div>
						<button type="submit" disabled={sending} className={submit}>
							{sending ? "Envoi…" : "Recevoir le lien"}
						</button>
					</form>
				</>
			)}
			<p className="text-muted-foreground mt-5 text-center text-sm">
				<Link
					href="/login?mode=signin"
					className="text-primary font-semibold hover:underline"
				>
					Retour à la connexion
				</Link>
			</p>
		</div>
	);
}

/** Étape 2 : depuis le lien de l'e-mail, on choisit le nouveau mot de passe. */
export function ResetPasswordForm({ token }: { token?: string }) {
	const router = useRouter();
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	if (!token) {
		return (
			<div className="text-center">
				<h1 className="text-2xl font-extrabold tracking-tight">Lien expiré</h1>
				<p className="text-muted-foreground mt-2 text-sm">
					Ce lien n'est plus valable (il dure 1 heure et ne sert qu'une fois).
					Demande-en un nouveau.
				</p>
				<Link
					href="/mot-de-passe-oublie"
					className={`${submit} mt-6 inline-flex items-center justify-center`}
				>
					Recevoir un nouveau lien
				</Link>
			</div>
		);
	}

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		if (password.length < 8) {
			setError("8 caractères minimum");
			return;
		}
		if (password !== confirm) {
			setError("Les deux mots de passe ne sont pas identiques");
			return;
		}
		setError(null);
		setSaving(true);
		const { error: apiError } = await authClient.resetPassword({
			newPassword: password,
			token,
		});
		setSaving(false);
		if (apiError) {
			setError(
				apiError.code === "INVALID_TOKEN"
					? "Ce lien n'est plus valable. Demande-en un nouveau."
					: "Le changement n'a pas abouti. Réessaie.",
			);
			return;
		}
		toast.success("Mot de passe changé. Tu peux te connecter.");
		router.push("/login?mode=signin");
	}

	return (
		<div>
			<h1 className="text-center text-2xl font-extrabold tracking-tight">
				Nouveau mot de passe
			</h1>
			<p className="text-muted-foreground mt-1 text-center text-sm">
				Choisis-en un d'au moins 8 caractères.
			</p>
			<form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
				<div className="space-y-1.5">
					<Label htmlFor="new-password">Nouveau mot de passe</Label>
					<Input
						id="new-password"
						type="password"
						autoComplete="new-password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						className={field}
						aria-invalid={!!error}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="confirm-password">Confirme-le</Label>
					<Input
						id="confirm-password"
						type="password"
						autoComplete="new-password"
						value={confirm}
						onChange={(e) => setConfirm(e.target.value)}
						className={field}
						aria-invalid={!!error}
					/>
					{error && (
						<p className="text-destructive text-xs" role="alert">
							{error}
						</p>
					)}
				</div>
				<button type="submit" disabled={saving} className={submit}>
					{saving ? "Enregistrement…" : "Enregistrer le mot de passe"}
				</button>
			</form>
		</div>
	);
}
