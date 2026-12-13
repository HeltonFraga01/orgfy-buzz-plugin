const DECISION_OWNERS = Object.freeze({
  rumo: "OrgFy Iris",
  operacao: "OrgFy Bento",
  fechamento: "Helton",
  founder_only: "Helton",
});

export function routeWayfinderDecision(category) {
  return DECISION_OWNERS[category] ?? null;
}
