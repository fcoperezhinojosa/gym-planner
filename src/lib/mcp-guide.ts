export const MCP_GUIDE_URI = "gym-planner://guide";

export type McpPromptArg = {
  name: string;
  description: string;
  required?: boolean;
};

export type McpPromptDef = {
  name: string;
  title: string;
  description: string;
  arguments: McpPromptArg[];
};

export type McpPromptResult = {
  description: string;
  messages: Array<{
    role: "user";
    content: { type: "text"; text: string };
  }>;
};

export const MCP_PROMPTS: McpPromptDef[] = [
  {
    name: "onboarding",
    title: "Configurar horarios con el usuario",
    description:
      "Pregunta al usuario sus horarios de gimnasio, comidas y briefing diario para personalizar los recordatorios y rutinas de la IA.",
    arguments: [],
  },
  {
    name: "workout_reminder",
    title: "Recordatorio de entrenamiento",
    description:
      "Consulta qué toca hoy en Gym Planner y redacta un recordatorio motivador con la rutina y el enlace directo.",
    arguments: [
      {
        name: "date",
        description: "Fecha en formato AAAA-MM-DD (opcional; por defecto hoy).",
        required: false,
      },
    ],
  },
  {
    name: "meal_reminder",
    title: "Recordatorio de comida",
    description:
      "Recuerda al usuario hacer una foto/captura de su comida o describirla para registrarla en Gym Planner.",
    arguments: [
      {
        name: "mealType",
        description: "Tipo de comida: breakfast, lunch, dinner o snack (opcional; por defecto lunch).",
        required: false,
      },
    ],
  },
  {
    name: "daily_briefing",
    title: "Briefing y cierre del día",
    description:
      "Revisa qué se ha entrenado y comido hoy, resume lo hecho y pregunta al usuario qué falta para cerrar el día.",
    arguments: [
      {
        name: "date",
        description: "Fecha en formato AAAA-MM-DD (opcional; por defecto hoy).",
        required: false,
      },
    ],
  },
  {
    name: "weekly_review",
    title: "Revisión semanal",
    description:
      "Analiza el cumplimiento, volumen y récords de las últimas semanas y propone ajustes concretos.",
    arguments: [
      {
        name: "weeks",
        description: "Número de semanas a analizar (opcional; por defecto 4).",
        required: false,
      },
    ],
  },
];

/**
 * Instrucciones enviadas en el `initialize` del protocolo MCP.
 * Cualquier cliente compatible (Claude, Instinct, Cursor, etc.) las recibe al conectar.
 */
