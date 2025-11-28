import { cosmiconfig } from "cosmiconfig";

export interface RailsTypespecConfig {
	projectRoot?: string;
	output?: string;
	namespace?: string;
	schema?: string[];
}

const MODULE_NAME = "rails-typespec";

export async function loadConfig(
	searchFrom?: string,
): Promise<RailsTypespecConfig> {
	const explorer = cosmiconfig(MODULE_NAME, {
		searchPlaces: [
			`.${MODULE_NAME}.json`,
			`.${MODULE_NAME}.yaml`,
			`.${MODULE_NAME}.yml`,
			`.${MODULE_NAME}.js`,
			`.${MODULE_NAME}.cjs`,
			`.${MODULE_NAME}.config.js`,
			`.${MODULE_NAME}.config.cjs`,
			"package.json",
		],
	});

	try {
		const result = await explorer.search(searchFrom);
		if (result && !result.isEmpty) {
			return result.config as RailsTypespecConfig;
		}
	} catch (error) {
		// 設定ファイルの読み込みエラーは警告として扱い、デフォルト設定を使用する
		console.warn(
			`Warning: Failed to load configuration file. Using defaults. Error: ${error}`,
		);
	}

	return {};
}
