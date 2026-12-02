"use client";

import {
	PAYWALL_REASONS,
	type PaywallReason,
} from "@journal-trading/api/paywall-reasons";
import { cn } from "@journal-trading/ui/lib/utils";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { track } from "@/lib/track";

const REASONS = Object.entries(PAYWALL_REASONS) as [PaywallReason, string][];

/** Question + réponses : utilisé en bas du paywall et dans la fenêtre de sortie. */
function Question({
	onDone,
	autoFocus,
}: {
	onDone: () => void;
	autoFocus?: boolean;
}) {
	const [reason, setReason] = useState<PaywallReason | null>(null);
	const [comment, setComment] = useState("");
	const commentRef = useRef<HTMLTextAreaElement>(null);

	useEffect(() => {
		if (reason) commentRef.current?.focus();
	}, [reason]);

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				if (!reason) return;
				track("paywall_reason", {
					reason,
					comment: comment.trim().slice(0, 300),
				});
				onDone();
			}}
		>
			<fieldset>
				<legend className="font-semibold">
					Pas encore décidé ? Qu'est-ce qui te retient ?
				</legend>
				<p className="text-muted-foreground mt-0.5 text-sm">
					Ta réponse nous aide à améliorer le journal.
				</p>
				<div className="mt-3 flex flex-wrap gap-2">
					{REASONS.map(([value, label], i) => (
						<button
							key={value}
							type="button"
							aria-pressed={reason === value}
							// biome-ignore lint/a11y/noAutofocus: la fenêtre de sortie s'ouvre sur la première réponse.
							autoFocus={autoFocus && i === 0}
							onClick={() => setReason(value)}
							className={cn(
								"rounded-full border px-3 py-1.5 text-sm font-medium transition",
								reason === value
									? "border-primary bg-primary/20 text-white"
									: "border-input text-foreground/80 hover:border-primary/50 hover:text-foreground",
							)}
						>
							{label}
						</button>
					))}
				</div>
			</fieldset>
			{reason && (
				<div className="swap-in mt-3">
					<label
						htmlFor={`paywall-comment-${autoFocus ? "modal" : "inline"}`}
						className="text-sm font-medium"
					>
						Un mot de plus ?{" "}
						<span className="text-muted-foreground font-normal">
							(facultatif)
						</span>
					</label>
					<textarea
						id={`paywall-comment-${autoFocus ? "modal" : "inline"}`}
						ref={commentRef}
						value={comment}
						onChange={(e) => setComment(e.target.value)}
						maxLength={300}
						rows={2}
						placeholder={
							reason === "price"
								? "Quel prix te semblerait juste ?"
								: "Qu'est-ce qui te ferait changer d'avis ?"
						}
						className="border-input bg-background/70 placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-primary/15 mt-1.5 w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3"
					/>
					<button
						type="submit"
						className="bg-primary text-primary-foreground hover:bg-primary/90 mt-2 h-9 rounded-lg px-4 text-sm font-semibold transition"
					>
						Envoyer
					</button>
				</div>
			)}
		</form>
	);
}

/**
 * « Qu'est-ce qui te retient ? » : en bas du paywall, et une fois par visite dans une
 * fenêtre quand la souris quitte la page (ordinateur), si la personne n'a ni répondu
 * ni choisi d'offre. Le suivi montre ce que les gens font ; cette question dit pourquoi.
 */
export function PaywallFeedback({ hasChosen }: { hasChosen: () => boolean }) {
	const [answered, setAnswered] = useState(false);
	const [modalOpen, setModalOpen] = useState(false);
	const offered = useRef(false);
	const shownAt = useRef(Date.now());

	useEffect(() => {
		if (answered) return;
		const onLeave = (e: MouseEvent) => {
			const leavingTop = e.relatedTarget === null && e.clientY <= 0;
			const longEnough = Date.now() - shownAt.current > 8000;
			if (!leavingTop || !longEnough || offered.current || hasChosen()) return;
			offered.current = true;
			setModalOpen(true);
		};
		document.addEventListener("mouseout", onLeave);
		return () => document.removeEventListener("mouseout", onLeave);
	}, [answered, hasChosen]);

	useEffect(() => {
		if (!modalOpen) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setModalOpen(false);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [modalOpen]);

	const done = () => {
		setAnswered(true);
		setModalOpen(false);
	};

	return (
		<>
			<section className="border-input bg-card/90 mx-auto mt-8 max-w-2xl rounded-2xl border p-5">
				{answered ? (
					<p className="swap-in text-sm">
						<span className="font-semibold">Merci, c'est noté.</span>{" "}
						<span className="text-muted-foreground">
							Ta réponse nous aide vraiment à faire mieux.
						</span>
					</p>
				) : (
					<Question onDone={done} />
				)}
			</section>

			{modalOpen && (
				<div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
					<div
						role="dialog"
						aria-modal="true"
						aria-label="Qu'est-ce qui te retient ?"
						className="rise-in border-input bg-card relative w-full max-w-lg rounded-2xl border p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]"
					>
						<button
							type="button"
							onClick={() => setModalOpen(false)}
							aria-label="Fermer"
							className="text-muted-foreground hover:text-foreground hover:bg-accent absolute top-3 right-3 flex size-8 items-center justify-center rounded-lg transition"
						>
							<X className="size-4" />
						</button>
						<Question onDone={done} autoFocus />
					</div>
				</div>
			)}
		</>
	);
}
