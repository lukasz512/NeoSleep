// CORE-710: skill descriptions load into every session, so they get a budget.
// Also checks the frontmatter name and that every delegation target exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
export const TOTAL_LIMIT = 6000;
export const PER_SKILL_LIMIT = 400;

const skills = readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(ROOT, d.name, 'SKILL.md')))
  .map((d) => {
    const text = readFileSync(join(ROOT, d.name, 'SKILL.md'), 'utf8');
    const fm = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
    return {
      folder: d.name,
      text,
      name: /^name:\s*(.+)$/m.exec(fm)?.[1].trim(),
      description: /^description:\s*(.+)$/m.exec(fm)?.[1].trim() ?? '',
    };
  });

test('skills-budget: at least one skill is found', () => {
  assert.ok(skills.length > 0);
});

test('@CORE-710 AC2 skills-budget: frontmatter name equals the folder name', () => {
  for (const s of skills) assert.equal(s.name, s.folder, `${s.folder}: name must equal folder`);
});

test(`@CORE-710 AC2 skills-budget: each description is at most ${PER_SKILL_LIMIT} chars`, () => {
  for (const s of skills) {
    assert.ok(s.description.length > 0, `${s.folder}: description is missing`);
    assert.ok(s.description.length <= PER_SKILL_LIMIT, `${s.folder}: ${s.description.length} chars`);
  }
});

test(`@CORE-710 AC2 skills-budget: total description chars are at most ${TOTAL_LIMIT}`, () => {
  const total = skills.reduce((n, s) => n + s.description.length, 0);
  assert.ok(total <= TOTAL_LIMIT, `total ${total} chars over ${skills.length} skills`);
});

test('skills-budget: delegation targets exist', () => {
  const names = new Set(skills.map((s) => s.folder));
  for (const s of skills) {
    const section = /## Delegation([\s\S]*?)(\n## |$)/.exec(s.text)?.[1] ?? '';
    for (const m of section.matchAll(/`\/([a-z][a-z0-9-]*)/g)) {
      assert.ok(names.has(m[1]), `${s.folder}: delegates to missing skill /${m[1]}`);
    }
  }
});

test('@CORE-710 AC3 skills-budget: lens agents are read-only and named after their file', () => {
  const dir = join(ROOT, '..', 'agents');
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
  assert.ok(files.length >= 5, 'five lens agents expected');
  for (const f of files) {
    const fm = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(dir, f), 'utf8'))?.[1] ?? '';
    assert.equal(/^name:\s*(.+)$/m.exec(fm)?.[1].trim(), f.replace(/\.md$/, ''));
    const tools = /^tools:\s*(.+)$/m.exec(fm)?.[1] ?? '';
    assert.ok(tools && !/\b(Edit|Write|Bash|NotebookEdit)\b/.test(tools), `${f}: tools must be read-only`);
  }
});

test('@CORE-710 AC1 skills-budget: no video skill is installed in the repo', () => {
  for (const s of skills) assert.ok(!/^(remotion-|captions$|cartoon-3d-short$|minecraft-)/.test(s.folder), s.folder);
});

test('@CORE-710 AC4 skills-budget: enrich-user-story names every lens agent and routes to real skills', () => {
  const enrich = skills.find((s) => s.folder === 'enrich-user-story').text;
  for (const l of ['user', 'client', 'patient', 'platform', 'compliance']) {
    assert.ok(enrich.includes(`lens-${l}`), `lens-${l} not named`);
    assert.ok(existsSync(join(ROOT, '..', 'agents', `lens-${l}.md`)));
  }
  const table = /## Auto-routing([\s\S]*?)\n## /.exec(enrich)?.[1] ?? '';
  const targets = [...table.matchAll(/\`\/([a-z][a-z0-9-]*)/g)].map((m) => m[1]);
  assert.ok(targets.length >= 4);
  const names = new Set(skills.map((s) => s.folder));
  for (const x of targets) assert.ok(names.has(x), `routes to missing /${x}`);
});
