import type { Metadata } from "next";

import { LegalPage } from "@/components/landing/legal-page";
import { site } from "@/lib/site";

export const metadata: Metadata = {
	title: "Politique de confidentialité",
	alternates: { canonical: "/confidentialite" },
};

export default function ConfidentialitePage() {
	return (
		<LegalPage
			title="Politique de confidentialité"
			updatedAt="1er décembre 2026"
		>
			<section>
				<h2>1. Responsable du traitement</h2>
				<p>
					[Raison sociale / nom], [adresse], joignable à [e-mail de contact].
				</p>
			</section>

			<section>
				<h2>2. Données collectées</h2>
				<ul>
					<li>
						Compte : adresse e-mail, nom, photo de profil Google le cas échéant.
					</li>
					<li>
						Journal : trades, notes, check-ins émotionnels et réponses au
						questionnaire de démarrage.
					</li>
					<li>
						Abonnement : statut et identifiants Whop (aucune donnée bancaire
						n'est stockée par {site.name}).
					</li>
					<li>Technique : cookie de session nécessaire à la connexion.</li>
				</ul>
			</section>

			<section>
				<h2>3. Finalités</h2>
				<ul>
					<li>Fournir le journal de trading et le coach IA.</li>
					<li>Gérer l'abonnement et le support.</li>
					<li>Envoyer les notifications liées au compte.</li>
				</ul>
			</section>

			<section>
				<h2>4. Sous-traitants</h2>
				<ul>
					<li>
						OpenAI (États-Unis) : analyse des données du journal par le coach
						IA. Ces données peuvent être traitées et conservées aux États-Unis.
					</li>
					<li>Whop : paiement et gestion de l'abonnement.</li>
					<li>
						Google : connexion avec un compte Google, si l'utilisateur la
						choisit.
					</li>
					<li>Hébergeur : [nom et pays de l'hébergeur].</li>
				</ul>
			</section>

			<section>
				<h2>5. Durée de conservation</h2>
				<p>
					Les données sont conservées tant que le compte est actif, puis
					supprimées dans un délai de [X] jours après la suppression du compte,
					sauf obligation légale contraire.
				</p>
			</section>

			<section>
				<h2>6. Tes droits (RGPD)</h2>
				<p>
					Tu peux accéder à tes données, les corriger, les exporter, les faire
					supprimer ou t'opposer à leur traitement en écrivant à [e-mail de
					contact]. Tu peux aussi saisir la CNIL (cnil.fr).
				</p>
			</section>

			<section>
				<h2>7. Cookies</h2>
				<p>
					{site.name} n'utilise qu'un cookie de session, indispensable à la
					connexion. Aucun cookie publicitaire n'est déposé.
				</p>
			</section>
		</LegalPage>
	);
}
