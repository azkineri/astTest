import type { ColumnDefinition } from "../parsers/schemaParser.js";

/**
 * Rails の標準的な timestamp カラム定義
 */
export const TIMESTAMP_COLUMNS: ReadonlyArray<ColumnDefinition> = [
	{ name: "created_at", type: "datetime", options: { null: false } },
	{ name: "updated_at", type: "datetime", options: { null: false } },
];

/**
 * Rails の型から TypeSpec の型へのマッピング
 */
export const TYPESPEC_TYPE_BY_RAILS_TYPE = new Map<string, string>(
	Object.entries({
		string: "string",
		text: "string",
		citext: "string",
		uuid: "string",
		integer: "int32",
		int: "int32",
		bigint: "int64",
		float: "float64",
		decimal: "decimal",
		numeric: "decimal",
		boolean: "boolean",
		datetime: "utcDateTime",
		timestamp: "utcDateTime",
		timestamptz: "utcDateTime",
		date: "plainDate",
		time: "plainTime",
		binary: "bytes",
		json: "Record<string, unknown>",
		jsonb: "Record<string, unknown>",
	}),
);

/**
 * カラム定義から TypeSpec 型を推論
 */
export function inferTypespecType(column: ColumnDefinition): string {
	const normalized = column.type.toLowerCase();
	if (normalized === "enum") {
		return column.enumName ?? "string";
	}

	if (
		normalized === "references" ||
		normalized === "belongs_to" ||
		normalized === "foreign_key"
	) {
		return column.options?.polymorphic ? "unknown" : "int64";
	}

	return TYPESPEC_TYPE_BY_RAILS_TYPE.get(normalized) ?? "unknown";
}
