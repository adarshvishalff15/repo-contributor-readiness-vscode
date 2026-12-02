import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { documentationRules } from '../../core/rules/documentationRules';
import { MemoryFileSystem } from '../helpers/memoryFs';

async function auditDocs(files: Record<string, string>) {
  const engine = new AuditEngine(documentationRules);
  return engine.audit(new MemoryFileSystem(files), 'doc-repo', 'file:///doc-repo');
}

describe('Documentation rules (DOC-001..DOC-007)', () => {
  it('flags all required documentation missing when README is absent', async () => {
    const res = await auditDocs({ 'src/index.ts': 'export const a = 1;' });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    expect(byId.get('DOC-001')?.status).toBe('MISSING');
    expect(byId.get('DOC-001')?.scaffoldAvailable).toBe(true);
    expect(byId.get('DOC-001')?.templateId).toBe('readme');
    expect(byId.get('DOC-002')?.status).toBe('MISSING');
    expect(byId.get('DOC-003')?.status).toBe('MISSING');
    expect(byId.get('DOC-004')?.status).toBe('MISSING');
    expect(byId.get('DOC-005')?.status).toBe('NOT APPLICABLE');
    expect(byId.get('DOC-006')?.status).toBe('MISSING');
    expect(byId.get('DOC-007')?.status).toBe('MISSING');
  });

  it('passes complete documentation and ignores fenced # comments as headings', async () => {
    const res = await auditDocs({
      'package.json': '{"name":"demo","bin":{"demo":"./cli.js"}}',
      'README.md': [
        '# Demo CLI',
        '',
        'A focused command-line utility that validates configuration schemas offline.',
        '',
        '## Installation',
        '',
        '```sh',
        '# this comment inside a fence should not be parsed as a heading',
        'npm install -g demo-cli',
        '```',
        '',
        '## Usage',
        '',
        '```sh',
        'demo --check config.json',
        '```',
        '',
        '## Configuration',
        '',
        'Set `DEMO_STRICT=1` to enable strict validation.',
        '',
        '## Development and Testing',
        '',
        'Run `npm test` to execute unit checks.',
        '',
        '## Community',
        '',
        'See [CONTRIBUTING.md](CONTRIBUTING.md) and [SUPPORT.md](SUPPORT.md).',
      ].join('\n'),
    });

    for (const f of res.findings) {
      expect(f.status).toBe('PASS');
    }
  });

  it('marks non-code generic repos NOT APPLICABLE for DOC-006 and placeholder headings NEEDS REVIEW', async () => {
    const res = await auditDocs({
      'README.md': '# Handbook\n\nA community handbook with curated references for maintainers.\n\n## Installation\n\nTBD\n\n## Usage\n\nComing soon',
    });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    expect(byId.get('DOC-001')?.status).toBe('PASS');
    expect(byId.get('DOC-002')?.status).toBe('PASS');
    expect(byId.get('DOC-003')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('DOC-004')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('DOC-006')?.status).toBe('NOT APPLICABLE');
  });
});
