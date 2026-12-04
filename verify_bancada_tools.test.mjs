import test from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateBancadaPolicy,
  redactBancadaOutput,
  executeOrgfyBancadaTool,
  executeOrgfyNavTool,
} from './src/services/bancada-policy.ts';

const REVISOR_PK = '82b74a24fd7d72d965e2b9a8f2a36c13a9424c22f39a5ef2b1a07ce10b530b95';
const COO_PK = 'd24eb749d921ee4f3465073252abc3779faa92dee1d333e40d6b03c6fb814711';

const MANIFESTO_LUMEN = {
  empresa: 'lumen-iptv',
  papeis: {
    coo: 'OrgFy Bento',
    executor: 'Lumen Dev',
    revisor_codigo: 'Lumen QA',
  },
  agentes: {
    'OrgFy Bento': { papel: 'coo', pubkey: COO_PK },
    'Lumen QA': { papel: 'revisor_codigo', pubkey: REVISOR_PK },
  },
  capacidades: {
    papeis: {
      executor: { ferramentas: ['bancada', 'nav'], bancada: ['local'] },
      revisor: { ferramentas: ['bancada', 'nav'], bancada: ['local'] },
      coo: { ferramentas: [], bancada: [] },
    },
  },
};

// SPECSFY: AC-007
test('SPECSFY: AC-007 — revisor com bancada:local executa orgfy_bancada e orgfy_nav com redação de segredos', async () => {
  const chamadas = [];
  const fakeDriver = async (argv) => {
    chamadas.push(argv);
    const segredo = 'z'.repeat(24);
    return {
      ok: true,
      stdout: JSON.stringify({
        ok: true,
        id: 'orgfy-bancada-lumen-0042',
        url: 'http://localhost:41234',
        logs: `boot ok ORGFY_API_KEY=${segredo}`,
      }),
    };
  };

  const res = await executeOrgfyBancadaTool(
    { acao: 'up', card: 'LUMEN-0042', repo: '/tmp/lumen', ref: 'HEAD', empresa: 'lumen-iptv', backend: 'local' },
    { client: { pubkey: REVISOR_PK, name: 'Lumen QA' } },
    { loadManifest: async () => MANIFESTO_LUMEN, runDriver: fakeDriver },
  );

  assert.equal(res.isError, false);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0][0], 'up');
  assert.equal(res.text.includes('z'.repeat(24)), false);
  assert.match(res.text, /\[REDIGIDO\]/);

  const navRes = await executeOrgfyNavTool(
    { acao: 'snapshot', card: 'LUMEN-0042', empresa: 'lumen-iptv' },
    { client: { pubkey: REVISOR_PK, name: 'Lumen QA' } },
    { loadManifest: async () => MANIFESTO_LUMEN, runDriver: fakeDriver },
  );
  assert.equal(navRes.isError, false);
  assert.equal(chamadas.length, 2);
  assert.equal(chamadas[1][0], 'nav');
});

// SPECSFY: AC-008
test('SPECSFY: AC-008 — COO sem capacidade recebe capacidade_ausente com orientação de alçada sem chamar driver (<50ms)', async () => {
  const driverQueExplode = async () => {
    throw new Error('DRIVER NÃO DEVE SER CHAMADO EM RECUSA');
  };

  const t0 = performance.now();
  const res = await executeOrgfyBancadaTool(
    { acao: 'up', card: 'LUMEN-0042', repo: '/tmp/lumen', ref: 'HEAD', empresa: 'lumen-iptv', backend: 'local' },
    { client: { pubkey: COO_PK, name: 'OrgFy Bento' } },
    { loadManifest: async () => MANIFESTO_LUMEN, runDriver: driverQueExplode },
  );
  const elapsed = performance.now() - t0;

  assert.equal(res.isError, true);
  assert.ok(elapsed < 50, `NFR-005 violado: ${elapsed.toFixed(2)}ms >= 50ms`);
  const parsed = JSON.parse(res.text);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.codigo, 'capacidade_ausente');
  assert.match(parsed.correcao, /alçada|L1|COO/i);
  assert.match(parsed.correcao, /bancada/i);
});

// SPECSFY: AC-009
test('SPECSFY: AC-009 — fail closed para identidade_ausente e politica_ausente sem chamar driver (<50ms)', async () => {
  const driverQueExplode = async () => {
    throw new Error('DRIVER NÃO DEVE SER CHAMADO EM FAIL CLOSED');
  };

  // Sem client.pubkey
  const t0 = performance.now();
  const resSemId = await executeOrgfyBancadaTool(
    { acao: 'doctor', empresa: 'lumen-iptv' },
    { client: {} },
    { loadManifest: async () => MANIFESTO_LUMEN, runDriver: driverQueExplode },
  );
  const elapsedId = performance.now() - t0;
  assert.equal(resSemId.isError, true);
  assert.ok(elapsedId < 50);
  assert.equal(JSON.parse(resSemId.text).codigo, 'identidade_ausente');

  // Manifesto sem seção capacidades
  const resSemPol = await executeOrgfyNavTool(
    { acao: 'open', card: 'LUMEN-0042', url: 'http://localhost:3000', empresa: 'lumen-iptv' },
    { client: { pubkey: REVISOR_PK } },
    { loadManifest: async () => ({ empresa: 'lumen-iptv', agentes: MANIFESTO_LUMEN.agentes }), runDriver: driverQueExplode },
  );
  assert.equal(resSemPol.isError, true);
  assert.equal(JSON.parse(resSemPol.text).codigo, 'politica_ausente');

  // Sanity check das funções exportadas
  assert.equal(typeof evaluateBancadaPolicy, 'function');
  assert.equal(typeof redactBancadaOutput, 'function');
});
