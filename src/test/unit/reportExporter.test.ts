import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { MarkdownReportExporter } from '../../core/reportExporter';
import { MemoryFileSystem } from '../helpers/memoryFs';

describe('MarkdownReportExporter', () => {
  it('exports transparent score math, heuristic disclaimer, and multi-workspace sections', async () => {
    const engine = new AuditEngine();
    const r1 = await engine.audit(
      new MemoryFileSystem({ 'package.json': '{"name":"web"}' }),
      'web-app',
      'file:///web-app',
      undefined,
      '2026-12-02T00:00:00.000Z'
    );
    const r2 = await engine.audit(
      new MemoryFileSystem({ 'pyproject.toml': '[project]\nname="api"' }),
      'api-service',
      'file:///api-service',
      undefined,
      '2026-12-02T00:00:00.000Z'
    );

    const md = new MarkdownReportExporter().export([r1, r2]);
    expect(md).toContain('# RepoReady Audit Report — web-app');
    expect(md).toContain('# RepoReady Audit Report — api-service');
    expect(md).toContain('RepoReady heuristic score — not an official GitHub rating.');
    expect(md).toContain('Score Calculation Breakdown');
    expect(md).toContain('Actionable Details');
  });
});
