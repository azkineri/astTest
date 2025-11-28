/**
 * 命名規則の変換ユーティリティ
 */

/**
 * テーブル名やenum名をPascalCaseのクラス名に変換
 * @example classifyTableName("user_accounts") => "UserAccounts"
 */
export function classifyTableName(tableName: unknown): string {
	if (!tableName || typeof tableName !== "string") return "Model";
	return tableName
		.split(/[_\s]+/)
		.filter(Boolean)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join("");
}

/**
 * PascalCaseやcamelCaseをsnake_caseに変換
 * @example snakeCase("UserAccount") => "user_account"
 */
export function snakeCase(name: string): string {
	return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/**
 * enum値を正規化してTypeSpecのメンバー名に変換
 * @example normalizeEnumMemberName("foo-bar") => "FOO_BAR"
 * @example normalizeEnumMemberName("123abc") => "_123ABC"
 */
export function normalizeEnumMemberName(value: string): string | undefined {
	if (!value) return undefined;
	const sanitized = value
		.trim()
		.replace(/[^A-Za-z0-9]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.replace(/_{2,}/g, "_");
	if (!sanitized) return undefined;
	const prefixed = /^[0-9]/.test(sanitized) ? `_${sanitized}` : sanitized;
	return prefixed.toUpperCase();
}
