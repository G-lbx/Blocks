import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { templates, importTemplate } from '../src/platform/templates.ts';
import { getApp, getState, listApps } from '../src/platform/storage.ts';
import { closeStorage } from '../src/platform/database.ts';
import { listUploads } from '../src/data/upload-store.ts';
import { exportApplication } from '../src/platform/export.ts';
import { runSavedApplication } from '../src/platform/execute.ts';
import { validateApplication } from '../src/validate/index.ts';

const directory = mkdtempSync(join(tmpdir(), 'blocks-template-tests-'));
process.env.BLOCKS_DB_PATH = join(directory, 'storage.sqlite');
after(() => { closeStorage(); rmSync(directory, { recursive: true, force: true }); });

test('bundled apps import, bind separate invented inputs, execute and export without private binding IDs', async () => {
  const originalFetch = globalThis.fetch;
  let network = 0;
  globalThis.fetch = async () => { network++; throw new Error('Network is forbidden in the invented fixture check.'); };
  try {
    for (const [index, template] of templates.entries()) {
      const uploadProfile = `fake_template_${index}`;
      const profile = `browser:${uploadProfile}`;
      const result = await importTemplate(template.id, profile, uploadProfile, 'demo');
      assert.equal(result.kind, 'imported'); if (result.kind !== 'imported') throw new Error('Missing template');
      const app = (await getApp(result.appId))!;
      assert.match(app.doc.meta.description, /Demo inputs/);
      assert.equal(validateApplication(app.doc).ok, true);
      const state = await getState(app.id, profile);
      const bindings = state.bindings as Record<string, string>;
      assert.equal(Object.keys(bindings).length, app.doc.data.length);
      assert.equal(listUploads(uploadProfile).length, app.doc.data.length);
      assert.equal(listUploads('foreign_fake_owner').length, 0);
      const reply = await runSavedApplication({ appId: app.id, profile });
      assert.equal(reply.kind, 'completed');
      if (reply.kind === 'completed') {
        assert.equal(reply.record.status, 'ok', JSON.stringify(reply.record.failure));
        assert.ok(Object.keys(reply.record.result!.outputs).length > 0);
      }
      const exported = JSON.parse(exportApplication(app.doc));
      assert.equal(validateApplication(exported).ok, true);
      for (const id of Object.values(bindings)) assert.equal(JSON.stringify(exported).includes(id), false);
      assert.equal((await listApps(profile)).length, 1);
    }
    assert.equal(network, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('connect-your-data installs only a valid definition, not demonstration records', async () => {
  const result = await importTemplate('wealth-weave', 'browser:fake_connect', 'fake_connect', 'connect');
  assert.equal(result.kind, 'imported'); if (result.kind !== 'imported') throw new Error('Missing template');
  assert.deepEqual(listUploads('fake_connect'), []);
  assert.deepEqual(await getState(result.appId, 'browser:fake_connect'), {});
  assert.equal(validateApplication((await getApp(result.appId))!.doc).ok, true);
  assert.deepEqual(await importTemplate('../escape', 'browser:fake_connect', 'fake_connect', 'demo'), { kind: 'missing' });
});
