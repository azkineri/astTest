import type {
	ColumnDefinition,
	EnumDefinition,
	TableDefinition,
} from "../schemaParser.js";
import { TIMESTAMP_COLUMNS } from "../typeMapping.js";
import { classifyTableName } from "../../utils/naming.js";
import { toJsonNode, isRecord } from "./prismVisitor.js";
import {
	extractIdentifierName,
	literalFromNode,
	arrayFromNode,
	argumentsFromCall,
	blockStatements,
	optionsFromNode,
} from "./extractors.js";

/**
 * BlockNode 内のカラム定義を抽出
 */
export function createColumnsFromBlock(
	blockNode: unknown,
	source: string,
): ColumnDefinition[] {
	const statements = blockStatements(blockNode);
	const columns: ColumnDefinition[] = [];

	for (const statement of statements) {
		const json = toJsonNode(statement);
		if (!isRecord(json)) continue;
		const nodeType = (json.type ?? json.kind) as string | undefined;
		if (nodeType !== "CallNode" && nodeType !== "call_node") continue;

		const methodName = extractIdentifierName(
			json.name ?? json.method ?? json.identifier,
		);
		if (!methodName) continue;

		if (methodName === "timestamps" || methodName === "t.timestamps") {
			columns.push(
				...TIMESTAMP_COLUMNS.map((column) => ({
					...column,
					options: { ...column.options },
				})),
			);
			continue;
		}

		const args = argumentsFromCall(json);
		if (args.length === 0) continue;

		const columnName = literalFromNode(args[0], source);
		if (typeof columnName !== "string") continue;

		const options = args.length > 1 ? optionsFromNode(args[1], source) : {};
		let enumName: string | undefined;
		if (methodName === "enum") {
			const rawEnum = options?.enum_type ?? options?.enum ?? options?.name;
			if (typeof rawEnum === "string" && rawEnum.length > 0) {
				enumName = classifyTableName(rawEnum);
			}
		}

		columns.push({
			name: String(columnName).replace(/"/g, ""),
			type: methodName,
			options,
			enumName,
		});
	}

	return columns;
}

/**
 * BlockNode からテーブル定義を抽出
 */
export function extractTableFromBlock(
	blockNode: unknown,
	source: string,
): TableDefinition | null {
	const json = toJsonNode(blockNode) as Record<string, unknown> | undefined;
	const call = json?.call ?? json?.statement ?? json?.target;
	const callJson = toJsonNode(call) as Record<string, unknown> | undefined;
	const methodName = extractIdentifierName(
		callJson?.name ?? callJson?.method ?? callJson?.identifier,
	);
	if (methodName !== "create_table") return null;

	const args = argumentsFromCall(callJson);
	if (args.length === 0) return null;

	const tableName = literalFromNode(args[0], source);
	if (typeof tableName !== "string" || tableName.length === 0) return null;

	return {
		name: tableName,
		className: classifyTableName(tableName),
		columns: createColumnsFromBlock(json, source),
	};
}

/**
 * CallNode から enum 定義を抽出
 */
export function extractEnumFromCall(
	callNode: unknown,
	source: string,
): EnumDefinition | null {
	const json = toJsonNode(callNode) as Record<string, unknown> | undefined;
	const methodName = extractIdentifierName(
		json?.name ?? json?.method ?? json?.identifier,
	);
	if (methodName !== "create_enum") return null;

	const args = argumentsFromCall(json);
	if (args.length === 0) return null;
	const enumName = literalFromNode(args[0], source);
	if (typeof enumName !== "string" || enumName.length === 0) return null;

	return {
		name: enumName,
		className: classifyTableName(enumName),
		values: args.length > 1 ? arrayFromNode(args[1], source) : [],
	};
}
