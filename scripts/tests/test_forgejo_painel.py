"""FM8-VISAO-GERAL-VIVA: comando de host `orgfy-forgejo`, sem rede."""
import importlib.util
import json
import os
import signal
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

SPEC = importlib.util.spec_from_file_location("forgejo_painel", Path(__file__).resolve().parents[1] / "forgejo_painel.py")
fp = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(fp)

ROTULOS = [{"name": n, "id": i} for i, n in enumerate(("ideia", "pronto", "p1"), 1)]


def _card(corpo="", titulo="T", nomes=("ideia", "p1"), **x):
    return {"state": "open", "title": titulo, "body": corpo, "labels": [{"name": n} for n in nomes], **x}


@pytest.fixture
def forgejo(monkeypatch):
    chamadas = []
    respostas = {}

    def api(caminho, metodo="GET", corpo=None):
        chamadas.append((metodo, caminho, corpo))
        if metodo != "GET":
            return None
        return ROTULOS if "/labels?" in caminho else respostas[caminho]

    monkeypatch.setattr(fp, "api", api)
    return respostas, chamadas


def _escritas(chamadas):
    return [c for c in chamadas if c[0] != "GET"]


def test_liberar_troca_so_o_estado(forgejo):
    respostas, chamadas = forgejo
    respostas["/repos/orgfy/orgfy/issues/9"] = _card()
    assert fp._fazer({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 9})["ok"]
    assert [(m, sorted(c["labels"])) for m, _, c in _escritas(chamadas)] == [("PUT", [2, 3])]


@pytest.mark.parametrize("card,trecho", [
    (_card("SÓ COMEÇAR com a F7 fechada: x"), "a F7 fechada"),
    (_card("**Issue-mãe.** Não recebe"), "Issue-mãe"),
    (_card(nomes=("pronto",)), "não está em ideia"),
    (dict(_card(), state="closed"), "não está aberto"),
    (_card(pull_request={"x": 1}), "não está aberto"),
])
def test_liberar_recusa_sem_escrever(forgejo, card, trecho):
    respostas, chamadas = forgejo
    respostas["/repos/orgfy/orgfy/issues/9"] = card
    with pytest.raises(fp.ErroPainel, match=trecho):
        fp._fazer({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 9})
    assert _escritas(chamadas) == []


@pytest.mark.parametrize("trava,fechados,passa", [
    ("SÓ COMEÇAR com o card #7 fechado.", {7}, True),
    ("SÓ COMEÇAR com os cards #7 e #8 fechados.", {7}, False),
    ("SÓ COMEÇAR com o card #7 fechado e o sim do Fundador.", {7}, False),
    ("O texto cita `SÓ COMEÇAR com o card #8 fechado.` no meio.", set(), True),
])
def test_dependencia_fechada_destrava_o_botao(forgejo, trava, fechados, passa):
    respostas, chamadas = forgejo
    respostas["/repos/orgfy/orgfy/issues/9"] = _card(trava)
    respostas.update({f"/repos/orgfy/orgfy/issues/{n}": {"state": "closed" if n in fechados else "open"} for n in (7, 8)})
    if passa:
        assert fp._fazer({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 9})["ok"]
    else:
        with pytest.raises(fp.ErroPainel, match="só começa com"):
            fp._fazer({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 9})
    assert bool(_escritas(chamadas)) is passa


@pytest.mark.parametrize("req", [
    {"acao": "mesclar", "repo": "orgfy/orgfy", "numero": 1}, {"acao": "aprovar", "repo": "orgfy/orgfy", "numero": 1}, {},
    {"acao": "liberar", "repo": "outro/repo", "numero": 1}, {"acao": "liberar", "repo": "orgfy/orgfy", "numero": "1/../2"}, {"acao": "guardar", "repo": "orgfy/orgfy", "numero": True},
])
def test_recusa_acao_repo_ou_numero_fora_da_lista(forgejo, req):
    with pytest.raises(fp.ErroPainel):
        fp.executar(req)
    assert forgejo[1] == []


def _pr(**x):
    return {"numero": 5, "titulo": "T", "ramo": "ponte/x", "ci": {"checks": []}, "conflito": False, "revisao": None, **x}


def test_corrigir_so_com_motivo():
    with pytest.raises(fp.ErroPainel, match="não tem CI vermelho"):
        fp._texto_correcao("orgfy/orgfy", _pr(), Path("/p"))
    texto = fp._texto_correcao("orgfy/orgfy", _pr(conflito=True, revisao={"estado": "REQUEST_CHANGES", "texto": "trocar X"}), Path("/p"))
    assert "Conflito" in texto and "trocar X" in texto and "/p" in texto and "Nunca para a main" in texto


