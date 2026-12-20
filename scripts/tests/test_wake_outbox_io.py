"""FM6-PLUGIN-WIRING: comando de host `orgfy-wake-outbox` — IO restrita a wake_outbox/.

Hermetico: ESTEIRA_STATE_DIR aponta para tmp_path; nenhuma operacao escapa da pasta
wake_outbox/ (sob ESTEIRA_STATE_DIR ou ~/.local/state/orgfy).
"""
from __future__ import annotations

import importlib.util
import io
import json
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "wake_outbox_io.py"


def _carregar():
    spec = importlib.util.spec_from_file_location("wake_outbox_io", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _req(action: str, **campos) -> str:
    return json.dumps({"action": action, **campos})


def _via_main(mod, req_text: str, monkeypatch):
    monkeypatch.setattr(sys, "stdin", io.StringIO(req_text))
    buf = io.StringIO()
    saida, sys.stdout = sys.stdout, buf
    try:
        try:
            mod.main()
        except SystemExit:
            pass
        return buf.getvalue()
    finally:
        sys.stdout = saida


def test_listar_vazio_retorna_arquivos_vazio(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    resp = json.loads(_via_main(mod, _req("listar"), monkeypatch))
    assert resp == {"ok": True, "arquivos": []}


def test_mkdir_cria_pasta_e_listar_permanece_vazio(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    assert json.loads(_via_main(mod, _req("mkdir"), monkeypatch)) == {"ok": True}
    assert json.loads(_via_main(mod, _req("listar"), monkeypatch)) == {"ok": True, "arquivos": []}
    assert mod._wake_outbox_dir().is_dir()


def test_ler_escreve_e_ler_conteudo(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    raiz = mod._wake_outbox_dir()
    raiz.mkdir(parents=True, exist_ok=True)
    (raiz / "card-1.json").write_text('{"card_id": "card-1"}', encoding="utf-8")
    resp = json.loads(_via_main(mod, _req("ler", caminho="card-1.json"), monkeypatch))
    assert resp == {"ok": True, "conteudo": '{"card_id": "card-1"}'}


def test_ler_arquivo_inexistente_retorna_erro_sem_excecao(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    resp = json.loads(_via_main(mod, _req("ler", caminho="nao_existe.json"), monkeypatch))
    assert resp == {"ok": False, "erro": "arquivo nao encontrado"}


def test_remover_apaga_arquivo(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    raiz = mod._wake_outbox_dir()
    raiz.mkdir(parents=True, exist_ok=True)
    (raiz / "para_remover.json").write_text("{}", encoding="utf-8")
    assert json.loads(_via_main(mod, _req("remover", caminho="para_remover.json"), monkeypatch)) == {
        "ok": True,
        "removido": True,
    }
    assert not (raiz / "para_remover.json").exists()
    assert json.loads(_via_main(mod, _req("listar"), monkeypatch)) == {"ok": True, "arquivos": []}


def test_remover_arquivo_inexistente_retorna_erro(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    resp = json.loads(_via_main(mod, _req("remover", caminho="nao_existe.json"), monkeypatch))
    assert resp == {"ok": False, "erro": "arquivo nao encontrado"}


def test_renomear_move_arquivo_dentro_da_pasta(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    raiz = mod._wake_outbox_dir()
    raiz.mkdir(parents=True, exist_ok=True)
    (raiz / "a.json").write_text("{}", encoding="utf-8")
    assert json.loads(_via_main(mod, _req("renomear", origem="a.json", destino="b.json"), monkeypatch)) == {
        "ok": True,
    }
    assert not (raiz / "a.json").exists()
    assert (raiz / "b.json").exists()
    assert json.loads(_via_main(mod, _req("listar"), monkeypatch)) == {"ok": True, "arquivos": ["b.json"]}


def test_recusa_path_traversal_ponto_ponto(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    fora = tmp_path / "fora.json"
    fora.write_text("{}", encoding="utf-8")
    resp = json.loads(_via_main(mod, _req("ler", caminho="../fora.json"), monkeypatch))
    assert resp == {"ok": False, "erro": "caminho fora de wake_outbox: ../fora.json"}
    resp = json.loads(_via_main(mod, _req("remover", caminho="../../../etc/passwd"), monkeypatch))
    assert resp["ok"] is False and resp["erro"].startswith("caminho fora de wake_outbox")


def test_recusa_caminho_absoluto(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    resp = json.loads(_via_main(mod, _req("ler", caminho="/etc/passwd"), monkeypatch))
    assert resp == {"ok": False, "erro": "caminho fora de wake_outbox: /etc/passwd"}


def test_acao_desconhecida_retorna_erro(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path))
    resp = json.loads(_via_main(mod, _req("executar_qualquer_coisa"), monkeypatch))
    assert resp == {"ok": False, "erro": "acao desconhecida: executar_qualquer_coisa"}


def test_sem_esteira_state_dir_usa_estado_orgfy_sob_home(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.delenv("ESTEIRA_STATE_DIR", raising=False)
    monkeypatch.delenv("ORGFY_STATE_DIR", raising=False)
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    resp = json.loads(_via_main(mod, _req("listar"), monkeypatch))
    assert resp == {"ok": True, "arquivos": []}
    assert mod._wake_outbox_dir() == tmp_path / ".local" / "state" / "orgfy" / "estado" / "orgfy" / "wake_outbox"


def test_orgfy_state_dir_sobrescreve_default(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.delenv("ESTEIRA_STATE_DIR", raising=False)
    monkeypatch.setenv("ORGFY_STATE_DIR", str(tmp_path / "estado"))
    resp = json.loads(_via_main(mod, _req("listar"), monkeypatch))
    assert resp == {"ok": True, "arquivos": []}
    assert mod._wake_outbox_dir() == tmp_path / "estado" / "wake_outbox"


def test_esteira_state_dir_sobrescreve_orgfy_state_dir(tmp_path, monkeypatch):
    mod = _carregar()
    monkeypatch.setenv("ESTEIRA_STATE_DIR", str(tmp_path / "esteira"))
    monkeypatch.setenv("ORGFY_STATE_DIR", str(tmp_path / "estado"))
    resp = json.loads(_via_main(mod, _req("listar"), monkeypatch))
    assert resp == {"ok": True, "arquivos": []}
    assert mod._wake_outbox_dir() == tmp_path / "esteira" / "wake_outbox"
