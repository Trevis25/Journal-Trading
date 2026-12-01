"use client";

import {
	EMOTION_AFTER_LABEL,
	EMOTION_BEFORE_INFO,
	EMOTIONS_AFTER,
	EMOTIONS_BEFORE,
	type EmotionAfter,
	type EmotionBefore,
	PART_LABEL,
	type ScoreBand,
	scoreBand,
	type TradeScore,
} from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import { useState } from "react";

/** Briques du check-in émotionnel et de l'affichage du score. */

const chip =
	"rounded-xl border px-3 py-2 text-left text-sm transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/20";
const chipOn = "border-primary bg-primary/5 text-primary";
const chipOff = "border-border hover:bg-muted";

/** Émotion avant d'entrer : un seul choix, un second clic l'efface. */
export function EmotionPicker({
	value,
	onChange,
}: {
	value: EmotionBefore | null;
	onChange: (value: EmotionBefore | null) => void;
}) {
	return (
		<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
			{EMOTIONS_BEFORE.map((e) => {
				const info = EMOTION_BEFORE_INFO[e];
				const on = value === e;
				return (
					<button
						key={e}
						type="button"
						aria-pressed={on}
						onClick={() => onChange(on ? null : e)}
						className={cn(chip, on ? chipOn : chipOff)}
					>
						<span className="block font-semibold">{info.label}</span>
						<span
							className={cn(
								"block text-xs",
								on ? "text-primary/80" : "text-muted-foreground",
							)}
						>
							{info.hint}
						</span>
					</button>
				);
			})}
		</div>
	);
}

/** Ressenti après la sortie (facultatif, hors score). */
export function AfterPicker({
	value,
	onChange,
}: {
	value: EmotionAfter | null;
	onChange: (value: EmotionAfter | null) => void;
}) {
	return (
		<div className="flex flex-wrap gap-2">
			{EMOTIONS_AFTER.map((e) => {
				const on = value === e;
				return (
					<button
						key={e}
						type="button"
						aria-pressed={on}
						onClick={() => onChange(on ? null : e)}
						className={cn(
							chip,
							"rounded-full py-1.5 font-semibold",
							on ? chipOn : chipOff,
						)}
					>
						{EMOTION_AFTER_LABEL[e]}
					</button>
				);
			})}
		</div>
	);
}

/** Intensité de 1 (faible) à 5 (forte). */
export function IntensityPicker({
	value,
	onChange,
}: {
	value: number | null;
	onChange: (value: number | null) => void;
}) {
	return (
		<div>
			<div className="flex gap-1.5">
				{[1, 2, 3, 4, 5].map((n) => (
					<button
						key={n}
						type="button"
						aria-pressed={value === n}
						aria-label={`Intensité ${n} sur 5`}
						onClick={() => onChange(value === n ? null : n)}
						className={cn(
							"h-10 flex-1 rounded-xl border text-sm font-bold transition sm:max-w-14",
							value === n ? chipOn : chipOff,
						)}
					>
						{n}
					</button>
				))}
			</div>
			<div className="text-muted-foreground mt-1 flex justify-between text-xs sm:max-w-[19rem]">
				<span>Faible</span>
				<span>Forte</span>
			</div>
		</div>
	);
}

/** Question oui / non ; un second clic remet « pas répondu ». */
export function YesNo({
	label,
	hint,
	value,
	onChange,
}: {
	label: string;
	hint?: string;
	value: boolean | null;
	onChange: (value: boolean | null) => void;
}) {
	return (
		<div className="flex items-center justify-between gap-3 py-2">
			<div className="min-w-0">
				<p className="text-sm font-semibold">{label}</p>
				{hint && <p className="text-muted-foreground text-xs">{hint}</p>}
			</div>
			<fieldset className="flex shrink-0 gap-1.5">
				<legend className="sr-only">{label}</legend>
				{(
					[
						[true, "Oui"],
						[false, "Non"],
					] as const
				).map(([v, text]) => (
					<button
						key={text}
						type="button"
						aria-pressed={value === v}
						onClick={() => onChange(value === v ? null : v)}
						className={cn(
							"h-9 w-14 rounded-full border text-sm font-semibold transition",
							value === v
								? v
									? "border-primary bg-primary text-primary-foreground"
									: "border-foreground/70 bg-foreground text-background"
								: chipOff,
						)}
					>
						{text}
					</button>
				))}
			</fieldset>
		</div>
	);
}

