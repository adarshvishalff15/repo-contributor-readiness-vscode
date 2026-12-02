import { LicenseChoiceId, TemplateDefinition, TemplateRenderOptions } from '../types';

export interface LicenseMetadata {
  id: LicenseChoiceId;
  title: string;
  summary: string;
  spdxUrl: string;
}

export const SUPPORTED_LICENSES: readonly LicenseMetadata[] = [
  {
    id: 'MIT',
    title: 'MIT License',
    summary: 'Short permissive license requiring preservation of copyright and license notices.',
    spdxUrl: 'https://spdx.org/licenses/MIT.html',
  },
  {
    id: 'Apache-2.0',
    title: 'Apache License 2.0',
    summary: 'Permissive license with explicit patent grant and notice preservation requirements.',
    spdxUrl: 'https://spdx.org/licenses/Apache-2.0.html',
  },
  {
    id: 'BSD-3-Clause',
    title: 'BSD 3-Clause License',
    summary: 'Permissive license prohibiting unauthorized endorsement using contributor names.',
    spdxUrl: 'https://spdx.org/licenses/BSD-3-Clause.html',
  },
];

export function renderLicenseNotice(choice: LicenseChoiceId, workspaceName: string): string {
  const meta = SUPPORTED_LICENSES.find((item) => item.id === choice);
  if (!meta) {
    throw new Error(`Unsupported license selection: ${String(choice)}`);
  }

  return [
    `SPDX-License-Identifier: ${meta.id}`,
    '',
    `Project: ${workspaceName || '<PROJECT_NAME>'}`,
    'Copyright (c) <YEAR> <COPYRIGHT_HOLDER>',
    '',
    `Selected License: ${meta.title} (${meta.id})`,
    `Summary: ${meta.summary}`,
    '',
    'ACTION REQUIRED BEFORE PUBLIC RELEASE:',
    `1. Review the official ${meta.id} license terms at: ${meta.spdxUrl}`,
    '2. Replace <YEAR> and <COPYRIGHT_HOLDER> with your legal copyright information.',
    `3. Paste the complete canonical ${meta.id} license text into this LICENSE file so automated license detectors and downstream package tools recognize it accurately.`,
    '',
    'Note: RepoReady never provides legal advice or automatically chooses a license.',
    '',
  ].join('\n');
}

export const licenseTemplate: TemplateDefinition = {
  id: 'license',
  title: 'LICENSE (Requires explicit choice)',
  description: 'Deliberate license selection starter notice; owner must choose and review license terms.',
  defaultRelativePath: 'LICENSE',
  requiresExplicitLicenseChoice: true,
  requiresConfirmationNotice:
    'Choosing a license is a legal decision. RepoReady never selects one automatically and does not provide legal advice.',
  render(options: TemplateRenderOptions) {
    if (!options.licenseChoice) {
      throw new Error(
        'Explicit licenseChoice is required before generating a LICENSE file. RepoReady never auto-selects a license.'
      );
    }

    return {
      relativePath: 'LICENSE',
      content: renderLicenseNotice(options.licenseChoice, options.workspaceName),
      notes: [
        `Selected ${options.licenseChoice}. Replace <YEAR> and <COPYRIGHT_HOLDER> and insert the complete official license text after legal review.`,
      ],
    };
  },
};
