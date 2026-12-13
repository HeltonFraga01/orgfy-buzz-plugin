import assert from "node:assert/strict";
import { routeWayfinderDecision } from "./authority.mjs";

assert.equal(routeWayfinderDecision("rumo"), "OrgFy Iris");
assert.equal(routeWayfinderDecision("operacao"), "OrgFy Bento");
assert.equal(routeWayfinderDecision("fechamento"), "Helton");
assert.equal(routeWayfinderDecision("founder_only"), "Helton");
assert.equal(routeWayfinderDecision("indefinida"), null);

console.log("✓ roteamento Wayfinder respeita as alçadas da diretoria e do Founder");
