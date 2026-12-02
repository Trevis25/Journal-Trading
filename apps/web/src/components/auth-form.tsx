"use client";

import { Input } from "@journal-trading/ui/components/input";
import { Label } from "@journal-trading/ui/components/label";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import z from "zod";

import { GoogleButton } from "@/components/auth/google-button";
import { authClient } from "@/lib/auth-client";
import { getSource, track, withSource } from "@/lib/track";

const schema = z.object({
	email: z.email("Adresse e-mail invalide"),
	password: z.string().min(8, "8 caractères minimum"),
});

type Mode = "signup" | "signin";

/** Message affiché au retour de Google, selon le code d'erreur renvoyé par le serveur. */
function googleErrorMessage(code: string) {
	if (code === "account_not_linked")
		return "Un compte existe déjà avec cette adresse e-mail. Connecte-toi avec ton e-mail et ton mot de passe.";
	if (code === "access_denied") return "Connexion avec Google annulée.";
	return "La connexion avec Google n'a pas abouti. Réessaie, ou utilise ton e-mail.";
}

/**
 * Inscription et connexion. Objectif : un compte créé en moins de 30 secondes.
 * Google d'abord, sinon e-mail + mot de passe (le nom est déduit de l'e-mail).
 */
export default function AuthForm({
	initialMode,
	googleError,
}: {
	initialMode: Mode;
	/** Code d'erreur au retour de Google (paramètre « error » de l'adresse). */
	googleError?: string;
}) {
	const router = useRouter();
	const [mode, setMode] = useState<Mode>(initialMode);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [submitting, setSubmitting] = useState(false);
	const isSignup = mode === "signup";

	// biome-ignore lint/correctness/useExhaustiveDependencies: une visite par affichage de la page.
	useEffect(() => {
		track("login_view", { mode: initialMode }, getSource());
	}, []);

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		const parsed = schema.safeParse({ email, password });
		if (!parsed.success) {
			setErrors(
				Object.fromEntries(
					parsed.error.issues.map((i) => [String(i.path[0]), i.message]),
				),
			);
			return;
		}
		setErrors({});
		setSubmitting(true);

		const callbacks = {
			// Nouveau compte → questions d'onboarding. Connexion → l'espace connecté
			// redirige lui-même vers la bonne étape (onboarding, abonnement ou app).
			onSuccess: () =>
				router.push(
					isSignup
						? (withSource("/onboarding", getSource()) as "/onboarding")
						: "/dashboard",
				),
			onError: (ctx: { error: { message?: string; statusText?: string } }) => {
				setSubmitting(false);
				toast.error(ctx.error.message || ctx.error.statusText);
			},
		};

		if (isSignup) {
			await authClient.signUp.email(
				{
					email: parsed.data.email,
					password: parsed.data.password,
					name: parsed.data.email.split("@")[0] ?? parsed.data.email,
				},
				callbacks,
			);
		} else {
			await authClient.signIn.email(
				{ email: parsed.data.email, password: parsed.data.password },
				callbacks,
			);
		}
	}

	return (
		<div>
			<h1 className="text-center text-2xl font-extrabold tracking-tight">
				{isSignup ? "Crée ton compte" : "Content de te revoir"}
			</h1>
			<p className="text-muted-foreground mt-1 text-center text-sm">
				{isSignup
					? "Ton diagnostic émotionnel t'attend."
					: "Connecte-toi pour retrouver ton journal."}
			</p>

			{googleError && (
				<p
					role="alert"
					className="border-loss-fill/40 bg-loss-fill/10 text-foreground mt-5 rounded-lg border px-3 py-2.5 text-sm"
				>
					{googleErrorMessage(googleError)}
				</p>
			)}

			<GoogleButton className="mt-5 w-full" />

			<div className="text-muted-foreground my-5 flex items-center gap-3 text-xs">
				<span className="bg-border h-px flex-1" />
				ou avec ton e-mail
				<span className="bg-border h-px flex-1" />
			</div>

			<form onSubmit={onSubmit} className="space-y-4" noValidate>
				<div className="space-y-1.5">
					<Label htmlFor="email">E-mail</Label>
					<Input
						id="email"
						type="email"
						autoComplete="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						className="bg-background/70 h-11 rounded-lg"
						aria-invalid={!!errors.email}
					/>
					{errors.email && (
						<p className="text-destructive text-xs">{errors.email}</p>
					)}
				</div>
				<div className="space-y-1.5">
					<div className="flex items-baseline justify-between gap-2">
						<Label htmlFor="password">Mot de passe</Label>
						{!isSignup && (
							<Link
								href="/mot-de-passe-oublie"
								className="text-primary text-xs font-semibold hover:underline"
							>
								Mot de passe oublié ?
							</Link>
						)}
					</div>
					<Input
						id="password"
						type="password"
						autoComplete={isSignup ? "new-password" : "current-password"}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						className="bg-background/70 h-11 rounded-lg"
						aria-invalid={!!errors.password}
					/>
					{errors.password && (
						<p className="text-destructive text-xs">{errors.password}</p>
					)}
				</div>
				<button
					type="submit"
					disabled={submitting}
					className="bg-primary text-primary-foreground hover:bg-primary/90 h-12 w-full rounded-[10px] text-[15px] font-semibold transition disabled:opacity-60"
				>
					{submitting
						? "Un instant…"
						: isSignup
							? "Créer mon compte"
							: "Se connecter"}
				</button>
			</form>

			<p className="text-muted-foreground mt-5 text-center text-sm">
				{isSignup ? "Déjà un compte ?" : "Pas encore de compte ?"}{" "}
				<button
					type="button"
					onClick={() => setMode(isSignup ? "signin" : "signup")}
					className="text-primary font-semibold hover:underline"
				>
					{isSignup ? "Se connecter" : "Créer un compte"}
				</button>
			</p>

			{isSignup && (
				<p className="text-muted-foreground mt-4 text-center text-[11px] leading-relaxed">
					En créant un compte, tu acceptes les{" "}
					<Link href="/cgu" className="underline">
						CGU
					</Link>{" "}
					et la{" "}
					<Link href="/confidentialite" className="underline">
						politique de confidentialité
					</Link>
					.
				</p>
			)}
		</div>
	);
}
