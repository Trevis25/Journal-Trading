import { cn } from "@journal-trading/ui/lib/utils";
import type { ReactNode } from "react";

/** Briques visuelles de l'espace connecté, dans le style de la landing et du paywall. */

/** Carte : légèrement transparente pour laisser deviner les bougies du fond. */
export const card = "rounded-xl border border-border bg-card/80";

export const input =
	"h-10 w-full rounded-lg border border-input bg-background/70 px-3 text-sm outline-none transition placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 aria-invalid:border-loss disabled:opacity-60";

export const select = cn(
	input,
	"select-chevron appearance-none bg-no-repeat pr-9",
);

export const buttonPrimary =
	"inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-60";

export const buttonSecondary =
	"inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-input bg-card px-4 text-sm font-semibold transition hover:bg-accent disabled:pointer-events-none disabled:opacity-60";

export const buttonGhost =
	"inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-60";

export const buttonDanger =
	"inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-loss/30 px-4 text-sm font-semibold text-loss transition hover:bg-loss-fill/10 disabled:pointer-events-none disabled:opacity-60";

export function PageHeader({
	title,
	description,
	actions,
}: {
	title: string;
	description?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
					{title}
				</h1>
				{description && (
					<p className="text-muted-foreground mt-1 text-sm">{description}</p>
				)}
			</div>
			{actions && <div className="flex flex-wrap gap-2">{actions}</div>}
		</div>
	);
}

export function Field({
	label,
	htmlFor,
	hint,
	error,
	optional,
	className,
	children,
}: {
	label: string;
	htmlFor?: string;
	hint?: ReactNode;
	error?: string;
	optional?: boolean;
	className?: string;
	children: ReactNode;
}) {
	return (
		<div className={cn("space-y-1.5", className)}>
			<label htmlFor={htmlFor} className="block text-sm font-semibold">
				{label}
				{optional && (
					<span className="text-muted-foreground font-normal">
						{" "}
						(facultatif)
					</span>
				)}
			</label>
			{children}
			{error ? (
				<p className="text-loss text-xs font-medium" role="alert">
					{error}
				</p>
			) : (
				hint && <p className="text-muted-foreground text-xs">{hint}</p>
			)}
		</div>
	);
}

/** Choix exclusif en pastilles (Long / Short, Gain / Perte…). */
export function Segmented<T extends string>({
	value,
	onChange,
	options,
	label,
	size = "md",
	fill = false,
}: {
	value: T;
	onChange: (value: T) => void;
	options: { value: T; label: ReactNode }[];
	label: string;
	size?: "sm" | "md";
	/** Sur mobile : pleine largeur, colonnes égales (évite le retour à la ligne). */
	fill?: boolean;
}) {
	return (
		<fieldset
			className={cn(
				"border-input bg-card max-w-full gap-0.5 rounded-lg border p-0.5",
				fill
					? "grid w-full auto-cols-fr grid-flow-col sm:inline-flex sm:w-auto"
					: "inline-flex flex-wrap",
			)}
		>
			<legend className="sr-only">{label}</legend>
			{options.map((o) => (
				<button
					key={o.value}
					type="button"
					aria-pressed={value === o.value}
					onClick={() => onChange(o.value)}
					className={cn(
						"rounded-md font-semibold whitespace-nowrap transition",
						size === "sm"
							? "px-3 py-1 text-xs"
							: fill
								? "px-2 py-1.5 text-xs sm:px-4 sm:text-sm"
								: "px-4 py-1.5 text-sm",
						value === o.value
							? "bg-accent text-foreground"
							: "text-muted-foreground hover:text-foreground",
					)}
				>
					{o.label}
				</button>
			))}
		</fieldset>
	);
}

export function SideBadge({ side }: { side: "long" | "short" }) {
	return (
		<span
			className={cn(
				"inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
				side === "long"
					? "bg-primary/10 text-primary"
					: "bg-muted text-foreground/80",
			)}
		>
			{side === "long" ? "Long" : "Short"}
		</span>
	);
}

export function EmptyState({
	icon,
	title,
	description,
	action,
}: {
	icon?: ReactNode;
	title: string;
	description?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div
			className={cn(
				card,
				"flex flex-col items-center px-6 py-12 text-center shadow-none",
			)}
		>
			{icon && (
				<div className="bg-primary/10 text-primary mb-4 flex size-12 items-center justify-center rounded-2xl">
					{icon}
				</div>
			)}
			<p className="text-lg font-bold">{title}</p>
			{description && (
				<p className="text-muted-foreground mt-1 max-w-md text-sm">
					{description}
				</p>
			)}
			{action && <div className="mt-5">{action}</div>}
		</div>
	);
}
