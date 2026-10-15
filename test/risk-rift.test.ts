import { flagshipLogicDocument } from './flagship-test-helpers.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateApplication } from '../src/validate/index.ts';
import { runForScreen } from '../src/compute/result.ts';
import type { Slice } from '../src/compute/run.ts';

const raw = JSON.parse(readFileSync(new URL('../examples/risk-rift.fin.json', import.meta.url), 'utf8'));
const checked = validateApplication(flagshipLogicDocument('risk-rift', raw));
if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
const fixture = JSON.parse(readFileSync(new URL('./fixtures/flagship-inputs/risk-rift.json', import.meta.url), 'utf8')) as {
  label: string; requirements: Record<string, { fields: { name: string; type: string }[]; rows: Record<string, string | number | boolean | null>[] }>;
};
async function execute(change?: (data: typeof fixture) => void, params: Record<string, string | number | string[]> = {}) {
  const data = structuredClone(fixture);
  change?.(data);
  const slices = Object.fromEntries(Object.entries(data.requirements).map(([key, r]) => [key, {
    columns: r.fields.map(f => ({ name: f.name, type: f.type === 'text' ? 'string' : f.type })), rows: r.rows,
  }])) as Record<string, Slice>;
  const { result } = await runForScreen(checked.ok ? checked.document : neverDoc(), { slices, params });
  assert.equal(result.status, 'ok', result.failure?.message);
  const objects = (name: string) => result.outputs[name]!.rows.map(row => Object.fromEntries(result.outputs[name]!.schema.map((c, i) => [c.name, row[i]])));
  return { rows: objects('financial_findings'), disclosures: objects('disclosure_findings'), documents: objects('document_findings'), digest: objects('digest'), counts: objects('status_counts') };
}
function neverDoc(): never { throw new Error('Invalid app'); }
const find = (rows: Record<string, unknown>[], company: string, rule: string) => rows.find(r => r.company === company && r.rule === rule)!;

test('RiskRift validates and calculates independent invented financial checks', async () => {
  assert.equal(fixture.label, 'Invented RiskRift demo inputs');
  const r = await execute();
  assert.equal(find(r.rows, 'DEMO_A', 'R1').status, 'triggered');
  assert.equal(find(r.rows, 'DEMO_A', 'R1').observed, 1 / 3);
  assert.ok(Math.abs(Number(find(r.rows, 'DEMO_A', 'R2').observed) - 0.5) < 1e-12);
  assert.equal(find(r.rows, 'DEMO_A', 'R2').status, 'triggered');
  assert.equal(find(r.rows, 'DEMO_A', 'R7').observed, 0.75);
  assert.equal(find(r.rows, 'DEMO_B', 'R1').status, 'not_evaluable');
  assert.equal(find(r.rows, 'DEMO_B', 'R2').status, 'triggered');
  assert.equal(find(r.rows, 'DEMO_B', 'R7').status, 'not_triggered');
  assert.equal(find(r.rows, 'DEMO_A', 'R1').available_at, '2026-04-02');
  assert.ok(!JSON.stringify(raw).includes('DEMO_A'), 'fixture rows must stay out of the portable app');
});

test('zero and negative denominators remain not_evaluable; missing CFO leaves R2 and R7', async () => {
  for (const denominator of [0, -100, null]) {
    const r = await execute(d => { const row = d.requirements.financials!.rows[1]!; row.current_liabilities = denominator; row.net_income = denominator; row.cfo = null; });
    assert.equal(find(r.rows, 'DEMO_A', 'R1').status, 'not_evaluable');
    assert.equal(find(r.rows, 'DEMO_A', 'R2').status, 'triggered');
    assert.equal(find(r.rows, 'DEMO_A', 'R7').status, 'not_evaluable');
  }
});

test('cross-period CFO and nonconsecutive reports do not fabricate comparisons', async () => {
  const mismatch = await execute(d => { d.requirements.financials!.rows[1]!.cfo_period_end = '2024-12-31'; });
  assert.equal(find(mismatch.rows, 'DEMO_A', 'R1').status, 'not_evaluable');
  assert.equal(find(mismatch.rows, 'DEMO_A', 'R2').status, 'triggered');
  const gap = await execute(d => { const r = d.requirements.financials!.rows[0]!; r.period_end = '2023-12-31'; r.cfo_period_end = '2023-12-31'; });
  assert.equal(find(gap.rows, 'DEMO_A', 'R1').status, 'not_evaluable');
  assert.equal(find(gap.rows, 'DEMO_A', 'R2').status, 'not_evaluable');
  assert.equal(find(gap.rows, 'DEMO_A', 'R7').status, 'triggered');
});

