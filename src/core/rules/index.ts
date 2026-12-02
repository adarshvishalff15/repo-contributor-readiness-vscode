import { AuditRule } from '../types';
import { developmentRules } from './developmentRules';
import { documentationRules } from './documentationRules';
import { githubRules } from './githubRules';
import { hygieneRules } from './hygieneRules';
import { legalCommunityRules } from './legalCommunityRules';

export const ALL_AUDIT_RULES: readonly AuditRule[] = [
  ...documentationRules,
  ...legalCommunityRules,
  ...githubRules,
  ...developmentRules,
  ...hygieneRules,
];
