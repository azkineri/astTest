import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { fileURLToPath } from "node:url";
import type {
	ColumnDefinition,
	EnumDefinition,
	ParsedSchema,
	TableDefinition,
} from "./schemaParser.js";
import { classifyTableName } from "../utils/naming.js";
import { isRecord } from "./ast/prismVisitor.js";

const rubyFallbackScriptPath = fileURLToPath(
	new URL("./rubyFallback.rb", import.meta.url),
);

/**
 * Ruby Ripper フォールバックスクリプトの出力型定義
 */
interface RubyFallbackColumn {
	name?: string;
	type?: string;
	options?: Record<string, unknown>;
	enumName?: string;
}

interface RubyFallbackTable {
	name?: string;
	columns?: RubyFallbackColumn[];
}

interface RubyFallbackEnum {
	name?: string;
	values?: unknown;
}

interface RubyFallbackPayload {
	tables?: RubyFallbackTable[];
	enums?: RubyFallbackEnum[];
	warnings?: unknown;
	errors?: unknown;
}

/**
 * Ruby Ripper フォールバックを使用してスキーマをパース
 */
export function parseWithRubyFallback(
	schemaContent: string,
	prismLoadError: Error | null,
): ParsedSchema {
	const result = spawnSync("ruby", [rubyFallbackScriptPath], {
		input: schemaContent,
		encoding: "utf8",
	}) as SpawnSyncReturns<string>;

	if (result.error) {
		const warning = prismLoadError
			? `@ruby/prism を読み込めなかったため Ruby フォールバックに失敗しました: ${prismLoadError.message}`
			: "Ruby フォールバックパーサーの実行に失敗しました。";
		return {
			tables: [],
			enums: [],
			diagnostics: {
				errors: [result.error.message ?? String(result.error)],
				warnings: [warning],
			},
		};
	}

	let payload: RubyFallbackPayload = {};
	try {
		payload = JSON.parse(result.stdout || "{}") as RubyFallbackPayload;
	} catch (error) {
		const warning = prismLoadError
			? `@ruby/prism を読み込めなかったため Ruby フォールバックの結果を解釈できませんでした: ${prismLoadError.message}`
			: "Ruby フォールバックの結果を解釈できませんでした。";
		return {
			tables: [],
			enums: [],
			diagnostics: {
				errors: [error instanceof Error ? error.message : String(error)],
				warnings: [warning],
			},
		};
	}

	const tables: TableDefinition[] = Array.isArray(payload.tables)
		? payload.tables
				.filter(
					(table): table is RubyFallbackTable & { name: string } =>
						typeof table.name === "string",
				)
				.map((table) => ({
					name: table.name,
					className: classifyTableName(table.name),
					columns: Array.isArray(table.columns)
						? table.columns
								.filter(
									(
										column,
									): column is RubyFallbackColumn & {
										name: string;
										type: string;
									} =>
										typeof column.name === "string" &&
										typeof column.type === "string",
								)
								.map((column) => {
									const options = isRecord(column.options)
										? (column.options as ColumnDefinition["options"])
										: {};
									let enumName = column.enumName;
									if (!enumName && column.type === "enum") {
										const raw = (options.enum_type ??
											options.enum ??
											options.name) as unknown;
										if (typeof raw === "string" && raw.length > 0) {
											enumName = classifyTableName(raw);
										}
									}
									return {
										name: column.name,
										type: column.type,
										options,
										enumName,
									} satisfies ColumnDefinition;
								})
						: [],
				}))
		: [];

	const enums: EnumDefinition[] = Array.isArray(payload.enums)
		? payload.enums
				.filter(
					(
						definition,
					): definition is Required<RubyFallbackEnum> & { name: string } =>
						typeof definition.name === "string",
				)
				.map((definition) => ({
					name: definition.name,
					className: classifyTableName(definition.name),
					values: Array.isArray(definition.values)
						? definition.values.filter(
								(value): value is string => typeof value === "string",
							)
						: [],
				}))
		: [];

	const warnings = Array.isArray(payload.warnings)
		? payload.warnings.map((warning) => String(warning))
		: [];
	warnings.push(
		prismLoadError
			? `@ruby/prism を読み込めなかったため Ruby の Ripper フォールバックを使用しました: ${prismLoadError.message}`
			: "@ruby/prism が見つからないため Ruby の Ripper フォールバックを使用しました。",
	);

	const errors = Array.isArray(payload.errors)
		? payload.errors.map((error) => String(error))
		: [];
	if (result.status !== 0) {
		errors.push(
			`Ruby フォールバックが終了ステータス ${result.status} で失敗しました。Stderr: ${result.stderr?.toString()}`,
		);
	}

	return {
		tables,
		enums,
		diagnostics: {
			errors,
			warnings,
		},
	};
}
