import { cn } from "@journal-trading/ui/lib/utils";
import { CalendarCheck, ShieldAlert, Target, Upload } from "lucide-react";

/**
 * Notifications d'exemple qui flottent autour de la démo, sur les grands écrans
 * seulement : en dessous, elles cacheraient la démo. Ce sont les alertes que
 * l'app affiche vraiment (import, règle, revue, prop firm).
 */
const NOTES = [
	{
		icon: Upload,
		tone: "bg-gain-fill/15 text-gain",
		title: "Import terminé",
		text: "48 trades, 3 doublons ignorés",
		place: "top-[6%] -left-[172px]",
	},
	{
		icon: CalendarCheck,
		tone: "bg-primary/15 text-primary",
		title: "Revue de la semaine",
		text: "Ta revue est prête à remplir",
		place: "top-[56%] -left-[172px]",
	},
	{
		icon: ShieldAlert,
		tone: "bg-loss-fill/15 text-loss",
		title: "Règle enfreinte",
		text: "2 pertes d'affilée : stop pour aujourd'hui",
		place: "top-[18%] -right-[172px]",
	},
	{
		icon: Target,
		tone: "bg-amber-500/15 text-amber-400",
		title: "Challenge prop firm",
		text: "Il te reste 140 $ avant la perte max du jour",
		place: "top-[64%] -right-[172px]",
	},
];

export function FloatNotes() {
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 hidden min-[1440px]:block"
		>
			{NOTES.map((n, i) => (
				<div
					key={n.title}
					className={cn("rise-in absolute w-[184px]", n.place)}
					style={{ "--delay": `${1700 + i * 450}ms` } as React.CSSProperties}
				>
					<div
						className="float-y bg-card/90 border-input flex gap-2.5 rounded-xl border p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md"
						style={{ "--float-delay": `${-i * 1.5}s` } as React.CSSProperties}
					>
						<span
							className={cn(
								"grid size-7 shrink-0 place-items-center rounded-lg",
								n.tone,
							)}
						>
							<n.icon className="size-4" />
						</span>
						<span className="min-w-0">
							<span className="block text-[13px] leading-tight font-semibold text-white">
								{n.title}
							</span>
							<span className="text-foreground/70 mt-0.5 block text-xs leading-snug">
								{n.text}
							</span>
						</span>
					</div>
				</div>
			))}
		</div>
	);
}