def _git(pasta, *args):
    subprocess.run(["git", "-C", str(pasta), "-c", "user.name=t", "-c", "user.email=t@t", *args], check=True, capture_output=True)


def test_pasta_do_agente_nao_toca_na_principal(tmp_path, monkeypatch):
    monkeypatch.setattr(fp.Path, "home", staticmethod(lambda: tmp_path))
    monkeypatch.setattr(fp, "PASTA_CARDS", tmp_path / "cards")
    origem, raiz = tmp_path / "origem", tmp_path / ".buzz" / "REPOS" / "orgfy"
    origem.mkdir()
    _git(origem, "init", "-q", "-b", "main")
    _git(origem, "commit", "-q", "--allow-empty", "-m", "a")
    _git(origem, "branch", "ponte/x")
    raiz.parent.mkdir(parents=True)
    subprocess.run(["git", "clone", "-q", "-o", "forgejo", str(origem), str(raiz)], check=True)
    alvo = fp._pasta("orgfy/orgfy", _pr())
    assert alvo == tmp_path / "cards" / "orgfy-pr-5" and alvo.is_dir()
    assert subprocess.run(["git", "-C", str(raiz), "status", "--porcelain", "-b"], capture_output=True, text=True).stdout.startswith("## main")
    (alvo / "novo").write_text("x")
    with pytest.raises(fp.ErroPainel, match="trabalho não enviado"):
        fp._pasta("orgfy/orgfy", _pr())
    with pytest.raises(fp.ErroPainel, match="ramo"):
        fp._pasta("orgfy/orgfy", _pr(ramo="--upload-pack=x"))


def test_duracao_e_saida_de_erro(monkeypatch, capsys):
    assert [fp._duracao(t) for t in ("Successful in 7m47s", "in 42s", "in 1h2m3s", "")] == [467, 42, 3723, None]
    monkeypatch.setattr(fp.sys, "stdin", type("I", (), {"read": staticmethod(lambda: "não é json")}))
    fp.main()
    assert json.loads(capsys.readouterr().out)["ok"] is False


def test_servicos_dizem_o_estado_real():
    s = {x["nome"]: x for x in fp.servicos("PID\tStatus\tLabel\n10\t-15\txyz.orgfy.despachante\n-\t0\txyz.orgfy.revisor-ronda\n")}
    assert [s[n]["estado"] for n in ("xyz.orgfy.despachante", "xyz.orgfy.revisor-ronda", "xyz.orgfy.coord-avisos")] == ["rodando", "em_espera", "ausente"]
    assert "com.orgfy.fila-ci" not in s
    assert fp.servicos("") == []


def test_retros_contam_so_os_achados(tmp_path, monkeypatch):
    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    assert fp.retros() == []
    (tmp_path / "retros").mkdir()
    (tmp_path / "retros" / "retro-2026-12-21.md").write_text("# R\n\n## Achados\n\n1. a\n2. b\n\n## Ações\n\n1. c\n")
    assert [(r["dia"], r["achados"]) for r in fp.retros()] == [("2026-12-21", 2)]


def _pr_api(n, mesclado, mudou=None):
    return {"number": n, "title": f"PR {n}", "head": {"ref": "r", "sha": "a" * 40}, "user": {"login": "agentes"}, "html_url": "u", "created_at": mesclado, "merged_at": mesclado, "updated_at": mudou or mesclado, "labels": []}


def test_coleta_seguinte_so_busca_o_que_mudou(monkeypatch):
    pedidos = []
    paginas = {1: [_pr_api(30, "2026-12-22T05:00:00Z")] + [_pr_api(n, "2026-12-20T00:00:00Z") for n in range(29, 10, -1)]}
    monkeypatch.setattr(fp, "api", lambda c, *a: pedidos.append(c) or paginas.get(int(c.split("page=")[1]), []))
    ts = fp._ts
    velho = fp._pr("r", _pr_api(9, "2026-12-19T00:00:00Z"))
    vencido = fp._pr("r", _pr_api(1, "2026-12-01T00:00:00Z"))
    achados = fp._fechados("r", ts("2026-12-15T00:00:00Z"), [velho, vencido], ts("2026-12-22T04:00:00Z"))
    numeros = {p["numero"] for p in achados}
    assert {30, 9} <= numeros and 1 not in numeros
    assert len(pedidos) == 2 and "limit=20" in pedidos[0]


