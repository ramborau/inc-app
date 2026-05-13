// Lightweight per-user metadata for ranking. Avoids a DB migration.
// Add entries here as more users come online.
export const USER_META: Record<string, { state?: string; region?: string; chapter?: string }> = {
  u_rahul:     { state: "Maharashtra", region: "West", chapter: "" },
  u_sachin:    { state: "Maharashtra", region: "West", chapter: "" },
  u_vrushasen: { state: "Maharashtra", region: "West", chapter: "" },
};

export function getUserMeta(userId: string) {
  return USER_META[userId] || { state: "Maharashtra", region: "West" };
}
