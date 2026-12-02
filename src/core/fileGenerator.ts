import { TemplateRegistry } from './templates';
import {
  FileGenerationOutcome,
  FilePreviewItem,
  TemplateId,
  TemplateRenderOptions,
  VirtualFileSystem,
} from './types';

export interface GenerateSelection {
  templateId: TemplateId;
  options: TemplateRenderOptions;
}

/**
 * Safe file-generation service.
 * Enforces:
 * - Never overwrites an existing file.
 * - Always supports preview/dry-run before writing.
 * - Requires explicit caller confirmation before writing files to disk/VFS.
 */
export class SafeFileGenerator {
  private readonly registry: TemplateRegistry;

  constructor(registry: TemplateRegistry = new TemplateRegistry()) {
    this.registry = registry;
  }

  async buildPreviews(
    fs: VirtualFileSystem,
    selections: readonly GenerateSelection[]
  ): Promise<FilePreviewItem[]> {
    const previews: FilePreviewItem[] = [];
    const seenPaths = new Set<string>();

    for (const sel of selections) {
      const tpl = this.registry.getById(sel.templateId);
      if (!tpl) {
        throw new Error(`Unknown template ID: "${sel.templateId}".`);
      }

      const rendered = tpl.render(sel.options);
      const normKey = rendered.relativePath.toLowerCase();
      if (seenPaths.has(normKey)) {
        continue;
      }
      seenPaths.add(normKey);

      let alreadyExists: boolean;
      try {
        alreadyExists = await fs.exists(rendered.relativePath);
      } catch {
        alreadyExists = false;
      }

      previews.push({
        templateId: sel.templateId,
        relativePath: rendered.relativePath,
        content: rendered.content,
        notes: rendered.notes,
        alreadyExists,
      });
    }

    return previews;
  }

  async apply(
    fs: VirtualFileSystem,
    previews: readonly FilePreviewItem[],
    options: { confirmed: boolean; dryRun?: boolean }
  ): Promise<FileGenerationOutcome[]> {
    if (options.dryRun) {
      return previews.map((item) => ({
        relativePath: item.relativePath,
        templateId: item.templateId,
        status: item.alreadyExists ? 'skipped-existing' : 'previewed',
        message: item.alreadyExists
          ? `Dry-run: "${item.relativePath}" already exists and would never be overwritten.`
          : `Dry-run: "${item.relativePath}" previewed (not written).`,
      }));
    }

    if (!options.confirmed) {
      return previews.map((item) => ({
        relativePath: item.relativePath,
        templateId: item.templateId,
        status: 'cancelled',
        message: `Cancelled: "${item.relativePath}" was not written because explicit confirmation was not granted.`,
      }));
    }

    const outcomes: FileGenerationOutcome[] = [];
    for (const item of previews) {
      try {
        // Re-check existence right before write to prevent race overwrites
        const existsNow = await fs.exists(item.relativePath);
        if (existsNow) {
          outcomes.push({
            relativePath: item.relativePath,
            templateId: item.templateId,
            status: 'skipped-existing',
            message: `Skipped "${item.relativePath}": file already exists (RepoReady never overwrites existing files).`,
          });
          continue;
        }

        await fs.writeFile(item.relativePath, item.content);
        outcomes.push({
          relativePath: item.relativePath,
          templateId: item.templateId,
          status: 'created',
          message: `Created "${item.relativePath}".`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        outcomes.push({
          relativePath: item.relativePath,
          templateId: item.templateId,
          status: 'error',
          message: `Failed to create "${item.relativePath}": ${msg}`,
        });
      }
    }

    return outcomes;
  }
}
