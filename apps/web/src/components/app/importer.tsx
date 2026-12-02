"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	CircleCheck,
	FileUp,
	RotateCcw,
	TriangleAlert,
	Upload,
	Wallet,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
	dateTimeLabel,
	dayLabel,
	money,
	number,
	pnlTone,
	toDayKey,
} from "@/lib/format";
import {
	type DateOrder,
	FIELDS,
	type FileZone,
	FORMAT_LABEL,
	ImportError,
	type Mapping,
	normalize,
	type ParsedFile,
	parseFile,
	readText,
} from "@/lib/import";
import { browserTimezone, storage } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import {
	buttonGhost,
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	Field,
	PageHeader,
	SideBadge,
	select,
} from "./ui";

const MAX_TRADES = 5000;
const LAST_ACCOUNT_KEY = "jt.lastAccount";

const utcLabel = (minutes: number) => {
	const sign = minutes < 0 ? "−" : "+";
	const abs = Math.abs(minutes);
	const h = Math.floor(abs / 60);
	const m = abs % 60;
	return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
};

type ZoneOption = { key: string; label: string; zone: FileZone };

function zoneOptions(file: ParsedFile, browserTz: string): ZoneOption[] {
	const options: ZoneOption[] = [];
	if (file.headerOffset !== null)
		options.push({
			key: "file",
			label: `${utcLabel(file.headerOffset)} (indiqué dans le fichier)`,
			zone: { offsetMinutes: file.headerOffset },
		});
	options.push(
		{
			key: "mt",
			label: "Heure serveur MetaTrader (GMT+2 l'hiver, GMT+3 l'été)",
			zone: { iana: "Europe/Athens" },
		},
		{
			key: "local",
			label: `Heure de ton ordinateur (${browserTz})`,
			zone: { iana: browserTz },
		},
		{ key: "utc", label: "UTC", zone: { offsetMinutes: 0 } },
	);
	return options;
}

const defaultZone = (file: ParsedFile) =>
	file.headerOffset !== null
		? "file"
		: file.format === "mt4" || file.format === "mt5"
			? "mt"
			: "local";

const HOW_TO: { title: string; steps: string[] }[] = [
	{
		title: "MetaTrader 5",
		steps: [
			"Onglet Historique de la boîte à outils : clic droit, puis « Positions ».",
			"Clic droit, choisis la période (par exemple « Tout l'historique »).",
			"Clic droit, « Rapport », puis enregistre au format HTML.",
		],
	},
	{
		title: "MetaTrader 4",
		steps: [
			"Onglet Historique du compte : clic droit, « Toute la période ».",
			"Clic droit, « Enregistrer en tant que rapport » (fichier HTML).",
		],
	},
	{
		title: "cTrader",
		steps: [
			"Onglet Historique : clic droit sur l'en-tête, affiche toutes les colonnes.",
			"Choisis la période, puis exporte le relevé (Statement) en HTML.",
		],
	},
	{
		title: "Topstep (TopstepX)",
		steps: [
			"En bas de TopstepX, ouvre l'onglet « Trades » (ou « Orders ») du compte voulu.",
			"Clique sur le bouton d'export en bas à gauche du module, puis dépose le fichier ici tel quel, sans l'ouvrir dans Excel.",
		],
	},
	{
		title: "Compte de prop firm (FTMO, FundedNext…)",
		steps: [
			"Ouvre ton compte sur MetaTrader ou cTrader, avec les identifiants envoyés par la prop firm.",
			"Exporte le rapport comme indiqué ci-dessus pour ta plateforme.",
		],
	},
	{
		title: "Autre plateforme",
		steps: [
			"Exporte l'historique de tes trades en CSV.",
			"Fichier Excel (.xlsx) : ouvre-le et enregistre-le en CSV.",
		],
	},
];