const BAND_STYLE: Record<
	ScoreBand,
	{ badge: string; text: string; label: string }
> = {
	high: {
		badge: "bg-gain-fill/12 text-gain",
		text: "text-gain",
		label: "Solide",
	},
	mid: {
		badge: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
		text: "text-amber-700 dark:text-amber-300",
		label: "Moyen",
	},
	low: {
		badge: "bg-loss-fill/12 text-loss",
		text: "text-loss",
		label: "À travailler",
	},
};

/** Pastille de score (le nombre est toujours écrit, la couleur ne fait que l'appuyer). */
export function ScoreBadge({
	score,
	className,
}: {
	score: number | null;
	className?: string;
}) {
	if (score === null)
		return (
			<span
				className={cn("text-muted-foreground text-xs", className)}
				title="Check-in non rempli"
			>
				—
			</span>
		);
	return (
		<span
			className={cn(
				"inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
				BAND_STYLE[scoreBand(score)].badge,
				className,
			)}
			title={`Score ${score} sur 100`}
		>
			{score}
		</span>
	);
}

export const scoreTone = (score: number | null) =>
	score === null ? "text-muted-foreground" : BAND_STYLE[scoreBand(score)].text;

export const scoreLabel = (score: number) => BAND_STYLE[scoreBand(score)].label;

/** Score du trade : total, trois parties en jauges, et le détail critère par critère. */
export function ScorePanel({ score }: { score: TradeScore }) {
	const [open, setOpen] = useState(false);
	const parts = (["discipline", "psychology", "execution"] as const).map(
		(p) => ({ key: p, value: score.parts[p] }),
	);
	return (
		<div>
			<p className="text-muted-foreground text-sm">Score du trade</p>
			{score.total === null ? (
				<p className="mt-1 text-sm">
					Choisis ton émotion avant le trade pour obtenir ton score sur 100.
				</p>
			) : (
				<>
					<p className="mt-1 flex items-baseline gap-2">
						<span
							className={cn(
								"text-3xl font-extrabold tracking-tight",
								scoreTone(score.total),
							)}
						>
							{score.total}
						</span>
						<span className="text-muted-foreground text-sm">/ 100</span>
						<span
							className={cn(
								"ml-auto text-sm font-semibold",
								scoreTone(score.total),
							)}
						>
							{scoreLabel(score.total)}
						</span>
					</p>
					<div className="mt-3 space-y-2">
						{parts.map(({ key, value }) => (
							<div key={key}>
								<div className="flex justify-between text-xs">
									<span className="font-medium">{PART_LABEL[key]}</span>
									<span className="text-muted-foreground tabular-nums">
										{value ? `${value.score} / ${value.max}` : "non renseigné"}
									</span>
								</div>
								<div className="bg-primary/15 mt-1 h-2 overflow-hidden rounded-full">
									{value && (
										<div
											className="bg-primary h-full rounded-full"
											style={{ width: `${(value.score / value.max) * 100}%` }}
										/>
									)}
								</div>
							</div>
						))}
					</div>
					<p className="text-muted-foreground mt-2 text-xs">
						Calculé sur {score.answered} critère{score.answered > 1 ? "s" : ""}{" "}
						sur {score.criteria.length}.
						{score.answered < score.criteria.length &&
							" Réponds aux autres pour un score complet."}
					</p>
				</>
			)}
			<button
				type="button"
				className="text-primary mt-2 text-xs font-semibold hover:underline"
				aria-expanded={open}
				onClick={() => setOpen((o) => !o)}
			>
				{open ? "Masquer le détail" : "Voir le détail"}
			</button>
			{open && (
				<ul className="mt-2 space-y-1 text-xs">
					{score.criteria.map((c) => (
						<li key={c.key} className="flex justify-between gap-2">
							<span
								className={cn(c.points === null && "text-muted-foreground")}
							>
								{c.label}
							</span>
							<span className="text-muted-foreground shrink-0 tabular-nums">
								{c.points === null
									? "—"
									: `${Math.round(c.points * 10) / 10} / ${c.max}`}
							</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
