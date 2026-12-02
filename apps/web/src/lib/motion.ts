"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** L'utilisateur a demandé moins d'animations (réglage du système). */
export function prefersReducedMotion() {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

/**
 * Suit la présence d'un élément à l'écran.
 * `null` avant le premier passage côté navigateur (rendu serveur : état final affiché),
 * puis `false` / `true`. Avec `once`, reste à `true` une fois vu.
 */
export function useInView<T extends Element>({
	once = true,
	threshold = 0.35,
}: {
	once?: boolean;
	threshold?: number;
} = {}) {
	const [inView, setInView] = useState<boolean | null>(null);
	const observer = useRef<IntersectionObserver | null>(null);
	const ref = useCallback(
		(el: T | null) => {
			observer.current?.disconnect();
			if (!el) return;
			observer.current = new IntersectionObserver(
				([entry]) => {
					const visible = entry?.isIntersecting ?? false;
					setInView((prev) => (once && prev ? true : visible));
					if (visible && once) observer.current?.disconnect();
				},
				{ threshold },
			);
			observer.current.observe(el);
		},
		[once, threshold],
	);
	useEffect(() => () => observer.current?.disconnect(), []);
	return [ref, inView] as const;
}

/** Valeur qui monte de 0 à `to` quand `play` passe à `true` (sortie « expo »). */
export function useCountUp(
	to: number,
	play: boolean | null,
	{ duration = 1400, delay = 0 }: { duration?: number; delay?: number } = {},
) {
	const [value, setValue] = useState(to);
	useEffect(() => {
		if (play === null || prefersReducedMotion()) {
			setValue(to);
			return;
		}
		if (!play) {
			setValue(0);
			return;
		}
		let raf = 0;
		let start = 0;
		const tick = (t: number) => {
			if (!start) start = t;
			const p = Math.min(1, Math.max(0, (t - start - delay) / duration));
			setValue(to * (p === 1 ? 1 : 1 - 2 ** (-10 * p)));
			if (p < 1) raf = requestAnimationFrame(tick);
		};
		setValue(0);
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	}, [to, play, duration, delay]);
	return value;
}
