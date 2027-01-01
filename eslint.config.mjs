import tseslint from "typescript-eslint";

const clock = "Pass time in as an argument.";
const random = "Pass a seed in as an argument.";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/.next/**", "**/test-results/**", "**/dist/**", "**/target/**", "trials/**"] },
  ...tseslint.configs.recommended,
  {
    files: ["packages/core/src/**/*.ts", "packages/marbles/src/solver/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: clock },
        { object: "performance", property: "now", message: clock },
        { object: "Math", property: "random", message: random },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: clock },
      ],
    },
  },
);
