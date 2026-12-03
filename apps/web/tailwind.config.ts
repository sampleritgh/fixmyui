import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#eef4ff", 100: "#dbe6ff", 500: "#3b5bfd", 600: "#2a45e0", 700: "#2236b3" },
      },
    },
  },
  plugins: [],
};

export default config;
