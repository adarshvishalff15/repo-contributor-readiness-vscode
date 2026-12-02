import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { developmentRules } from '../../core/rules/developmentRules';
import { MemoryFileSystem } from '../helpers/memoryFs';

async function auditDev(files: Record<string, string>) {
  const engine = new AuditEngine(developmentRules);
  return engine.audit(new MemoryFileSystem(files), 'dev-repo', 'file:///dev-repo');
}

describe('Development & maintenance rules (DEV-001..DEV-006)', () => {
  it('detects Rust inline #[cfg(test)] tests without requiring a tests/ folder', async () => {
    const res = await auditDev({
      '.gitignore': 'target/\n',
      'Cargo.toml': '[package]\nname = "demo"\nversion = "0.1.0"',
      'Cargo.lock': '# lockfile',
      'CHANGELOG.md': '# Changelog\n\n## 0.1.0\n\n- Initial release.',
      '.github/workflows/ci.yml': 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: cargo test',
      'src/lib.rs': 'pub fn one() -> i32 { 1 }\n#[cfg(test)]\nmod tests { #[test] fn ok() { assert_eq!(1, 1); } }',
    });

    for (const f of res.findings) {
      expect(f.status).toBe('PASS');
    }
  });

  it('reports NEEDS REVIEW with uncertainty when test scripts exist without visible test files', async () => {
    const res = await auditDev({
      '.gitignore': 'node_modules/\n',
      'package.json': JSON.stringify({
        name: 'custom-test-layout',
        scripts: { test: 'node scripts/custom-runner.mjs' },
        dependencies: { kleur: '^4.1.5' },
      }),
      'src/index.ts': 'export const ok = true;',
    });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    expect(byId.get('DEV-002')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('DEV-002')?.explanation).toContain('references tests');
    expect(byId.get('DEV-005')?.status).toBe('MISSING');
    expect(byId.get('DEV-006')?.status).toBe('PASS');
  });

  it('marks dependency lockfile NOT APPLICABLE for zero-dependency Node.js or C++ projects', async () => {
    const nodeNoDeps = await auditDev({
      'package.json': JSON.stringify({ name: 'zero-deps', version: '1.0.0' }),
      'index.js': 'module.exports = 1;',
    });
    expect(nodeNoDeps.findings.find((f) => f.ruleId === 'DEV-005')?.status).toBe('NOT APPLICABLE');

    const cppRepo = await auditDev({
      'CMakeLists.txt': 'cmake_minimum_required(VERSION 3.20)\nproject(demo)',
      'src/main.cpp': 'int main() { return 0; }',
    });
    expect(cppRepo.findings.find((f) => f.ruleId === 'DEV-005')?.status).toBe('NOT APPLICABLE');
    expect(cppRepo.findings.find((f) => f.ruleId === 'DEV-006')?.status).toBe('PASS');
  });
});
