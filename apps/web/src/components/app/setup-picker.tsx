"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { Check } from "lucide-react";
import Link from "next/link";

import type { SetupOption } from "@/lib/trading";

import { Field, select } from "./ui";

/** Choix de la stratégie d'un trade, puis ses règles à cocher. */
export function SetupPicker({
	options,
	setupId,
	rulesFollowed,
	onChange,
}: {
	options: SetupOption[];
	setupId: string;
	rulesFollowed: string[];
	onChange: (next: { setupId: string; rulesFollowed: string[] }) => void;
}) {
	// Une stratégie archivée reste visible sur les trades qui l'utilisent déjà.
	const usable = options.filter((s) => !s.archived || s.id === setupId);
	const current = options.find((s) => s.id === setupId);
	const checked = new Set(rulesFollowed);
	const done = current?.rules.filter((r) => checked.has(r.id)).length ?? 0;

	if (options.length === 0)
		return (
			<p className="text-muted-foreground text-sm">
				Décris tes setups et leurs règles : tu les coches ici à chaque trade, et
				tu vois lequel te rapporte.{" "}
				<Link
					href="/strategies"
					className="text-primary font-semibold hover:underline"
				>
					Créer ma première stratégie
				</Link>
			</p>
		);

	function toggle(id: string) {
		const next = new Set(checked);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		onChange({
			setupId,
			// Dans l'ordre des règles de la stratégie.
			rulesFollowed: (current?.rules ?? [])
				.filter((r) => next.has(r.id))
				.map((r) => r.id),
		});
	}

	return (
		<div className="space-y-4">
			<Field label="Stratégie suivie" htmlFor="f-setup">
				<select
					id="f-setup"
					className={select}
					value={setupId}
					onChange={(e) =>
						onChange({ setupId: e.target.value, rulesFollowed: [] })
					}
				>
					<option value="">Aucune stratégie</option>
					{usable.map((s) => (
						<option key={s.id} value={s.id}>
							{s.name}
							{s.archived ? " (archivée)" : ""}
						</option>
					))}
				</select>
			</Field>

			{current && current.rules.length > 0 && (
				<fieldset>
					<legend className="mb-2 text-sm font-medium">
						Règles respectées{" "}
						<span className="text-muted-foreground font-normal tabular-nums">
							{done} / {current.rules.length}
						</span>
					</legend>
					<ul className="space-y-1.5">
						{current.rules.map((r) => {
							const on = checked.has(r.id);
							return (
								<li key={r.id}>
									<label
										className={cn(
											"flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition",
											on
												? "border-gain/40 bg-gain-fill/10"
												: "border-border hover:border-primary/40",
										)}
									>
										<input
											type="checkbox"
											className="peer sr-only"
											checked={on}
											onChange={() => toggle(r.id)}
										/>
										<span
											className={cn(
												"peer-focus-visible:ring-primary/40 mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border peer-focus-visible:ring-3",
												on
													? "border-gain bg-gain-fill text-background"
													: "border-muted-foreground/50",
											)}
											aria-hidden
										>
											{on && <Check className="size-3" strokeWidth={3} />}
										</span>
										<span>{r.label}</span>
									</label>
								</li>
							);
						})}
					</ul>
					<div className="mt-2 flex items-start justify-between gap-3">
						<p className="text-muted-foreground text-xs">
							Une règle non cochée compte comme sautée : sois honnête, c'est ce
							qui montre ce que te coûte chaque écart.
						</p>
						{done < current.rules.length && (
							<button
								type="button"
								className="text-primary shrink-0 text-xs font-semibold hover:underline"
								onClick={() =>
									onChange({
										setupId,
										rulesFollowed: current.rules.map((r) => r.id),
									})
								}
							>
								Tout cocher
							</button>
						)}
					</div>
				</fieldset>
			)}

			{current && current.rules.length === 0 && (
				<p className="text-muted-foreground text-xs">
					Cette stratégie n'a pas encore de règles.{" "}
					<Link href="/strategies" className="text-primary hover:underline">
						En ajouter
					</Link>
				</p>
			)}
		</div>
	);
}
