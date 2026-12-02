# RepoReady (Provisional Working Title) — Repository Contributor Readiness for VS Code

> **RepoReady heuristic score — not an official GitHub rating.**
>
> **Developer:** Adarsh Vishal (`adarshvishal18@gmail.com`) · **Publisher ID:** `adarshvishal` · **Extension ID:** `adarshvishal.repo-contributor-readiness`
>
> **Naming notice:** `RepoReady` is used as the provisional working title in commands and UI labels while the package identifier is `repo-contributor-readiness`. Pre-publication checks found existing `repoready` packages/repositories on npm and GitHub (`repoready` CLI on npm; `repoready.app` / `repoready.ai`), while `repo-contributor-readiness` had zero conflicts on npm, GitHub, and Visual Studio Marketplace.

## Problem Being Solved

Open-source maintainers often discover missing documentation, incomplete community policies, unignored build outputs, or missing issue/PR templates only after new contributors hit friction. Checking these conventions manually across multiple repositories and ecosystems is tedious and inconsistent.

**RepoReady** runs inside Visual Studio Code on your local workspace to report what contributor-readiness artifacts exist, what is missing, what needs human review, why each check matters, where files belong, and which starter files can be previewed and created safely.

## Features

- **Activity Bar & Sidebar TreeView:** Displays overall score, heuristic disclaimer, detected project ecosystems, status summary counts, and findings grouped by **Category** or **Severity**.
- **Clickable Findings:** Jump directly to existing files and flagged lines (such as empty README headings or placeholder markers) or launch a starter template preview for missing items.
- **Intelligent Project Detection:** Passively inspects manifests and file layouts (without running scripts) to recognize **Node.js / TypeScript**, **Python**, **Java / Gradle / Maven**, **Kotlin / Android**, **C / C++**, **Rust**, **Go**, **.NET**, **Flutter / Dart**, and **Generic** repositories.
- **Safe File Generation (Preview-First):** Previews starter templates in read-only VS Code tabs, requires explicit confirmation, supports dry-run mode, never overwrites existing files, and requires deliberate owner selection before creating a `LICENSE` starter notice.
- **Native Audit Report & Markdown Export:** Opens a structured Markdown audit report inside VS Code and exports full reports with transparent category weights and rule-level scoring.
- **Multi-Root & Remote Workspace Ready:** Uses `vscode.workspace.fs` and `vscode.Uri.joinPath` so multi-root workspaces and remote workspace URIs work without assuming local filesystem paths.

## Screenshots from Running Extension

### Audit Sidebar and Markdown Report Preview

![RepoReady Audit Sidebar and Markdown Report](screenshots/01-audit-sidebar-and-report.png)

### Severity Grouping and Direct Finding Navigation

![RepoReady Severity Grouping and Finding Navigation](screenshots/02-severity-grouping-and-finding-editor.png)

### Safe Read-Only Starter Template Preview

![RepoReady Safe Template Preview](screenshots/03-safe-template-preview.png)

## Installation and Usage

### Installing from Local VSIX

Build and install the local `.vsix` package in VS Code:

```sh
npm install
npm run build
npx vsce package --no-dependencies
code --install-extension repo-contributor-readiness-0.1.0.vsix
```

