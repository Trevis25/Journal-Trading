/** Montant d'exemple en dollars, signé : « +1 189 $ », « −2 546 $ ». */
export function usd(n: number) {
	const sign = n > 0 ? "+" : n < 0 ? "−" : "";
	return `${sign}${Math.abs(n).toLocaleString("fr-FR").replace(/\s/g, " ")} $`;
}
