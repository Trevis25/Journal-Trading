"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useTRPC } from "@/utils/trpc";

/** Même limite que le serveur (packages/api/src/mistakes.ts). */
const MAX = 8;
const same = (a: string, b: string) =>
	a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");

const chip =
	"inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/20";

/**
 * Erreurs commises sur le trade : suggestions, erreurs déjà utilisées par le
 * trader, et champ pour en ajouter une. Une erreur inventée par le trader et
 * plus utilisée nulle part peut être supprimée (la croix).
 */
export function MistakesPicker({
	value,
	onChange,
}: {
	value: string[];
	onChange: (value: string[]) => void;
}) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const options = useQuery(trpc.trades.mistakes.queryOptions());
	const remove = useMutation(trpc.trades.deleteMistake.mutationOptions());
	const [draft, setDraft] = useState("");

	const known = options.data ?? [];
	// Les erreurs du trade qui ne sont pas (encore) dans la liste : tapées à l'instant.
	const extra = value.filter((v) => !known.some((k) => same(k.name, v)));
	const all = [
		...known.map((k) => ({ ...k, isNew: false })),
		...extra.map((name) => ({ name, uses: 0, custom: true, isNew: true })),
	];
	const full = value.length >= MAX;

	function toggle(name: string) {
		const on = value.some((v) => same(v, name));
		if (on) onChange(value.filter((v) => !same(v, name)));
		else if (!full) onChange([...value, name]);
	}

	function addDraft() {
		const name = draft.trim().replace(/\s+/g, " ").slice(0, 40);
		if (!name) return;
		setDraft("");
		const existing = known.find((k) => same(k.name, name))?.name ?? name;
		if (!value.some((v) => same(v, existing)) && !full)
			onChange([...value, existing]);
	}

	async function forget(name: string) {
		if (!window.confirm(`Supprimer l'erreur « ${name} » de ta liste ?`)) return;
		try {
			await remove.mutateAsync({ name });
			void queryClient.invalidateQueries(trpc.trades.mistakes.queryFilter());
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Suppression impossible.",
			);
		}
	}

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap gap-2">
				{all.map((m) => {
					const on = value.some((v) => same(v, m.name));
					const removable = m.custom && !m.isNew && m.uses === 0 && !on;
					return (
						<span key={m.name} className="inline-flex">
							<button
								type="button"
								aria-pressed={on}
								disabled={!on && full}
								onClick={() => toggle(m.name)}
								className={cn(
									chip,
									removable && "rounded-r-none border-r-0 pr-2",
									on
										? "border-loss/50 bg-loss-fill/10 text-loss"
										: "border-border hover:bg-muted disabled:opacity-50",
								)}
							>
								{on && <X className="size-3.5" aria-hidden />}
								{m.name}
							</button>
							{removable && (
								<button
									type="button"
									className="border-border text-muted-foreground hover:bg-muted hover:text-loss inline-flex items-center rounded-r-full border px-2 transition"
									aria-label={`Supprimer « ${m.name} » de ta liste`}
									onClick={() => void forget(m.name)}
								>
									<X className="size-3.5" />
								</button>
							)}
						</span>
					);
				})}
			</div>
			<div className="flex max-w-sm gap-2">
				<input
					className="border-input bg-background/70 focus-visible:border-primary focus-visible:ring-primary/15 h-9 flex-1 rounded-lg border px-3 text-sm outline-none focus-visible:ring-3"
					placeholder="Autre erreur…"
					maxLength={40}
					value={draft}
					disabled={full}
					onChange={(e) => setDraft(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							addDraft();
						}
					}}
				/>
				<button
					type="button"
					className="border-input hover:bg-accent inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition disabled:opacity-50"
					disabled={full || !draft.trim()}
					onClick={addDraft}
				>
					<Plus className="size-4" />
					Ajouter
				</button>
			</div>
			{full && (
				<p className="text-muted-foreground text-xs">
					{MAX} erreurs maximum par trade.
				</p>
			)}
		</div>
	);
}
