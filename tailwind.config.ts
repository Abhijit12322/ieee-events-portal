import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ieee: {
          navy: "#00629B",
          dark: "#003B5C",
          light: "#00A9E0",
          ice: "#E6F3FA",
        },
      },
    },
  },
  plugins: [],
};

export default config;
