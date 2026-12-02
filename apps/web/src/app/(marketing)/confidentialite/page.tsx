import type { Metadata } from "next";

import { LegalPage } from "@/components/landing/legal-page";
import { site } from "@/lib/site";

export const metadata: Metadata = {
	title: "Politique de confidentialité",
	alternates: { canonical: "/confidentialite" },
};

export default function ConfidentialitePage() {
	return (
		<LegalPage title="Politique de confidentialité" updatedAt="2 décembre 2026">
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
					<li>
						Parcours dans le service, une fois inscrit : étapes franchies
						(questions de démarrage, diagnostic, page d'abonnement), offre
						cliquée, temps passé sur la page d'abonnement, réponse facultative à
						« Qu'est-ce qui te retient ? », site d'où tu viens et type
						d'appareil (téléphone ou ordinateur).
					</li>
					<li>
						Visites avant inscription : pages vues, partie de la page lue,
						clics, site d'origine et type d'appareil. Ces visites sont comptées
						sans cookie, sans adresse IP et sans identifiant : il est impossible
						de savoir qui les a faites.
					</li>
					<li>Technique : cookie de session nécessaire à la connexion.</li>
				</ul>
			</section>

			<section>
				<h2>3. Finalités</h2>
				<ul>
					<li>Fournir le journal de trading et ses analyses.</li>
					<li>Gérer l'abonnement et le support.</li>
					<li>Envoyer les notifications liées au compte.</li>
					<li>
						Comprendre comment le service est utilisé et pourquoi certaines
						personnes ne s'abonnent pas, pour l'améliorer (intérêt légitime). Tu
						peux t'y opposer à tout moment en écrivant à [e-mail de contact].
					</li>
				</ul>
			</section>

			<section>
				<h2>4. Sous-traitants</h2>
				<ul>
					<li>Whop : paiement et gestion de l'abonnement.</li>
					<li>
						Google : connexion avec un compte Google, si l'utilisateur la
						choisit.
					</li>
					<li>Hébergeur : Hostinger International Ltd (Chypre).</li>
				</ul>
			</section>

			<section>
				<h2>5. Durée de conservation</h2>
				<p>
					Les données sont conservées tant que le compte est actif, puis
					supprimées dans un délai de [X] jours après la suppression du compte,
					sauf obligation légale contraire. Le parcours dans le service est
					supprimé avec le compte. Les visites anonymes sont conservées au plus
					25 mois.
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
					connexion. Aucun cookie publicitaire ni de mesure d'audience n'est
					déposé : la mesure des visites se fait sans cookie.
				</p>
			</section>
		</LegalPage>
	);
}
