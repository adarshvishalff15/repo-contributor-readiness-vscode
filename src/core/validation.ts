import { AuditStatus, CategoryId, Finding, Severity } from './types';

const VALID_STATUSES = new Set<AuditStatus>([
  'PASS',
  'MISSING',
  'NEEDS REVIEW',
  'NOT APPLICABLE',
]);

const VALID_SEVERITIES = new Set<Severity>(['high', 'medium', 'low', 'info']);

const VALID_CATEGORIES = new Set<CategoryId>([
  'documentation',
  'communityGuidance',
  'contributorExperience',
  'maintenanceAutomation',
  'repositoryHygiene',
]);

/**
 * Validates that every finding emitted by the audit engine obeys structural invariants:
 * unique rule IDs, known category/severity/status, non-empty explanation/location/fix,
 * and bounded scoring points.
 */
export function validateFindings(findings: readonly Finding[]): void {
  const seenRuleIds = new Set<string>();

  for (const finding of findings) {
    if (!finding.ruleId || typeof finding.ruleId !== 'string') {
      throw new Error('Finding is missing a valid ruleId.');
    }
    if (seenRuleIds.has(finding.ruleId)) {
      throw new Error(`Duplicate finding ruleId detected: "${finding.ruleId}".`);
    }
    seenRuleIds.add(finding.ruleId);

    if (!VALID_CATEGORIES.has(finding.category)) {
      throw new Error(`Invalid category "${finding.category}" on rule "${finding.ruleId}".`);
    }
    if (!VALID_SEVERITIES.has(finding.severity)) {
      throw new Error(`Invalid severity "${finding.severity}" on rule "${finding.ruleId}".`);
    }
    if (!VALID_STATUSES.has(finding.status)) {
      throw new Error(`Invalid status "${finding.status}" on rule "${finding.ruleId}".`);
    }
    if (!finding.location.trim()) {
      throw new Error(`Finding "${finding.ruleId}" must include a target or existing location.`);
    }
    if (!finding.explanation.trim()) {
      throw new Error(`Finding "${finding.ruleId}" must include an explanation.`);
    }
    if (!finding.suggestedFix.trim()) {
      throw new Error(`Finding "${finding.ruleId}" must include a suggestedFix.`);
    }
    if (!Array.isArray(finding.evidence) || finding.evidence.length === 0) {
      throw new Error(`Finding "${finding.ruleId}" must include exact evidence.`);
    }
    if (finding.pointsAwarded < 0 || finding.maxPoints < 0 || finding.pointsAwarded > finding.maxPoints) {
      throw new Error(
        `Finding "${finding.ruleId}" has out-of-bounds points (${finding.pointsAwarded}/${finding.maxPoints}).`
      );
    }
    if (finding.scaffoldAvailable && !finding.templateId) {
      throw new Error(
        `Finding "${finding.ruleId}" enables scaffoldAvailable without specifying a templateId.`
      );
    }
  }
}
