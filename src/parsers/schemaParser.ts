/**
 * Rails schema.rb を解析して TypeSpec モデル・enum を生成するメインモジュール
 */

import { toJsonNode } from "./ast/prismVisitor.js";
import { visitPrismAst } from "./ast/prismVisitor.js";
import {
	extractTableFromBlock,
	extractEnumFromCall,
} from "./ast/createDefinitions.js";
import { parseWithRubyFallback } from "./rubyFallback.js";
import { renderEnum, renderModel, prefixNamespace } from "../generators/renderer.js";

// ===== 型定義 =====

type PrismParseFunction = (
	source: string,
	options?: Record<string, unknown>,
) => PrismParseResult;

type PrismDiagnostic = { message?: string } | string;

type PrismParseResult = {
	ast?: unknown;
	value?: unknown;
	errors?: PrismDiagnostic[] | null;
	warnings?: PrismDiagnostic[] | null;
};

export interface ColumnOptions extends Record<string, unknown> {
	default?: unknown;
	null?: boolean;
	limit?: number;
	enum_type?: string;
	enum?: string;
	name?: string;
	polymorphic?: boolean;
}

export interface ColumnDefinition {
	name: string;
	type: string;
	options: ColumnOptions;
	enumName?: string;
}

export interface TableDefinition {
	name: string;
	className: string;
	columns: ColumnDefinition[];
}

export interface EnumDefinition {
	name: string;
	className: string;
	values: string[];
}

export interface Diagnostics {
	warnings: string[];
	errors: string[];
}

export interface ParsedSchema {
	tables: TableDefinition[];
	enums: EnumDefinition[];
	diagnostics: Diagnostics;
}

export interface TypespecDocument {
	name: string;
	content: string;
	tableName?: string;
	enumName?: string;
}

export interface GenerationResult {
	models: TypespecDocument[];
	enums: TypespecDocument[];
	tables: TableDefinition[];
	diagnostics: Diagnostics;
}

// ===== Prism パーサーのロード =====

const { prismParse, prismLoadError } = await loadPrismParser();

async function loadPrismParser(): Promise<{
	prismParse: PrismParseFunction | null;
	prismLoadError: Error | null;
}> {
	try {
		const prismModule = await import("@ruby/prism");
		const parseFn =
			(prismModule as { parse?: PrismParseFunction })?.parse ??
			(prismModule as { default?: { parse?: PrismParseFunction } })?.default
				?.parse;
		if (typeof parseFn === "function") {
			return { prismParse: parseFn, prismLoadError: null };
		}
		const error = new Error("@ruby/prism に parse 関数が見つかりませんでした");
		return { prismParse: null, prismLoadError: error };
	} catch (error) {
		return {
			prismParse: null,
			prismLoadError: error instanceof Error ? error : new Error(String(error)),
		};
	}
}

// ===== ユーティリティ関数 =====

function normalizeDiagnostics(list: unknown): string[] {
	if (!Array.isArray(list)) return [];
	return list.map((entry) => {
		if (
			entry &&
			typeof entry === "object" &&
			"message" in entry &&
			typeof (entry as { message: unknown }).message === "string"
		) {
			return (entry as { message: string }).message;
		}
		return String(entry);
	});
}

// ===== Prism パーサー =====

function parseWithPrism(schemaContent: string): ParsedSchema {
	if (!prismParse) {
		return {
			tables: [],
			enums: [],
			diagnostics: { errors: ["@ruby/prism が利用できません。"], warnings: [] },
		};
	}

	let result: PrismParseResult | undefined;
	try {
		result = prismParse(schemaContent, { json: true });
	} catch (error) {
		return {
			tables: [],
			enums: [],
			diagnostics: {
				errors: [error instanceof Error ? error.message : String(error)],
				warnings: [],
			},
		};
	}

	const ast = toJsonNode(result?.ast ?? result?.value ?? result);
	const tables: TableDefinition[] = [];
	const enums: EnumDefinition[] = [];

	visitPrismAst(ast, (node) => {
		const nodeType = (node.type ?? node.kind) as string | undefined;
		if (nodeType === "BlockNode" || nodeType === "block_node") {
			const table = extractTableFromBlock(node, schemaContent);
			if (table) tables.push(table);
			return;
		}
		if (nodeType === "CallNode" || nodeType === "call_node") {
			const enumDefinition = extractEnumFromCall(node, schemaContent);
			if (enumDefinition) enums.push(enumDefinition);
		}
	});

	return {
		tables,
		enums,
		diagnostics: {
			errors: normalizeDiagnostics(result?.errors),
			warnings: normalizeDiagnostics(result?.warnings),
		},
	};
}

// ===== 公開 API =====

/**
 * Rails schema.rb の内容をパースしてテーブル・enum 定義を抽出
 */
export function parseRailsSchema(schemaContent: string): ParsedSchema {
	if (prismParse) {
		return parseWithPrism(schemaContent);
	}
	return parseWithRubyFallback(schemaContent, prismLoadError);
}

/**
 * Rails schema.rb から TypeSpec コードを生成
 */
export function generateTypespecFromRailsSchema(
	schemaContent: string,
	options: { namespace?: string } = {},
): GenerationResult {
	const { namespace } = options;
	const { tables, enums, diagnostics } = parseRailsSchema(schemaContent);

	const enumDocuments: TypespecDocument[] = enums.map((enumDefinition) => ({
		name: `${enumDefinition.className}.tsp`,
		enumName: enumDefinition.name,
		content: prefixNamespace(renderEnum(enumDefinition), namespace),
	}));

	const modelDocuments: TypespecDocument[] = tables.map((table) => ({
		name: `${table.className}.tsp`,
		tableName: table.name,
		content: prefixNamespace(renderModel(table), namespace),
	}));

	return {
		models: modelDocuments,
		enums: enumDocuments,
		tables,
		diagnostics,
	};
}

export { prismLoadError };
