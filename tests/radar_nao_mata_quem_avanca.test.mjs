// ACEITE FM8-RADAR-NAO-MATA-QUEM-AVANCA: sessão que avança não é cortada pelo radar.
// Execução: node --test tests/radar_nao_mata_quem_avanca.test.mjs
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCRIPT = resolve(new URL("../scripts/goose_loop_radar.py", import.meta.url).pathname);
const GIT = (() => { try { execFileSync(GIT, ["--version"], { encoding: "utf8" }); return "git"; } catch { return "/Users/heltonfraga/.buzz/PONTE_GEMINI/perfis/bin/git"; } })();
const PYTHON = (() => { try { execFileSync("python3", ["--version"], { encoding: "utf8" }); return "python3"; } catch { return "/opt/homebrew/bin/python3"; } })();
const AHORA = new Date();
const ISO = (s) => new Date(s * 1000).toISOString();
const base = AHORA.getTime() / 1000; // epoch s, âncora de todos os carimbos do fixture

const PY_FIXTURE = join(tmpdir(), "radar-fixture-create-db.py");
writeFileSync(
  PY_FIXTURE,
  `
import os, sqlite3, sys
home, db, sessions, messages = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
os.makedirs(os.path.dirname(db), exist_ok=True)
if os.path.exists(db):
    os.remove(db)
conn = sqlite3.connect(db)
conn.execute("CREATE TABLE sessions (id TEXT PRIMARY KEY, name TEXT, created_at TEXT, updated_at TEXT)")
conn.execute("CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, role TEXT, created_timestamp REAL, content_json TEXT)")
conn.executemany("INSERT INTO sessions VALUES (?,?,?,?)", eval(sessions))
conn.executemany("INSERT INTO messages (session_id, role, created_timestamp, content_json) VALUES (?,?,?,?)", eval(messages))
conn.commit()
conn.close()
print("db ok", db)
`,
);

function gitDir(home, ...p) {
  return join(home, ".buzz", "REPOS", "orgfy", ...p);
}

function comandoShell(cmd) {
  return JSON.stringify([{ type: "toolRequest", toolCall: { value: { name: "shell", arguments: { command: cmd } } } }]);
}

function montarCenario(home) {
  const orgfy = join(home, ".buzz", "REPOS", "orgfy");
  const wtCard = join(orgfy, ".worktrees", "card-650");
  mkdirSync(orgfy, { recursive: true });
  mkdirSync(wtCard, { recursive: true });
  const env = { ...process.env, HOME: home, GIT_AUTHOR_DATE: ISO(base - 300), GIT_COMMITTER_DATE: ISO(base - 300) };
  execFileSync(GIT, ["init", "-q", "-b", "main"], { cwd: orgfy, env });
  execFileSync(GIT, ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "raiz"], { cwd: orgfy, env });
  execFileSync(GIT, ["init", "-q", "-b", "main"], { cwd: wtCard, env });
  execFileSync(GIT, ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "avanca"], { cwd: wtCard, env });
  const db = join(home, ".local", "share", "goose", "sessions", "sessions.db");
  const nowI = ISO(base);
  const sess = [];
  const msg = [];
  const sessao = (sid, name) => {
    sess.push([sid, name, ISO(base - 7200), nowI]);
  };
  const user = (sid, ts) => msg.push([sid, "user", ts, JSON.stringify([{ type: "text", text: "<mention> ativou o card" }])]);
  const shell = (sid, ts, cmd) => msg.push([sid, "assistant", ts, comandoShell(cmd)]);
  // s1: Lia — 40 comandos distintos, turno de 40 min, commit no card há 5 min. Não pode ser crítica.
  sessao("s1", "Lia · card-650");
  user("s1", base - 2400);
  for (let i = 1; i <= 40; i++) shell("s1", base - 2400 + i, `echo passo-${i}`);
  shell("s1", base, `cd ${orgfy}/.worktrees/card-650 && git commit --allow-empty -m avanca-o-card`);
  // s2: Otto — 160 comandos, turno 10 min: só aviso de TURNO_EXCESSIVO, nunca crítico.
  sessao("s2", "Otto · card-667");
  user("s2", base - 600);
  for (let i = 1; i <= 160; i++) shell("s2", base - 600 + i, `echo outro-${i}`);
  // s3: Teo — 3 comandos, turno 95 min: aviso de TURNO_EXCESSIVO, nunca crítico.
  sessao("s3", "Teo · card-651");
  user("s3", base - 5700);
  shell("s3", base - 100, "echo um");
  shell("s3", base - 50, "echo dois");
  shell("s3", base, "echo tres");
  // s4: Iris — comando repetido: continua CRÍTICO (seis casos críticos continuam vivos).
  sessao("s4", "Iris · card-652");
  user("s4", base - 300);
  for (let i = 1; i <= 5; i++) shell("s4", base - 300 + i, "npm install");
  // s5: Hugo — comando repetido, mas card avançou (commit nos últimos 15 min): não é crítico por COMANDO_REPETIDO.
  sessao("s5", "Hugo · card-653");
  user("s5", base - 300);
  shell("s5", base - 250, `cd ${orgfy}/.worktrees/card-650 && git commit --allow-empty -m avanca-hugo`);
  shell("s5", base - 200, "npm install");
  shell("s5", base - 100, "npm install");
  shell("s5", base, "npm install");
  execFileSync(PYTHON, [PY_FIXTURE, home, db, JSON.stringify(sess), JSON.stringify(msg)], { env });
  return db;
}