def test_falha_da_coleta_mantem_os_dados_e_conta_o_erro(tmp_path, monkeypatch):
    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    monkeypatch.setattr(fp, "_por_tras", lambda *a: None)
    monkeypatch.setattr(fp, "_repo", lambda r, *a: {"repo": r, "main": {}, "abertos": [], "mesclados": []})
    fp.coletar()
    bom = fp.ler()
    assert len(bom["repos"]) == 3 and bom["erro_leitura"] is None and bom["coletando"] is False

    def cai(*a):
        raise fp.ErroPainel("Sem conexão com o Forgejo")
    monkeypatch.setattr(fp, "_repo", cai)
    fp.coletar()
    ruim = fp.ler()
    assert ruim["erro_leitura"] == "Sem conexão com o Forgejo"
    assert ruim["lido_em"] == bom["lido_em"] and len(ruim["repos"]) == 3


@pytest.fixture
def lento(tmp_path):
    """Forgejo que demora 7 s por resposta: mais que os 5 s que o app dá ao comando."""
    class Lento(BaseHTTPRequestHandler):
        def do_GET(self):
            time.sleep(7)
            try:
                self.send_response(404)
                self.end_headers()
            except OSError:
                pass

        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Lento)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    (tmp_path / ".config" / "orgfy").mkdir(parents=True)
    (tmp_path / ".config" / "orgfy" / "forgejo-agentes.token").write_text("falso")
    copia = tmp_path / "painel.py"
    copia.write_text(Path(fp.__file__).read_text(encoding="utf-8").replace("https://git.fragaai.com.br", f"http://127.0.0.1:{srv.server_port}"), encoding="utf-8")

    def como_o_app(req):
        env = {**os.environ, "HOME": str(tmp_path), "ESTEIRA_STATE_DIR": str(tmp_path / "estado")}
        p = subprocess.Popen([sys.executable, "-c", f"import runpy,sys; p={str(copia)!r}; sys.argv=[p]; runpy.run_path(p,run_name='__main__')"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=env, process_group=0)
        try:
            saida = p.communicate(json.dumps(req).encode(), timeout=5)[0]
        finally:
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        return json.loads(saida)
    yield como_o_app, tmp_path / "estado"
    srv.shutdown()


def test_cabe_nos_5_segundos_do_app_mesmo_com_forgejo_lento(lento):
    como_o_app, estado = lento
    assert como_o_app({"acao": "ler"})["coletando"] is True
    r = como_o_app({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 1})
    assert r["ok"] and "em andamento" in r["mensagem"]
    fim = time.time() + 25
    while time.time() < fim and not ((estado / "forgejo_painel.json").exists() and (estado / "forgejo_painel_acao.json").exists()):
        time.sleep(0.2)
    assert "404" in como_o_app({"acao": "ler"})["erro_leitura"]
    assert json.loads((estado / "forgejo_painel_acao.json").read_text())["erro"]


def _issue(n, **x):
    return {"number": n, "title": f"Card {n}", "state": "open", "labels": [{"name": "ideia"}], "html_url": f"u{n}", "body": "", "user": {"login": "agentes"}, "created_at": "2026-12-22T00:00:00Z", "closed_at": None, **x}


def test_ficha_junta_card_pr_dependencias_e_filhas(monkeypatch):
    r = "/repos/orgfy/orgfy"
    pr = {**_pr_api(90, "2026-12-22T01:00:00Z"), "state": "open", "mergeable": True, "body": "Closes #10", "merged_at": None, "head": {"ref": "ponte/orgfy-orgfy-10", "sha": "b" * 40}}
    respostas = {
        f"{r}/issues/90": _issue(90, pull_request={"merged": False}, body="Closes #10"),
        f"{r}/issues/10": _issue(10, body="SÓ COMEÇAR com o card #7 fechado: y.\nFilha de #5.\n"),
        f"{r}/issues/10/timeline?limit=50": [
            {"type": "label", "body": "1", "label": {"name": "ideia"}, "created_at": "2026-12-22T00:00:00Z"},
            {"type": "label", "body": "", "label": {"name": "ideia"}, "created_at": "2026-12-22T00:30:00Z"},
            {"type": "label", "body": "1", "label": {"name": "p1"}, "created_at": "2026-12-22T00:30:00Z"},
            {"type": "label", "body": "1", "label": {"name": "andamento"}, "created_at": "2026-12-22T00:30:00Z"}],
        f"{r}/issues/10/comments": [{"user": {"login": "a"}, "created_at": "2026-12-22T00:10:00Z", "body": "Estado sincronizado: x"}, {"user": {"login": "a"}, "created_at": "2026-12-22T00:11:00Z", "body": "oi"}],
        f"{r}/issues?state=all&type=issues&limit=50&q=10": [_issue(10), _issue(11, state="closed", body="Filha de #10."), _issue(12, body="cita #10 de passagem")],
        f"{r}/issues/7": _issue(7, state="closed"), f"{r}/issues/5": _issue(5), f"{r}/pulls/90": pr, f"{r}/pulls/90/reviews": [], f"{r}/pulls/90/commits?limit=30&files=false&verification=false": [],
        f"{r}/pulls/90/files?limit=50": [{"filename": "a.py", "additions": 1, "deletions": 0, "status": "changed"}, {"filename": "plugin.js", "additions": 9, "deletions": 9, "status": "changed"}],
        f"{r}/pulls/90.diff": "diff --git a/a.py b/a.py\n--- a/a.py\n+++ b/a.py\n@@ -1 +1 @@\n+x\ndiff --git a/plugin.js b/plugin.js\n@@ -1 +1 @@\n+y\n",
        f"{r}/commits/{'b' * 40}/status": {"state": "pending", "statuses": []},
    }
    respostas[f"{r}/commits/{'b' * 40}/status"] = {"state": "pending", "statuses": [{"context": "ci", "status": "pending", "description": "Waiting to run"}]}
    respostas[f"{r}/actions/tasks?limit=50"] = {"workflow_runs": [{"id": 1, "head_sha": "b" * 40, "status": "running", "run_started_at": "2026-12-22T01:00:00Z"}]}
    monkeypatch.setattr(fp, "api", lambda c, *a, **k: respostas[c])
    f = fp._montar_ficha("orgfy/orgfy", 90)
    assert f["numero"] == 10 and [p["numero"] for p in f["prs"]] == [90]
    assert [h["etapa"] for h in f["historico"]] == ["ideia", "andamento"]
    assert [c["texto"] for c in f["conversa"]] == ["oi"]
    assert f["prs"][0]["ci"]["fase"] == "rodando", "a ficha também separa fila de execução"
    assert [(a["numero"], a["fechado"]) for a in f["antes"]] == [(7, True)] and f["mae"]["numero"] == 5 and [x["numero"] for x in f["filhas"]] == [11]
    assert [(a["nome"], a["trecho"]) for a in f["prs"][0]["arquivos"]] == [("a.py", "@@ -1 +1 @@\n+x"), ("plugin.js", "@@ -1 +1 @@\n+y")]
    assert fp._diff_por_arquivo("diff --git a/plugin.js b/plugin.js\n@@ -1 +1 @@\n+y\n", "plugin.js") == {}


def test_ficha_so_mostra_fala_do_agente(tmp_path, monkeypatch):
    import sqlite3
    db = tmp_path / "s.db"
    with sqlite3.connect(db) as c:
        c.execute("create table sessions (id text, name text, updated_at text)")
        c.execute("create table messages (id integer primary key, session_id text, role text, content_json text, created_timestamp real)")
        c.execute("insert into sessions values ('s', 'OrgFy Atlas · #OrgFy', datetime('now'))")
        for papel, itens in (("user", [{"type": "text", "text": "[Forgejo orgfy/orgfy#48] x"}]), ("assistant", [{"type": "toolRequest", "toolCall": {"value": {"arguments": {"command": "cat segredo"}}}}]), ("assistant", [{"type": "text", "text": "19 testes passam"}])):
            c.execute("insert into messages (session_id, role, content_json, created_timestamp) values ('s', ?, ?, 1797900000)", (papel, json.dumps(itens, ensure_ascii=False)))
    monkeypatch.setattr(fp, "SESSOES", db)
    s = fp._sessao_do_card("orgfy/orgfy", 48)
    assert s["agente"] == "OrgFy Atlas" and [f["texto"] for f in s["falas"]] == ["19 testes passam"] and "segredo" not in json.dumps(s)
    assert fp._sessao_do_card("orgfy/orgfy", 4) is None


def test_ficha_cabe_nos_5_segundos_com_forgejo_lento(lento):
    como_o_app, _ = lento
    r = como_o_app({"acao": "ficha", "repo": "orgfy/orgfy", "numero": 1})
    assert r["ok"] and r["ficha"] is None and r["coletando"] is True


def test_fala_do_agente_sai_sem_segredo():
    chave = "MC4CAQAwBQYDK2VuBCIEIGhx7k2VtZXN0ZQo9PTEyMzQ1Njc4"
    fala = f"A chave é {chave} e o nsec1qqqsyqcyq5rqwzqf. Rodei testes/despachante/test_pasta_do_card.py no 3cdf7b1c, 19 passaram."
    limpa = fp._sem_segredo(fala + "\n-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----")
    assert chave not in limpa and "nsec1" not in limpa and "PRIVATE" not in limpa
    assert "testes/despachante/test_pasta_do_card.py no 3cdf7b1c, 19 passaram." in limpa


def test_falha_inesperada_fica_anotada_e_a_tela_ve_o_tipo(tmp_path, monkeypatch):
    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    monkeypatch.setattr(fp, "_montar_ficha", lambda *a: {}["sumiu"])
    fp.coletar_ficha("orgfy/orgfy", 3)
    g = json.loads(fp._arquivo_ficha("orgfy/orgfy", 3).read_text())
    assert g["erro"] == "A leitura do card falhou (KeyError)" and "sumiu" in (tmp_path / "forgejo_painel.erros.log").read_text()
    assert fp._arquivo_ficha("orgfy/orgfy", 3).stat().st_mode & 0o777 == 0o600


def _pendente():
    return {"estado": "pending", "checks": []}


def test_fase_do_ci_vem_da_execucao_mais_nova(monkeypatch):
    cis = {"a" * 40: _pendente(), "b" * 40: _pendente(), "c" * 8: _pendente(), "d" * 40: {"estado": "success", "checks": []}}
    hora = "2026-12-22T10:00:00Z"
    lista = [{"id": 9, "head_sha": "a" * 40, "status": "running", "run_started_at": hora}, {"id": 3, "head_sha": "a" * 40, "status": "waiting", "created_at": hora},
             {"id": 8, "head_sha": "b" * 40, "status": "waiting", "created_at": hora}, {"id": 7, "head_sha": "c" * 40, "status": "success"}, {"id": 6, "head_sha": "d" * 40, "status": "running"}]
    usados = []
    monkeypatch.setattr(fp, "api", lambda c, *a, token=None: usados.append(token) or {"workflow_runs": lista})
    fp._marcar_fase("orgfy/orgfy", cis)
    assert [c.get("fase") for c in cis.values()] == ["rodando", "fila", None, None]
    assert usados == [fp.TOKEN_FILA]


def test_sem_acesso_a_fila_o_painel_nao_inventa(tmp_path, monkeypatch):
    def cai(*a, **k):
        raise fp.ErroPainel("Forgejo respondeu 403")

    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    monkeypatch.setattr(fp, "api", cai)
    cis = {"a" * 40: _pendente()}
    fp._marcar_fase("orgfy/orgfy", cis)
    assert "fase" not in cis["a" * 40] and "403" in (tmp_path / "forgejo_painel.erros.log").read_text()


def test_sem_ci_pendente_nao_consulta_a_fila(monkeypatch):
    monkeypatch.setattr(fp, "api", lambda *a, **k: pytest.fail("consulta desnecessária"))
    fp._marcar_fase("orgfy/orgfy", {"a" * 40: {"estado": "success", "checks": []}})


def test_fila_lease_repo_com_hifen_vem_do_payload(tmp_path, monkeypatch):
    """repository.full_name resolve repositorios com hifen no nome (plugin, lumen-iptv)."""
    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    (tmp_path / "fila_lease.json").write_text(json.dumps({"cards": {
        "orgfy-orgfy-buzz-plugin-110": {"payload": {"repository": {"full_name": "orgfy/orgfy-buzz-plugin"}, "correcao": {"pr": 110, "agente": "OrgFy Atlas"}}},
        "orgfy-lumen-iptv-5": {"payload": {"repository": {"full_name": "orgfy/lumen-iptv"}, "correcao": {"pr": 5, "agente": "OrgFy Otto"}}},
    }}))
    assert fp._fila_lease() == {"orgfy/orgfy-buzz-plugin#110": "OrgFy Atlas", "orgfy/lumen-iptv#5": "OrgFy Otto"}


def test_fila_lease_fallback_casma_cid_contra_repos(tmp_path, monkeypatch):
    """Sem repository.full_name, o cid e casma contra a lista de repositorios (mais longo primeiro)."""
    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    (tmp_path / "fila_lease.json").write_text(json.dumps({"cards": {
        "orgfy-orgfy-buzz-plugin-110": {"payload": {"correcao": {"pr": 110, "agente": "OrgFy Atlas"}}},  # sem repository.full_name
        "orgfy-orgfy-7": {"payload": {"correcao": {"pr": 7, "agente": "OrgFy Hugo"}}},  # orgfy/orgfy (menor: nao casma no de buzz-plugin)
    }}))
    assert fp._fila_lease() == {"orgfy/orgfy-buzz-plugin#110": "OrgFy Atlas", "orgfy/orgfy#7": "OrgFy Hugo"}
