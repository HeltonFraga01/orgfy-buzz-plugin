#!/usr/bin/env python3
"""Comando de host `orgfy-wake-outbox`: IO restrita a wake_outbox/.

Expõe apenas `listar`, `ler`, `remover`, `mkdir` e `renomear` dentro de
wake_outbox/ (sob ESTEIRA_STATE_DIR ou ~/.local/state/orgfy). O renderer do
plugin nao tem node:fs (ctx.host.writeFile e recusado), entao eventos de
wake_outbox/ sao consumidos pelo host via ctx.host.runCommand.
Lê um pedido JSON no stdin e escreve a resposta JSON no stdout.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

MAX_OUTPUT_BYTES = 1024 * 1024


def _out(obj: dict) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False))
    sys.exit(0)


def _erro(mensagem: str) -> None:
    _out({"ok": False, "erro": mensagem})


def _raiz_state() -> Path:
    override = os.environ.get("ESTEIRA_STATE_DIR", "").strip()
    if override:
        return Path(override).expanduser()
    override = os.environ.get("ORGFY_STATE_DIR", "").strip()
    if override:
        return Path(override).expanduser()
    return Path.home() / ".local" / "state" / "orgfy" / "estado" / "orgfy"


def _wake_outbox_dir() -> Path:
    return _raiz_state() / "wake_outbox"


def _alvo_seguro(raiz: Path, nome: str) -> Path:
    """Resolve raiz/nome e garante que nao escapa de wake_outbox (sem traversal)."""
    raiz = raiz.resolve()
    alvo = (raiz / nome).resolve()
    try:
        alvo.relative_to(raiz)
    except ValueError:
        raise ValueError("caminho fora de wake_outbox: " + nome)
    return alvo


def _listar(raiz: Path) -> dict:
    raiz.mkdir(parents=True, exist_ok=True)
    nomes = sorted(p.name for p in raiz.iterdir() if p.is_file() and p.name.endswith(".json"))
    return {"ok": True, "arquivos": nomes}


def _ler(raiz: Path, nome: str) -> dict:
    if not nome:
        return {"ok": False, "erro": "caminho nao informado"}
    alvo = _alvo_seguro(raiz, nome)
    if not alvo.is_file():
        return {"ok": False, "erro": "arquivo nao encontrado"}
    conteudo = alvo.read_text(encoding="utf-8")
    if len(conteudo.encode("utf-8")) > MAX_OUTPUT_BYTES:
        return {"ok": False, "erro": "saida excede 1MiB"}
    return {"ok": True, "conteudo": conteudo}


def _remover(raiz: Path, nome: str) -> dict:
    if not nome:
        return {"ok": False, "erro": "caminho nao informado"}
    alvo = _alvo_seguro(raiz, nome)
    if alvo.is_file() or alvo.is_symlink():
        alvo.unlink()
        return {"ok": True, "removido": True}
    return {"ok": False, "erro": "arquivo nao encontrado"}


def _mkdir(raiz: Path) -> dict:
    raiz.mkdir(parents=True, exist_ok=True)
    return {"ok": True}


def _renomear(raiz: Path, origem: str, destino: str) -> dict:
    if not origem or not destino:
        return {"ok": False, "erro": "origem ou destino nao informados"}
    src = _alvo_seguro(raiz, origem)
    dst = _alvo_seguro(raiz, destino)
    if not src.exists():
        return {"ok": False, "erro": "origem nao encontrada"}
    dst.parent.mkdir(parents=True, exist_ok=True)
    os.replace(src, dst)
    return {"ok": True}


def main() -> None:
    try:
        req = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError as exc:
        _erro(f"JSON invalido: {exc}")
    if not isinstance(req, dict):
        _erro("Payload deve ser um objeto JSON")
    action = str(req.get("action") or req.get("acao") or "").strip().lower()
    raiz = _wake_outbox_dir()
    try:
        if action == "listar":
            _out(_listar(raiz))
        elif action == "ler":
            _out(_ler(raiz, str(req.get("caminho") or "")))
        elif action == "remover":
            _out(_remover(raiz, str(req.get("caminho") or "")))
        elif action == "mkdir":
            _out(_mkdir(raiz))
        elif action == "renomear":
            _out(_renomear(raiz, str(req.get("origem") or ""), str(req.get("destino") or "")))
        else:
            _erro(f"acao desconhecida: {action}")
    except ValueError as exc:
        _erro(str(exc))
    except OSError as exc:
        _erro(f"falha de IO: {exc.strerror or exc}")


if __name__ == "__main__":
    main()
