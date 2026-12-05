export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export const GEMINI_MODELS: { id: string; label: string; desc: string }[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite (Recomendado)",
    desc: "Rápido, compatible con capa gratuita y excelente para fotos de comida y Coach",
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    desc: "Nueva generación equilibrada para Coach y análisis de platos",
  },
  {
    id: "gemini-flash-latest",
    label: "Gemini Flash (Última versión)",
    desc: "Alias automático al último modelo Flash estable de Google",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    desc: "Mayor razonamiento para análisis profundos del plan",
  },
];
