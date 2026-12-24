import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { REGRA, vagasPara, FAIXAS_CI, maquinas, TIPOS, contarTipos, nomeDoTipo, pecaDoTipo, Linha, adaptStatusFor3D, aplicarForgejo, buildEmptyFactoryStatus, caixasNoLugar, giroflex, numerosDaLinha, sceneOf, sceneSummary, statusEmTodasAsAbas, workshopLayout } from "../plugin.js";

const AGORA = new Date(2026, 11, 22, 12, 0, 0).getTime(), S = AGORA / 1000;
const ci = (estado, fase) => ({ estado, fase, checks: [{ nome: "orgfy/ci", estado, texto: "", duracao_s: null, url: "", em: S }] });
const pr = (numero, x = {}) => ({ repo: "orgfy/orgfy", numero, titulo: `FM1-X — caso ${numero}`, ramo: "r", sha: "s", autor: "agentes", url: "u", criado: S - 7200, mesclado: null, rotulos: [], ci: ci("success"), conflito: false, tentativas: 1, revisao: null, ...x });
const rev = (estado) => ({ estado, vale: true, por: "esteira", texto: "", em: S - 60 });
const ABERTOS = [pr(1, { ci: ci("pending", "fila") }), pr(2, { ci: ci("pending", "rodando") }), pr(3, { ci: ci("failure") }), pr(4, { conflito: true }), pr(5, { revisao: rev("REQUEST_CHANGES") }), pr(6), pr(7, { revisao: rev("APPROVED") })];
const CARDS = [["triagem", 20], ["despacho", 21], ["executando", 22], ["bloqueado", 23]].map(([etapa, n]) => ({ id: `orgfy/orgfy#${n}`, titulo: `Card ${n}`, etapa, executor: etapa === "executando" ? "OrgFy Lia" : null, motivo_bloqueio: null }));
const AGENTES = [["OrgFy Lia", "frontend"], ["OrgFy Otto", "backend"]].map(([name, papel], i) => ({ agentKey: `a${i}`, pubkey: String(i + 1).repeat(64), name, papel, model: "m", provider: "p", running: true, inBuzz: true }));

function status(abertos = ABERTOS, x = {}) {
  const v = { lido_em: S, despachante: true, repos: [{ repo: "orgfy/orgfy", main: { sha: "a", ci: ci("success"), historico: [{ sha: "a", titulo: "t", em: S, url: "u", ci: ci("success") }] }, abertos, mesclados: [pr(9, { mesclado: S - 60 })] }], ...x };
  const s = { ...buildEmptyFactoryStatus("orgfy"), forgejoSnapshot: { cards: CARDS }, backlog: CARDS.map((c) => ({ id: c.id, title: c.titulo, stage: "candidate", step: "intake" })), tenantManifest: { nome: "OrgFy", agentes: AGENTES } };
  return statusEmTodasAsAbas(aplicarForgejo(s, v, AGORA), v, AGORA);
}
function cena(st, telemetria, demo) {
  const a = adaptStatusFor3D(st, [], telemetria, demo);
  let layout;
  const scene = sceneOf({ f: a.f, pipeline: a.pipeline, esteira: a.esteira, sessions: a.sessions, pmSessionId: null, workshopRoster: a.workshopRoster }, null, (d) => (layout = workshopLayout(4, d, null)).stations);
  return { scene, layout };
}

