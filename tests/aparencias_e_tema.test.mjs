import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { Matrix4 } from "three";
import { APARENCIA_PADRAO, aparenciaDe, aparenciaSorteada, aparencias, crewGeometry, poseAt, registrarAparencia, sinalDe, temaAtual, temaDoApp, trocarTema, varianteDe } from "../plugin.js";

const PAPEIS = ["builder", "reviewer", "rebaser", "integrator", "scout", "area", "pm"], ESTADOS = ["working", "thinking", "approval", "blocked", "failed", "done", "idle"];
const cor = [0.5, 0.5, 0.5], paleta = { ink: cor, paper: cor, steel: cor, glass: cor };

function desenhar(ap, extra) {
  const pedidas = [];
  const m = { t: 7.3, semente: "Lia", parado: false, carregando: false, passada: null, mesa: true, sentado: false, ...extra };
  let pose = poseAt({ status: m.status, seed: m.semente, t: m.t, since: 7.1, selectedAt: -Infinity, still: m.parado, reduced: m.parado, desk: m.mesa });
  pose = ap.posar?.(pose, m) ?? pose;
  ap.montar({ ...m, pose, inferior: new Matrix4(), superior: new Matrix4(), cores: { papel: cor, aro: cor }, paleta }, (peca, material, onde) => pedidas.push({ peca, material, onde: onde.elements }));
  return pedidas;
}

describe("Aparência é pacote", () => {
  for (const ap of aparencias()) {
    const pecas = ap.pecas();
    it(`${ap.id}: em todo estado e papel, só pede peça que tem, num lugar válido`, () => {
      for (const status of ESTADOS) for (const papel of PAPEIS) for (const s of [{}, { sentado: true }, { carregando: true }, { passada: 0.3, mesa: false }, { parado: true }]) {
        const ps = desenhar(ap, { status, papel, ...s });
        assert.ok(ps.length > 8);
        for (const p of ps) { assert.ok(pecas[p.peca], `${ap.id} sem ${p.peca}`); assert.ok([...p.onde].every(Number.isFinite), `${p.peca} em lugar inválido (${status}, ${papel})`); }
        assert.equal(ps.filter((p) => p.material === "cracha").length, 1, "o crachá aparece sempre, uma vez");
      }
    });
    it(`${ap.id}: cabe no posto e fica com o pé no chão`, () => {
      let chao = Infinity, topo = -Infinity, largo = 0;
      for (const { peca, onde } of desenhar(ap, { status: "idle", papel: "builder" })) { const g = pecas[peca].clone().applyMatrix4(new Matrix4().fromArray(onde)); g.computeBoundingBox(); const b = g.boundingBox; chao = Math.min(chao, b.min.y); topo = Math.max(topo, b.max.y); largo = Math.max(largo, Math.abs(b.min.x), Math.abs(b.max.x)); }
      assert.ok(Math.abs(chao) < 0.03, `pé a ${chao}`);
      assert.ok(topo > 0.6 && topo < 0.95, `altura ${topo}`);
      assert.ok(largo < 0.35, `largura ${largo}`);
      assert.ok(ap.medidas.topo >= topo - 0.08, "o balão não entra na cabeça");
    });
  }

  it("cada função tem o seu equipamento, e o do coordenador é o fone com microfone", () => {
    const pecas = (papel) => new Set(desenhar(aparenciaDe(APARENCIA_PADRAO), { status: "idle", papel }).map((p) => p.peca)), comuns = [...pecas("pm")].filter((p) => PAPEIS.every((x) => pecas(x).has(p)));
    for (const papel of PAPEIS) assert.ok([...pecas(papel)].some((p) => !comuns.includes(p)), `${papel} sem equipamento`);
    assert.ok(pecas("pm").has("fone") && pecas("pm").has("haste"));
  });

  it("todo estado parado tem um sinal ao lado da cabeça, com desenho: cadeira sem tarefa, lupa pensando", () => {
    const g = crewGeometry(), motivos = ["ci", "conflicts", "turn", "person", "agent"];
    for (const [e, on] of [...ESTADOS.filter((x) => x !== "blocked" && x !== "working").map((x) => [x, null]), ...motivos.map((m) => ["blocked", m])]) { const s = sinalDe(e, on); assert.ok(s && g[`icon:${s}`], `${e} ${on ?? ""}`); }
    assert.deepEqual([sinalDe("idle", null), sinalDe("thinking", null), sinalDe("working", null)], ["chair", "lupa", null]);
  });

  it("todo personagem veste as seis variantes sem pedir peça que não tem", () => {
    for (const ap of aparencias()) { const pecas = ap.pecas(); for (let variante = 0; variante < 6; variante++) for (const p of desenhar(ap, { status: "idle", papel: "builder", variante })) assert.ok(pecas[p.peca], `${ap.id}:${variante} sem ${p.peca}`); }
  });

  it("quem não escolheu ganha sempre o mesmo personagem, e a equipe de hoje sai variada e sem gêmeos", () => {
    const equipe = ["Atlas", "Bento", "Bento Arquiteto", "Cron", "Hugo", "Iris", "Lia", "Livia", "Oráculo", "Otto", "Ravi", "Sol", "Sol PO", "Teo", "Val", "Vera"].map((n) => aparenciaSorteada(`OrgFy ${n}`));
    assert.deepEqual(equipe[6], aparenciaSorteada("OrgFy Lia"));
    assert.equal(new Set(equipe).size, equipe.length);
    assert.equal(new Set(equipe.map((e) => aparenciaDe(e).id)).size, 4);
    assert.deepEqual([aparenciaDe("mago:3").id, varianteDe("mago:3"), varianteDe("mago"), varianteDe("mago:x")], ["mago", 3, 0, 0]);
  });

  it("nome desconhecido ou vazio usa a padrão, e o agente nunca some", () => {
    for (const id of [undefined, null, "", "nao-instalada"]) assert.equal(aparenciaDe(id).id, APARENCIA_PADRAO);
  });

  it("pacote que chega depois passa a valer sem mexer no resto", () => {
    const nova = { ...aparenciaDe(APARENCIA_PADRAO), id: "da-bestie" };
    assert.equal(aparenciaDe("da-bestie").id, APARENCIA_PADRAO);
    registrarAparencia(nova);
    assert.equal(aparenciaDe("da-bestie"), nova);
    assert.throws(() => registrarAparencia({ ...nova, id: "../x" }), /inválido/);
  });

  it("pacote não cria material próprio", () => {
    const pasta = fileURLToPath(new URL("../src/mundo/aparencias", import.meta.url));
    for (const f of readdirSync(pasta)) if (f !== "materiais.ts") assert.doesNotMatch(readFileSync(`${pasta}/${f}`, "utf8"), /new Mesh\w*Material/, f);
  });
});

