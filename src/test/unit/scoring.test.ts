import { describe, expect, it } from 'vitest';
import { AuditEngine } from '../../core/auditEngine';
import { SCORE_DISCLAIMER } from '../../core/constants';
import { ScoringEngine } from '../../core/scoring';
import { Finding } from '../../core/types';
import { MemoryFileSystem } from '../helpers/memoryFs';

describe('ScoringEngine', () => {
  it('computes identical deterministic scores across repeated runs', async () => {
    const fs = new MemoryFileSystem({
      'package.json': '{"name":"stable","scripts":{"test":"vitest"}}',
      'README.md': '# Stable\n\nA deterministic score test project.\n\n## Installation\n\nRun `npm install`.\n\n## Usage\n\nRun `npm start`.\n\n## Development\n\nRun `npm test`.',
      'tests/basic.test.ts': 'test("ok", () => {})',
      '.gitignore': 'node_modules/\n',
    });
    const engine = new AuditEngine();
    const fixedTime = '2026-12-02T00:00:00.000Z';

    const r1 = await engine.audit(fs, 'stable', 'file:///stable', undefined, fixedTime);
    const r2 = await engine.audit(fs, 'stable', 'file:///stable', undefined, fixedTime);

    expect(r1).toEqual(r2);
    expect(r1.scoreDisclaimer).toBe(SCORE_DISCLAIMER);
    expect(r1.score).toBeGreaterThanOrEqual(0);
    expect(r1.score).toBeLessThanOrEqual(100);
  });

  it('scores an empty repository at 0 without crashing', async () => {
    const engine = new AuditEngine();
    const res = await engine.audit(new MemoryFileSystem({}), 'empty', 'file:///empty');

    expect(res.score).toBe(0);
    expect(res.scoreDisclaimer).toBe('RepoReady heuristic score — not an official GitHub rating.');
  });

  it('re-normalizes weights accurately when custom weights are supplied or categories are N/A', () => {
    const scorer = new ScoringEngine();
    const findings: Finding[] = [
      {
        ruleId: 'DOC-1',
        title: 'Doc check',
        category: 'documentation',
        severity: 'high',
        status: 'PASS',
        evidence: ['ok'],
        location: 'README.md',
        explanation: 'ok',
        suggestedFix: 'none',
        scaffoldAvailable: false,
        pointsAwarded: 10,
        maxPoints: 10,
      },
      {
        ruleId: 'LEG-1',
        title: 'Legal check',
        category: 'communityGuidance',
        severity: 'high',
        status: 'MISSING',
        evidence: ['missing'],
        location: 'LICENSE',
        explanation: 'missing',
        suggestedFix: 'add',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 10,
      },
      {
        ruleId: 'HYG-1',
        title: 'Hygiene N/A',
        category: 'repositoryHygiene',
        severity: 'info',
        status: 'NOT APPLICABLE',
        evidence: ['na'],
        location: '.',
        explanation: 'na',
        suggestedFix: 'none',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 10,
      },
    ];

    const computed = scorer.compute(findings, {
      documentation: 75,
      communityGuidance: 25,
      contributorExperience: 0,
      maintenanceAutomation: 0,
      repositoryHygiene: 50, // has only N/A rule, so excluded from activeWeightSum
    });

    expect(computed.score).toBe(75);
  });
});