describe("Andar 3D com a linha do Forgejo", () => {
  it("cada PR fica na estação do estado dele, e a caixa abre a ficha certa", () => {
    const st = status();
    assert.deepEqual(st.andar.caixas.map((c) => [c.numero, c.lugar, c.cor]), [[20, "ideia", "papel"], [21, "pronto", "papel"], [1, "fila", "espera"], [2, "rodando", "rodando"], [3, "conserto", "vermelho"], [4, "conserto", "vermelho"], [5, "conserto", "espera"], [6, "revisao", "verde"], [7, "aprovado", "verde"], [9, "main", "verde"]]);
    const ids = new Set(Object.values(st.quadro).flat().map((i) => i.id));
    assert.deepEqual(st.andar.caixas.filter((c) => c.lugar !== "main" && !ids.has(c.id)), [], "sem o mesmo id do quadro, o clique não abre nada");
    assert.deepEqual([st.andar.ideias, st.andar.naMainHoje, st.andar.esperandoVoce, st.andar.main, st.andar.parada], [1, 1, 1, "verde", false]);
  });

  it("agente ligado sem turno não aparece trabalhando", () => {
    const de = (t) => cena(status(), t).scene.agents.filter((a) => a.role === "builder").map((a) => [a.sessionId, a.status]);
    assert.deepEqual(de(undefined), [["a0", "blocked"], ["a1", "idle"]]);
    const turno = { agentPubkey: AGENTES[1].pubkey, state: "working", startedAt: AGORA, stepLabel: "shell" };
    assert.deepEqual(de({ activeTurns: [turno], byPubkey: { [AGENTES[1].pubkey]: turno } })[1], ["a1", "working"]);
  });

  it("revisor só está na mesa quando há revisão em curso em revisoes-em-curso.json", () => {
    const tem = (st) => cena(st).scene.agents.some((a) => a.role === "reviewer");
    assert.deepEqual([tem(status()), tem(status(ABERTOS, { revisoesEmCurso: [{ repo: "orgfy/orgfy", pr: 6, commit: "s", agente: "OrgFy Otto", desde: S - 60 }] }))], [false, true]);
  });

  const LUGARES = ["ideia", "pronto", "conserto", "fila", "rodando", "revisao", "aprovado", "main"];
  const lote = (lugar, n, faixa) => Array.from({ length: n }, (_, i) => ({ id: `${lugar}${faixa || ""}${i}`, numero: i, titulo: "", lugar, cor: "verde", motivo: "", faixa }));
  const planta = (caixas, antes) => workshopLayout(6, {}, vagasPara({ caixas }, antes?.vagas));

  it("cada baia mostra tudo o que tem, seja qual for a que encheu, sem sobrepor nem sair do galpão", () => {
    const casos = [...LUGARES.map((cheia) => LUGARES.flatMap((l) => lote(l, l === cheia ? 11 : 1, "prs"))), LUGARES.flatMap((l) => lote(l, 0)), LUGARES.flatMap((l) => lote(l, 17, "prs")).filter((c) => c.lugar !== "rodando" || c.numero < 12), lote("main", 70), lote("ideia", 50), [...lote("rodando", 3, "main"), ...lote("rodando", 7, "prs")]];
    for (const caixas of casos) {
      const layout = planta(caixas), postas = caixasNoLugar(layout, caixas), b = layout.bounds;
      assert.equal(postas.length, caixas.length, "nenhuma caixa some");
      for (const [i, p] of postas.entries()) {
        const z = layout.zones[["intake", "pronto", "conserto", "bench", "fila", "ci", "review", "merge", "ship"].indexOf({ ideia: "intake", rodando: "ci", revisao: "review", aprovado: "merge", main: "ship" }[p.caixa.lugar] || p.caixa.lugar)];
        assert.ok(p.x > z.x0 - 0.2 && p.x < z.x1 + 0.1 && p.z > b.z0 + 0.1 && p.z < b.z1, `${p.caixa.id} fora da baia`);
        for (const q of postas.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > (p.caixa.lugar === "ideia" ? 0.35 : 0.45) || Math.abs(p.y - q.y) > 0.25, `${p.caixa.id} em cima de ${q.caixa.id}`);
      }
    }
  });

  it("a baia cresce na hora, encolhe depois e não vai e volta por uma caixa", () => {
    const mesas = (l) => l.seats.review.length;
    const vazia = planta([]), cheia = planta(lote("revisao", 7), vazia), menos = planta(lote("revisao", 6), cheia), quase = planta([], menos);
    assert.deepEqual([vazia, cheia, menos, planta(lote("revisao", 7), menos), quase].map((l) => l.vagas.revisao), [2, 8, 8, 8, 4]);
    assert.ok(mesas(cheia) >= 7 && mesas(quase) < mesas(cheia));
    assert.ok(planta(lote("fila", 20)).bounds.x1 > vazia.bounds.x1, "fila grande alarga a baia");
    assert.equal(planta(lote("rodando", 5, "prs")).vagas.ciPrs, 5, "CI com mais jobs ganha máquina");
  });

  it("acima do teto a cena para de crescer e a placa segue com o total", () => {
    const muitas = lote("fila", REGRA.fila[2] + 9), layout = planta(muitas);
    assert.equal(caixasNoLugar(layout, muitas).length, REGRA.fila[2]);
    assert.equal(numerosDaLinha({ ...status().andar, caixas: muitas }, 0).find((p) => p.id === "fila").total, REGRA.fila[2] + 9);
  });

  it("cada card leva o tipo e a urgência dele, também no PR, e tipo desconhecido não vira outro", () => {
    const cards = [["triagem", 30, "bug", "p2"], ["triagem", 31, "foguete", "p1"], ["triagem", 32, "mae", "p0"], ["despacho", 33, "seguranca", "p0"], ["revisao", 34, "pesquisa", "p1"]]
      .map(([etapa, n, tipo, prioridade]) => ({ id: `orgfy/orgfy#${n}`, titulo: `Card ${n}`, etapa, tipo, prioridade, executor: null }));
    const s = { ...buildEmptyFactoryStatus("orgfy"), forgejoSnapshot: { cards }, backlog: cards.map((c) => ({ id: c.id, title: c.titulo, stage: "candidate", step: "intake" })), tenantManifest: { nome: "OrgFy", agentes: AGENTES } };
    const v = { lido_em: S, despachante: true, repos: [{ repo: "orgfy/orgfy", main: { sha: "a", ci: ci("success"), historico: [] }, abertos: [pr(8, { ramo: "ponte/orgfy-34" })], mesclados: [] }] };
    const { caixas, ideias } = statusEmTodasAsAbas(aplicarForgejo(s, v, AGORA), v, AGORA).andar;
    assert.deepEqual(caixas.map((c) => [c.numero, c.lugar, c.tipo, c.urgente]), [[32, "ideia", "mae", true], [31, "ideia", null, false], [30, "ideia", "bug", false], [33, "pronto", "seguranca", true], [8, "revisao", "pesquisa", false]]);
    const porTipo = contarTipos(caixas.filter((c) => c.lugar === "ideia"));
    assert.deepEqual(porTipo, [["mae", 1], ["bug", 1], [null, 1]]);
    assert.equal(porTipo.reduce((a, [, n]) => a + n, 0), ideias, "o quadro soma o mesmo que a placa");
  });

  it("cada tipo tem peça e nome próprios, sobre o chão e do tamanho da vaga", () => {
    const forma = (t) => JSON.stringify(pecaDoTipo(t).map((p) => [p.forma, p.m.elements.map((n) => +n.toFixed(2))]));
    assert.equal(new Set([...TIPOS, null].map(forma)).size, TIPOS.length + 1);
    assert.equal(new Set([...TIPOS, null].map(nomeDoTipo)).size, TIPOS.length + 1);
    for (const t of TIPOS) for (const p of pecaDoTipo(t)) assert.ok(p.m.elements[13] > 0 && p.m.elements[13] < 1.05 && Math.abs(p.m.elements[12]) < 0.6, `${t} fora da vaga`);
  });

  it("legenda diz os mesmos números e avisa main vermelha e despachante parado", () => {
    assert.equal(sceneSummary(cena(status()).scene), "1 em ideia, 1 pronto, 1 na fila do CI, 1 com CI rodando, 3 no conserto, 1 em revisão, 1 aprovado, 1 na main hoje, 1 esperando você.");
    const ruim = status(ABERTOS, { despachante: false });
    ruim.andar.main = "vermelha";
    assert.match(sceneSummary(cena(ruim).scene), /main está vermelha.*despachante parou/);
  });

  it("sem leitura do Forgejo a cena não inventa trabalho", () => {
    assert.equal(sceneSummary(cena({ ...status(), andar: undefined, quadro: undefined, inProgress: [] }).scene), "Nada na linha agora.");
  });

  it("a simulação passa por fila, CI, conserto, revisão e main sem mexer nos números reais", () => {
    const lugar = (n) => adaptStatusFor3D(status([]), [], undefined, n).esteira.caixas.find((c) => c.titulo === "Demonstração")?.lugar;
    assert.deepEqual(Array.from({ length: 10 }, (_, i) => lugar(i + 1)), ["ideia", "pronto", undefined, "fila", "rodando", "conserto", "rodando", "revisao", "aprovado", "main"]);
    assert.equal(adaptStatusFor3D(status([]), [], undefined, null).esteira.naMainHoje, 1);
    const cheio = status([pr(1, { ci: ci("pending", "rodando") }), pr(2, { ci: ci("pending", "rodando") })]), noCi = adaptStatusFor3D(cheio, [], undefined, 5).esteira.caixas.filter((c) => c.lugar === "rodando");
    assert.deepEqual([noCi.length, noCi.at(-1).titulo, vagasPara({ caixas: noCi }).ciPrs], [3, "Demonstração", 3], "com o CI cheio, a demonstração ganha máquina e nenhum PR de verdade some");
  });

  const caixa = (id, lugar) => ({ id, numero: 1, titulo: "", lugar, cor: "verde", motivo: "" });
  /** Roda a linha até parar e devolve os meios usados por caixa, conferindo que nenhuma salta. */
  function rodar(g, ate = 60) {
    const meios = {};
    let t = 0;
    g.passo(t, false);
    for (; t < ate && g.ocupada(); t += 1 / 30) {
      const antes = new Map([...g.cena].map(([id, c]) => [id, { ...c.pos, meio: c.rota[0]?.meio }]));
      g.passo(t, false);
      for (const [id, c] of g.cena) {
        const a = antes.get(id), andou = Math.hypot(c.pos.x - a.x, c.pos.y - a.y, c.pos.z - a.z);
        assert.ok(andou < 0.35, `${id} saltou ${andou.toFixed(2)}`);
        if (andou > 0 && !(meios[id] ||= []).includes(a.meio)) meios[id].push(a.meio);
      }
      const bracos = [...g.cena.values()].filter((c) => c.andou > 0 && c.rota[0]?.meio === "braco").map((c) => c.rota[0].zona);
      assert.equal(new Set(bracos).size, bracos.length, "um braço leva uma caixa por vez");
    }
    return { meios, t };
  }

  it("as estações seguem a ordem do processo, com o conserto ao lado dos agentes", () => {
    const { layout, scene } = cena(status()), xs = numerosDaLinha(scene.esteira, 0).map(({ id }) => ({ id, x: layout.zones.find((z) => z.id === id).x0 }));
    assert.deepEqual(xs.map((p) => p.id), ["intake", "pronto", "conserto", "bench", "fila", "ci", "review", "merge", "ship"]);
    for (const [i, p] of xs.slice(1).entries()) assert.ok(p.x > xs[i].x, `${p.id} fora de ordem`);
  });

  it("para a frente a caixa vai pela esteira; recusada, volta pelo trilho; ninguém carrega nem salta", () => {
    const layout = workshopLayout(4, {}, null), g = new Linha();
    g.atualizar(layout, [caixa("volta", "rodando"), caixa("entra", "aprovado")], false);
    assert.equal(g.ocupada(), false, "ao abrir, tudo já está no lugar");
    g.atualizar(layout, [caixa("volta", "conserto"), caixa("entra", "main"), caixa("nova", "fila"), caixa("nova2", "fila")], false);
    const { meios, t } = rodar(g);
    assert.deepEqual(meios.volta, ["sobe", "trilho", "desce"]);
    for (const id of ["entra", "nova", "nova2"]) assert.deepEqual([...meios[id]].sort(), ["braco", "desliza", "esteira"], id);
    assert.ok(t < 30, `demorou ${t.toFixed(0)} s`);
    for (const c of g.cena.values()) assert.deepEqual(c.pos, c.destino);
  });

  it("caixa que muda de rumo no caminho termina no lugar novo; com a fábrica parada, nada anda", () => {
    const layout = workshopLayout(4, {}, null);
    for (const espera of [0.5, 1.5, 3, 5]) {
      const g = new Linha();
      g.atualizar(layout, [caixa("a", "revisao")], false);
      g.atualizar(layout, [caixa("a", "conserto")], false);
      let t = 0; g.passo(0, false);
      for (; t < espera; t += 1 / 30) g.passo(t, false);
      g.atualizar(layout, [caixa("a", "aprovado")], false);
      for (; t < 60 && g.ocupada(); t += 1 / 30) g.passo(t, false);
      assert.deepEqual([g.cena.get("a").onde, g.cena.get("a").pos], ["merge", g.cena.get("a").destino], `virou aos ${espera} s`);
      g.atualizar(layout, [caixa("a", "main")], true);
      assert.deepEqual([g.cena.get("a").onde, g.ocupada()], ["ship", false]);
    }
  });

  it("a main tem máquina própria, e os PRs dividem as outras duas", () => {
    const layout = workshopLayout(4, {}, null), nomes = maquinas(layout).map((m) => m.nome);
    assert.deepEqual(nomes, ["MAIN", "PR 1", "PR 2"]);
    const andar = (repo, fase, prs) => status(prs, { repos: [{ repo, main: { sha: "a", ci: ci("pending", fase), historico: [{ sha: "a", titulo: "t", em: S, url: "u", ci: ci("pending", fase) }] }, abertos: prs, mesclados: [] }] }).andar.caixas;
    const rodando = (n) => pr(n, { ci: ci("pending", "rodando") }), espera = pr(9, { ci: ci("pending", "fila") });
    const motivo = (cs, n) => cs.find((c) => (n ? c.numero === n : c.rotulo === "main")).motivo;
    const maquinaDe = (cs) => Object.fromEntries(caixasNoLugar(layout, cs).filter((c) => c.caixa.lugar === "rodando").map((c) => [c.caixa.rotulo || c.caixa.numero, maquinas(layout).find((m) => m.x === c.x && m.z === c.z).nome]));

    const tudo = andar("orgfy/orgfy", "rodando", [rodando(1), rodando(2), espera]);
    assert.deepEqual(maquinaDe(tudo), { main: "MAIN", 1: "PR 1", 2: "PR 2" });
    assert.equal(motivo(tudo, 9), "na fila: as 2 máquinas dos PRs estão ocupadas");

    assert.deepEqual(maquinaDe(andar("orgfy/orgfy", "fila", [rodando(1), rodando(2), rodando(3)])), { 1: "PR 1", 2: "PR 2" }, "PR não entra na máquina da main");
    assert.equal(motivo(andar("orgfy/orgfy", "rodando", [rodando(1), espera]), 9), "na fila do CI", "a main não enche a faixa dos PRs");
    assert.equal(andar("orgfy/orgfy", undefined, []).find((c) => c.rotulo === "main").lugar, "fila", "fase desconhecida não vira rodando");
    assert.deepEqual(maquinaDe(andar("orgfy/lumen-iptv", "rodando", [])), { main: "PR 1" }, "a main dos outros repositórios usa o runner dos PRs");
  });

  it("a equipe inteira aparece: quem não programa tem posto no Mirante", () => {
    const papeis = ["infra", "coo", "arquiteto", "cron", "seguranca", "ceo", "prompts", "frontend", "oraculo", "backend", "release", "pesquisa", "po", "qa", "growth", "revisor_metodo"];
    const agentes = papeis.map((papel, i) => ({ agentKey: `agente-${String(i).padStart(2, "0")}`, pubkey: String(i).padStart(64, "0"), name: `OrgFy ${papel}`, papel, model: "m", provider: "p", running: true, inBuzz: true }));
    const st = { ...status([]), tenantManifest: { nome: "OrgFy", agentes } }, a = adaptStatusFor3D(st, [], undefined, null);
    assert.equal(cena(st).scene.agents.length, papeis.length);
    assert.ok(a.lookoutPods.some((p) => p.label === "MÉTODO") && a.lookoutPods.some((p) => p.label === "ROTINAS"));
  });

  it("giroflex: vermelho com PR reprovado ou main quebrada, verde com aprovado", () => {
    const c = (lugar, cor) => ({ lugar, cor });
    assert.deepEqual(giroflex([c("conserto", "vermelho"), c("aprovado", "verde")], "verde"), { conserto: "vermelho", semaforo: "verde" });
    assert.deepEqual(giroflex([c("conserto", "espera"), c("aprovado", "verde")], "vermelha"), { conserto: null, semaforo: "vermelho" });
    assert.deepEqual(giroflex([], "verde"), { conserto: null, semaforo: null });
  });

  it("processo ligado não é trabalho: nenhum rótulo de agente depende só de `running`", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["codeden-floor/Floor3DCanvas.tsx", "Boardroom3DCanvas.tsx"]) assert.ok(!readFileSync(new URL(`../src/factory/${f}`, import.meta.url), "utf8").includes("Em execução"), f);
  });
});

