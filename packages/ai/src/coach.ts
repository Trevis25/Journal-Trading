/**
 * Coach IA construit sur l'Agents API d'OpenAI (bêta), via le SDK `openai`.
 * Doc : https://developers.openai.com/api/docs/guides/agents-api/overview
 *
 * Une conversation = une session OpenAI (persistante côté OpenAI). Chaque message
 * de l'utilisateur lance un « tour » sur cette session ; le SDK exécute nos
 * function tools localement et renvoie leurs résultats à l'agent.
 */
import OpenAI from "openai";

import { COACH_INSTRUCTIONS } from "./instructions";
import type { CoachTools } from "./tools";

export type AiConfig = {
	OPENAI_API_KEY: string;
	OPENAI_MODEL: string;
};

export function createOpenAI(config: Pick<AiConfig, "OPENAI_API_KEY">) {
	return new OpenAI({ apiKey: config.OPENAI_API_KEY });
}

/** Crée une session (sans environnement d'exécution : le coach n'a besoin que de nos outils). */
export async function startCoachSession(
	openai: OpenAI,
	input: { model: string; tools: CoachTools; userId: string },
) {
	const session = await openai.beta.agents.sessions.create({
		agent: {
			model: input.model,
			instructions: COACH_INSTRUCTIONS,
			tools: input.tools.map((tool) => tool.definition),
		},
		environment: { type: "none" },
		metadata: { userId: input.userId },
	});
	return session.id;
}

/**
 * Lance un tour de conversation. Renvoie le flux d'événements (à relayer en SSE
 * pour afficher la réponse au fil de l'eau) ; `finalResult()` donne le texte final.
 */
export function runCoachTurn(
	openai: OpenAI,
	input: { sessionId: string; message: string; tools: CoachTools },
) {
	const toolHandlers = Object.fromEntries(
		input.tools.map((tool) => [tool.name, tool.handler]),
	);
	return openai.beta.agents.sessions
		.stream(input.sessionId, { input: input.message, toolHandlers })
		.withResultCollection();
}
