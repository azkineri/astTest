#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import pc from 'picocolors';
import { discoverRailsSchemaFiles, generateTypespecFromRailsSchema } from '../index.js';
import type { GenerationResult, TypespecDocument } from '../src/parsers/schemaParser.js';
import { loadConfig } from '../src/config/loader.js';

type CliArguments = {
  projectRoot: string;
  schema?: string[] | string;
  output: string;
  namespace?: string;
  dryRun: boolean;
  force: boolean;
  verbose: boolean;
};

type AggregatedResult = {
  schemaFile: string;
  relativeSchema: string;
  result: GenerationResult;
};

type AggregatedDiagnostics = {
  warnings: string[];
  errors: string[];
};

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function formatRelativeSchemaPath(schemaPath: string, projectRoot: string): string {
  const relative = path.relative(projectRoot, schemaPath);
  if (!relative || relative.startsWith('..')) {
    return path.basename(schemaPath);
  }
  return relative;
}

function flattenDocuments(
  results: AggregatedResult[]
): Array<AggregatedResult & { document: TypespecDocument }> {
  const documents: Array<AggregatedResult & { document: TypespecDocument }> = [];
  for (const result of results) {
    for (const document of [...result.result.enums, ...result.result.models]) {
      documents.push({ ...result, document });
    }
  }
  return documents;
}

