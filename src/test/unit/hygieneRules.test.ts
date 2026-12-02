import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { hygieneRules } from '../../core/rules/hygieneRules';
import { MemoryFileSystem } from '../helpers/memoryFs';

async function auditHygiene(files: Record<string, string>) {
  const engine = new AuditEngine(hygieneRules);
  return engine.audit(new MemoryFileSystem(files), 'hygiene-repo', 'file:///hygiene-repo');
}

describe('Repository hygiene rules (HYG-001..HYG-005)', () => {
  it('flags empty README sections, TODO placeholders, unignored build folders, and duplicate templates', async () => {
    const res = await auditHygiene({
      'package.json': '{"name":"messy"}',
      'src/index.ts': 'export const a = 1;',
      'README.md': '# Messy Repo\n\nDescription here.\n\n## Installation\n\n## Usage\n\nComing soon',
      'CONTRIBUTING.md': '# Contributing\n\nTODO: document tests.',
      '.github/CONTRIBUTING.md': '# Duplicate contributing',
      '.github/ISSUE_TEMPLATE/bug_report.md': 'name: Bug md',
      '.github/ISSUE_TEMPLATE/bug_report.yml': 'name: Bug yml',
      'dist/app.js': 'console.log("unignored dist");',
      'node_modules/x/index.js': 'module.exports = 1;',
    });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    expect(byId.get('HYG-001')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('HYG-001')?.evidence.join('\n')).toContain('Installation');
    expect(byId.get('HYG-002')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('HYG-002')?.evidence.join('\n')).toContain('CONTRIBUTING.md:3');
    expect(byId.get('HYG-004')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('HYG-004')?.evidence.join('\n')).toContain('dist');
    expect(byId.get('HYG-005')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('HYG-005')?.evidence.join('\n')).toContain('CONTRIBUTING');
    expect(byId.get('HYG-005')?.evidence.join('\n')).toContain('bug_report');
  });

  it('passes HYG-004 when encountered build folders are matched by .gitignore', async () => {
    const res = await auditHygiene({
      '.gitignore': 'node_modules/\ndist/\ncoverage/\n',
      'package.json': '{"name":"clean"}',
      'README.md': '# Clean\n\nA well-organized repository.\n\n## Development\n\nRun `npm test`.',
      'node_modules/a/index.js': '1',
      'dist/index.js': '1',
      'coverage/lcov.info': '1',
    });

    const hyg4 = res.findings.find((f) => f.ruleId === 'HYG-004');
    expect(hyg4?.status).toBe('PASS');
  });
});
