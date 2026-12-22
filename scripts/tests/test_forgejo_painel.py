"""FM8-VISAO-GERAL-VIVA: comando de host `orgfy-forgejo`, sem rede."""
import importlib.util
import json
import subprocess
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
    assert fp.executar({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 9})["ok"]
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
        fp.executar({"acao": "liberar", "repo": "orgfy/orgfy", "numero": 9})
    assert _escritas(chamadas) == []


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
    s = {x["nome"]: x for x in fp.servicos("PID\tStatus\tLabel\n10\t-15\txyz.orgfy.despachante\n-\t0\txyz.orgfy.revisor-ronda\n-\t1\tcom.orgfy.fila-ci\n")}
    assert [s[n]["estado"] for n in ("xyz.orgfy.despachante", "xyz.orgfy.revisor-ronda", "com.orgfy.fila-ci", "xyz.orgfy.coord-avisos")] == ["rodando", "em_espera", "falhou", "ausente"]
    assert s["com.orgfy.fila-ci"]["saida"] == "1"
    assert fp.servicos("") == []


def test_retros_contam_so_os_achados(tmp_path, monkeypatch):
    monkeypatch.setattr(fp, "ESTADO", tmp_path)
    assert fp.retros() == []
    (tmp_path / "retros").mkdir()
    (tmp_path / "retros" / "retro-2026-12-21.md").write_text("# R\n\n## Achados\n\n1. a\n2. b\n\n## Ações\n\n1. c\n")
    assert [(r["dia"], r["achados"]) for r in fp.retros()] == [("2026-12-21", 2)]
