import { Logo } from "@/components/brand/logo";

export default function AuthLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div className="relative isolate flex min-h-svh flex-col items-center justify-center px-4 py-10">
			<div className="hero-aurora -z-10" />
			<Logo className="mb-8 text-lg" />
			<div className="border-border/70 bg-background/90 shadow-primary/10 w-full max-w-sm rounded-3xl border p-6 shadow-2xl backdrop-blur sm:p-8">
				{children}
			</div>
		</div>
	);
}