Or install directly from the [GitHub Releases](https://github.com/adarshvishalff15/repo-contributor-readiness-vscode/releases) page once released.

### Running from Source (Extension Development Host)

1. Open this folder in VS Code (`1.96.0` or newer).
2. Run `npm install`.
3. Press `F5` (using `.vscode/launch.json`) to open the Extension Development Host with the sample fixture workspace.

### Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) or use the **RepoReady** Activity Bar sidebar toolbar:

- `RepoReady: Audit Workspace` — Scan all open workspace folders and refresh the sidebar, status bar, and report.
- `RepoReady: Refresh Audit` — Re-run the audit on demand.
- `RepoReady: Generate Missing Files` — Select missing starter files, preview them in read-only editor tabs, and optionally write after confirmation (or keep as dry-run).
- `RepoReady: Open Audit Report` — Open the formatted Markdown audit report and live preview.
- `RepoReady: Export Markdown Report` — Save the Markdown audit report to a chosen file path.
- `RepoReady: Toggle Findings Grouping` — Switch sidebar grouping between Category and Severity.

## Supported Checks (31 Rules)

| Category | Rule IDs | Scope |
| --- | --- | --- |
| **Documentation** | `DOC-001` – `DOC-007` | `README.md`, purpose/description, installation, usage examples, configuration (when relevant), development & testing instructions, support/contribution links |
| **Community Guidance** | `LEG-001` – `LEG-006` | `LICENSE` / `LICENSE.txt` (human choice required), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, optional `ACCESSIBILITY.md` |
| **Contributor Experience** | `GHB-001` – `GHB-007` | `.github/ISSUE_TEMPLATE/`, `config.yml`, pull request template (root / `.github/` / `docs/`), bug report form, feature request form, optional `FUNDING.yml`, optional Discussions guidance |
| **Maintenance Automation** | `DEV-001` – `DEV-006` | `.gitignore`, ecosystem-aware test setup/files, `.github/workflows/` CI files, `CHANGELOG.md`, ecosystem-aware lockfiles, project configuration manifests |
| **Repository Hygiene** | `HYG-001` – `HYG-005` | Empty/placeholder README sections, placeholder markers in community docs, missing development instructions, unignored common build outputs, conflicting/duplicate community templates |

### Rule Statuses

- `PASS` — Required file or section was detected with non-trivial content.
- `MISSING` — Expected file or section was not found.
- `NEEDS REVIEW` — File or configuration signal exists, but content appears incomplete, ambiguous, placeholder-filled, or duplicated and requires maintainer judgment.
- `NOT APPLICABLE` — Check does not apply to the detected project type or configuration (excluded from penalty points).

## Scoring Methodology

RepoReady computes a **0–100** transparent heuristic score from the five categories using configurable weights (`repoready.scoringWeights`):

| Category | Default Weight |
| --- | ---: |
| Documentation | 25 |
| Community Guidance | 25 |
| Contributor Experience | 20 |
| Maintenance Automation | 15 |
| Repository Hygiene | 15 |

1. Each applicable rule contributes `pointsAwarded` out of its `maxPoints` (`NOT APPLICABLE` rules are excluded from `maxPoints`).
2. Category percentage = `(pointsAwarded / categoryMaxPoints) * 100`.
3. Categories with `0` applicable points are omitted from `activeWeightSum` so non-applicable checks never penalize a repository.
4. Overall score = `round(sum(categoryPercentage * (categoryWeight / activeWeightSum)))`.

> **RepoReady heuristic score — not an official GitHub rating.** This metric helps maintainers spot missing contributor scaffolding locally and is not a universal quality or compliance standard.

## Privacy Model

- **Local-first execution:** All scanning, scoring, previewing, and file writing happen strictly inside your local VS Code session.
- **No network requests or auth:** No GitHub OAuth, no tokens, no telemetry, no analytics, and no remote scanning endpoints.
- **No repository script execution:** Never runs `npm`, `pytest`, `gradle`, `cargo`, shell scripts, or build tools.
- **Untrusted content boundary:** Repository READMEs, YAML templates, and configuration files are parsed passively as bounded UTF-8 text and are never interpreted as instructions.
- **Non-destructive file handling:** RepoReady never deletes files and never overwrites existing files.

## Configuration

| Setting | Default | Description |
| --- | --- | --- |
| `repoready.excludedDirectories` | `node_modules`, `.git`, `dist`, `build`, `out`, `coverage`, `vendor`, ... | Directory names skipped during scanning. |
| `repoready.includeOptionalChecks` | `true` | Evaluate optional checks (`ACCESSIBILITY.md`, `FUNDING.yml`, Discussions guidance). |
| `repoready.autoRefreshOnFileChange` | `true` | Debounced refresh when relevant documentation or config files change. |
| `repoready.maxDirectoryEntries` | `10000` | Maximum filesystem entries inspected per workspace folder. |
| `repoready.scoringWeights` | `25 / 25 / 20 / 15 / 15` | Per-category weights for the 0–100 heuristic score. |

## Limitations

- **Presence is not quality or compliance:** Detecting `SECURITY.md`, `LICENSE`, tests, or CI files does not verify code security, legal validity, license compatibility, test coverage, or pipeline correctness.
- **Static heuristics:** Non-standard test layouts, monorepo sub-packages beyond `maxDirectoryEntries`, or custom documentation filenames may produce `NEEDS REVIEW` notices requiring human inspection.
- **License starter notices:** Generated `LICENSE` files create an SPDX notice with year/owner placeholders and require the repository owner to select, legally review, and insert the official license text.
- **Public branding notice:** Review whether to retain the provisional `"RepoReady"` label or rename display titles before wide promotion due to existing external projects using `RepoReady`.

## Development & Verification

```sh
npm run typecheck
npm run lint
npm run test:unit
npm run build
npm run compile:tests
npm run test:integration
```

## How to Contribute

- Review [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and pull request guidelines.
- Read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations.
- Report security concerns privately following [SECURITY.md](SECURITY.md) (`adarshvishal18@gmail.com`).
- Find help channels in [SUPPORT.md](SUPPORT.md).
- Developer: Adarsh Vishal (`adarshvishal18@gmail.com`).
- Licensed under the [MIT License](LICENSE).
