// SPECSFY: PLUGIN-3D-ESTILO-UNICO
// A Torre, a Sala do Conselho e a Fábrica desenham o agente pelo mesmo pacote de aparência. Nada de segundo motor de boneco.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");

test("a Fábrica e a figura solta da Torre e da Sala montam o mesmo pacote", () => {
  for (const f of ["crew-figure.ts", "codeden-floor/floor/crew.ts"]) {
    const src = read(f);
    assert.match(src, /aparenciaDe\(/, `${f} pergunta ao registro qual é a aparência`);
    assert.match(src, /ap\.montar\(/, `${f} deixa o pacote montar a figura`);
    assert.doesNotMatch(src, /"(body|head|hair|sleeve|mouth:)/, `${f} não conhece peça de nenhum pacote`);
  }
  assert.match(read("crew-figure.ts"), /tierBadgeCanvas/, "o crachá de tier é o mesmo da Fábrica");
});

test("buildCustomAvatar3D monta o boneco único em vez dos blocos LEGO por arquétipo", () => {
  const src = read("Avatar3DBuilder.ts");
  assert.match(src, /from "\.\/crew-figure"/, "Avatar3DBuilder delega ao crew-figure");
  assert.doesNotMatch(src, /new THREE\.BoxGeometry/, "Avatar3DBuilder não monta mais corpo com caixas");
  assert.ok(src.split("\n").length < 400, "Avatar3DBuilder.ts fica abaixo de 400 linhas (hoje 698)");
});

test("a Sala do Conselho não guarda um terceiro boneco morto", () => {
  assert.doesNotMatch(read("Boardroom3DCanvas.tsx"), /function buildCodeDenDirector\(/, "buildCodeDenDirector não é usado e sai");
});
