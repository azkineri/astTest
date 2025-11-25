declare module "@ruby/prism" {
	export interface ParseResult {
		value: {
			statements: {
				body: unknown[];
			};
		};
	}

	export function parse(
		source: string,
		options?: Record<string, unknown>,
	): ParseResult;
}
