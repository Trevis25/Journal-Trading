import { CandleBackdrop } from "@/components/brand/candles";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div className="relative isolate flex min-h-svh flex-col items-center justify-center px-4 py-10">
			<CandleBackdrop opacity={0.3} className="fixed" />
			<Logo className="mb-8 text-lg text-white" />
			<div className="border-input bg-card/90 w-full max-w-sm rounded-2xl border p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] backdrop-blur sm:p-8">
				{children}
			</div>
		</div>
	);
}
