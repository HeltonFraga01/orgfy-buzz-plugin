# Especificação integrada: OrgFy Control Room & Factory Plugin (`digital.cortexx.orgfy`)

| Campo | Valor |
| --- | --- |
| Formato | Specsfy/2.0 |
| ID | SPEC-0010 |
| Slug | 0010-orgfy-buzz-plugin |
| Status | Complete |
| Effort | 5 |
| Effort updated at | 2026-11-30 |
| Effort rationale | Especificação completa do plugin OrgFy Control Room no Buzz Desktop: arquitetura de UI (Visão Geral, Fábrica 3D, Conselho 3D, Torre da Holding 3D, Inbox, Uso & Custos, Automações, Agentes/Eval R5.1/Revisores L-01/MCP, Canvas/Visão, Configurações), integração nativa `ctx.agents` e `ActivityTab` (Transcript ao vivo), governança determinística (`max_shells`, failover VIP, checkout locks, CRDT) e herança total de tema do Buzz. |
| Definition Gate | Passed |
| Plan Gate | Passed |
| Delivery Gate | Passed |
| Evidence Contract | 1 |
| Interface para pessoas | Sim — painel completo embarcado no Buzz Desktop (`Shadow DOM`, herança 100% de tokens e fontes do Buzz). |
| Atualizada em | 2026-11-30 (Auditoria completa + View Activity nativo + enforcement `max_shells` + validação 29/29) |

## Ato I — Definir

### 1. Problema e resultado

#### Problema
Operar múltiplas fábricas de software autônomas (Holding Cortexx: OrgFy, Lumen IPTV e futuras subsidiárias) diretamente no Buzz Desktop exige:
1. Visibilidade em tempo real de pipelines, issues NIP-34, PRs, sessões Goose/Pi, custos e governança L-01/L-22/L-90 sem sair do Buzz.
2. Inspeção imediata do **Transcript ao vivo** (`ActivityTab`) de qualquer agente a partir dos balões 3D (Conselho e Fábrica), da Visão Geral (AGORA, Scorecard, Sessões & Agentes) e das abas de Plantel/Revisores L-01 — sem cair na página estática de perfil.
3. Auto-cura determinística contra loops de agentes, tempestades 5xx/429 e estouro de `max_shells` sem intervenção manual constante do Fundador.
4. Segurança estrita: zero chaves hardcoded (`SEC-02`), comandos host pinados por SHA-256 em `manifest.json` e proibição de `osascript`/python irrestrito.

#### Resultado desejado
Plugin Buzz Desktop (`digital.cortexx.orgfy`) modular, hermético e 100% aderente ao Design System do Buzz, cobrindo:
- Painel principal CodeDen-inspired com Sidebar recolhível + Command Palette (`Cmd+K`) + seletor multi-tenant.
- Drawer lateral nativo `AgentActivityDrawer` montando `role: "activity"` via `ctx.agents.types()` com `conversation` + `initialTranscript`.
- Watchdog de governança (`governance-engine.ts` + `goose_loop_radar.py`) com enforcement mecânico de `max_shells`, proteção VIP escalonada para OrgFy Iris e auto-failover de modelos.
- Unified Tool Registry com 24 Agent Tools MCP + CRDT sync (Question Cards, Deliberações do Conselho, Locks distribuídos).

#### Métricas de sucesso
- 100% da suíte `verify_plugin.test.mjs` verde (29/29) e build TypeScript + Vite com exit 0.
- 0 segredos `sk-*` no bundle (`plugin.js`) e 0 usos de `osascript` ou processos não pinados.
- 100% dos pontos de entrada de agente (3D Conselho, 3D Fábrica, Visão Geral, Plantel e Revisores L-01) abrindo o Transcript nativo em 1 clique.

### 2. Escopo e atores

#### Incluído
- `manifest.json`: permissões de rede, hooks (`buzz.pi/pi`, `buzz.claude-code/claude-code`), 8 host commands pinados e MCP loopback.
- `src/factory/`: `FactoryApp.tsx`, `FactoryOverviewPanel.tsx`, `FactoryPages.tsx`, `FactorySidebar.tsx`, `AgentActivityDrawer.ts`, `Boardroom3DCanvas.tsx`, `Floor3DCanvas.tsx`, `HoldingTower3DCanvas.tsx`, `AutomationEditor.tsx`, `shadow-shell.ts`.
- `src/services/`: `governance-engine.ts`, `model-failover.ts`, `kpi-service.ts`, `holding-service.ts`, `orgfy-crdt-store.ts`, `presence-dispatcher.ts`, `buzz-live-telemetry.ts`, `command-integrity.ts`.
- `src/tools/registry.ts`: 24 ferramentas MCP registradas via `ctx.agents.addTool`.
- `scripts/goose_loop_radar.py` e `scripts/deploy_to_buzz.py`.

