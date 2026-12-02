import { EcosystemType, TemplateDefinition, TemplateRenderOptions } from '../types';

function getEcosystemCommands(ecosystem: EcosystemType): {
  install: string;
  test: string;
  prerequisites: string;
} {
  switch (ecosystem) {
    case 'node-ts':
      return {
        prerequisites: '- Node.js (specify supported LTS version)\n- npm / pnpm / yarn',
        install: 'npm install',
        test: 'npm test',
      };
    case 'python':
      return {
        prerequisites: '- Python (specify supported 3.x version)\n- pip / uv / poetry',
        install: 'python -m venv .venv && pip install -e ".[dev]"',
        test: 'pytest',
      };
    case 'java':
      return {
        prerequisites: '- JDK (specify supported LTS version)\n- Gradle or Maven',
        install: './gradlew build  # or: mvn verify',
        test: './gradlew test   # or: mvn test',
      };
    case 'kotlin-android':
      return {
        prerequisites: '- JDK 17+\n- Android SDK / Android Studio',
        install: './gradlew assembleDebug',
        test: './gradlew testDebugUnitTest',
      };
    case 'rust':
      return {
        prerequisites: '- Rust toolchain (rustup / cargo)',
        install: 'cargo build',
        test: 'cargo test',
      };
    case 'go':
      return {
        prerequisites: '- Go (specify minimum version from go.mod)',
        install: 'go mod download',
        test: 'go test ./...',
      };
    case 'dotnet':
      return {
        prerequisites: '- .NET SDK (specify supported version)',
        install: 'dotnet restore',
        test: 'dotnet test',
      };
    case 'flutter-dart':
      return {
        prerequisites: '- Flutter / Dart SDK',
        install: 'flutter pub get  # or: dart pub get',
        test: 'flutter test     # or: dart test',
      };
    case 'cpp':
      return {
        prerequisites: '- C/C++ compiler and CMake / Make',
        install: 'cmake -B build && cmake --build build',
        test: 'ctest --test-dir build --output-on-failure',
      };
    case 'generic':
      return {
        prerequisites: '- <LIST_REQUIRED_TOOLS_OR_RUNTIMES>',
        install: '<INSTALL_OR_SETUP_COMMAND>',
        test: '<TEST_OR_VERIFICATION_COMMAND>',
      };
  }
}

export const readmeTemplate: TemplateDefinition = {
  id: 'readme',
  title: 'README.md (Starter)',
  description: 'Starter README covering purpose, setup, usage, development, and community links.',
  defaultRelativePath: 'README.md',
  render(options: TemplateRenderOptions) {
    const cmds = getEcosystemCommands(options.ecosystem);
    const projectName = options.workspaceName || '<PROJECT_NAME>';
    const content = `# ${projectName}

<PROJECT_DESCRIPTION_AND_PURPOSE>

## Features

- <KEY_FEATURE_1>
- <KEY_FEATURE_2>

## Prerequisites

${cmds.prerequisites}

## Installation

\`\`\`sh
${cmds.install}
\`\`\`

## Usage

\`\`\`sh
<USAGE_EXAMPLE_COMMAND_OR_SNIPPET>
\`\`\`

## Configuration

<DOCUMENT_ENV_VARS_OR_SETTINGS_OR_REMOVE_IF_NOT_APPLICABLE>

## Development and Testing

\`\`\`sh
${cmds.test}
\`\`\`

## Contributing and Support

- Contributions: See [CONTRIBUTING.md](CONTRIBUTING.md)
- Support: See [SUPPORT.md](SUPPORT.md)
- Security: See [SECURITY.md](SECURITY.md)
- License: See [LICENSE](LICENSE)
`;

    return {
      relativePath: 'README.md',
      content,
      notes: [
        'Replace <PROJECT_DESCRIPTION_AND_PURPOSE>, <USAGE_EXAMPLE_COMMAND_OR_SNIPPET>, and configuration placeholders with real details.',
      ],
    };
  },
};

