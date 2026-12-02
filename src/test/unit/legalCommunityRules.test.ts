import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { legalCommunityRules } from '../../core/rules/legalCommunityRules';
import { MemoryFileSystem } from '../helpers/memoryFs';

async function auditLegal(files: Record<string, string>) {
  const engine = new AuditEngine(legalCommunityRules);
  return engine.audit(new MemoryFileSystem(files), 'legal-repo', 'file:///legal-repo');
}

describe('Legal & Community rules (LEG-001..LEG-006)', () => {
  it('flags missing legal/community files and notes license must be chosen by owner', async () => {
    const res = await auditLegal({ 'src/index.ts': 'export const ok = true;' });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    const lic = byId.get('LEG-001')!;
    expect(lic.status).toBe('MISSING');
    expect(lic.scaffoldAvailable).toBe(true);
    expect(lic.templateId).toBe('license');
    expect(lic.explanation).toContain('never auto-selects a license');

    expect(byId.get('LEG-002')?.status).toBe('MISSING');
    expect(byId.get('LEG-003')?.status).toBe('MISSING');
    expect(byId.get('LEG-004')?.status).toBe('MISSING');
    expect(byId.get('LEG-005')?.status).toBe('MISSING');
    expect(byId.get('LEG-006')?.status).toBe('NOT APPLICABLE');
  });

  it('recognizes LICENSE.txt and flags placeholders in SECURITY.md as NEEDS REVIEW', async () => {
    const res = await auditLegal({
      'LICENSE.txt': 'MIT License — Copyright 2026 Repo Authors. Permission is granted free of charge.',
      'CONTRIBUTING.md': '# Contributing\n\nPlease open an issue before submitting major pull requests.',
      'CODE_OF_CONDUCT.md': '# Code of Conduct\n\nBe respectful and report issues to maintainers via repository advisory channel.',
      'SECURITY.md': '# Security\n\nContact <SECURITY_CONTACT_EMAIL_OR_CHANNEL> to report vulnerabilities.',
      'SUPPORT.md': '# Support\n\nPlease consult README.md and open a GitHub Discussion for usage questions.',
      'src/App.tsx': 'export function App() { return null; }',
    });
    const byId = new Map(res.findings.map((f) => [f.ruleId, f]));

    expect(byId.get('LEG-001')?.status).toBe('PASS');
    expect(byId.get('LEG-001')?.explanation).toContain('does not constitute legal compliance');
    expect(byId.get('LEG-002')?.status).toBe('PASS');
    expect(byId.get('LEG-003')?.status).toBe('PASS');
    expect(byId.get('LEG-004')?.status).toBe('NEEDS REVIEW');
    expect(byId.get('LEG-005')?.status).toBe('PASS');
    // UI signals exist (.tsx), so optional ACCESSIBILITY.md surfaces as info MISSING
    expect(byId.get('LEG-006')?.status).toBe('MISSING');
    expect(byId.get('LEG-006')?.severity).toBe('info');
    expect(byId.get('LEG-006')?.maxPoints).toBe(0);
  });
});
