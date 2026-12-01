"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	Archive,
	ArchiveRestore,
	Pencil,
	Plus,
	Trash2,
	Upload,
	Wallet,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { money, number, parseDecimal, pnlTone } from "@/lib/format";
import {
	ACCOUNT_KINDS,
	type Account,
	type AccountInput,
	CURRENCIES,
	kindLabel,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import {
	buttonGhost,
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	Field,
	input,
	PageHeader,
	select,
} from "./ui";

export function AccountsManager() {
	const trpc = useTRPC();
	const router = useRouter();
	const queryClient = useQueryClient();
	const params = useSearchParams();
	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const [editing, setEditing] = useState<string | null>(
		params.get("nouveau") ? "new" : null,
	);

	const refresh = () => queryClient.invalidateQueries();
	const archive = useMutation(
		trpc.accounts.setArchived.mutationOptions({ onSuccess: refresh }),
	);
	const remove = useMutation(
		trpc.accounts.remove.mutationOptions({ onSuccess: refresh }),
	);

	const list = accounts.data ?? [];
	const isFirst = accounts.isSuccess && list.length === 0;

	return (
		<div>
			<PageHeader
				title="Comptes"
				description="Tes comptes de trading&nbsp;: perso, challenges et comptes financés de prop firm."
				actions={
					editing !== "new" &&
					!isFirst && (
						<button
							type="button"
							className={buttonPrimary}
							onClick={() => setEditing("new")}
						>
							<Plus className="size-4" />
							Nouveau compte
						</button>
					)
				}
			/>

			{(editing === "new" || isFirst) && (
				<div className={cn(card, "mb-6 p-5 sm:p-6")}>
					<h2 className="text-lg font-bold">
						{isFirst ? "Crée ton premier compte" : "Nouveau compte"}
					</h2>
					<p className="text-muted-foreground mb-5 text-sm">
						Un compte regroupe tes trades. Tu peux en créer un par broker ou par
						challenge.
					</p>
					<AccountForm
						onCancel={isFirst ? undefined : () => setEditing(null)}
						onSaved={() => {
							setEditing(null);
							refresh();
							toast.success("Compte créé", {
								action: {
									label: "Ajouter un trade",
									onClick: () => router.push("/trades/nouveau"),
								},
							});
						}}
					/>
				</div>
			)}

			{accounts.isPending && (
				<div className="grid gap-4 md:grid-cols-2">
					{[0, 1].map((i) => (
						<div
							key={i}
							className="bg-muted/60 h-44 animate-pulse rounded-2xl"
						/>
					))}
				</div>
			)}

			{accounts.isError && (
				<EmptyState
					icon={<Wallet className="size-6" />}
					title="Impossible de charger tes comptes"
					description="Vérifie ta connexion puis recharge la page."
				/>
			)}

			<div className="grid gap-4 md:grid-cols-2">
				{list.map((a) =>
					editing === a.id ? (
						<div key={a.id} className={cn(card, "p-5 sm:p-6")}>
							<h2 className="mb-5 text-lg font-bold">Modifier le compte</h2>
							<AccountForm
								account={a}
								onCancel={() => setEditing(null)}
								onSaved={() => {
									setEditing(null);
									refresh();
									toast.success("Compte modifié");
								}}
							/>
						</div>
					) : (
						<AccountCard
							key={a.id}
							account={a}
							onEdit={() => setEditing(a.id)}
							onArchive={() =>
								archive.mutate(
									{ id: a.id, archived: !a.archived },
									{
										onSuccess: () =>
											toast.success(
												a.archived ? "Compte réactivé" : "Compte archivé",
											),
									},
								)
							}
							onDelete={() => {
								const trades =
									a.tradeCount === 0
										? ""
										: ` et ses ${a.tradeCount} trade${a.tradeCount > 1 ? "s" : ""}`;
								if (
									window.confirm(
										`Supprimer « ${a.name} »${trades} ? C'est définitif.`,
									)
								) {
									remove.mutate(
										{ id: a.id },
										{ onSuccess: () => toast.success("Compte supprimé") },
									);
								}
							}}
						/>
					),
				)}
			</div>
		</div>
	);
}

function AccountCard({
	account: a,
	onEdit,
	onArchive,
	onDelete,
}: {
	account: Account;
	onEdit: () => void;
	onArchive: () => void;
	onDelete: () => void;
}) {
	return (
		<div className={cn(card, "flex flex-col p-5", a.archived && "opacity-70")}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="truncate text-lg font-bold">{a.name}</p>
					<p className="text-muted-foreground text-sm">
						{kindLabel(a.kind)}
						{a.broker && ` · ${a.broker}`} · {a.currency}
					</p>
				</div>
				{a.archived && (
					<span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-[11px] font-semibold">
						Archivé
					</span>
				)}
			</div>

			<dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
				<div>
					<dt className="text-muted-foreground text-xs">Solde</dt>
					<dd className="mt-0.5 font-bold">{money(a.balance, a.currency)}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground text-xs">Résultat</dt>
					<dd className={cn("mt-0.5 font-bold", pnlTone(a.netPnl))}>
						{money(a.netPnl, a.currency, { signed: true })}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground text-xs">Trades</dt>
					<dd className="mt-0.5 font-bold">{number(a.tradeCount)}</dd>
				</div>
			</dl>

			<div className="border-border mt-5 flex flex-wrap items-center gap-1 border-t pt-3">
				<Link
					href={`/trades?compte=${a.id}`}
					className={cn(buttonGhost, "text-primary hover:text-primary")}
				>
					Voir les trades
				</Link>
				{!a.archived && (
					<Link
						href={`/import?compte=${a.id}` as Route}
						className={buttonGhost}
					>
						<Upload className="size-4" />
						<span className="hidden sm:inline">Importer</span>
					</Link>
				)}
				<div className="ml-auto flex gap-1">
					<button
						type="button"
						className={buttonGhost}
						onClick={onEdit}
						aria-label={`Modifier ${a.name}`}
					>
						<Pencil className="size-4" />
						<span className="hidden sm:inline">Modifier</span>
					</button>
					<button
						type="button"
						className={buttonGhost}
						onClick={onArchive}
						aria-label={
							a.archived ? `Réactiver ${a.name}` : `Archiver ${a.name}`
						}
					>
						{a.archived ? (
							<ArchiveRestore className="size-4" />
						) : (
							<Archive className="size-4" />
						)}
						<span className="hidden sm:inline">
							{a.archived ? "Réactiver" : "Archiver"}
						</span>
					</button>
					<button
						type="button"
						className={cn(buttonGhost, "hover:text-loss")}
						onClick={onDelete}
						aria-label={`Supprimer ${a.name}`}
					>
						<Trash2 className="size-4" />
					</button>
				</div>
			</div>
		</div>
	);
}

function AccountForm({
	account,
	onSaved,
	onCancel,
}: {
	account?: Account;
	onSaved: () => void;
	onCancel?: () => void;
}) {
	const trpc = useTRPC();
	const create = useMutation(trpc.accounts.create.mutationOptions());
	const update = useMutation(trpc.accounts.update.mutationOptions());
	const [name, setName] = useState(account?.name ?? "");
	const [kind, setKind] = useState<AccountInput["kind"]>(
		account?.kind ?? "personal",
	);
	const [broker, setBroker] = useState(account?.broker ?? "");
	const [currency, setCurrency] = useState<AccountInput["currency"]>(
		(account?.currency as AccountInput["currency"]) ?? "USD",
	);
	const [balance, setBalance] = useState(
		account ? String(account.initialBalance).replace(".", ",") : "",
	);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const pending = create.isPending || update.isPending;

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		const initialBalance = parseDecimal(balance) ?? 0;
		const next: Record<string, string> = {};
		if (!name.trim()) next.name = "Donne un nom au compte.";
		if (Number.isNaN(initialBalance) || initialBalance < 0)
			next.balance = "Montant invalide.";
		setErrors(next);
		if (Object.keys(next).length) return;

		const values: AccountInput = {
			name: name.trim(),
			kind,
			broker: broker.trim() || null,
			currency,
			initialBalance,
		};
		try {
			if (account) await update.mutateAsync({ id: account.id, ...values });
			else await create.mutateAsync(values);
			onSaved();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Enregistrement impossible.",
			);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-5" noValidate>
			<Field label="Type de compte">
				<div className="grid grid-cols-2 gap-2">
					{ACCOUNT_KINDS.map((k) => (
						<button
							key={k.value}
							type="button"
							aria-pressed={kind === k.value}
							onClick={() => setKind(k.value)}
							className={cn(
								"rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition",
								kind === k.value
									? "border-primary bg-primary/5 text-primary"
									: "border-border hover:bg-muted",
							)}
						>
							{k.label}
						</button>
					))}
				</div>
			</Field>

			<div className="grid gap-4 sm:grid-cols-2">
				<Field label="Nom du compte" htmlFor="acc-name" error={errors.name}>
					<input
						id="acc-name"
						className={input}
						value={name}
						maxLength={60}
						placeholder="FTMO 100k, Compte IC Markets…"
						aria-invalid={!!errors.name}
						onChange={(e) => setName(e.target.value)}
					/>
				</Field>
				<Field label="Broker ou prop firm" htmlFor="acc-broker" optional>
					<input
						id="acc-broker"
						className={input}
						value={broker}
						maxLength={60}
						placeholder="FTMO, IC Markets…"
						onChange={(e) => setBroker(e.target.value)}
					/>
				</Field>
				<Field label="Devise" htmlFor="acc-currency">
					<select
						id="acc-currency"
						className={select}
						value={currency}
						onChange={(e) =>
							setCurrency(e.target.value as AccountInput["currency"])
						}
					>
						{CURRENCIES.map((c) => (
							<option key={c} value={c}>
								{c}
							</option>
						))}
					</select>
				</Field>
				<Field
					label="Capital de départ"
					htmlFor="acc-balance"
					optional
					hint="Sert à calculer le solde du compte."
					error={errors.balance}
				>
					<input
						id="acc-balance"
						className={input}
						inputMode="decimal"
						value={balance}
						placeholder="100 000"
						aria-invalid={!!errors.balance}
						onChange={(e) => setBalance(e.target.value)}
					/>
				</Field>
			</div>

			<div className="flex flex-wrap gap-2">
				<button type="submit" className={buttonPrimary} disabled={pending}>
					{pending
						? "Enregistrement…"
						: account
							? "Enregistrer"
							: "Créer le compte"}
				</button>
				{onCancel && (
					<button type="button" className={buttonSecondary} onClick={onCancel}>
						Annuler
					</button>
				)}
			</div>
		</form>
	);
}
