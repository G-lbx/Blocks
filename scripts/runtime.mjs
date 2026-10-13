import { delimiter, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

export function resolveNode24() {
  const executableName = process.platform === 'win32' ? 'node.exe' : 'node';
  const candidates = process.env.BLOCKS_NODE_PATH
    ? [process.env.BLOCKS_NODE_PATH]
    : [
        process.execPath,
        ...(process.env.PATH ?? '').split(delimiter).filter(Boolean)
          .map((directory) => join(directory, executableName)),
        '/usr/local/bin/node',
        '/opt/homebrew/opt/node@24/bin/node',
        '/usr/local/opt/node@24/bin/node',
      ];

  for (const executable of new Set(candidates)) {
    const probe = spawnSync(executable, ['--version'], { encoding: 'utf8', timeout: 3000 });
    const version = probe.stdout?.trim() ?? '';
    const match = /^v24\.(\d+)\.(\d+)$/.exec(version);
    if (probe.status === 0 && match && Number(match[1]) >= 11) {
      return { executable, version };
    }
  }

  throw new Error('Node.js 24.11.0 or later within Node 24 is required. Activate Node 24 or set BLOCKS_NODE_PATH to its executable.');
}

export function createRuntimeEnvironment(executable) {
  return {
    ...process.env,
    PATH: `${dirname(executable)}${delimiter}${process.env.PATH ?? ''}`,
  };
}
