"use client";

import { Logo } from "./brand/logo";
import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

/** En-tête de l'espace connecté. */
export default function Header() {
	return (
		<header className="border-border border-b">
			<div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
				<Logo className="text-sm" />
				<div className="flex items-center gap-2">
					<ModeToggle />
					<UserMenu />
				</div>
			</div>
		</header>
	);
}
