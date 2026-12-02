"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { getSource, type TrackProps, track, withSource } from "@/lib/track";

/** Enregistre un événement à l'affichage de la page (une seule fois). */
export function TrackView({
	name,
	props,
}: {
	name: string;
	props?: TrackProps;
}) {
	const sent = useRef(false);
	// biome-ignore lint/correctness/useExhaustiveDependencies: envoyé une seule fois, à l'affichage.
	useEffect(() => {
		if (sent.current) return;
		sent.current = true;
		track(name, props);
	}, []);
	return null;
}

/** Landing : visite, provenance et profondeur de lecture (25, 50, 75, 100 %). */
export function LandingTracker() {
	// Une seule visite et un seul envoi par palier, même si l'effet est rejoué.
	const viewed = useRef(false);
	const sent = useRef(new Set<number>());
	useEffect(() => {
		const source = getSource();
		if (!viewed.current) {
			viewed.current = true;
			track("landing_view", {}, source);
		}
		const onScroll = () => {
			const doc = document.documentElement;
			const max = doc.scrollHeight - window.innerHeight;
			if (max <= 0) return;
			const pct = (window.scrollY / max) * 100;
			for (const depth of [25, 50, 75, 100]) {
				if (pct >= depth - 2 && !sent.current.has(depth)) {
					sent.current.add(depth);
					track("landing_scroll", { depth }, source);
				}
			}
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);
	return null;
}

/**
 * Lien vers l'inscription : compte le clic et transmet la provenance du visiteur
 * dans l'adresse, pour la rattacher au compte une fois créé.
 */
export function SignupLink({
	location,
	href = "/login",
	className,
	children,
}: {
	location: string;
	href?: string;
	className?: string;
	children: React.ReactNode;
}) {
	const [source, setSource] = useState<string | null>(null);
	useEffect(() => setSource(getSource()), []);
	return (
		<Link
			href={withSource(href, source) as Route}
			className={className}
			onClick={() => track("cta_click", { location }, source ?? undefined)}
		>
			{children}
		</Link>
	);
}

/** Lien interne qui enregistre un événement au clic. */
export function TrackedLink({
	event,
	props,
	href,
	className,
	children,
}: {
	event: string;
	props?: TrackProps;
	href: Route;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<Link href={href} className={className} onClick={() => track(event, props)}>
			{children}
		</Link>
	);
}
