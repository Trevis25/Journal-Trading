"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { downloadBackup } from "@/lib/export";
import { track } from "@/lib/track";
import { useTRPC } from "@/utils/trpc";

import { PaywallFeedback } from "./paywall-feedback";

type Interval = "month" | "year";

const euros = (cents: number, decimals = 0) =>
	new Intl.NumberFormat("fr-FR", {
		style: "currency",
		currency: "EUR",
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
	})
		.format(cents / 100)
		.replace(/ /g, " ");

export function Paywall({
	isDev,
	hasTrades,
	currentPlan,
}: {
	isDev: boolean;
	/** Abonné expiré : il garde l'accès à ses données. */
	hasTrades: boolean;
	/** Abonné Essentiel venu passer à Pro (null : pas encore abonné). */
	currentPlan: "essentiel" | "pro" | null;
}) {
	// Passage à Pro : pas de suivi de l'entonnoir, qui mesure les nouveaux inscrits.
	const upgrade = currentPlan === "essentiel";
	const router = useRouter();
	const trpc = useTRPC();
	const offers = useQuery(trpc.billing.offers.queryOptions());
	const checkout = useMutation(trpc.billing.createCheckout.mutationOptions());
	const devAccess = useMutation(trpc.billing.devGrantAccess.mutationOptions());
	const [interval, setPeriod] = useState<Interval>("year");
	const [pending, setPending] = useState<string | null>(null);

	// Suivi : arrivée, temps passé avant de partir, et si une offre a été choisie.
	const shownAt = useRef(Date.now());
	const viewed = useRef(false);
	const left = useRef(false);
	const chose = useRef(false);
	const hasChosen = useCallback(() => chose.current, []);
	const leave = useCallback(() => {
		if (left.current || upgrade) return;
		left.current = true;
		track("paywall_leave", {
			seconds: Math.round((Date.now() - shownAt.current) / 1000),
			chose: chose.current,
		});
	}, [upgrade]);
	useEffect(() => {
		if (!viewed.current && !upgrade) {
			viewed.current = true;
			track("paywall_view");
		}
		const onHidden = () => {
			if (document.visibilityState === "hidden") leave();
		};
		window.addEventListener("pagehide", leave);
		document.addEventListener("visibilitychange", onHidden);
		return () => {
			window.removeEventListener("pagehide", leave);
			document.removeEventListener("visibilitychange", onHidden);
		};
	}, [leave, upgrade]);

	function changeInterval(value: Interval) {
		if (value === interval) return;
		setPeriod(value);
		if (!upgrade) track("paywall_interval", { interval: value });
	}

	async function choose(priceId: string, offerName: string) {
		chose.current = true;
		if (!upgrade) track("paywall_plan_click", { offer: offerName, interval });
		setPending(priceId);
		try {
			const { url } = await checkout.mutateAsync({ priceId });
			window.location.href = url;
		} catch (error) {
			setPending(null);
			toast.error(
				error instanceof Error ? error.message : "Paiement indisponible.",
			);
		}
	}

	return (
		<div>
			<h1 className="text-center text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
				{upgrade
					? "Passe à Pro et arrête de payer tes émotions."
					: "Débloque ton journal et arrête de payer tes émotions."}
			</h1>
			<p className="text-muted-foreground mx-auto mt-3 max-w-xl text-center">
				{upgrade
					? "Tu vois déjà ce que tes émotions te coûtent. Pro te donne les outils pour arrêter : analyses, règles et alertes, suivi prop firm et revue de la semaine."
					: "Ton diagnostic complet et ton journal, dès maintenant."}
			</p>

			{/* Mensuel / annuel */}
			<div className="mt-8 flex justify-center">
				<div className="border-input bg-card inline-flex rounded-lg border p-1">
					{(
						[
							["month", "Mensuel"],
							["year", "Annuel"],
						] as const
					).map(([value, text]) => (
						<button
							key={value}
							type="button"
							onClick={() => changeInterval(value)}
							className={cn(
								"rounded-md px-5 py-2 text-sm font-semibold transition",
								interval === value
									? "bg-primary text-primary-foreground"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{text}
							{value === "year" && (
								<span
									className={cn(
										"ml-2 rounded-full px-2 py-0.5 text-[11px]",
										interval === "year"
											? "bg-primary-foreground/20"
											: "bg-primary/10 text-primary",
									)}
								>
									2 mois offerts
								</span>
							)}
						</button>
					))}
				</div>
			</div>

			{/* Offres */}
			<div className="stagger mx-auto mt-8 grid max-w-3xl gap-4 md:grid-cols-2">
				{offers.isPending &&
					[0, 1].map((i) => (
						<div
							key={i}
							className="bg-muted/60 h-96 animate-pulse rounded-2xl"
						/>
					))}
				{offers.data?.map((o) => {
					const price = o.prices.find((p) => p.interval === interval);
					if (!price) return null;
					const perMonth =
						interval === "year" ? price.amountCents / 12 : price.amountCents;
					return (
						<div
							key={o.id}
							className={cn(
								"bg-card/90 relative flex flex-col rounded-2xl border p-6",
								o.highlighted
									? "border-primary shadow-primary/20 shadow-2xl md:-translate-y-2"
									: "border-input",
							)}
						>
							{o.highlighted && <span className="sheen" aria-hidden="true" />}
							{o.highlighted && (
								<span className="bg-primary text-primary-foreground absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-xs font-semibold">
									Recommandé
								</span>
							)}
							<p className="text-lg font-bold">{o.name}</p>
							{o.tagline && (
								<p className="text-muted-foreground mt-1 text-sm">
									{o.tagline}
								</p>
							)}
							<p className="mt-5">
								<span
									key={interval}
									className="swap-in inline-block font-mono text-4xl font-semibold tracking-tight"
								>
									{euros(perMonth, interval === "year" ? 2 : 0)}
								</span>
								<span className="text-muted-foreground text-sm"> / mois</span>
							</p>
							<p
								key={interval}
								className="swap-in text-muted-foreground h-5 text-xs"
							>
								{interval === "year"
									? `soit ${euros(price.amountCents)} facturés par an`
									: "sans engagement"}
							</p>
							<ul className="mt-5 flex-1 space-y-2.5">
								{o.features.map((f) => (
									<li key={f} className="flex gap-2 text-sm">
										<Check className="text-primary mt-0.5 size-4 shrink-0" />
										{f}
									</li>
								))}
							</ul>
							{upgrade && o.slug === "essentiel" ? (
								<p className="border-input text-muted-foreground mt-6 flex h-12 items-center justify-center rounded-[10px] border border-dashed text-[15px] font-semibold">
									Ton offre actuelle
								</p>
							) : (
								<button
									type="button"
									disabled={pending !== null}
									onClick={() => choose(price.id, o.name)}
									className={cn(
										"mt-6 h-12 w-full rounded-[10px] text-[15px] font-semibold transition disabled:opacity-60",
										o.highlighted
											? "bg-primary text-primary-foreground hover:bg-primary/90"
											: "border-input hover:bg-accent border",
									)}
								>
									{pending === price.id
										? "Redirection…"
										: upgrade
											? `Passer à ${o.name}`
											: `Choisir ${o.name}`}
								</button>
							)}
						</div>
					);
				})}
			</div>

			<p className="text-muted-foreground mt-6 flex items-center justify-center gap-2 text-center text-xs">
				<ShieldCheck className="size-4" />
				Paiement sécurisé par Whop · TVA incluse · Résiliable à tout moment
			</p>

			{!upgrade && <PaywallFeedback hasChosen={hasChosen} />}

			<div className="mt-8 flex flex-col items-center gap-3">
				{isDev && (
					<div className="flex flex-wrap justify-center gap-2">
						{(upgrade
							? (["pro"] as const)
							: (["essentiel", "pro"] as const)
						).map((plan) => (
							<button
								key={plan}
								type="button"
								disabled={devAccess.isPending}
								onClick={async () => {
									await devAccess.mutateAsync({ plan });
									// Rechargement complet : l'offre est lue par le layout serveur.
									window.location.href = "/dashboard";
								}}
								className="rounded-full border border-dashed border-amber-400/60 px-4 py-2 text-xs font-semibold text-amber-300"
							>
								Développement : accès de test{" "}
								{plan === "pro" ? "Pro" : "Essentiel"} sans payer
							</button>
						))}
					</div>
				)}
				{upgrade && (
					<a
						href="/dashboard"
						className="text-foreground text-sm font-semibold hover:underline"
					>
						Revenir à mon journal
					</a>
				)}
				{hasTrades && !upgrade && (
					<p className="text-muted-foreground text-center text-sm">
						Tes données restent à toi :{" "}
						<button
							type="button"
							onClick={downloadBackup}
							className="text-foreground font-semibold underline"
						>
							télécharger ma sauvegarde
						</button>
					</p>
				)}
				{!upgrade && (
					<button
						type="button"
						onClick={() => {
							leave();
							authClient.signOut({
								fetchOptions: { onSuccess: () => router.push("/") },
							});
						}}
						className="text-muted-foreground text-xs hover:underline"
					>
						Se déconnecter
					</button>
				)}
			</div>
		</div>
	);
}
