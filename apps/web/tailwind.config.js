/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Luxury editorial palette
        alabaster: "#FAF8F5",
        "alabaster-dark": "#15130F",
        card: "#FFFFFF",
        "card-dark": "#1E1C17",
        border: {
          DEFAULT: "#EAE5DC",
          dark: "#332F27",
        },
        saffron: {
          50: "#FDF1E9",
          100: "#FBE0CC",
          200: "#F5BE98",
          300: "#EE9B63",
          400: "#E37C40",
          500: "#D95D24", // Burnished Saffron — primary accent
          600: "#C14E1B",
          700: "#9C3F16",
          800: "#773013",
          900: "#4F200D",
        },
        cardamom: {
          50: "#EEF1EF",
          100: "#D6DED9",
          200: "#AEBDB3",
          300: "#86998C",
          400: "#5E7667",
          500: "#2D3A31", // Roasted Cardamom — secondary accent
          600: "#263128",
          700: "#1E271F",
          800: "#161C17",
          900: "#0E120F",
        },
        // Legacy alias kept so earlier components (RestaurantCard, etc.) that reference
        // the "genie" color scale keep working without a mass find/replace.
        genie: {
          50: "#FDF1E9",
          100: "#FBE0CC",
          500: "#D95D24",
          600: "#C14E1B",
          700: "#9C3F16",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(45, 58, 49, 0.04), 0 1px 3px 0 rgba(45, 58, 49, 0.06)",
        elevated: "0 4px 12px -2px rgba(45, 58, 49, 0.08), 0 2px 6px -2px rgba(45, 58, 49, 0.05)",
        lifted: "0 12px 28px -6px rgba(45, 58, 49, 0.14), 0 4px 10px -4px rgba(45, 58, 49, 0.08)",
      },
      borderRadius: {
        xl2: "1.25rem",
      },
    },
  },
  plugins: [],
};
