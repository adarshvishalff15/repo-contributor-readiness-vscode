import { TemplateDefinition, TemplateId } from '../types';
import {
  contributingTemplate,
  readmeTemplate,
  securityTemplate,
  supportTemplate,
} from './communityTemplates';
import {
  bugReportTemplate,
  ciWorkflowTemplate,
  featureRequestTemplate,
  prTemplate,
} from './githubTemplates';
import { gitignoreTemplate } from './ignoreTemplates';
import { licenseTemplate } from './licenseTemplates';

export const ALL_TEMPLATES: readonly TemplateDefinition[] = [
  readmeTemplate,
  contributingTemplate,
  securityTemplate,
  supportTemplate,
  gitignoreTemplate,
  bugReportTemplate,
  featureRequestTemplate,
  prTemplate,
  ciWorkflowTemplate,
  licenseTemplate,
];

const TEMPLATE_MAP = new Map<TemplateId, TemplateDefinition>(
  ALL_TEMPLATES.map((tpl) => [tpl.id, tpl])
);

export class TemplateRegistry {
  listAll(): readonly TemplateDefinition[] {
    return ALL_TEMPLATES;
  }

  getById(id: TemplateId): TemplateDefinition | undefined {
    return TEMPLATE_MAP.get(id);
  }
}

export { SUPPORTED_LICENSES, renderLicenseNotice } from './licenseTemplates';
