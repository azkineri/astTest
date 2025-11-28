import type { ColumnOptions } from "../schemaParser.js";
import { isRecord, toJsonNode } from "./prismVisitor.js";

/**
 * AST ノードから識別子名を抽出
 */
export function extractIdentifierName(node: unknown): string | undefined {
	if (!node) return undefined;
	if (typeof node === "string") return node;
	const json = toJsonNode(node);
	if (!json) return undefined;
	if (typeof (json as { name?: string }).name === "string")
		return (json as { name: string }).name;
	if (typeof (json as { value?: string }).value === "string")
		return (json as { value: string }).value;
	const nameValue = (json as { name?: { value?: string } })?.name?.value;
	if (typeof nameValue === "string") return nameValue;
	const idName = (json as { id?: { name?: string } })?.id?.name;
	if (typeof idName === "string") return idName;
	const idValue = (json as { id?: { value?: string } })?.id?.value;
	if (typeof idValue === "string") return idValue;
	return undefined;
}

/**
 * AST ノードからリテラル値を抽出
 */
export function literalFromNode(node: unknown, source: string): unknown {
	if (node === undefined || node === null) return undefined;
	const json = toJsonNode(node);

	if (
		typeof json === "string" ||
		typeof json === "number" ||
		typeof json === "boolean"
	) {
		return json;
	}

	if (isRecord(json)) {
		const value = json.value;
		if (
			typeof value === "string" ||
			typeof value === "number" ||
			typeof value === "boolean"
		) {
			return value;
		}

		if (Array.isArray((json as { parts?: unknown[] }).parts)) {
			return (json as { parts: unknown[] }).parts
				.map((part) => literalFromNode(part, source))
				.join("");
		}

		if (Array.isArray((json as { elements?: unknown[] }).elements)) {
			return (json as { elements: unknown[] }).elements.map((element) =>
				literalFromNode(element, source),
			);
		}

		const locationCandidate = (json.location ?? json.loc ?? json) as
			| Record<string, unknown>
			| undefined;
		const startOffset =
			typeof locationCandidate?.startOffset === "number"
				? locationCandidate.startOffset
				: undefined;
		const endOffset =
			typeof locationCandidate?.endOffset === "number"
				? locationCandidate.endOffset
				: undefined;
		if (typeof startOffset === "number" && typeof endOffset === "number") {
			const raw = source.slice(startOffset, endOffset);
			if (
				(raw.startsWith('"') && raw.endsWith('"')) ||
				(raw.startsWith("'") && raw.endsWith("'"))
			) {
				return raw.slice(1, -1);
			}
			if (raw.startsWith(":")) return raw.slice(1);
			if (raw === "true") return true;
			if (raw === "false") return false;
			return raw;
		}
	}

	return undefined;
}

/**
 * AST ノードから配列を抽出
 */
export function arrayFromNode(node: unknown, source: string): string[] {
	const json = toJsonNode(node) as Record<string, unknown> | undefined;
	const parts =
		(json?.elements as unknown) ??
		(json?.args as unknown) ??
		(json?.arguments as unknown) ??
		(json?.items as unknown) ??
		(json?.contents as unknown) ??
		(json?.parts as unknown) ??
		[];

	if (!Array.isArray(parts)) return [];
	return parts
		.map((part) => literalFromNode(part, source))
		.filter(
			(value): value is string => typeof value === "string" && value.length > 0,
		);
}

/**
 * CallNode から引数のリストを取得
 */
export function argumentsFromCall(callNode: unknown): unknown[] {
	const json = toJsonNode(callNode) as Record<string, unknown> | undefined;
	if (!json) return [];

	if (Array.isArray(json.arguments))
		return json.arguments.map((argument) => toJsonNode(argument));
	if (
		Array.isArray(
			(json.arguments as { arguments?: unknown[] } | undefined)?.arguments,
		)
	) {
		return (json.arguments as { arguments: unknown[] }).arguments.map(
			(argument) => toJsonNode(argument),
		);
	}
	if (Array.isArray(json.args))
		return json.args.map((argument) => toJsonNode(argument));
	return [];
}

/**
 * BlockNode から statement のリストを取得
 */
export function blockStatements(blockNode: unknown): unknown[] {
	const json = toJsonNode(blockNode) as Record<string, unknown> | undefined;
	if (!json) return [];

	if (Array.isArray(json.body)) return json.body;
	if (
		Array.isArray(
			(json.body as { statements?: unknown[] } | undefined)?.statements,
		)
	) {
		return (json.body as { statements: unknown[] }).statements;
	}
	if (
		Array.isArray((json.statements as { body?: unknown[] } | undefined)?.body)
	) {
		return (json.statements as { body: unknown[] }).body;
	}
	if (Array.isArray((json.body as { body?: unknown[] } | undefined)?.body)) {
		return (json.body as { body: unknown[] }).body;
	}
	return [];
}

/**
 * ハッシュノードからオプションを抽出
 */
export function optionsFromNode(node: unknown, source: string): ColumnOptions {
	const json = toJsonNode(node) as Record<string, unknown> | undefined;
	const pairs =
		(json?.elements as unknown) ??
		(json?.assocs as unknown) ??
		(json?.arguments as unknown) ??
		(json?.pairs as unknown);
	if (!Array.isArray(pairs)) return {};

	return pairs.reduce<ColumnOptions>((acc, pair) => {
		const pairJson = toJsonNode(pair);
		const record = isRecord(pairJson) ? pairJson : undefined;
		const tuple = Array.isArray(pairJson)
			? pairJson
			: Array.isArray(pair)
				? pair
				: undefined;
		const keyNode = record?.key ?? record?.name ?? tuple?.[0];
		const key = literalFromNode(keyNode, source);
		if (typeof key !== "string" || key.length === 0) {
			return acc;
		}
		const valueNode = record?.value ?? record?.val ?? tuple?.[1];
		acc[key] = literalFromNode(valueNode, source);
		return acc;
	}, {});
}