describe("Claro e escuro", () => {
  const raiz = (modo) => { globalThis.document = { documentElement: { dataset: { colorMode: modo }, classList: { contains: () => false } } }; };
  const guarda = () => { const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; return m; };
  const antes = { document: globalThis.document, localStorage: globalThis.localStorage };
  afterEach(() => { while (temaAtual() !== temaDoApp()) trocarTema(); Object.assign(globalThis, antes); });

  it("sem escolha segue o aplicativo; cada clique passa claro, entardecer e noite, e a escolha fica guardada", () => {
    raiz("light"); const m = guarda();
    assert.equal(temaAtual(), "claro");
    assert.deepEqual([trocarTema(), [...m.values()], trocarTema(), temaAtual(), [...m.values()]], ["entardecer", ["entardecer"], "noite", "noite", ["noite"]]);
  });

  it("voltar ao tema do aplicativo apaga a escolha e volta a acompanhar", () => {
    raiz("light"); const m = guarda();
    trocarTema(); trocarTema(); assert.equal(trocarTema(), "claro");
    assert.equal(m.size, 0);
    raiz("dark");
    assert.equal(temaAtual(), "entardecer");
  });

  it("sem armazenamento o botão ainda funciona", () => {
    raiz("dark"); globalThis.localStorage = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("bloqueado"); }, removeItem() { throw new Error("bloqueado"); } };
    assert.equal(trocarTema(), "noite");
    assert.equal(temaAtual(), "noite");
  });
});
