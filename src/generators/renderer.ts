import type { EnumDefinition, TableDefinition } from "../parsers/schemaParser.js";
import { inferTypespecType } from "../parsers/typeMapping.js";
import { normalizeEnumMemberName, snakeCase } from "../utils/naming.js";

/**
 * EnumDefinition から TypeSpec enum コードを生成
 */
export function renderEnum(enumDefinition: EnumDefinition): string {
	const lines = [`enum ${enumDefinition.className} {`];
	for (const value of enumDefinition.values) {
		const memberName = normalizeEnumMemberName(value);
		if (!memberName) continue;
		lines.push(`  ${memberName}: "${value}";`);
	}
	lines.push("}");
	return lines.join("\n");
}

/**
 * TableDefinition から TypeSpec model コードを生成
 */
export function renderModel(table: TableDefinition): string {
	const lines = [`model ${table.className} {`];
	for (const column of table.columns) {
		const decorators: string[] = [];
		if (column.options?.default !== undefined) {
			decorators.push(`@doc("default: ${String(column.options.default)}")`);
		}
		if (column.options?.limit !== undefined) {
			decorators.push(`@doc("limit: ${String(column.options.limit)}")`);
		}

		for (const decorator of decorators) {
			lines.push(`  ${decorator}`);
		}

		const type = inferTypespecType(column);
		const optionalFlag = column.options?.null !== false ? "?" : "";
		lines.push(`  ${snakeCase(column.name)}${optionalFlag}: ${type};`);
	}
	lines.push("}");
	return lines.join("\n");
}

/**
 * namespace 宣言を追加
 */
export function prefixNamespace(content: string, namespace?: string): string {
	if (!namespace) return `${content}\n`;
	return [`namespace ${namespace};`, "", content, ""].join("\n");
}
