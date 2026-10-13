import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadServerConfig, loadServiceCredentials } from './config.ts';
import { checkGlmAccess, checkTushareAccess } from './service-checks.ts';
import type { CheckResult } from './service-checks.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRecord(path: URL): Record<string, unknown> {
  const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isRecord(value)) throw new Error('Unexpected file format.');
  return value;
}

function matchingFields(left: unknown, right: unknown): boolean {
  if (!isRecord(left) || !isRecord(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}

function checkDependencies(): CheckResult {
  const name = 'Runtime dependencies';
  try {
    const manifest = readRecord(new URL('../../package.json', import.meta.url));
    const lock = readRecord(new URL('../../package-lock.json', import.meta.url));
    if (!isRecord(lock.packages) || !isRecord(lock.packages[''])
      || !isRecord(lock.packages['node_modules/express'])) {
      return { name, ok: false, detail: 'package-lock.json does not describe the required dependencies.' };
    }
    const root = lock.packages[''];
    if (!matchingFields(manifest.dependencies, root.dependencies)
      || !matchingFields(manifest.devDependencies, root.devDependencies)
      || !matchingFields(manifest.engines, root.engines)) {
      return { name, ok: false, detail: 'package.json and package-lock.json do not match.' };
    }

    const require = createRequire(new URL('../../package.json', import.meta.url));
    const installed: unknown = require('express/package.json');
    const express = require('express');
    if (!isRecord(installed) || typeof installed.version !== 'string'
      || !installed.version.startsWith('5.') || typeof express !== 'function'
      || !isRecord(manifest.dependencies) || installed.version !== manifest.dependencies.express
      || installed.version !== lock.packages['node_modules/express'].version) {
      return { name, ok: false, detail: 'Installed Express must be version 5 and match package-lock.json.' };
    }
    return { name, ok: true, detail: `Express ${installed.version}; dependency manifest and lockfile match.` };
  } catch {
    return { name, ok: false, detail: 'Dependencies or their manifests are missing or unreadable. Install dependencies manually.' };
  }
}

function checkServerConfig(): CheckResult {
  const name = 'Server configuration';
  try {
    const config = loadServerConfig();
    return { name, ok: true, detail: `Host ${config.host}; port ${config.port === 0 ? 'automatic' : config.port}.` };
  } catch (error) {
    return {
      name,
      ok: false,
      detail: error instanceof Error ? error.message : 'Unable to read server configuration.',
    };
  }
}

function report(result: CheckResult): void {
  console.log(`[${result.ok ? 'PASS' : 'FAIL'}] ${result.name}: ${result.detail}`);
}

async function main(): Promise<void> {
  console.log('Blocks configuration check');
  const results: CheckResult[] = [
    { name: 'Runtime', ok: Number(process.versions.node.split('.')[0]) === 24, detail: `Node.js ${process.version}.` },
    checkDependencies(),
    checkServerConfig(),
  ];
  results.forEach(report);

  const credentials = loadServiceCredentials();
  console.log('[INFO] Online checks: one request per configured service, 30-second timeout, no retries.');
  const onlineResults = await Promise.all([
    checkTushareAccess(credentials.tushareToken),
    checkGlmAccess(credentials.giteeApiKey),
  ]);
  onlineResults.forEach(report);
  results.push(...onlineResults);

  console.log('[INFO] Application integration is pending and is not validated by this check.');
  const passed = results.filter((result) => result.ok).length;
  console.log(`Result: ${passed}/${results.length} required checks passed.`);
  process.exitCode = passed === results.length ? 0 : 1;
}

main().catch(() => {
  console.error('[FAIL] Configuration check: unable to finish the check.');
  process.exitCode = 1;
});
