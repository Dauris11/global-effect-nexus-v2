/**
 * De dónde se baja la app de escritorio. `latest` es siempre la última versión publicada por
 * `.github/workflows/escritorio.yml`, así que la portada no hay que tocarla cuando sale otra.
 */
const ULTIMA = "https://github.com/Dauris11/global-effect-nexus-v2/releases/latest/download";

export const DESCARGAS = {
  windows: `${ULTIMA}/Portal-GlobalEffect-Windows.exe`,
  macChipM: `${ULTIMA}/Portal-GlobalEffect-Mac-arm64.dmg`,
  macIntel: `${ULTIMA}/Portal-GlobalEffect-Mac-x64.dmg`,
} as const;
