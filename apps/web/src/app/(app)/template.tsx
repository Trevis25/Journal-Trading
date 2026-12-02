/** Chaque page de l'espace connecté arrive en douceur (le template est recréé à chaque page). */
export default function AppTemplate({
	children,
}: {
	children: React.ReactNode;
}) {
	return <div className="page-in">{children}</div>;
}
