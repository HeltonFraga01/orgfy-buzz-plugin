// SPECSFY: PLUGIN-3D-ESTILO-UNICO
// RED -> GREEN: a Torre, a Sala do Conselho e a Fábrica usam o mesmo boneco (crewGeometry do CodeDen),
// com as cores do arquétipo e o crachá de tier. Nada de segundo motor de boneco.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
const figureFile = path.join(__dirname, "crew-figure.ts");

test("existe um construtor único de boneco montado com as peças do crewGeometry", () => {
  assert.ok(fs.existsSync(figureFile), "src/factory/crew-figure.ts precisa existir");
  const src = fs.readFileSync(figureFile, "utf8");
  assert.match(src, /crewGeometry/, "o boneco único sai do crewGeometry");
  for (const part of ["body", "head", "hair", "sleeve", "hand", "foot", "eyes", "catchlights", "tip", "rim", "badge"]) {
    assert.match(src, new RegExp(`\\b(geo|crew)\\.${part}\\b`), `o boneco único usa a peça ${part}`);
  }
  assert.match(src, /tierBadgeCanvas/, "o crachá de tier é o mesmo da Fábrica");
});

test("buildCustomAvatar3D monta o boneco único em vez dos blocos LEGO por arquétipo", () => {
  const src = read("Avatar3DBuilder.ts");
  assert.match(src, /from "\.\/crew-figure"/, "Avatar3DBuilder delega ao crew-figure");
  assert.doesNotMatch(src, /new THREE\.BoxGeometry/, "Avatar3DBuilder não monta mais corpo com caixas");
  assert.ok(src.split("\n").length < 400, "Avatar3DBuilder.ts fica abaixo de 400 linhas (hoje 698)");
});

test("a Sala do Conselho não guarda um terceiro boneco morto", () => {
  const src = read("Boardroom3DCanvas.tsx");
  assert.doesNotMatch(src, /function buildCodeDenDirector\(/, "buildCodeDenDirector não é usado e sai");
});

test("o boneco único veste o acessório do papel igual à Fábrica", () => {
  const src = fs.existsSync(figureFile) ? fs.readFileSync(figureFile, "utf8") : "";
  assert.match(src, /\bglasses\b/, "revisor usa óculos");
  assert.match(src, /\bheadset\b/, "diretoria usa headset");
  assert.match(src, /\bneckerchief\b/, "executor usa lenço");
});