export const contributingTemplate: TemplateDefinition = {
  id: 'contributing',
  title: 'CONTRIBUTING.md',
  description: 'Starter contribution guide explaining issue reporting, local verification, and PR review.',
  defaultRelativePath: 'CONTRIBUTING.md',
  render(options: TemplateRenderOptions) {
    const cmds = getEcosystemCommands(options.ecosystem);
    const projectName = options.workspaceName || '<PROJECT_NAME>';
    const content = `# Contributing to ${projectName}

Thank you for considering contributing to ${projectName}.

## Before You Start

- Review existing issues and pull requests to avoid duplicate work.
- For major design changes, open an issue first to discuss scope and approach.
- Please follow the project's community standards if a Code of Conduct is present.

## Local Development Setup

${cmds.prerequisites}

1. Fork and clone the repository.
2. Create a feature or fix branch from the default branch.
3. Install dependencies and run local verification:

\`\`\`sh
${cmds.install}
${cmds.test}
\`\`\`

## Pull Request Checklist

- Keep changes focused and well-scoped.
- Add or update automated tests for behavioral changes where applicable.
- Update documentation when changing user-facing options or workflows.
- Verify local checks pass before marking the pull request ready for review.

## Questions

See [SUPPORT.md](SUPPORT.md) or open a discussion/issue in the project tracker at <REPOSITORY_URL>.
`;

    return {
      relativePath: 'CONTRIBUTING.md',
      content,
      notes: ['Verify build/test commands and replace <REPOSITORY_URL> before committing.'],
    };
  },
};

export const securityTemplate: TemplateDefinition = {
  id: 'security',
  title: 'SECURITY.md',
  description: 'Starter private vulnerability disclosure guide with explicit contact placeholders.',
  defaultRelativePath: 'SECURITY.md',
  render(options: TemplateRenderOptions) {
    const projectName = options.workspaceName || '<PROJECT_NAME>';
    const content = `# Security Policy for ${projectName}

## Reporting a Vulnerability

Please do **not** report suspected security vulnerabilities in public issues or pull requests.

Instead, report them privately through one of the channels below:

- Private security advisory: <PRIVATE_SECURITY_ADVISORY_URL>
- Maintainer security contact: <SECURITY_CONTACT_EMAIL_OR_CHANNEL>

When reporting, please include:

- A clear description of the issue and affected component or version.
- Minimal steps to reproduce the behavior.
- Any relevant logs, environment details, or suggested mitigation.

## Supported Versions

Update this table to reflect the versions actively receiving fixes:

| Version | Supported |
| ------- | --------- |
| <CURRENT_VERSION> | Yes |

## Disclosure Expectations

<DESCRIBE_MAINTAINER_COORDINATED_DISCLOSURE_PROCESS_WITHOUT_UNREALISTIC_PROMISES>
`;

    return {
      relativePath: 'SECURITY.md',
      content,
      notes: [
        'You MUST fill in a real private contact method or advisory channel before publishing.',
        'RepoReady does not invent response times or security guarantees.',
      ],
    };
  },
};

export const supportTemplate: TemplateDefinition = {
  id: 'support',
  title: 'SUPPORT.md',
  description: 'Starter user support guide pointing to documentation and question channels without SLA promises.',
  defaultRelativePath: 'SUPPORT.md',
  render(options: TemplateRenderOptions) {
    const projectName = options.workspaceName || '<PROJECT_NAME>';
    const content = `# Support for ${projectName}

## Where to Look First

1. Check [README.md](README.md) for installation, usage, and configuration details.
2. Search existing issues or discussions at <REPOSITORY_URL> to see if your question has already been answered.

## Asking Questions

- General questions and usage help: <DISCUSSIONS_OR_COMMUNITY_LINK>
- Bug reports and reproducible defects: <ISSUE_TRACKER_LINK>
- Security concerns: See [SECURITY.md](SECURITY.md)

## Maintainer Availability

This project is maintained on a best-effort basis unless explicitly stated otherwise by the maintainers at <MAINTAINER_SUPPORT_NOTES>.
`;

    return {
      relativePath: 'SUPPORT.md',
      content,
      notes: [
        'Replace <REPOSITORY_URL>, <DISCUSSIONS_OR_COMMUNITY_LINK>, and <ISSUE_TRACKER_LINK> with real links.',
      ],
    };
  },
};
