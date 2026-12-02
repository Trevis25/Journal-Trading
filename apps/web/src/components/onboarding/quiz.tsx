"use client";

import type { AppRouter } from "@journal-trading/api/routers/index";
import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import type { inferRouterInputs } from "@trpc/server";
import { ArrowLeft, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { track } from "@/lib/track";
import { useTRPC } from "@/utils/trpc";

import { QUESTIONS } from "./questions";

type Answers = Record<string, string[]>;
type SaveInput = inferRouterInputs<AppRouter>["onboarding"]["save"];

export function OnboardingQuiz({ initial }: { initial: Answers }) {
	const router = useRouter();
	const trpc = useTRPC();
	const save = useMutation(trpc.onboarding.save.mutationOptions());
	const [step, setStep] = useState(0);
	const [answers, setAnswers] = useState<Answers>(initial);

	// Juste après l'inscription : provenance du compte (passée dans l'adresse), puis
	// on la retire de l'adresse. Le serveur ne garde que la première.
	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		if (!params.has("src")) return;
		track("signup_source", {}, params.get("src") ?? "direct");
		window.history.replaceState(null, "", window.location.pathname);
	}, []);

	// Chaque question affichée : on voit à quelle question les gens abandonnent.
	useEffect(() => {
		const q = QUESTIONS[step];
		if (q) track("onboarding_step", { step: step + 1, key: q.key });
	}, [step]);

	const question = QUESTIONS[step];
	if (!question) return null;
	const selected = answers[question.key] ?? [];
	const isLast = step === QUESTIONS.length - 1;

	async function submit(final: Answers) {
		// Les valeurs viennent des options de QUESTIONS, alignées sur les enums de l'API.
		await save.mutateAsync({
			markets: (final.markets ?? []) as SaveInput["markets"],
			style: final.style?.[0] as SaveInput["style"],
			struggles: (final.struggles ?? []) as SaveInput["struggles"],
			badMonthLoss: final.badMonthLoss?.[0] as SaveInput["badMonthLoss"],
		});
		router.push("/diagnostic");
	}

	function next(updated: Answers) {
		if (isLast) void submit(updated);
		else setStep((s) => s + 1);
	}

	function toggle(value: string) {
		const key = question?.key;
		if (!key || !question) return;
		if (!question.multiple) {
			const updated = { ...answers, [key]: [value] };
			setAnswers(updated);
			// Choix unique : on avance tout de suite.
			setTimeout(() => next(updated), 180);
			return;
		}
		const has = selected.includes(value);
		let values = has
			? selected.filter((v) => v !== value)
			: [...selected, value];
		if (question.max && values.length > question.max) values = values.slice(1);
		setAnswers({ ...answers, [key]: values });
	}

	return (
		<div>
			<div className="flex items-center gap-3">
				<button
					type="button"
					onClick={() => setStep((s) => Math.max(0, s - 1))}
					disabled={step === 0}
					aria-label="Question précédente"
					className="text-muted-foreground hover:bg-accent rounded-lg p-1.5 disabled:invisible"
				>
					<ArrowLeft className="size-5" />
				</button>
				<div className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
					<div
						className="bg-primary h-full rounded-full transition-all duration-300"
						style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }}
					/>
				</div>
				<span className="text-muted-foreground w-10 text-right font-mono text-xs font-medium">
					{step + 1}/{QUESTIONS.length}
				</span>
			</div>

			<h1 className="mt-8 text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">
				{question.title}
			</h1>
			<p className="text-muted-foreground mt-2 text-sm">{question.subtitle}</p>

			<ul className="mt-6 space-y-2.5">
				{question.options.map((o) => {
					const active = selected.includes(o.value);
					return (
						<li key={o.value}>
							<button
								type="button"
								onClick={() => toggle(o.value)}
								className={cn(
									"flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition",
									active
										? "border-primary bg-primary/15 ring-primary/30 ring-2"
										: "border-input bg-card/90 hover:border-primary/50",
								)}
							>
								<span>
									<span className="block font-semibold">{o.label}</span>
									{o.hint && (
										<span className="text-muted-foreground text-xs">
											{o.hint}
										</span>
									)}
								</span>
								<span
									className={cn(
										"flex size-6 shrink-0 items-center justify-center rounded-full border",
										active
											? "border-primary bg-primary text-primary-foreground"
											: "border-input",
									)}
								>
									{active && <Check className="size-4" />}
								</span>
							</button>
						</li>
					);
				})}
			</ul>

			{question.multiple && (
				<button
					type="button"
					disabled={selected.length === 0 || save.isPending}
					onClick={() => next(answers)}
					className="bg-primary text-primary-foreground hover:bg-primary/90 mt-6 h-12 w-full rounded-[10px] text-[15px] font-semibold transition disabled:opacity-50"
				>
					{save.isPending ? "Un instant…" : "Continuer"}
				</button>
			)}
			{save.isError && (
				<p className="text-destructive mt-3 text-center text-sm">
					Impossible d'enregistrer tes réponses. Réessaie.
				</p>
			)}
		</div>
	);
}
