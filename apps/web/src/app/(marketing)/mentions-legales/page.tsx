import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/landing/legal-page";
import { site } from "@/lib/site";

export const metadata: Metadata = {
	title: "Mentions légales",
	alternates: { canonical: "/mentions-legales" },
};

/**
 * Mentions obligatoires pour un site qui vend en ligne (loi pour la confiance dans
 * l'économie numérique, art. 6 ; Code de la consommation pour le médiateur).
 * Les champs entre crochets sont à compléter avant la mise en ligne.
 */
export default function MentionsLegalesPage() {
	return (
		<LegalPage title="Mentions légales" updatedAt="2 décembre 2026">
			<section>
				<h2>1. Éditeur du site</h2>
				<p>
					Le site {site.name} est édité par [Nom et prénom, ou raison sociale],
					[statut : micro-entreprise, SAS, SARL…], dont le siège est situé
					[adresse complète].
				</p>
				<ul>
					<li>Numéro SIRET : [numéro]</li>
					<li>
						Immatriculation : [Registre national des entreprises (RNE) ou RCS de
						[ville]]
					</li>
					<li>
						TVA : [« TVA non applicable, art. 293 B du CGI » en franchise, ou
						numéro de TVA intracommunautaire]
					</li>
					<li>E-mail : [adresse de contact]</li>
					<li>Téléphone : [numéro]</li>
				</ul>
			</section>

			<section>
				<h2>2. Directeur de la publication</h2>
				<p>[Nom et prénom], en qualité de [fonction : gérant, président…].</p>
			</section>

			<section>
				<h2>3. Hébergeur</h2>
				<p>
					Hostinger International Ltd, 61 Lordou Vironos Street, 6023 Larnaca,
					Chypre. Site : hostinger.fr. Téléphone : [numéro de l'hébergeur].
				</p>
			</section>

			<section>
				<h2>4. Paiements</h2>
				<p>
					Les abonnements sont encaissés par Whop, prestataire de paiement.{" "}
					{site.name} ne voit ni ne stocke aucune donnée bancaire.
				</p>
			</section>

			<section>
				<h2>5. Médiation de la consommation</h2>
				<p>
					En cas de litige non résolu avec le service client, tu peux recourir
					gratuitement au médiateur de la consommation : [nom du médiateur],
					[adresse postale], [site internet]. Tu peux aussi utiliser la
					plateforme européenne de règlement en ligne des litiges.
				</p>
			</section>

			<section>
				<h2>6. Pas de conseil en investissement</h2>
				<p>
					{site.name} est un outil d'analyse comportementale. Il ne fournit
					aucun conseil en investissement ni signal de trading. Le trading
					comporte un risque de perte en capital.
				</p>
			</section>

			<section>
				<h2>7. Propriété intellectuelle</h2>
				<p>
					Les textes, visuels, logos et le code du site sont la propriété de
					l'éditeur et ne peuvent être reproduits sans autorisation. Les noms de
					plateformes et de prop firms cités (MetaTrader, cTrader, TopstepX,
					Topstep, FTMO, FundedNext, The5ers, FundingPips…) appartiennent à
					leurs propriétaires respectifs. Ils sont mentionnés pour indiquer une
					compatibilité, sans partenariat.
				</p>
			</section>

			<section>
				<h2>8. Données personnelles</h2>
				<p>
					Pour savoir quelles données sont collectées et comment exercer tes
					droits, consulte la{" "}
					<Link href="/confidentialite" className="text-primary underline">
						politique de confidentialité
					</Link>
					.
				</p>
			</section>
		</LegalPage>
	);
}
