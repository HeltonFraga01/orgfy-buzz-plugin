#!/usr/bin/env python3
"""Identidade do Claude Code (agente externo) na comunidade OrgFy.

Comando de host do plugin OrgFy (`orgfy-claude-identidade`). Lê um JSON no stdin:
  {"acao": "pubkey"}                                   -> {"ok": true, "pubkey": "<hex>"}
  {"acao": "ativar", "pubkey", "name", "auth": [...]}  -> grava a atestação NIP-OA e publica o perfil
  {"acao": "perfil", "pubkey", "name", "picture"?}     -> publica o perfil
  {"acao": "remover", "pubkey"}                        -> apaga atestação e chave

A chave privada fica só no Keychain do macOS (serviço buzz-orgfy-claude-code) e
nunca passa por aqui: o perfil é publicado pelo wrapper `buzz-claude`, que a lê
do Keychain. Este script só toca a pubkey pública e a atestação do dono.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

CFG = Path.home() / ".config" / "orgfy"
PUBKEY_FILE = CFG / "claude-code.pubkey"
AUTH_FILE = CFG / "claude-code.auth-tag.json"
WRAPPER = Path.home() / ".local" / "bin" / "buzz-claude"
KEYCHAIN_SERVICE = "buzz-orgfy-claude-code"
HEX64 = re.compile(r"^[0-9a-f]{64}$")


def _out(obj: dict, code: int = 0) -> None:
    # Sempre exit 0: o resultado vai no JSON (`ok`), como os demais comandos de host do plugin.
    sys.stdout.write(json.dumps(obj, ensure_ascii=False))
    sys.exit(0)


def pubkey_local() -> str:
    try:
        pk = PUBKEY_FILE.read_text(encoding="utf-8").strip().lower()
    except FileNotFoundError:
        return ""
    return pk if HEX64.match(pk) else ""


def validar_auth(auth, pubkey_esperada: str) -> list[str]:
    if not (isinstance(auth, list) and len(auth) == 4 and auth[0] == "auth"):
        raise ValueError("atestação NIP-OA inválida (esperado ['auth', owner, conditions, sig])")
    owner, conditions, sig = auth[1], auth[2], auth[3]
    if not (isinstance(owner, str) and HEX64.match(owner)):
        raise ValueError("owner da atestação inválido")
    if not (isinstance(sig, str) and re.fullmatch(r"[0-9a-f]{128}", sig)):
        raise ValueError("assinatura da atestação inválida")
    if not isinstance(conditions, str):
        raise ValueError("conditions da atestação inválidas")
    return [str(x) for x in auth]


def gravar_auth(auth: list[str]) -> None:
    CFG.mkdir(parents=True, exist_ok=True)
    tmp = AUTH_FILE.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(auth, f, separators=(",", ":"))
    os.chmod(tmp, 0o600)
    os.replace(tmp, AUTH_FILE)


def publicar_perfil(name: str, picture: str = "") -> dict:
    args = [str(WRAPPER), "users", "set-profile", "--name", name,
            "--about", "Claude Code: parceiro de execução do Fundador, fora do Buzz Desktop."]
    if picture:
        args += ["--avatar", picture]
    res = subprocess.run(args, capture_output=True, text=True, timeout=60)
    return {"rc": res.returncode, "stdout": res.stdout.strip()[:500], "stderr": res.stderr.strip()[:500]}


def main() -> None:
    try:
        req = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError as exc:
        _out({"ok": False, "erro": f"JSON inválido: {exc}"}, 1)
    acao = str(req.get("acao") or "")
    local = pubkey_local()
    if not local:
        _out({"ok": False, "erro": f"pubkey ausente em {PUBKEY_FILE}"}, 1)
    if acao == "pubkey":
        _out({"ok": True, "pubkey": local})

    pedida = str(req.get("pubkey") or "").strip().lower()
    if pedida != local:
        _out({"ok": False, "erro": "pubkey do pedido não é a do Claude Code"}, 1)

    if acao == "ativar":
        try:
            auth = validar_auth(req.get("auth"), local)
        except ValueError as exc:
            _out({"ok": False, "erro": str(exc)}, 1)
        gravar_auth(auth)
        perfil = publicar_perfil(str(req.get("name") or "Claude Code"), str(req.get("picture") or ""))
        _out({"ok": perfil["rc"] == 0, "perfil": perfil}, 0 if perfil["rc"] == 0 else 1)
    if acao == "perfil":
        perfil = publicar_perfil(str(req.get("name") or "Claude Code"), str(req.get("picture") or ""))
        _out({"ok": perfil["rc"] == 0, "perfil": perfil}, 0 if perfil["rc"] == 0 else 1)
    if acao == "remover":
        AUTH_FILE.unlink(missing_ok=True)
        subprocess.run(["security", "delete-generic-password", "-s", KEYCHAIN_SERVICE],
                       capture_output=True, text=True)
        PUBKEY_FILE.unlink(missing_ok=True)
        _out({"ok": True, "removido": local})
    _out({"ok": False, "erro": f"ação desconhecida: {acao}"}, 1)


if __name__ == "__main__":
    main()
