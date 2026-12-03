"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from "lucide-react";
import {
	type Dispatch,
	type SetStateAction,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";

import {
	captureUrl,
	compressImage,
	imagesFrom,
	MAX_CAPTURES,
	uploadCapture,
} from "@/lib/captures";
import { useTRPC } from "@/utils/trpc";

import { card } from "./ui";

/** Capture choisie avant que le trade existe : envoyée juste après l'enregistrement. */
export type PendingCapture = { key: string; blob: Blob; url: string };

type Shown = { key: string; src: string; saved?: string };

/**
 * Captures d'écran du trade : bouton, glisser-déposer ou collage (Ctrl+V / Cmd+V).
 * Trade existant : chaque image part tout de suite. Nouveau trade : elles
 * attendent l'enregistrement (voir sendPendingCaptures).
 */
export function CapturesField({
	tradeId,
	saved,
	pending,
	onPending,
}: {
	tradeId?: string;
	saved: { id: string }[];
	pending: PendingCapture[];
	onPending: Dispatch<SetStateAction<PendingCapture[]>>;
}) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const remove = useMutation(trpc.trades.removeCapture.mutationOptions());
	const fileRef = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(0);
	const [dragging, setDragging] = useState(false);
	const [open, setOpen] = useState<number | null>(null);
	// Raccourci affiché : ⌘ sur Mac, Ctrl ailleurs (lu après le rendu serveur).
	const [mod, setMod] = useState("Ctrl");
	useEffect(() => {
		if (/Mac|iPhone|iPad/i.test(navigator.userAgent)) setMod("⌘");
	}, []);

	const shown: Shown[] = [
		...saved.map((c) => ({ key: c.id, src: captureUrl(c.id), saved: c.id })),
		...pending.map((p) => ({ key: p.key, src: p.url })),
	];
	const room = MAX_CAPTURES - shown.length - busy;

	// Le trade (ses captures) et la liste (l'icône d'appareil photo).
	const refresh = useCallback(() => {
		void queryClient.invalidateQueries(trpc.trades.pathFilter());
	}, [queryClient, trpc]);

	const add = useCallback(
		async (files: File[]) => {
			if (files.length === 0) return;
			const taken = files.slice(0, Math.max(0, room));
			if (taken.length < files.length)
				toast.warning(`${MAX_CAPTURES} captures maximum par trade.`);
			if (taken.length === 0) return;
			setBusy((n) => n + taken.length);
			const added: PendingCapture[] = [];
			let sent = 0;
			for (const file of taken) {
				try {
					const blob = await compressImage(file);
					if (tradeId) {
						await uploadCapture(tradeId, blob);
						sent++;
					} else {
						added.push({
							key: crypto.randomUUID(),
							blob,
							url: URL.createObjectURL(blob),
						});
					}
				} catch (error) {
					toast.error(
						error instanceof Error ? error.message : "Capture impossible.",
					);
				} finally {
					setBusy((n) => n - 1);
				}
			}
			if (added.length) onPending((p) => [...p, ...added]);
			if (sent) {
				refresh();
				toast.success(
					sent > 1 ? `${sent} captures ajoutées` : "Capture ajoutée",
				);
			}
		},
		[room, tradeId, onPending, refresh],
	);

	// Coller une capture n'importe où sur la page (le texte collé n'est pas concerné).
	useEffect(() => {
		const onPaste = (e: ClipboardEvent) => {
			const images = imagesFrom(e.clipboardData);
			if (images.length === 0) return;
			e.preventDefault();
			void add(images);
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [add]);

	async function drop(item: Shown) {
		if (item.saved) {
			try {
				await remove.mutateAsync({ id: item.saved });
				refresh();
			} catch (error) {
				toast.error(
					error instanceof Error ? error.message : "Suppression impossible.",
				);
			}
		} else {
			URL.revokeObjectURL(item.src);
			onPending((p) => p.filter((c) => c.key !== item.key));
		}
	}

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: zone de dépôt ; au clavier, le bouton « Ajouter » fait la même chose
		<section
			className={cn(
				card,
				"p-5 transition sm:p-6",
				dragging && "border-primary ring-primary/20 ring-3",
			)}
			onDragOver={(e) => {
				if (![...e.dataTransfer.types].includes("Files")) return;
				e.preventDefault();
				setDragging(true);
			}}
			onDragLeave={() => setDragging(false)}
			onDrop={(e) => {
				const images = imagesFrom(e.dataTransfer);
				if (images.length === 0) return;
				e.preventDefault();
				setDragging(false);
				void add(images);
			}}
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="font-bold">Captures d'écran</h2>
					<p className="text-muted-foreground text-sm">
						Le graphique à l'entrée et à la sortie. Colle-le avec{" "}
						<kbd className="border-border rounded border px-1 font-mono text-xs">
							{mod}
						</kbd>{" "}
						+{" "}
						<kbd className="border-border rounded border px-1 font-mono text-xs">
							V
						</kbd>{" "}
						ou glisse l'image ici.
					</p>
				</div>
				<button
					type="button"
					className="border-input hover:bg-accent inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition disabled:opacity-50"
					disabled={room <= 0}
					onClick={() => fileRef.current?.click()}
				>
					<ImagePlus className="size-4" />
					Ajouter
				</button>
				<input
					ref={fileRef}
					type="file"
					accept="image/png,image/jpeg,image/webp,image/gif"
					multiple
					className="sr-only"
					tabIndex={-1}
					onChange={(e) => {
						const files = [...(e.target.files ?? [])];
						e.target.value = "";
						void add(files);
					}}
				/>
			</div>

			{(shown.length > 0 || busy > 0) && (
				<ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
					{shown.map((item, i) => (
						<li key={item.key} className="group relative">
							<button
								type="button"
								className="border-border bg-muted/40 block aspect-video w-full overflow-hidden rounded-lg border"
								onClick={() => setOpen(i)}
								aria-label={`Agrandir la capture ${i + 1}`}
							>
								{/* biome-ignore lint/performance/noImgElement: image privée servie par l'API, pas d'optimisation Next */}
								<img
									src={item.src}
									alt={`Capture ${i + 1} du trade`}
									className="size-full object-cover transition group-hover:scale-[1.02]"
									loading="lazy"
								/>
							</button>
							<button
								type="button"
								className="bg-background/90 hover:bg-loss-fill border-border absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-md border opacity-100 transition hover:text-white focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
								aria-label={`Retirer la capture ${i + 1}`}
								onClick={() => void drop(item)}
							>
								<X className="size-4" />
							</button>
						</li>
					))}
					{Array.from({ length: busy }, (_, i) => (
						<li
							key={`busy-${i}`}
							className="border-border bg-muted/40 text-muted-foreground grid aspect-video place-items-center rounded-lg border border-dashed"
						>
							<Loader2 className="size-5 animate-spin" />
						</li>
					))}
				</ul>
			)}

			{open !== null && shown[open] && (
				<Lightbox
					items={shown}
					index={open}
					onIndex={setOpen}
					onClose={() => setOpen(null)}
				/>
			)}
		</section>
	);
}

function Lightbox({
	items,
	index,
	onIndex,
	onClose,
}: {
	items: Shown[];
	index: number;
	onIndex: (i: number) => void;
	onClose: () => void;
}) {
	const many = items.length > 1;
	const go = useCallback(
		(step: number) => onIndex((index + step + items.length) % items.length),
		[index, items.length, onIndex],
	);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
			else if (e.key === "ArrowRight" && many) go(1);
			else if (e.key === "ArrowLeft" && many) go(-1);
		};
		window.addEventListener("keydown", onKey);
		const overflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			window.removeEventListener("keydown", onKey);
			document.body.style.overflow = overflow;
		};
	}, [go, many, onClose]);

	const item = items[index];
	if (!item) return null;
	const arrow =
		"absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20";

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: Échap ferme aussi (écouteur clavier ci-dessus)
		<div
			role="dialog"
			aria-modal="true"
			aria-label={`Capture ${index + 1} sur ${items.length}`}
			className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
			onClick={onClose}
		>
			{/* biome-ignore lint/performance/noImgElement: image privée servie par l'API */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: le clic ne fait que bloquer la fermeture */}
			<img
				src={item.src}
				alt={`Capture ${index + 1} du trade`}
				className="max-h-[88vh] max-w-full rounded-lg object-contain shadow-2xl"
				onClick={(e) => e.stopPropagation()}
			/>
			<button
				type="button"
				className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
				aria-label="Fermer"
				onClick={onClose}
			>
				<X className="size-5" />
			</button>
			{many && (
				<>
					<button
						type="button"
						className={cn(arrow, "left-4")}
						aria-label="Capture précédente"
						onClick={(e) => {
							e.stopPropagation();
							go(-1);
						}}
					>
						<ChevronLeft className="size-6" />
					</button>
					<button
						type="button"
						className={cn(arrow, "right-4")}
						aria-label="Capture suivante"
						onClick={(e) => {
							e.stopPropagation();
							go(1);
						}}
					>
						<ChevronRight className="size-6" />
					</button>
					<p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 font-mono text-xs text-white">
						{index + 1} / {items.length}
					</p>
				</>
			)}
		</div>
	);
}

/** Après la création du trade : envoie les captures en attente. Renvoie le nombre d'échecs. */
export async function sendPendingCaptures(
	tradeId: string,
	pending: PendingCapture[],
) {
	let failed = 0;
	for (const p of pending) {
		try {
			await uploadCapture(tradeId, p.blob);
		} catch {
			failed++;
		}
		URL.revokeObjectURL(p.url);
	}
	return failed;
}
