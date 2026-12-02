/** Petits graphiques des tuiles d'indicateurs. Les valeurs sont toujours écrites à côté. */

/** Demi-jauge : part de trades gagnants (vert) contre perdants (rouge). */
export function WinRateGauge({
	wins,
	losses,
	breakevens,
}: {
	wins: number;
	losses: number;
	breakevens: number;
}) {
	const total = wins + losses + breakevens;
	const arc = Math.PI * 40;
	const winLen = total ? (wins / total) * arc : 0;
	const beLen = total ? (breakevens / total) * arc : 0;
	const d = "M10 50 A40 40 0 0 1 90 50";
	return (
		<svg
			width="72"
			height="42"
			viewBox="0 0 100 56"
			role="img"
			aria-label={`${wins} trades gagnants, ${breakevens} à zéro, ${losses} perdants`}
			className="hidden shrink-0 sm:block"
		>
			<path
				d={d}
				fill="none"
				strokeWidth={10}
				strokeLinecap="round"
				className={total ? "stroke-loss-fill" : "stroke-border"}
			/>
			{beLen > 0 && (
				<path
					d={d}
					fill="none"
					strokeWidth={10}
					strokeDasharray={`${winLen + beLen} 200`}
					className="draw-dash stroke-muted-foreground/50"
					style={{ "--len": winLen + beLen } as React.CSSProperties}
				/>
			)}
			{winLen > 0 && (
				<path
					d={d}
					fill="none"
					strokeWidth={10}
					strokeLinecap="round"
					strokeDasharray={`${winLen} 200`}
					className="draw-dash stroke-gain-fill"
					style={{ "--len": winLen } as React.CSSProperties}
				/>
			)}
		</svg>
	);
}

/** Anneau : part des gains bruts dans l'ensemble gains + pertes. */
export function ProfitDonut({
	grossProfit,
	grossLoss,
}: {
	grossProfit: number;
	grossLoss: number;
}) {
	const total = grossProfit + grossLoss;
	const circumference = 2 * Math.PI * 18;
	const share = total ? grossProfit / total : 0;
	return (
		<svg
			width="48"
			height="48"
			viewBox="0 0 48 48"
			role="img"
			aria-label={`${Math.round(share * 100)} % de gains contre ${100 - Math.round(share * 100)} % de pertes`}
			className="hidden shrink-0 sm:block"
		>
			<circle
				cx="24"
				cy="24"
				r="18"
				fill="none"
				strokeWidth={7}
				className={total ? "stroke-loss-fill" : "stroke-border"}
			/>
			{share > 0 && (
				<circle
					cx="24"
					cy="24"
					r="18"
					fill="none"
					strokeWidth={7}
					strokeDasharray={`${share * circumference} ${circumference}`}
					style={{ "--len": share * circumference } as React.CSSProperties}
					transform="rotate(-90 24 24)"
					className="draw-dash stroke-gain-fill"
				/>
			)}
		</svg>
	);
}