#### Fora de escopo
- Alterações no binário core do Buzz Desktop.
- Execução direta de merges Git a partir da UI sem passar pelo coordenador `esteira_minima.py`.

#### Atores
- **Fundador (Acionista):** Aprovações Z6, Kill Switch, Question Cards e DM exclusiva via Bestie (OrgFy Iris).
- **Bestie / CEO Holding (OrgFy Iris):** Governança multi-tenant, spot-checks e decisões estratégicas.
- **COO / Diretoria (OrgFy Bento):** Auto-cura operacional, despacho e triagem de incidentes.
- **Executores e Revisores L-01:** Operam sobre worktrees isoladas, protegidos por checkout locks e write-set conflict guard.

### 3. Princípios e restrições
- **Herança 100% do tema do Buzz:** Todas as cores, acentos e tipografia herdam `--bg-app`, `--surface-panel`, `--affordance-accent-prominent`, `--border-primary` e `font-family: inherit`.
- **Fail-closed e L-01/L-22/L-90:** Nunca afrouxar gates, nunca permitir executor == revisor, nunca gravar credenciais em disco pelo bundle.
- **Enforcement mecânico de `max_shells`:** Relançamentos persistem o teto em `.scratch/orgfy-session-limits.json`; o radar sinaliza `MAX_SHELLS_EXCEEDED` e o watchdog interrompe automaticamente via `ctx.agents.session(..., "interrupt")`.

### 4. Histórias de usuário e cenários BDD

#### US-001 — Transcript nativo em 1 clique (`AgentActivityDrawer`)
- **Dado** um agente listado no Conselho 3D, Fábrica 3D, Visão Geral (AGORA / Scorecard / Sessões) ou aba Agentes (Plantel / Revisores L-01),
- **Quando** o usuário aciona **Atividade** (ou o botão de atividade do balão 3D),
- **Então** o plugin resolve a aba `role: "activity"` via `ctx.agents.types()`, monta o componente nativo passando `agent`, `conversation` e `initialTranscript: { opening, done }`, e exibe o Transcript ao vivo no drawer lateral (com ErrorBoundary e fallback para Perfil).

#### US-002 — Enforcement mecânico de `max_shells`
- **Dado** uma sessão relançada via `stopAgentSession({ relaunch: true, max_shells: N })`,
- **Quando** o agente executa mais de `N` comandos shell no turno atual,
- **Então** `goose_loop_radar.py` emite flag `MAX_SHELLS_EXCEEDED` (severidade `critical`) e `evaluateGovernanceAndReact` envia `interrupt` automático via `ctx.agents.session`.

#### US-003 — Auto-failover e proteção VIP
- **Dado** um erro fatal de provedor (`503`, `429`, `404`, `malformed_function_call`),
- **Quando** o watchdog ou hook detecta a falha,
- **Então** para workers aplica rotação automática via `ctx.agents.save()`, enquanto para a OrgFy Iris executa retry escalonado VIP antes de qualquer failover.

#### US-004 — Isolamento de escrita (`WRITE_SET_CONFLICT`) e checkout locks
- **Dado** dois cards tentando reservar paths sobrepostos em `Escrita exclusiva`,
- **Quando** o segundo agente solicita `acquireCheckoutLock`,
- **Então** o motor retorna `WRITE_SET_CONFLICT` bloqueando colisão paralela.

## Ato II — Projetar e provar

### 5. Interfaces e contratos
- **Buzz Host APIs:** `ctx.agents.snapshot()`, `ctx.agents.types()`, `ctx.agents.subscribe()`, `ctx.agents.save()`, `ctx.agents.session()`, `ctx.agents.wake()`, `ctx.agents.addTool()`, `ctx.agents.addInstructions()`, `ctx.navigation.open()`, `ctx.notifications.notify()`, `ctx.artifactStorage.open()`.
- **Artefatos locais de estado:** `~/.buzz/.scratch/orgfy-locks.json`, `~/.buzz/.scratch/orgfy-session-limits.json`, `~/.buzz/.scratch/goose-loop-radar.json`, `REPOS/orgfy/.esteira/estado/controle-<tenant>.json`.

### 6. Validação e Gates
- **Comando de build e teste:** `npm run build && npm test` (29/29 testes em `verify_plugin.test.mjs`).
- **Deploy local:** `python3 scripts/deploy_to_buzz.py` (atualiza artefato SHA-256 e `registry.json` do Buzz Desktop).
- **Definition Gate / Plan Gate / Delivery Gate:** Passed.