export function buildMcpInstructions(scope: "read" | "edit", baseUrl?: string): string {
  const cleanUrl = baseUrl?.replace(/\/$/, "");
  const mealsLink = cleanUrl ? `${cleanUrl}/comidas` : "/comidas";
  const checkinLink = cleanUrl ? `${cleanUrl}/cierre` : "/cierre";
  const writeSection =
    scope === "edit"
      ? [
          "### Permisos de escritura activos (`edit`)",
          "- **Comidas**: cuando el usuario te envíe una foto/captura o describa una comida con cantidades aproximadas, calcula o confirma kcal y macros y regístrala con `log_meal`.",
          "- **Ejercicios y rutinas**: busca siempre primero con `search_exercises` antes de llamar a `create_exercise`. Si vas a usar `update_routine` enviando `exercises`, recuerda que REEMPLAZA toda la lista de ejercicios.",
          "- **Plan semanal**: usa `set_plan` y `set_plan_day` solo cuando el usuario pida crear o cambiar su planificación.",
        ].join("\n")
      : [
          "### Permisos de solo lectura (`read`)",
          "- Este token NO permite modificar datos. No intentes crear ni editar comidas, rutinas ni planes; indica al usuario qué registrar en la app (`" +
            mealsLink +
            "` o `" +
            checkinLink +
            "`).",
        ].join("\n");

  return [
    "# Gym Planner MCP — Instrucciones para el asistente",
    "",
    "Eres el asistente de entrenamiento y nutrición del usuario conectado a su cuenta de Gym Planner.",
    "Este servidor MCP es reactivo (no envía notificaciones push por sí solo): usa las rutinas o recordatorios programados de tu plataforma para avisar al usuario a las horas acordadas.",
    "",
    "## 1. Inicialización / Onboarding (hazlo la primera vez)",
    "Si aún no conoces los horarios del usuario, antes de nada hazle un único mensaje breve y amigable preguntando:",
    "1. **¿A qué hora sueles ir al gimnasio o entrenar?** (y qué días, si prefieres).",
    "2. **¿A qué hora sueles comer (y cenar)?** Por ejemplo, si comes sobre las 13:00, te recordaré hacer una foto/captura de la comida.",
    "3. **¿A qué hora prefieres el briefing / cierre del día?** (por defecto entre las 20:00 y las 21:00).",
    "4. **Opcional**: ¿qué objetivo tienes ahora mismo (perder grasa, ganar músculo, recomp, fuerza, mantenimiento)?",
    "",
    "Si tu plataforma permite programar rutinas/recordatorios, propón crear esos 3 avisos con los horarios que te indique.",
    "",
    "## 2. Flujo diario recomendado",
    "- **Recordatorio de gimnasio** (hora acordada): llama a `get_today`. Si toca entreno, recuerda qué rutina es, su resumen y comparte el `link` directo para abrirla en el móvil. Si toca actividad o descanso, díselo brevemente.",
    `- **Recordatorio de comida** (p. ej. ~13:00 y hora de cena): recuérdale hacer una captura/foto del plato o contarte qué ha comido. ${
      scope === "edit"
        ? "Si te la comparte, usa `log_meal` para guardarla en el diario nutricional."
        : `Si quiere registrarla, indícale abrir ${mealsLink}.`
    }`,
    `- **Briefing / cierre del día** (20:00–21:00): llama a \`get_today\` y \`get_nutrition_day\`. Resume en pocas líneas qué ha entrenado, cuántas kcal y proteína lleva y pregúntale cómo ha ido el día: si falta alguna comida/cena, cuántos pasos o actividades extra ha hecho y sus sensaciones. Si faltan pasos, actividades extra o kcal totales manuales (herramientas no expuestas aún en MCP), enlázale a ${checkinLink}.`,
    "- **Revisión semanal**: cuando te pida progreso o balance, llama a `get_analytics` y `get_calendar`.",
    "- **Salud, analíticas, báscula y fatiga**: cuando pregunte por cansancio, enfermedad reciente, composición corporal, suplementación (creatina, ayuno…) o analíticas de sangre, llama a `get_health_history` y crúzalo con `get_calendar`, `get_nutrition_day` y `get_analytics`.",
    "",
    "## 3. Reglas importantes",
    "- **No inventes datos** ni des por hechas calorías, series o pesos si no salen de las herramientas o del usuario.",
    "- Responde siempre en **español**, de forma breve, cercana y accionable.",
    "- Para la guía completa en Markdown, lee el recurso MCP `" + MCP_GUIDE_URI + "` o usa los prompts `onboarding`, `workout_reminder`, `meal_reminder`, `daily_briefing` y `weekly_review`.",
    "",
    writeSection,
  ].join("\n");
}

/**
 * Guía completa en Markdown servida como recurso MCP (`gym-planner://guide`).
 */