test('as-of eligibility, ambiguous revisions and scope are fail closed', async () => {
  const future = await execute(d => { d.requirements.financials!.rows[1]!.cfo_published_at = '2027-01-01'; });
  assert.equal(find(future.rows, 'DEMO_A', 'R1').status, 'not_evaluable');
  assert.equal(find(future.rows, 'DEMO_A', 'R7').status, 'triggered');
  const duplicate = await execute(d => { d.requirements.financials!.rows.push({ ...d.requirements.financials!.rows[1]! }); });
  assert.equal(find(duplicate.rows, 'DEMO_A', 'R7').status, 'not_evaluable');
  const scope = await execute(d => { d.requirements.financials!.rows[1]!.nonfinancial = false; });
  assert.equal(find(scope.rows, 'DEMO_A', 'R7').status, 'not_evaluable');
  const missing = await execute(undefined, { companies: ['UNKNOWN'] });
  assert.equal(missing.rows.length, 3);
  assert.ok(missing.rows.every(r => r.status === 'not_evaluable'));
});

test('title screening is not verified evidence; disclosure dates are enforced', async () => {
  const r = await execute();
  assert.equal(r.disclosures[0]!.status, 'not_evaluable');
  assert.equal(r.disclosures[0]!.evidence_basis, 'supplied title only');
  assert.equal(r.disclosures[1]!.status, 'triggered');
  assert.match(String(r.disclosures[1]!.evidence_basis), /human-verified excerpt/);
  const future = await execute(d => { d.requirements.disclosures!.rows[1]!.published_at = '2027-01-01'; });
  assert.equal(future.disclosures[1]!.status, 'not_evaluable');
  assert.equal(future.disclosures[1]!.source_ref, '');
});

test('review IDs change the pending digest without erasing flagged evidence', async () => {
  const initial = await execute();
  const id = String(find(initial.rows, 'DEMO_A', 'R7').finding_id);
  const r = await execute(undefined, { reviewed_finding_ids: [id] });
  assert.equal(find(r.rows, 'DEMO_A', 'R7').status, 'triggered');
  assert.equal(find(r.rows, 'DEMO_A', 'R7').review_status, 'reviewed_by_user');
  assert.ok(!r.digest.some(x => x.finding_id === id));
  const thresholds = await execute(undefined, { companies: ['DEMO_A'], cash_ratio: 0.1, growth_gap: 0.6, current_ratio: 0.5 });
  assert.ok(thresholds.rows.every(r => r.status === 'not_triggered'));
});

test('supplied document metadata changes are detected even when text is unchanged', async () => {
  const r = await execute();
  assert.equal(r.documents[0]!.status, 'triggered');
  assert.match(String(r.documents[0]!.explanation), /Text unchanged; metadata changes: effective_at/);
  const same = await execute(d => { d.requirements.documents!.rows[1]!.effective_at = '2025-01-01'; });
  assert.equal(same.documents[0]!.status, 'not_triggered');
  const missing = await execute(d => { d.requirements.documents!.rows.pop(); });
  assert.equal(missing.documents[0]!.status, 'not_evaluable');
  assert.match(String(missing.documents[0]!.explanation), /collection gap, not evidence of repeal/);
  const unapproved = await execute(d => { d.requirements.documents!.rows[1]!.approved = false; });
  assert.equal(unapproved.documents[0]!.status, 'not_evaluable');
});


test('review IDs expire when source evidence or the applied threshold changes', async () => {
  const initial = await execute();
  const ids = [...initial.rows, ...initial.documents].map(r => String(r.finding_id));
  const changed = await execute(d => { d.requirements.documents!.rows[1]!.text = 'A revised invented paragraph.'; d.requirements.financials!.rows[1]!.current_assets = 170; }, { reviewed_finding_ids: ids });
  assert.equal(changed.documents[0]!.review_status, 'pending_review');
  assert.equal(find(changed.rows, 'DEMO_A', 'R7').review_status, 'pending_review');
  const threshold = await execute(undefined, { reviewed_finding_ids: ids, current_ratio: 0.9 });
  assert.equal(find(threshold.rows, 'DEMO_A', 'R7').review_status, 'pending_review');
});
