import { BellRing, Check } from "lucide-react";

import { LogoMark } from "@/components/brand/logo";

import { EMOTION_COSTS } from "./product-preview";

const card =
	"rounded-2xl border border-border/70 bg-background p-5 shadow-lg shadow-primary/5";

/** Bénéfice 1 : chaque émotion chiffrée en euros. */
export function CostVisual() {
	const biggest = Math.max(...EMOTION_COSTS.map((c) => c.amount));
	return (
		<div className={card}>
			<p className="text-muted-foreground text-xs font-medium">
				Coût par émotion · 30 jours
			</p>
			<div className="mt-4 flex h-32 items-end gap-4">
				{EMOTION_COSTS.map((c) => (
					<div
						key={c.label}
						className="flex flex-1 flex-col items-center gap-2"
					>
						<span className="text-xs font-semibold tabular-nums">
							−{c.amount} €
						</span>
						<div
							className="bg-primary w-full rounded-t-lg"
							style={{
								height: `${(c.amount / biggest) * 80}px`,
								opacity: 0.4 + (c.amount / biggest) * 0.6,
							}}
						/>
						<span className="text-muted-foreground text-center text-[11px] leading-tight">
							{c.label}
						</span>
					</div>
				))}
			</div>
		</div>
	);
}

/** Bénéfice 2 : le coach intervient avant le trade de trop. */
export function AlertVisual() {
	return (
		<div className={`${card} space-y-3`}>
			<div className="bg-primary/8 flex items-start gap-3 rounded-xl p-3">
				<BellRing className="text-primary mt-0.5 size-5" />
				<div className="text-sm">
					<p className="font-semibold">3ᵉ trade perdant aujourd'hui</p>
					<p className="text-muted-foreground">
						C'est là que tu fais tes pires trades. On fait une pause ?
					</p>
				</div>
			</div>
			<div className="flex items-start gap-3 p-1">
				<LogoMark className="size-6" />
				<p className="text-muted-foreground text-sm">
					Tes 5 dernières séances de revenge trading t'ont coûté en moyenne{" "}
					<span className="text-foreground font-semibold">−180 €</span>.
				</p>
			</div>
		</div>
	);
}

/** Bénéfice 3 : check-in émotionnel en 10 secondes. */
export function CheckinVisual() {
	const emotions = [
		{ label: "Calme", active: false },
		{ label: "FOMO", active: true },
		{ label: "Peur", active: false },
		{ label: "Revanche", active: false },
		{ label: "Confiant", active: false },
		{ label: "Ennui", active: false },
	];
	return (
		<div className={card}>
			<p className="text-sm font-semibold">Avant d'entrer : tu te sens…</p>
			<div className="mt-3 flex flex-wrap gap-2">
				{emotions.map((e) => (
					<span
						key={e.label}
						className={
							e.active
								? "bg-primary text-primary-foreground rounded-full px-3 py-1.5 text-xs font-semibold"
								: "border-border text-muted-foreground rounded-full border px-3 py-1.5 text-xs font-medium"
						}
					>
						{e.label}
					</span>
				))}
			</div>
			<div className="text-muted-foreground mt-4 flex items-center gap-2 text-xs">
				<Check className="text-primary size-4" /> Enregistré en 8 secondes
			</div>
		</div>
	);
}
