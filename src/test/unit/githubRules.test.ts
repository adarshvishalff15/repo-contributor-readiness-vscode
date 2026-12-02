import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { githubRules } from '../../core/rules/githubRules';
import { MemoryFileSystem } from '../helpers/memoryFs';

async function auditGithub(files: Record<string, string>) {
  const engine = new AuditEngine(githubRules);
  return engine.audit(new MemoryFileSystem(files), 'gh-repo', 'file:///gh-repo');
}

describe('GitHub collaboration rules (GHB-001..GHB-007)', () => {
  it('recognizes PR templates in docs/ and issue templates under .github/ISSUE_TEMPLATE/', async () => {
    const res = await auditGithub({
      'docs/pull_request_template.md': '## Summary\n\nExplain changes and test verification steps.',
      '.github/ISSUE_TEMPLATE/config.yml': 'blank_issues_enabled: false\ncontact_links:\n  - name: Discussions\n    url: https://example.org/discussions',
      '.github/ISSUE_TEMPLATE/bug_report.yml': 'name: Bug Report\ndescription: File a bug\nbody:\n  - type: textarea\n    id: repro',
      '.github/ISSUE_TEMPLATE/feature_request.yml': 'name: Feature Request\ndescription: Propose an idea\nbody:\n  - type: textarea\n    id: idea',
      '.github/FUNDING.yml': 'github: [example-maintainer]',
    });

    for (const f of res.findings) {
      expect(f.status).toBe('PASS');
    }
  });

  it('marks optional FUNDING.yml and Discussions NOT APPLICABLE when absent', async () => {
    const res = await auditGithub({ 'README.md': '# Minimal repo' });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    expect(byId.get('GHB-001')?.status).toBe('MISSING');
    expect(byId.get('GHB-002')?.status).toBe('MISSING');
    expect(byId.get('GHB-003')?.status).toBe('MISSING');
    expect(byId.get('GHB-003')?.templateId).toBe('pr_template');
    expect(byId.get('GHB-004')?.status).toBe('MISSING');
    expect(byId.get('GHB-004')?.templateId).toBe('bug_report');
    expect(byId.get('GHB-005')?.status).toBe('MISSING');
    expect(byId.get('GHB-005')?.templateId).toBe('feature_request');
    expect(byId.get('GHB-006')?.status).toBe('NOT APPLICABLE');
    expect(byId.get('GHB-007')?.status).toBe('NOT APPLICABLE');
  });
});
