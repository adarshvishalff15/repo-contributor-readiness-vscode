import { describe, expect, it } from 'vitest';
import { SafeFileGenerator } from '../../core/fileGenerator';
import { TemplateRegistry } from '../../core/templates';
import { EcosystemType, TemplateRenderOptions } from '../../core/types';
import { MemoryFileSystem } from '../helpers/memoryFs';

describe('TemplateRegistry & SafeFileGenerator', () => {
  const registry = new TemplateRegistry();
  const generator = new SafeFileGenerator(registry);

  it('requires explicit licenseChoice and never auto-selects a license', () => {
    const licTpl = registry.getById('license')!;
    expect(() =>
      licTpl.render({
        workspaceName: 'sample',
        ecosystem: 'node-ts',
        detectedEcosystems: ['node-ts'],
      })
    ).toThrow(/licenseChoice/i);

    const rendered = licTpl.render({
      workspaceName: 'sample',
      ecosystem: 'node-ts',
      detectedEcosystems: ['node-ts'],
      licenseChoice: 'MIT',
    });
    expect(rendered.content).toContain('SPDX-License-Identifier: MIT');
    expect(rendered.content).toContain('<YEAR> <COPYRIGHT_HOLDER>');
  });

  it('never generates release publishing, production deployment, secret exposure, or fabricated contact promises', () => {
    const ecosystems: EcosystemType[] = [
      'node-ts',
      'python',
      'java',
      'kotlin-android',
      'cpp',
      'rust',
      'go',
      'dotnet',
      'flutter-dart',
      'generic',
    ];

    for (const eco of ecosystems) {
      const opts: TemplateRenderOptions = {
        workspaceName: 'audit-target',
        ecosystem: eco,
        detectedEcosystems: [eco],
        licenseChoice: 'Apache-2.0',
      };
      for (const tpl of registry.listAll()) {
        const rendered = tpl.render(opts);
        expect(rendered.content).not.toMatch(/\$\{\{\s*secrets\./i);
        expect(rendered.content).not.toMatch(/\b(gh release|npm publish|twine upload|deploy)\b/i);
        expect(rendered.content).not.toMatch(/\b24 hours\b|\b48 hours\b|@gmail\.com|@example\.com/i);
      }
    }
  });

  it('never overwrites existing files, respects dry-run and user cancellation, and handles read-only errors', async () => {
    const fs = new MemoryFileSystem({
      'SECURITY.md': '# Existing custom security policy — DO NOT OVERWRITE\n',
    });

    const opts: TemplateRenderOptions = {
      workspaceName: 'safe-repo',
      ecosystem: 'node-ts',
      detectedEcosystems: ['node-ts'],
    };

    const previews = await generator.buildPreviews(fs, [
      { templateId: 'security', options: opts },
      { templateId: 'contributing', options: opts },
      { templateId: 'support', options: opts },
    ]);

    expect(previews.find((p) => p.relativePath === 'SECURITY.md')?.alreadyExists).toBe(true);
    expect(previews.find((p) => p.relativePath === 'CONTRIBUTING.md')?.alreadyExists).toBe(false);

    // 1. Dry-run writes nothing
    const dryRunOutcomes = await generator.apply(fs, previews, { confirmed: true, dryRun: true });
    expect(dryRunOutcomes.some((o) => o.status === 'created')).toBe(false);
    expect(fs.writtenPaths).toEqual([]);

    // 2. Cancellation (confirmed: false) writes nothing
    const cancelOutcomes = await generator.apply(fs, previews, { confirmed: false });
    expect(cancelOutcomes.every((o) => o.status === 'cancelled')).toBe(true);
    expect(fs.writtenPaths).toEqual([]);

    // 3. Confirmed write creates only missing files and preserves existing SECURITY.md
    const writeOutcomes = await generator.apply(fs, previews, { confirmed: true });
    expect(writeOutcomes.find((o) => o.relativePath === 'SECURITY.md')?.status).toBe('skipped-existing');
    expect(writeOutcomes.find((o) => o.relativePath === 'CONTRIBUTING.md')?.status).toBe('created');
    expect(writeOutcomes.find((o) => o.relativePath === 'SUPPORT.md')?.status).toBe('created');
    expect(fs.getFile('SECURITY.md')).toBe('# Existing custom security policy — DO NOT OVERWRITE\n');

    // 4. Read-only filesystem produces controlled error outcomes
    const roFs = new MemoryFileSystem({});
    roFs.readOnly = true;
    const roPreviews = await generator.buildPreviews(roFs, [
      { templateId: 'gitignore', options: opts },
    ]);
    const roOutcomes = await generator.apply(roFs, roPreviews, { confirmed: true });
    expect(roOutcomes[0]?.status).toBe('error');
    expect(roOutcomes[0]?.message).toContain('read-only');
  });
});
