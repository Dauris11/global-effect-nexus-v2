/**
 * Configuración de ESLint (flat config) — Next.js 16 + TypeScript.
 * `next lint` se retiró en Next 16; se usa la CLI de ESLint (`eslint .`).
 */
import coreWebVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...coreWebVitals,
  {
    ignores: [".next/**", "node_modules/**", "scripts/**", ".claude/**", "videos/**", "desktop/**"],
  },
  {
    // Los iconos entran SOLO por `ui/icon.tsx` (tamaño y trazo únicos, docs/ux-rules.md · Iconos).
    // Contabilidad queda fuera a propósito: su equipo la mantiene aparte y no se toca en esta ronda.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/icon.tsx", "src/**/contabilidad/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "lucide-react", message: "Importa los iconos desde @/components/ui/icon." }] },
      ],
    },
  },
];

export default config;
