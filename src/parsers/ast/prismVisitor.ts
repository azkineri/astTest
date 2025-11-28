/**
 * Prism AST の走査と JSON 変換ユーティリティ
 */

/**
 * 値が Record<string, unknown> 型かどうかを判定
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/**
 * ノードを JSON 形式に変換（toJSON メソッドがあれば実行）
 */
export function toJsonNode(node: unknown): unknown {
	if (!isRecord(node)) return node;
	return typeof (node as { toJSON?: () => unknown }).toJSON === "function"
		? (node as { toJSON: () => unknown }).toJSON()
		: node;
}

/**
 * Visitor 関数の型定義
 */
export type PrismVisitor = (
	node: Record<string, unknown>,
	parent: Record<string, unknown> | null,
) => void;

/**
 * Prism AST を再帰的に走査し、各ノードに対して visitor を実行
 */
export function visitPrismAst(
	node: unknown,
	visitor: PrismVisitor,
	parent: Record<string, unknown> | null = null,
): void {
	if (!node) return;
	const json = toJsonNode(node);
	if (!isRecord(json)) return;

	const nodeType =
		typeof json.type === "string"
			? json.type
			: typeof json.kind === "string"
				? json.kind
				: null;
	if (nodeType) {
		visitor(json, parent);
	}

	for (const value of Object.values(json)) {
		if (value === null || value === undefined) continue;

		if (Array.isArray(value)) {
			for (const element of value) {
				visitPrismAst(element, visitor, json);
			}
			continue;
		}

		if (
			isRecord(value) &&
			(typeof value.type === "string" ||
				typeof value.kind === "string" ||
				typeof (value as { toJSON?: () => unknown }).toJSON === "function")
		) {
			visitPrismAst(value, visitor, json);
		}
	}
}
