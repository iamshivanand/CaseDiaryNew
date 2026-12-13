import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { PLANS, PlanConfig, PlanTierId } from "@/lib/plans";

const ORDER: PlanTierId[] = ["solo", "chamber_pro", "firm_enterprise"];

export async function getLivePlans(): Promise<Record<PlanTierId, PlanConfig>> {
  try {
    let rows = await pgDb.select().from(pgSchema.subscription_plans);

    if (rows.length === 0) {
      await pgDb
        .insert(pgSchema.subscription_plans)
        .values(
          ORDER.map((id) => ({
            id,
            name: PLANS[id].name,
            name_hindi: PLANS[id].nameHindi,
            max_seats: PLANS[id].maxSeats,
            monthly_amount: PLANS[id].monthlyAmount,
            yearly_amount: PLANS[id].yearlyAmount,
            features: JSON.stringify(PLANS[id].features),
          }))
        )
        .onConflictDoNothing();
      rows = await pgDb.select().from(pgSchema.subscription_plans);
    }

    const result: Record<PlanTierId, PlanConfig> = { ...PLANS };
    for (const row of rows) {
      const id = row.id as PlanTierId;
      if (!ORDER.includes(id)) continue;
      let parsedFeatures: string[] = PLANS[id].features;
      try {
        const f = JSON.parse(row.features);
        if (Array.isArray(f)) parsedFeatures = f;
      } catch {
        // fallback to default features
      }
      result[id] = {
        id,
        name: row.name,
        nameHindi: row.name_hindi,
        maxSeats: row.max_seats,
        monthlyAmount: row.monthly_amount,
        yearlyAmount: row.yearly_amount,
        monthlyPaise: row.monthly_amount * 100,
        yearlyPaise: row.yearly_amount * 100,
        features: parsedFeatures,
      };
    }
    return result;
  } catch {
    return PLANS;
  }
}

export async function getLivePlanById(planTier: PlanTierId): Promise<PlanConfig> {
  const all = await getLivePlans();
  return all[planTier] || PLANS.solo;
}
