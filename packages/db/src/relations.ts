import { defineRelations } from "drizzle-orm";

import * as schema from "./schema";

export const relations = {
	...defineRelations(schema),
	...schema.authRelations,
	...schema.billingRelations,
	...schema.tradingRelations,
	...schema.journalRelations,
	...schema.aiRelations,
	...schema.notificationRelations,
	...schema.profileRelations,
	...schema.analyticsRelations,
};
