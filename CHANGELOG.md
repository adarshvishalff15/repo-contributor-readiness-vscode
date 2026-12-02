# Changelog

All notable changes to this project are documented in this file.

## 0.1.0 — Initial Local Release

### Added

- Transparent rule-based open-source contributor readiness audit engine across five categories: Documentation, Community Guidance, Contributor Experience, Maintenance Automation, and Repository Hygiene (31 rules total).
- Ecosystem detection across Node.js / TypeScript, Python, Java / Gradle / Maven, Kotlin / Android, C / C++, Rust, Go, .NET, Flutter / Dart, and Generic repositories.
- Configurable 0–100 heuristic scoring engine displaying `"RepoReady heuristic score — not an official GitHub rating."` with full per-category and per-rule point breakdowns.
- Native VS Code Activity Bar view, TreeView sidebar (toggleable Category or Severity grouping, multi-root workspace support, inline template actions, clickable findings), Status Bar score summary, virtual Audit Report preview, and Markdown report exporter.
- Safe preview-and-confirm starter file generator supporting `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `SUPPORT.md`, `.gitignore`, issue forms, pull request template, ecosystem CI workflow starters, and explicit-choice `LICENSE` notices without ever overwriting existing files.
- Automated Vitest unit suite across 11 test files and realistic fixture repositories plus VS Code Extension Host integration tests.