export function Importer() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const params = useSearchParams();
	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const imports = useQuery(trpc.imports.list.queryOptions());
	const commit = useMutation(trpc.imports.commit.mutationOptions());
	const undo = useMutation(trpc.imports.undo.mutationOptions());
	const [browserTz] = useState(browserTimezone);
	const inputRef = useRef<HTMLInputElement>(null);

	const active = (accounts.data ?? []).filter((a) => !a.archived);
	const [accountId, setAccountId] = useState<string | null>(null);
	const chosen =
		active.find((a) => a.id === accountId) ??
		active.find((a) => a.id === params.get("compte")) ??
		active.find((a) => a.id === storage.get(LAST_ACCOUNT_KEY)) ??
		active[0];

	const [fileName, setFileName] = useState<string | null>(null);
	const [parsed, setParsed] = useState<ParsedFile | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [mapping, setMapping] = useState<Mapping>({});
	const [zoneKey, setZoneKey] = useState("local");
	const [dateOrder, setDateOrder] = useState<DateOrder>("dmy");
	const [showMapping, setShowMapping] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [result, setResult] = useState<{
		imported: number;
		duplicates: number;
		accountId: string;
	} | null>(null);

	async function load(file: File) {
		setResult(null);
		setError(null);
		setParsed(null);
		setFileName(file.name);
		if (/\.xlsx?$/i.test(file.name)) {
			setError(
				"Les fichiers Excel ne sont pas encore lus : ouvre-le et enregistre-le en CSV, ou exporte ton rapport en HTML.",
			);
			return;
		}
		if (file.size > 20 * 1024 * 1024) {
			setError("Fichier trop gros (20 Mo maximum).");
			return;
		}
		try {
			const p = parseFile(await readText(file));
			setParsed(p);
			setMapping(p.mapping);
			setZoneKey(defaultZone(p));
			setDateOrder(p.dateOrder);
			const missing = FIELDS.some(
				(f) => f.required && p.mapping[f.field] === undefined,
			);
			// Ordres TopstepX : les trades sont reconstitués, pas de colonnes à associer.
			setShowMapping(
				p.format !== "topstepx_orders" && (missing || p.format === "csv"),
			);
		} catch (e) {
			setError(
				e instanceof ImportError
					? e.message
					: "Ce fichier n'a pas pu être lu. Vérifie qu'il s'agit bien d'un export HTML ou CSV de ton historique.",
			);
		}
	}

	const zones = parsed ? zoneOptions(parsed, browserTz) : [];
	const zone = zones.find((z) => z.key === zoneKey) ?? zones[0];
	const normalized = useMemo(
		() =>
			parsed && zone ? normalize(parsed, mapping, zone.zone, dateOrder) : null,
		[parsed, mapping, zone, dateOrder],
	);
	const isOrders = parsed?.format === "topstepx_orders";
	const missingRequired = isOrders
		? []
		: FIELDS.filter((f) => f.required && mapping[f.field] === undefined);
	const missingProfit =
		!isOrders &&
		mapping.profit === undefined &&
		mapping.netProfit === undefined;

	const trades = normalized?.trades ?? [];
	const currency = chosen?.currency ?? "USD";
	const net = trades.reduce((s, t) => s + t.grossPnl - t.fees, 0);
	const days = trades.map((t) => t.closedAt ?? t.openedAt).sort();
	const firstDay = days[0];
	const lastDay = days[days.length - 1];

	async function submit() {
		if (!chosen || !parsed || !fileName || trades.length === 0) return;
		try {
			const res = await commit.mutateAsync({
				accountId: chosen.id,
				fileName,
				format: parsed.format,
				trades,
			});
			storage.set(LAST_ACCOUNT_KEY, chosen.id);
			setResult({ ...res, accountId: chosen.id });
			setParsed(null);
			setFileName(null);
			void queryClient.invalidateQueries();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Import impossible.");
		}
	}

	if (accounts.isSuccess && active.length === 0) {
		return (
			<div>
				<PageHeader title="Importer des trades" />
				<EmptyState
					icon={<Wallet className="size-6" />}
					title="Crée d'abord un compte de trading"
					description="Les trades importés sont rangés dans un compte : choisis celui qui correspond au fichier."
					action={
						<Link href="/comptes?nouveau=1" className={buttonPrimary}>
							Créer un compte
						</Link>
					}
				/>
			</div>
		);
	}

	return (
		<div>
			<PageHeader
				title="Importer des trades"
				description="Dépose le relevé exporté depuis ta plateforme : tes trades arrivent en quelques secondes, sans doublon."
			/>

			<div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
				<div className="space-y-6">
					{result && (
						<section
							className={cn(card, "border-gain-fill/40 space-y-3 p-5 sm:p-6")}
						>
							<p className="flex items-center gap-2 font-bold">
								<CircleCheck className="text-gain size-5" />
								{result.imported === 0
									? "Aucun nouveau trade : tout était déjà importé."
									: `${result.imported} trade${result.imported > 1 ? "s" : ""} importé${result.imported > 1 ? "s" : ""}.`}
							</p>
							{result.duplicates > 0 && (
								<p className="text-muted-foreground text-sm">
									{result.duplicates} trade{result.duplicates > 1 ? "s" : ""}{" "}
									déjà présent{result.duplicates > 1 ? "s" : ""} dans ce compte
									{result.duplicates > 1 ? " ont été ignorés" : " a été ignoré"}
									.
								</p>
							)}
							{result.imported > 0 && (
								<>
									<p className="text-sm">
										Dernière étape : indique ton émotion sur chaque trade pour
										obtenir ton score et voir ce que tes émotions te coûtent.
									</p>
									<div className="flex flex-wrap gap-2">
										<Link
											href={
												`/trades?emotion=none&compte=${result.accountId}` as Route
											}
											className={buttonPrimary}
										>
											Remplir les check-ins
										</Link>
										<Link href="/dashboard" className={buttonSecondary}>
											Voir le tableau de bord
										</Link>
									</div>
								</>
							)}
						</section>
					)}

					{/* 1. Compte et fichier */}
					<section className={cn(card, "space-y-5 p-5 sm:p-6")}>
						<Field label="Compte de destination" htmlFor="imp-account">
							<select
								id="imp-account"
								className={cn(select, "sm:max-w-sm")}
								value={chosen?.id ?? ""}
								onChange={(e) => setAccountId(e.target.value)}
							>
								{active.map((a) => (
									<option key={a.id} value={a.id}>
										{a.name} ({a.currency})
									</option>
								))}
							</select>
						</Field>

						<label
							htmlFor="imp-file"
							onDragOver={(e) => {
								e.preventDefault();
								setDragging(true);
							}}
							onDragLeave={() => setDragging(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDragging(false);
								const f = e.dataTransfer.files[0];
								if (f) void load(f);
							}}
							className={cn(
								"flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
								dragging
									? "border-primary bg-primary/5"
									: "border-border hover:border-primary/50 hover:bg-muted/40",
							)}
						>
							<FileUp className="text-primary mb-3 size-8" />
							<span className="font-semibold">
								{fileName ?? "Dépose ton fichier ici ou clique pour le choisir"}
							</span>
							<span className="text-muted-foreground mt-1 text-sm">
								Rapport HTML (MetaTrader 4 et 5, cTrader) ou fichier CSV
							</span>
							<input
								ref={inputRef}
								id="imp-file"
								type="file"
								accept=".htm,.html,.csv,.txt,.xls,.xlsx"
								className="sr-only"
								onChange={(e) => {
									const f = e.target.files?.[0];
									if (f) void load(f);
									e.target.value = "";
								}}
							/>
						</label>

						{error && (
							<p
								className="border-loss-fill/30 bg-loss-fill/5 text-loss flex items-start gap-2 rounded-xl border px-4 py-3 text-sm"
								role="alert"
							>
								<TriangleAlert className="mt-0.5 size-4 shrink-0" />
								{error}
							</p>
						)}
					</section>

					{parsed?.dealsOnly && (
						<p
							className="border-loss-fill/30 bg-loss-fill/5 text-loss flex items-start gap-2 rounded-xl border px-4 py-3 text-sm"
							role="alert"
						>
							<TriangleAlert className="mt-0.5 size-4 shrink-0" />
							Ce rapport liste des transactions (entrées et sorties séparées) au
							lieu de positions. Dans MetaTrader 5, fais clic droit dans
							l'historique, choisis « Positions », puis refais le rapport.
						</p>
					)}

					{/* 2. Vérification */}
					{parsed && !parsed.dealsOnly && normalized && (
						<section className={cn(card, "space-y-5 p-5 sm:p-6")}>
							<div className="flex flex-wrap items-start justify-between gap-3">
								<div>
									<p className="text-muted-foreground text-sm">
										Format reconnu
									</p>
									<p className="font-bold">{FORMAT_LABEL[parsed.format]}</p>
								</div>
								{!isOrders && (
									<button
										type="button"
										className={cn(buttonGhost, "h-8")}
										aria-expanded={showMapping}
										onClick={() => setShowMapping((s) => !s)}
									>
										{showMapping
											? "Masquer les colonnes"
											: "Vérifier les colonnes"}
									</button>
								)}
							</div>

							{isOrders && (
								<p className="border-primary/30 bg-primary/10 rounded-lg border px-3 py-2.5 text-sm leading-relaxed">
									Ce fichier liste tes ordres un par un. Chaque trade est
									reconstitué de l'ouverture à la clôture de la position, et son
									résultat est calculé avec la valeur du point du contrat (2 $
									pour le MNQ, 20 $ pour le NQ…).{" "}
									<span className="text-muted-foreground">
										Les commissions ne figurent pas dans cet export : les
										résultats sont avant frais. Pour les avoir, exporte plutôt
										l'onglet « Trades » de TopstepX.
									</span>
								</p>
							)}

							{showMapping && (
								<div className="space-y-3">
									<p className="text-muted-foreground text-sm">
										Chaque information correspond à une colonne de ton fichier.
										Corrige si besoin : l'aperçu se met à jour.
									</p>
									<div className="grid gap-3 sm:grid-cols-2">
										{FIELDS.map((f) => (
											<Field
												key={f.field}
												label={f.label}
												htmlFor={`map-${f.field}`}
												optional={!f.required}
											>
												<select
													id={`map-${f.field}`}
													className={select}
													value={mapping[f.field] ?? ""}
													aria-invalid={
														f.required && mapping[f.field] === undefined
													}
													onChange={(e) =>
														setMapping((m) => ({
															...m,
															[f.field]:
																e.target.value === ""
																	? undefined
																	: Number(e.target.value),
														}))
													}
												>
													<option value="">—</option>
													{parsed.header.map((h, i) => (
														<option key={i} value={i}>
															{h || `Colonne ${i + 1}`}
															{parsed.rows[0]?.[i]
																? ` (ex. ${parsed.rows[0][i]})`
																: ""}
														</option>
													))}
												</select>
											</Field>
										))}
									</div>
								</div>
							)}

							<div
								className={cn(
									"grid gap-4 sm:grid-cols-2",
									isOrders && "hidden",
								)}
							>
								<Field
									label="Fuseau horaire des heures du fichier"
									htmlFor="imp-zone"
									hint="MetaTrader affiche l'heure de son serveur, pas la tienne."
								>
									<select
										id="imp-zone"
										className={select}
										value={zone?.key}
										onChange={(e) => setZoneKey(e.target.value)}
									>
										{zones.map((z) => (
											<option key={z.key} value={z.key}>
												{z.label}
											</option>
										))}
									</select>
								</Field>
								<Field label="Format des dates" htmlFor="imp-order">
									<select
										id="imp-order"
										className={select}
										value={dateOrder}
										onChange={(e) => setDateOrder(e.target.value as DateOrder)}
									>
										<option value="dmy">Jour / mois / année</option>
										<option value="mdy">Mois / jour / année</option>
									</select>
								</Field>
							</div>

							{(missingRequired.length > 0 || missingProfit) && (
								<p className="text-loss text-sm font-medium" role="alert">
									Colonne à indiquer :{" "}
									{[
										...missingRequired.map((f) => f.label),
										...(missingProfit ? ["Profit"] : []),
									].join(", ")}
									.
								</p>
							)}

							{/* Aperçu */}
							<div className="border-border border-t pt-5">
								<p className="text-sm">
									<span className="font-bold">
										{number(trades.length)} trade{trades.length > 1 ? "s" : ""}{" "}
										prêt{trades.length > 1 ? "s" : ""} à importer
									</span>
									{firstDay && lastDay && (
										<>
											{" "}
											· du {dayLabel(toDayKey(new Date(firstDay)))} au{" "}
											{dayLabel(toDayKey(new Date(lastDay)))}
										</>
									)}
									{trades.length > 0 && (
										<>
											{" "}
											· résultat net{" "}
											<span className={cn("font-bold", pnlTone(net))}>
												{money(net, currency, { signed: true })}
											</span>
										</>
									)}
								</p>
								{trades.length > 0 && (
									<ul className="divide-border mt-3 divide-y text-sm">
										{trades.slice(0, 8).map((t) => (
											<li
												key={t.externalId}
												className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
											>
												<span className="text-muted-foreground w-36 shrink-0 text-xs">
													{dateTimeLabel(t.closedAt ?? t.openedAt)}
												</span>
												<span className="font-semibold">{t.symbol}</span>
												<SideBadge side={t.side} />
												{t.quantity !== null && (
													<span className="text-muted-foreground text-xs">
														{number(t.quantity)}
													</span>
												)}
												<span
													className={cn(
														"ml-auto font-semibold tabular-nums",
														pnlTone(t.grossPnl - t.fees),
													)}
												>
													{money(t.grossPnl - t.fees, currency, {
														signed: true,
													})}
												</span>
											</li>
										))}
									</ul>
								)}
								{trades.length > 8 && (
									<p className="text-muted-foreground mt-1 text-xs">
										… et {trades.length - 8} autres.
									</p>
								)}
								{normalized.skipped.length > 0 && (
									<details className="mt-3 text-sm">
										<summary className="text-muted-foreground cursor-pointer">
											{normalized.skipped.length} ligne
											{normalized.skipped.length > 1 ? "s" : ""} ignorée
											{normalized.skipped.length > 1 ? "s" : ""}
										</summary>
										<ul className="text-muted-foreground mt-2 space-y-1 text-xs">
											{normalized.skipped.slice(0, 20).map((s) => (
												<li key={`${s.line}-${s.reason}`}>
													<span className="font-medium">{s.reason}</span>
													{s.preview && ` : ${s.preview}`}
												</li>
											))}
										</ul>
									</details>
								)}
							</div>

							{trades.length > MAX_TRADES && (
								<p className="text-loss text-sm" role="alert">
									{number(trades.length)} trades : c'est au-delà de la limite de{" "}
									{number(MAX_TRADES)} par import. Exporte une période plus
									courte.
								</p>
							)}

							<div className="flex flex-wrap gap-2">
								<button
									type="button"
									className={buttonPrimary}
									disabled={
										commit.isPending ||
										trades.length === 0 ||
										trades.length > MAX_TRADES ||
										!chosen
									}
									onClick={() => void submit()}
								>
									<Upload className="size-4" />
									{commit.isPending
										? "Import en cours…"
										: `Importer ${number(trades.length)} trade${trades.length > 1 ? "s" : ""} dans ${chosen?.name ?? ""}`}
								</button>
								<button
									type="button"
									className={buttonSecondary}
									onClick={() => {
										setParsed(null);
										setFileName(null);
									}}
								>
									Changer de fichier
								</button>
							</div>
							<p className="text-muted-foreground text-xs">
								Les trades déjà présents dans ce compte sont reconnus et ignorés
								: tu peux réimporter un relevé sans créer de doublons.
							</p>
						</section>
					)}

					{/* Historique des imports */}
					{imports.data && imports.data.length > 0 && (
						<section className={cn(card, "p-5 sm:p-6")}>
							<h2 className="font-bold">Imports précédents</h2>
							<ul className="divide-border mt-2 divide-y text-sm">
								{imports.data.map((imp) => (
									<li
										key={imp.id}
										className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"
									>
										<div className="min-w-0 flex-1">
											<p className="truncate font-semibold">{imp.fileName}</p>
											<p className="text-muted-foreground text-xs">
												{dateTimeLabel(imp.createdAt)} · {imp.accountName} ·{" "}
												{imp.imported} importé{imp.imported > 1 ? "s" : ""}
												{imp.duplicates > 0 &&
													`, ${imp.duplicates} doublon${imp.duplicates > 1 ? "s" : ""} ignoré${imp.duplicates > 1 ? "s" : ""}`}
											</p>
										</div>
										{imp.remaining > 0 && (
											<button
												type="button"
												className={cn(buttonGhost, "hover:text-loss h-8")}
												disabled={undo.isPending}
												onClick={() => {
													if (
														window.confirm(
															`Annuler cet import ? Ses ${imp.remaining} trade${imp.remaining > 1 ? "s" : ""} seront supprimés, avec leurs check-ins.`,
														)
													)
														undo.mutate(
															{ id: imp.id },
															{
																onSuccess: (r) => {
																	toast.success(
																		`Import annulé : ${r.removed} trade${r.removed > 1 ? "s" : ""} supprimé${r.removed > 1 ? "s" : ""}.`,
																	);
																	setResult(null);
																	void queryClient.invalidateQueries();
																},
															},
														);
												}}
											>
												<RotateCcw className="size-4" />
												Annuler
											</button>
										)}
									</li>
								))}
							</ul>
						</section>
					)}
				</div>

				{/* Mode d'emploi */}
				<aside className={cn(card, "space-y-3 p-5")}>
					<h2 className="font-bold">Comment exporter ton historique</h2>
					{HOW_TO.map((h) => (
						<details key={h.title} className="group">
							<summary className="cursor-pointer text-sm font-semibold">
								{h.title}
							</summary>
							<ol className="text-muted-foreground mt-2 list-decimal space-y-1 pl-5 text-sm">
								{h.steps.map((s) => (
									<li key={s}>{s}</li>
								))}
							</ol>
						</details>
					))}
					<p className="text-muted-foreground border-border border-t pt-3 text-xs">
						Le fichier est lu dans ton navigateur : seuls les trades sont
						envoyés, jamais tes identifiants de connexion.
					</p>
				</aside>
			</div>
		</div>
	);
}