async function main(): Promise<void> {
  const config = await loadConfig(process.cwd());

  const argv = (await yargs(hideBin(process.argv))
    .scriptName('rails-typespec-generator')
    .usage('$0 [projectRoot] [options]')
    .command(
      '$0 [projectRoot]',
      'Generate TypeSpec models from Rails schema files discovered in the project tree',
      (y) =>
        y
          .positional('projectRoot', {
            describe: 'Root directory of the Rails application',
            type: 'string',
            default: config.projectRoot ?? '.'
          })
          .option('schema', {
            alias: 's',
            type: 'array',
            describe: 'Explicit schema.rb file(s) to process instead of automatic discovery',
            default: config.schema
          })
          .option('output', {
            alias: 'o',
            type: 'string',
            describe: 'Directory where generated TypeSpec files should be written',
            default: config.output ?? './typespec'
          })
          .option('namespace', {
            alias: 'n',
            type: 'string',
            describe: 'Optional TypeSpec namespace declaration',
            default: config.namespace
          })
          .option('dry-run', {
            alias: 'd',
            type: 'boolean',
            describe: 'Print the generated output without writing to disk',
            default: false
          })
          .option('force', {
            alias: 'f',
            type: 'boolean',
            describe: 'Overwrite existing files when writing to disk',
            default: false
          })
          .option('verbose', {
            alias: 'v',
            type: 'boolean',
            describe: 'Print additional diagnostics',
            default: false
          })
          .array('schema')
          .check((args) => {
            if (args.schema) {
              const entries = Array.isArray(args.schema) ? args.schema : [args.schema];
              if (entries.some((value) => typeof value !== 'string')) {
                throw new Error('--schema entries must be file paths');
              }
            }
            return true;
          })
    )
    .help()
    .strict()
    .parse()) as unknown as CliArguments;

  const projectRoot = path.resolve(process.cwd(), argv.projectRoot);
  if (!(await pathExists(projectRoot))) {
    console.error(pc.red(`Error: Project root not found: ${argv.projectRoot}`));
    process.exitCode = 1;
    return;
  }

  const schemaArgument = argv.schema;
  const explicitSchemas = Array.isArray(schemaArgument) ? schemaArgument : schemaArgument ? [schemaArgument] : [];

  const resolvedExplicitSchemas: string[] = [];
  for (const schemaEntry of explicitSchemas) {
    const candidate = path.isAbsolute(schemaEntry)
      ? schemaEntry
      : path.resolve(projectRoot, schemaEntry);
    if (await pathExists(candidate)) {
      resolvedExplicitSchemas.push(path.resolve(candidate));
    } else {
      console.warn(pc.yellow(`Warning: Skipping missing schema file: ${schemaEntry}`));
    }
  }

  const schemaFiles = resolvedExplicitSchemas.length
    ? resolvedExplicitSchemas
    : await discoverRailsSchemaFiles(projectRoot);

  if (!schemaFiles.length) {
    console.error(pc.red('Error: No Rails schema files were found. Provide --schema to specify files manually.'));
    process.exitCode = 1;
    return;
  }

  console.log(pc.blue(`Found ${schemaFiles.length} schema file(s)...`));

  const aggregatedResults: AggregatedResult[] = [];
  const aggregatedDiagnostics: AggregatedDiagnostics = { warnings: [], errors: [] };

  for (const schemaFile of schemaFiles) {
    const relativeSchema = formatRelativeSchemaPath(schemaFile, projectRoot);
    if (argv.verbose) {
      console.log(pc.dim(`Processing ${relativeSchema}...`));
    }

    try {
      const schemaContent = await fs.readFile(schemaFile, 'utf8');
      const result = generateTypespecFromRailsSchema(schemaContent, {
        namespace: argv.namespace
      });

      aggregatedResults.push({ schemaFile, relativeSchema, result });

      for (const warning of result.diagnostics.warnings) {
        aggregatedDiagnostics.warnings.push(`[${relativeSchema}] ${warning}`);
      }
      for (const error of result.diagnostics.errors) {
        aggregatedDiagnostics.errors.push(`[${relativeSchema}] ${error}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      aggregatedDiagnostics.errors.push(
        `[${relativeSchema}] ${message}`
      );
    }
  }

  if (aggregatedDiagnostics.warnings.length > 0) {
    console.warn(pc.yellow('\nWarnings:'));
    for (const warning of aggregatedDiagnostics.warnings) {
      console.warn(pc.yellow(`  - ${warning}`));
    }
  }

  if (aggregatedDiagnostics.errors.length > 0) {
    console.error(pc.red('\nErrors:'));
    for (const error of aggregatedDiagnostics.errors) {
      console.error(pc.red(`  - ${error}`));
    }
    console.error(pc.red('\nGeneration aborted due to parser errors.'));
    process.exitCode = 1;
    return;
  }

  const outputs = flattenDocuments(aggregatedResults);

  if (!outputs.length) {
    console.warn(pc.yellow('Warning: No tables or enums were detected in the discovered schema files.'));
    return;
  }

  if (argv.dryRun) {
    console.log(pc.green(`\nDry run: Generated ${outputs.length} definition(s)\n`));
    for (const { relativeSchema, document } of outputs) {
      console.log(pc.cyan(`// Schema: ${relativeSchema}`));
      console.log(pc.cyan(`// File: ${document.name}`));
      console.log(document.content);
    }
    return;
  }

  const outputRoot = path.resolve(process.cwd(), argv.output);
  let writtenCount = 0;
  let skippedCount = 0;

  for (const { schemaFile, document, relativeSchema } of outputs) {
    const schemaDirRelative = path.relative(projectRoot, path.dirname(schemaFile));
    const safeRelativeDir = schemaDirRelative && !schemaDirRelative.startsWith('..') ? schemaDirRelative : '';
    const targetDir = safeRelativeDir ? path.join(outputRoot, safeRelativeDir) : outputRoot;
    await fs.mkdir(targetDir, { recursive: true });

    const outputPath = path.join(targetDir, document.name);
    try {
      await fs.writeFile(outputPath, document.content, { flag: argv.force ? 'w' : 'wx' });
      writtenCount++;
      if (argv.verbose) {
        console.log(pc.green(`Wrote ${outputPath}`));
      }
    } catch (error) {
      const nodeError = error as NodeJS.ErrnoException;
      if (nodeError?.code === 'EEXIST') {
        console.error(pc.yellow(`Skipped existing file: ${outputPath} (Use --force to overwrite)`));
        skippedCount++;
      } else {
        const message = nodeError?.message ?? String(error);
        console.error(pc.red(`Failed to write ${outputPath} (from ${relativeSchema}): ${message}`));
        process.exitCode = 1;
      }
    }
  }

  console.log(pc.green(`\nSuccess: Generated ${writtenCount} file(s)`));
  if (skippedCount > 0) {
    console.log(pc.yellow(`Skipped ${skippedCount} existing file(s)`));
  }
}

main().catch((error) => {
  console.error(pc.red(error));
  process.exit(1);
});
