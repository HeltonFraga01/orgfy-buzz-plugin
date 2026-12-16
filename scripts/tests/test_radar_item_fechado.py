"""SPECSFY: RAIZ-K5 — o radar só acusa ITEM_JA_FECHADO por item de trabalho fechado, nunca por SHA de commit da main citado como contexto."""
import importlib.util
import subprocess
from pathlib import Path

RADAR = Path(__file__).resolve().parents[1] / "goose_loop_radar.py"


def _radar():
    spec = importlib.util.spec_from_file_location("goose_loop_radar", RADAR)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _repo_com_main(tmp_path: Path) -> Path:
    repo = tmp_path / "orgfy"
    repo.mkdir()
    git = ["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@t"]
    subprocess.run(["git", "init", "-q", "-b", "main", str(repo)], check=True)
    subprocess.run([*git, "commit", "-q", "--allow-empty", "-m", "Merge pull request #158 from x/fix/esteira-raiz"], check=True)
    subprocess.run([*git, "commit", "-q", "--allow-empty", "-m", "fix: card 5c62d7bf integrado"], check=True)
    return repo


def test_k5_sha_de_commit_da_main_citado_na_cobranca_nao_e_item_fechado(tmp_path, monkeypatch):
    mod = _radar()
    repo = _repo_com_main(tmp_path)
    monkeypatch.setattr(mod, "ORGFY_REPO", repo)
    sha = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD~1"], capture_output=True, text=True).stdout.strip()
    closed_hex, _ = mod._load_closed_index()
    assert sha[:7] not in closed_hex and sha[:8] not in closed_hex


def test_k5_id_de_card_integrado_na_main_continua_fechado(tmp_path, monkeypatch):
    mod = _radar()
    monkeypatch.setattr(mod, "ORGFY_REPO", _repo_com_main(tmp_path))
    closed_hex, _ = mod._load_closed_index()
    assert "5c62d7bf" in closed_hex
