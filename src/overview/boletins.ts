// FM11: leitura do boletins.json gravado neste Mac.
import { joinHome } from "../config";
import { decodePlacarBytes } from "../factory/FactoryLiquidPlacar";
import type { Boletins } from "./qualidade";

export async function lerBoletins(ctx: any): Promise<Boletins | null> {
  if (typeof ctx?.host?.readFile !== "function") return null;
  try {
    const d = JSON.parse(decodePlacarBytes(await ctx.host.readFile(joinHome(".local", "state", "orgfy", "estado", "orgfy", "boletins.json"))) || "null");
    return d?.schema === 1 && d.prs && typeof d.prs === "object" ? (d as Boletins) : null;
  } catch {
    return null;
  }
}
