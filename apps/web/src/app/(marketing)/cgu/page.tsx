import type { Metadata } from "next";

import { LegalPage } from "@/components/landing/legal-page";
import { site } from "@/lib/site";

export const metadata: Metadata = {
	title: "Conditions générales d'utilisation",
	alternates: { canonical: "/cgu" },
};

export default function CguPage() {
	return (
		<LegalPage
			title="Conditions générales d'utilisation"
			updatedAt="1er décembre 2026"
		>
			<section>
				<h2>1. Éditeur du service</h2>
				<p>
					{site.name} est édité par [Raison sociale / nom], [forme juridique],
					[adresse], [numéro SIREN], joignable à [e-mail de contact].
				</p>
			</section>

			<section>
				<h2>2. Objet</h2>
				<p>
					{site.name} est un journal de trading accompagné d'un coach basé sur
					l'intelligence artificielle. Il aide l'utilisateur à analyser son
					comportement et ses émotions lorsqu'il trade.
				</p>
			</section>

			<section>
				<h2>3. Absence de conseil en investissement</h2>
				<p>
					{site.name} est un outil d'analyse comportementale. Il ne fournit
					aucun conseil en investissement, aucune recommandation d'achat ou de
					vente et aucun signal de trading. Les analyses produites par l'IA
					peuvent contenir des erreurs. L'utilisateur reste seul responsable de
					ses décisions et de ses pertes éventuelles.
				</p>
			</section>

			<section>
				<h2>4. Compte</h2>
				<ul>
					<li>
						La création d'un compte nécessite une adresse e-mail valide ou un
						compte Google.
					</li>
					<li>L'utilisateur garde ses identifiants confidentiels.</li>
					<li>
						Il peut supprimer son compte à tout moment en écrivant à [e-mail de
						contact].
					</li>
				</ul>
			</section>

			<section>
				<h2>5. Abonnement et paiement</h2>
				<p>
					L'accès aux fonctionnalités payantes se fait par abonnement mensuel ou
					annuel. Le paiement est traité par Whop, qui agit en tant que vendeur
					officiel (merchant of record) et applique ses propres conditions, TVA
					comprise. L'abonnement se renouvelle automatiquement et peut être
					résilié à tout moment depuis l'espace Whop. La résiliation prend effet
					à la fin de la période en cours.
				</p>
			</section>

			<section>
				<h2>6. Données de l'utilisateur</h2>
				<p>
					Les trades, notes et émotions saisis restent la propriété de
					l'utilisateur. Leur traitement est décrit dans la politique de
					confidentialité.
				</p>
			</section>

			<section>
				<h2>7. Responsabilité</h2>
				<p>
					Le service est fourni « en l'état ». L'éditeur s'efforce d'assurer sa
					disponibilité mais ne garantit pas l'absence d'interruptions ou
					d'erreurs.
				</p>
			</section>

			<section>
				<h2>8. Droit applicable</h2>
				<p>
					Les présentes conditions sont soumises au droit français. En cas de
					litige, une solution amiable sera recherchée avant toute action
					judiciaire.
				</p>
			</section>
		</LegalPage>
	);
}
