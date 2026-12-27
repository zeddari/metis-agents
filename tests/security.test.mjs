import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('1. Anti-IP-Leak: zero proprietary agent instructions or secret files in public repo', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'agents')), false, 'agents/ folder must NEVER be in public repo');
  assert.equal(fs.existsSync(path.join(ROOT, 'server')), false, 'server/ folder must NEVER be in public repo');
  assert.equal(fs.existsSync(path.join(ROOT, 'cloudflare')), false, 'cloudflare/ folder must NEVER be in public repo');
  assert.equal(fs.existsSync(path.join(ROOT, '.env')), false, '.env must NEVER be in public repo');

  const dir = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'public-directory.json'), 'utf8'));
  assert.ok(dir.total_agents >= 26, 'Expected at least 26 agents in public directory');
  for (const ag of dir.agents) {
    assert.equal(ag.instructions, undefined, `Secret instructions leaked in public-directory.json for ${ag.id}`);
  }
});

test('2. Brand purity: zero legacy brand string anywhere in public repo', () => {
  const forbidden = new RegExp(['p', 'o', 'd', 'y'].join(''), 'i');
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules' || /\.(png|jpg|svg)$/i.test(e.name)) continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) {
        assert.equal(forbidden.test(fs.readFileSync(full, 'utf8')), false, `Forbidden string in ${full}`);
      }
    }
  };
  walk(ROOT);
});