describe("Mirante", () => {
  it("mostra a linha lá embaixo e nenhum texto de enfeite", async () => {
    const { readFileSync } = await import("node:fs");
    const ler = (f) => readFileSync(new URL(`../src/factory/codeden-floor/${f}`, import.meta.url), "utf8");
    for (const f of ["floor/lookout.ts", "scene/lookout.ts"]) for (const x of ["PAUTA-0002", "PROTOCOLO A2A", "LUMEN 100%", "CFO / EVM"]) assert.ok(!ler(f).includes(x), `${f} ainda diz "${x}"`);
    assert.ok(ler("floor/lookout.ts").includes("numerosDaLinha(") && ler("floor/textures.ts").includes("numerosDaLinha("), "maquete e telão leem os mesmos números da fábrica");
  });
});

describe("Os números por cima da cena", () => {
  const tela = readFileSync(new URL("../src/factory/codeden-floor/Floor3DCanvas.tsx", import.meta.url), "utf8");
  it("aparecem num lugar só, e o botão esconde todos de uma vez", () => {
    assert.doesNotMatch(tela, /data-andar-placa/, "nenhum número solto sobre a linha");
    assert.match(tela, /\.\.\.\(numeros \? painelVivo\(/, "cartões e barra dependem do botão");
  });
  it("toda cena 3D tem o sol e a lua entre os botões dela", () => {
    for (const f of ["factory/codeden-floor/Floor3DCanvas.tsx", "factory/Boardroom3DCanvas.tsx", "factory/HoldingTower3DCanvas.tsx", "mundo/MapaDaHolding.tsx"])
      assert.match(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), /h\(BotaoDeTema, \{ naCena: true \}\)/, f);
  });
});
