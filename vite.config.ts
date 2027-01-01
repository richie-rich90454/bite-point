import { defineConfig } from "vitest/config";

export default defineConfig({
    base: "./",
    build: {
        target: "es2022",
        sourcemap: false,
        rolldownOptions: {
            output: {
                strictExecutionOrder: true,
                codeSplitting: {
                    groups: [
                        {
                            name: "vendor",
                            test: /node_modules[\\/]/,
                            maxSize: 360000,
                            minSize: 20000,
                        },
                        {
                            name: "world",
                            test: /src[\\/]presentation[\\/]world[\\/]/,
                        },
                        {
                            name: "ui",
                            test: /src[\\/]ui[\\/]/,
                        },
                    ],
                },
            },
        },
    },
    test: {
        include: ["tests/**/*.test.ts"],
        environment: "node",
        testTimeout: 15000,
        hookTimeout: 15000,
        coverage: {
            reporter: ["text", "html"],
            include: ["src/simulation/**", "src/input/**"],
        },
    },
});
