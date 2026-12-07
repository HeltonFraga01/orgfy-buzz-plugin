#!/usr/bin/env python3
"""Escrita e limpeza atomica do arquivo de descoberta do MCP do plugin OrgFy."""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


def _out(obj: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False))
    sys.exit(0)


def _resolver_caminho_descoberta() -> Path:
    override = os.environ.get("ORGFY_MCP_DESCOBERTA_PATH", "").strip()
    if override:
        return Path(override).expanduser()
    buzz_dir = os.environ.get("ORGFY_BUZZ_DIR", "").strip()
    base = Path(buzz_dir).expanduser() if buzz_dir else (Path.home() / ".buzz")
    return base / ".scratch" / "orgfy-plugin-mcp.json"


def _validar_url_loopback(url: str) -> str:
    limpa = str(url or "").strip()
    if not limpa or any(c in limpa for c in ("\n", "\r", "\0")):
        raise ValueError("URL do MCP invalida ou vazia")
    parsed = urlparse(limpa)
    if parsed.scheme == "mcp":
        return limpa
    if parsed.scheme != "http" or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}:
        raise ValueError("URL do MCP deve ser loopback local")
    return limpa


def _normalizar_headers(raw: Any) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    if isinstance(raw, list):
        for item in raw:
            if isinstance(item, dict):
                name = str(item.get("name") or "").strip()
                value = str(item.get("value") or "")
                if name:
                    out.append({"name": name, "value": value})
    elif isinstance(raw, dict):
        for k, v in raw.items():
            name = str(k or "").strip()
            if name:
                out.append({"name": name, "value": str(v or "")})
    return out


def gravar_descoberta(target: Path, req: dict[str, Any]) -> dict[str, Any]:
    """Grava arquivo de descoberta atomicamente com permissao 0600."""
    url = _validar_url_loopback(str(req.get("url") or ""))
    pid_raw = req.get("pid")
    if isinstance(pid_raw, int) and not isinstance(pid_raw, bool) and pid_raw > 0:
        pid = pid_raw
    else:
        pid = os.getppid()

    iniciado_em = str(req.get("iniciado_em") or "").strip() or datetime.now(timezone.utc).isoformat()
    headers = _normalizar_headers(req.get("headers"))

    payload: dict[str, Any] = {
        "url": url,
        "pid": pid,
        "iniciado_em": iniciado_em,
        "headers": headers,
    }

    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(f".{target.name}.{os.getpid()}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, 0o600)
        os.replace(tmp, target)
    except Exception:
        if tmp.exists():
            tmp.unlink()
        raise

    return {"ok": True, "path": str(target), "url": url, "pid": pid, "headers_count": len(headers)}


def remover_descoberta(target: Path) -> dict[str, Any]:
    if target.exists():
        target.unlink()
    return {"ok": True, "removido": True, "path": str(target)}


def main() -> None:
    try:
        req = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError as exc:
        _out({"ok": False, "erro": f"JSON invalido: {exc}"})

    if not isinstance(req, dict):
        _out({"ok": False, "erro": "Payload deve ser um objeto JSON"})

    action = str(req.get("action") or req.get("acao") or "").strip().lower()
    target = _resolver_caminho_descoberta()

    if action == "write":
        try:
            _out(gravar_descoberta(target, req))
        except Exception as exc:
            _out({"ok": False, "erro": str(exc)})
    elif action in {"delete", "remove", "clear"}:
        _out(remover_descoberta(target))
    else:
        _out({"ok": False, "erro": f"acao desconhecida: {action}"})


if __name__ == "__main__":
    main()