function rodarRadar(home) {
  const out = execFileSync(PYTHON, [SCRIPT], { env: { ...process.env, HOME: home }, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
  return JSON.parse(out);
}

function achar(sessoes, nome) {
  const s = sessoes.find((x) => x.nome === nome);
  assert.ok(s, `sessão não encontrada no radar: ${nome}\n${JSON.stringify(sessoes, null, 2).slice(0, 2000)}`);
  return s;
}

describe("FM8: radar não mata quem avança", () => {
  it("sessão de 40 comandos com commit há 5 min não sai crítica (era crítica com >=35m/>=35 shells)", () => {
    const home = mkdtempSync(join(tmpdir(), "fm8-"));
    try {
      const db = montarCenario(home);
      const { sessoes } = rodarRadar(home);
      const s = achar(sessoes, "Lia · card-650");
      assert.ok(s.shells >= 40);
      assert.ok(!s.flags.includes("TURNO_EXCESSIVO"), `TURNO_EXCESSIVO não deve disparar em 40 min/40 shells: ${JSON.stringify(s)}`);
      assert.notEqual(s.severidade, "critical", `sessão que avança não pode ser crítica: ${JSON.stringify(s)}`);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("acima de 90 min ou 150 comandos vira aviso, nunca crítico", () => {
    const home = mkdtempSync(join(tmpdir(), "fm8-"));
    try {
      montarCenario(home);
      const { sessoes } = rodarRadar(home);
      const s2 = achar(sessoes, "Otto · card-667");
      assert.ok(s2.flags.includes("TURNO_EXCESSIVO"));
      assert.equal(s2.severidade, "warn", `150 shells deve ser aviso: ${JSON.stringify(s2)}`);
      const s3 = achar(sessoes, "Teo · card-651");
      assert.ok(s3.flags.includes("TURNO_EXCESSIVO"));
      assert.equal(s3.severidade, "warn", `90 min deve ser aviso: ${JSON.stringify(s3)}`);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("seis críticos continuam críticos (COMANDO_REPETIDO)", () => {
    const home = mkdtempSync(join(tmpdir(), "fm8-"));
    try {
      montarCenario(home);
      const { sessoes } = rodarRadar(home);
      const s = achar(sessoes, "Iris · card-652");
      assert.ok(s.flags.includes("COMANDO_REPETIDO"));
      assert.equal(s.severidade, "critical", `COMANDO_REPETIDO continua crítico: ${JSON.stringify(s)}`);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("card que avança (commit/arquivo na pasta do card <= 15 min) nunca é crítico por COMANDO_REPETIDO", () => {
    const home = mkdtempSync(join(tmpdir(), "fm8-"));
    try {
      montarCenario(home);
      const { sessoes } = rodarRadar(home);
      const s = achar(sessoes, "Hugo · card-653");
      assert.ok(s.flags.includes("COMANDO_REPETIDO"));
      assert.notEqual(s.severidade, "critical", `COMANDO_REPETIDO com card avançado não é crítico: ${JSON.stringify(s)}`);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
