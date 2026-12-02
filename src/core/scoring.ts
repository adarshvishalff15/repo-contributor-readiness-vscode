import { CATEGORY_LABELS, CATEGORY_ORDER, DEFAULT_SCORING_WEIGHTS, SCORE_DISCLAIMER } from './constants';
import {
  AuditSummaryCounts,
  CategoryId,
  CategoryScore,
  Finding,
  ScoringWeights,
} from './types';

function sanitizeWeight(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function normalizeWeights(weights?: Partial<ScoringWeights>): Record<CategoryId, number> {
  const resolved: Record<CategoryId, number> = {
    documentation: sanitizeWeight(weights?.documentation, DEFAULT_SCORING_WEIGHTS.documentation),
    communityGuidance: sanitizeWeight(weights?.communityGuidance, DEFAULT_SCORING_WEIGHTS.communityGuidance),
    contributorExperience: sanitizeWeight(
      weights?.contributorExperience,
      DEFAULT_SCORING_WEIGHTS.contributorExperience
    ),
    maintenanceAutomation: sanitizeWeight(
      weights?.maintenanceAutomation,
      DEFAULT_SCORING_WEIGHTS.maintenanceAutomation
    ),
    repositoryHygiene: sanitizeWeight(
      weights?.repositoryHygiene,
      DEFAULT_SCORING_WEIGHTS.repositoryHygiene
    ),
  };

  return resolved;
}

export function describeScoreBand(score: number): string {
  if (score >= 85) {
    return 'Strong Contributor Baseline';
  }
  if (score >= 65) {
    return 'Moderate Baseline — Gaps Found';
  }
  if (score >= 40) {
    return 'Early Stage — Key Files Missing';
  }
  return 'Needs Initial Contributor Setup';
}

export class ScoringEngine {
  compute(
    findings: readonly Finding[],
    configuredWeights?: Partial<ScoringWeights>
  ): {
    score: number;
    scoreLabel: string;
    scoreDisclaimer: string;
    categories: CategoryScore[];
    counts: AuditSummaryCounts;
  } {
    const resolvedWeights = normalizeWeights(configuredWeights);

    const grouped = new Map<CategoryId, Finding[]>();
    for (const cat of CATEGORY_ORDER) {
      grouped.set(cat, []);
    }
    for (const finding of findings) {
      const list = grouped.get(finding.category);
      if (list) {
        list.push(finding);
      }
    }

    // Categories with zero applicable maxPoints do not drag down the normalized overall score
    let activeWeightSum = 0;
    const categoryMaxPoints = new Map<CategoryId, number>();
    for (const cat of CATEGORY_ORDER) {
      const catFindings = grouped.get(cat) ?? [];
      const maxPts = catFindings
        .filter((f) => f.status !== 'NOT APPLICABLE')
        .reduce((acc, f) => acc + f.maxPoints, 0);
      categoryMaxPoints.set(cat, maxPts);
      if (maxPts > 0) {
        activeWeightSum += resolvedWeights[cat];
      }
    }

    const categories: CategoryScore[] = CATEGORY_ORDER.map((cat) => {
      const catFindings = grouped.get(cat) ?? [];
      const counts = {
        PASS: 0,
        MISSING: 0,
        'NEEDS REVIEW': 0,
        'NOT APPLICABLE': 0,
      };
      let pointsAwarded = 0;
      let maxPoints = 0;

      for (const f of catFindings) {
        counts[f.status]++;
        if (f.status !== 'NOT APPLICABLE') {
          pointsAwarded += f.pointsAwarded;
          maxPoints += f.maxPoints;
        }
      }

      const percentage =
        maxPoints > 0 ? Math.round((pointsAwarded / maxPoints) * 1000) / 10 : 100;
      const configuredWeight = resolvedWeights[cat];
      const normalizedWeight =
        maxPoints > 0 && activeWeightSum > 0
          ? Math.round((configuredWeight / activeWeightSum) * 1000) / 10
          : 0;
      const weightedContribution =
        maxPoints > 0 && activeWeightSum > 0
          ? Math.round((percentage * (configuredWeight / activeWeightSum)) * 10) / 10
          : 0;

      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        configuredWeight,
        normalizedWeight,
        pointsAwarded,
        maxPoints,
        percentage,
        weightedContribution,
        counts,
      };
    });

    const rawTotal = categories.reduce((acc, c) => acc + c.weightedContribution, 0);
    const score = Math.max(0, Math.min(100, Math.round(rawTotal)));

    const totalCounts: AuditSummaryCounts = {
      PASS: 0,
      MISSING: 0,
      'NEEDS REVIEW': 0,
      'NOT APPLICABLE': 0,
      total: findings.length,
    };
    for (const f of findings) {
      totalCounts[f.status]++;
    }

    return {
      score,
      scoreLabel: describeScoreBand(score),
      scoreDisclaimer: SCORE_DISCLAIMER,
      categories,
      counts: totalCounts,
    };
  }
}