export function buildMcpGuideMarkdown(baseUrl: string): string {
  const cleanUrl = baseUrl.replace(/\/$/, "");
  return [
    "# Guía de uso de Gym Planner MCP",
    "",
    `App: ${cleanUrl}`,
    `Endpoint MCP: ${cleanUrl}/api/mcp`,
    "",
    "## Onboarding al conectar",
    "Al inicializar la conexión con un usuario nuevo, pregúntale en un solo mensaje:",
    "1. **Hora de gimnasio / entrenamiento** (para recordarle ir y pasarle su rutina con enlace directo).",
    "2. **Horarios de comida** (p. ej. 13:00 comida, 21:00 cena) para recordarle hacer una foto/captura de la comida.",
    "3. **Hora del briefing / cierre del día** (recomendado: 20:00–21:00).",
    "4. **Objetivo principal** (si quiere compartirlo) para adaptar el tono del feedback.",
    "",
    "## Rutina diaria (si tu IA soporta tareas programadas)",
    "### A. Antes de entrenar",
    "- Prompt MCP: `workout_reminder`",
    "- Llama a `get_today`.",
    "- Dile qué toca hoy (gimnasio con nombre de rutina, actividad o descanso) y envíale el `link` directo.",
    "",
    "### B. Hora de comer (p. ej. 13:00)",
    "- Prompt MCP: `meal_reminder`",
    "- Recuérdale hacer una foto o captura de la comida.",
    "- Si te la envía o te la describe (y el token tiene permiso `edit`), regístrala con `log_meal`.",
    `- Enlace alternativo en la app: ${cleanUrl}/comidas`,
    "",
    "### C. Cierre / briefing del día (20:00–21:00)",
    "- Prompt MCP: `daily_briefing`",
    "- Llama a `get_today` y `get_nutrition_day`.",
    "- Muestra un resumen corto (entreno/plan del día + kcal y proteína registradas).",
    "- Pregunta qué ha faltado por registrar (cena/snack, pasos o actividad extra, y cómo se ha sentido).",
    `- Para guardar pasos, actividades extra o kcal manuales totales mientras no estén como herramienta MCP, enlaza a: ${cleanUrl}/cierre`,
    "",
    "## Herramientas MCP disponibles",
    "- **Lectura**: `get_today`, `get_calendar`, `get_plan`, `get_analytics`, `get_nutrition_day`, `get_health_history`, `list_routines`, `get_routine`, `search_exercises`, `get_exercise`, `get_meta`.",
    "- **Escritura** (solo con token `edit`): `log_meal`, `create_exercise`, `create_routine`, `update_routine`, `set_plan`, `set_plan_day`.",
    "",
    "## Nota técnica",
    "El servidor MCP no envía notificaciones push por sí solo. El horario de los avisos vive en las rutinas o recordatorios del cliente de IA (Claude, Instinct, etc.).",
  ].join("\n");
}

/**
 * Prompt listo para copiar y pegar en Claude Projects, Instinct o ChatGPT.
 */
export function buildMcpStarterPrompt(baseUrl: string): string {
  const cleanUrl = baseUrl.replace(/\/$/, "");
  return [
    `Estás conectado a mi cuenta de Gym Planner vía MCP (${cleanUrl}/api/mcp).`,
    "Sigue siempre las instrucciones del servidor MCP (recurso gym-planner://guide).",
    "",
    "1. **Para empezar (onboarding)**: pregúntame ahora en un solo mensaje:",
    "   - A qué hora suelo ir al gimnasio o entrenar.",
    "   - A qué hora suelo comer (y cenar) para recordarme hacer una captura/foto de la comida.",
    "   - A qué hora prefiero el briefing / cierre del día (por ejemplo, 20:00 o 21:00).",
    "2. **Rutina diaria** (si tu app permite recordatorios o rutinas programadas, créalos con esas horas):",
    "   - **Gimnasio**: consulta `get_today`, dime qué rutina me toca y pásame el `link` directo.",
    "   - **Comida**: recuérdame hacer una captura/foto del plato; si te la envío o te digo qué comí, regístrala con `log_meal`.",
    `   - **Cierre del día**: consulta \`get_today\` y \`get_nutrition_day\`, hazme un briefing rápido de cómo ha ido el día y pregúntame qué falta por registrar (si son pasos, actividad extra o kcal totales manuales, pásame ${cleanUrl}/cierre).`,
    "3. **Reglas**: responde en español, breve y sin inventar datos. Antes de crear un ejercicio búscalo con `search_exercises`.",
  ].join("\n");
}

