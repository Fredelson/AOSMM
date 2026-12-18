/** JavaScript ESM backend lint configuration. */
import js from "@eslint/js";
import globals from "globals";
export default [
    { ignores: ["node_modules/**", "dist/**", "coverage/**", "logs/**"] },
    js.configs.recommended,
    {
        files: ["**/*.{js,mjs}"],
        languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.node }
    }
];
