// docs/launcher.md 测试 6：resolveConfig gives the same absolute paths from any working directory, and keeps
// the environment variable rules main.ts had before it was extracted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { REPO_ROOT as CONFIG_ROOT, resolveConfig, skillsDirOf } from '../src/config.ts';
import { REPO_ROOT } from '../src/main.ts';
import { tempDir } from './helpers.ts';

test('launcher 6: resolveConfig defaults and overrides match the old main.ts rules', () => {
  assert.equal(CONFIG_ROOT, REPO_ROOT);
  const defaults = {
    home: join(homedir(), '.baryc'), port: 4317, dbPath: join(REPO_ROOT, '.tmp', 'baryc.db'),
    registryDir: join(homedir(), '.baryc', 'registry'),
  };
  assert.deepEqual(resolveConfig({}), defaults);
  // Legacy env vars are ignored: no old-name fallback.
  assert.deepEqual(resolveConfig({ ORRERY_HOME: join(tempDir(), 'old'), ORRERY_PORT: '9999', ORRERY_DB: join(tempDir(), 'old.db') }), defaults);
  // Empty values count as unset, as with `||` before.
  assert.deepEqual(resolveConfig({ BARYC_HOME: '', BARYC_PORT: '', BARYC_DB: '' }), defaults);
  const dir = tempDir();
  assert.deepEqual(resolveConfig({
    BARYC_HOME: join(dir, 'h'), BARYC_PORT: '0', BARYC_DB: join(dir, 'x.db'), BARYC_REGISTRY: join(dir, 'registry'),
  }), { home: join(dir, 'h'), port: 0, dbPath: join(dir, 'x.db'), registryDir: join(dir, 'registry') });
  // The shared skills folder (docs/files.md): BARYC_SKILLS_DIR, else ~/.agents/skills; empty counts as unset.
  assert.equal(skillsDirOf({}), join(homedir(), '.agents', 'skills'));
  assert.equal(skillsDirOf({ BARYC_SKILLS_DIR: '' }), join(homedir(), '.agents', 'skills'));
  assert.equal(skillsDirOf({ BARYC_SKILLS_DIR: join(dir, 's') }), join(dir, 's'));
  for (const bad of ['abc', '-1', '1.5']) {
    assert.throws(() => resolveConfig({ BARYC_PORT: bad }), /BARYC_PORT must be a non-negative integer/);
  }
});

test('launcher 6: the working directory and spaces in paths do not change the result', () => {
  const dir = join(tempDir(), 'with space');
  const other = join(dir, 'other cwd');
  mkdirSync(other, { recursive: true });
  const env = { BARYC_HOME: join(dir, 'my home'), BARYC_DB: join(dir, 'data dir', 'o.db') };
  const before = process.cwd();
  try {
    const here = [resolveConfig({}), resolveConfig(env)];
    process.chdir(other);
    assert.deepEqual([resolveConfig({}), resolveConfig(env)], here);
    process.chdir(tmpdir());
    assert.deepEqual([resolveConfig({}), resolveConfig(env)], here);
    for (const c of here) for (const p of [c.home, c.dbPath]) assert.ok(isAbsolute(p), p);
    assert.equal(here[1].home, join(dir, 'my home'));
  } finally {
    process.chdir(before);
  }
});