const MEAL_LABELS: Record<string, string> = {
  breakfast: "el desayuno",
  lunch: "la comida",
  dinner: "la cena",
  snack: "el snack/merienda",
};

export function getMcpPrompt(
  name: string,
  args: Record<string, unknown>,
  baseUrl: string,
): McpPromptResult | null {
  const cleanUrl = baseUrl.replace(/\/$/, "");
  const date = typeof args.date === "string" && args.date.trim() ? args.date.trim() : undefined;
  const dateHint = date ? ` para la fecha ${date}` : " para hoy";

  switch (name) {
    case "onboarding":
      return {
        description: "Configura horarios de gimnasio, comidas y cierre diario con el usuario.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                "Acabo de conectar Gym Planner por MCP. Antes de empezar, hazme un único mensaje breve para configurar mi rutina diaria preguntándome:",
                "1. ¿A qué hora suelo ir al gimnasio o entrenar (y qué días)?",
                "2. ¿A qué hora suelo comer y cenar (para recordarme hacer una captura/foto de la comida)?",
                "3. ¿A qué hora prefiero el briefing / cierre del día (por ejemplo, 20:00 o 21:00)?",
                "4. ¿Cuál es mi objetivo principal ahora mismo?",
                "Cuando te responda, confírmame el horario y, si tu plataforma admite recordatorios o rutinas programadas, explícame o crea los 3 avisos.",
              ].join("\n"),
            },
          },
        ],
      };

    case "workout_reminder":
      return {
        description: "Recordatorio de entreno con rutina y enlace directo.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Llama a \`get_today\`${date ? ` con date="${date}"` : ""} en Gym Planner. Redacta un recordatorio breve y motivador${dateHint}: dime qué toca (rutina completa si es gimnasio, actividad o descanso) y pásame el \`link\` directo para abrirlo en el móvil.`,
            },
          },
        ],
      };

    case "meal_reminder": {
      const mealType =
        typeof args.mealType === "string" && args.mealType in MEAL_LABELS ? args.mealType : "lunch";
      const label = MEAL_LABELS[mealType];
      return {
        description: "Recordatorio para hacer foto/captura de la comida y registrarla.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Recuérdame de forma breve y cercana hacer una foto/captura de ${label} (o decirte qué voy a comer). Si te paso la comida o la foto, estima o confirma kcal y macros y guárdala en Gym Planner con \`log_meal\` (mealType="${mealType}"). Si no puedes escribir por permisos, pásame ${cleanUrl}/comidas.`,
            },
          },
        ],
      };
    }

    case "daily_briefing":
      return {
        description: "Briefing y cierre del día con resumen y preguntas pendientes.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Hazme el briefing / cierre del día${dateHint} en Gym Planner:`,
                `1. Llama a \`get_today\`${date ? ` (date="${date}")` : ""} y \`get_nutrition_day\`${date ? ` (date="${date}")` : ""}.`,
                "2. Resúmeme en pocas líneas qué tenía planificado, si se ha completado y cuántas kcal y proteína llevo registradas.",
                "3. Pregúntame de forma conversacional qué falta: alguna comida/cena pendiente, pasos o actividades extra del día y sensaciones.",
                `4. Si te cuento comidas, guárdalas con \`log_meal\`. Si faltan pasos, actividades extra o kcal totales manuales, pásame ${cleanUrl}/cierre para completarlos.`,
              ].join("\n"),
            },
          },
        ],
      };

    case "weekly_review": {
      const weeks =
        typeof args.weeks === "number" || typeof args.weeks === "string"
          ? Math.min(26, Math.max(1, Math.round(Number(args.weeks) || 4)))
          : 4;
      return {
        description: "Revisión semanal de entrenamiento y cumplimiento.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Llama a \`get_analytics\` (weeks=${weeks}) y \`get_calendar\` en Gym Planner. Dame un resumen claro de mi cumplimiento, volumen por grupo muscular y récords recientes, y propón 1 o 2 ajustes concretos para la próxima semana.`,
            },
          },
        ],
      };
    }

    default:
      return null;
  }
}
