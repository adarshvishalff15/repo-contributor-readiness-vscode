# Contributing to RepoReady (Contributor Readiness)

Thank you for your interest in contributing to this VS Code extension.

## Development Principles

- **Local-first and read-only by default:** Never add telemetry, automatic network calls, GitHub OAuth prompts, or repository script execution to the audit engine.
- **Core vs. UI separation:** Keep discovery, ecosystem detection, audit rules, scoring, templates, and report generation independent of the `vscode` API inside `src/core/`.
- **Safe file generation:** Never overwrite existing user files and never emit templates containing fabricated emails, URLs, or support guarantees.

## Prerequisites

- Node.js 22+
- npm 10+
- Visual Studio Code 1.96+ (for Extension Development Host testing)

## Local Setup and Verification

1. Install dependencies:

```sh
npm install
```

2. Run type checking, linting, and unit tests:

```sh
npm run typecheck
npm run lint
npm run test:unit
```

3. Build the production bundle and package a local VSIX:

```sh
npm run build
npx vsce package --no-dependencies
```

4. Launch the Extension Development Host in VS Code (`F5`) using `.vscode/launch.json`.

## Pull Request Expectations

- Describe the motivation and scope of your change clearly.
- Add or update unit tests under `src/test/unit/` for new rules, detectors, or templates.
- Confirm `npm test` and `npm run build` pass before requesting review.
