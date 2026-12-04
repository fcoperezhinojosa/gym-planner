export type CelebrationAnimationId =
  | "went-to-the-gym"
  | "carried-the-boats"
  | "escaped-matrix"
  | "absolute-cinema"
  | "protein-unlocked"
  | "over-9000"
  | "stairs-tomorrow"
  | "champion-belt"
  | "iron-science"
  | "cum-laude"
  | "spartan-mode"
  | "dopamine-zen";

export type CelebrationPhrase = readonly [headline: string, subtitle: string];

export type CelebrationSpec = {
  id: CelebrationAnimationId;
  badge: string;
  topCaption: string;
  bottomCaption: string;
  phrases: readonly CelebrationPhrase[];
};

export type CelebrationMoment = {
  animationId: CelebrationAnimationId;
  phraseIndex: number;
};

export type CelebrationRotationState = {
  seenIds: CelebrationAnimationId[];
  lastId: CelebrationAnimationId | null;
};

export const EMPTY_CELEBRATION_ROTATION: CelebrationRotationState = {
  seenIds: [],
  lastId: null,
};

const CELEBRATION_STORAGE_KEY = "gp:celebration-rotation:v2";

/**
 * 12 animaciones SVG/CSS con el branding de Gym Planner y frases motivadoras
 * para celebrar cuando terminas el último ejercicio pendiente de tu rutina.
 */
export const CELEBRATION_ANIMATIONS: readonly CelebrationSpec[] = [
  {
    id: "went-to-the-gym",
    badge: "RESPECT +1000",
    topCaption: "GO TO THE FUCKING GYM?",
    bottomCaption: "¡HECHO, MÁQUINA!",
    phrases: [
      [
        "¡Qué grande, bien hecho! Has clavado la rutina de hoy 🔥",
        "Mucho hablar de «go to the fucking gym»… y tú has venido, has cumplido y te has pasado el juego.",
      ],
      [
        "¡Vaya curro te has pegado hoy, bestia! 💪",
        "Cero excusas, cero lloros. Has tachado hasta el último ejercicio como un auténtico titán.",
      ],
      [
        "¡Misión cumplida, crack! Hoy te coronas 👑",
        "Cuando costaba arrancar, ahí estuviste. Ahora a disfrutar esa sensación brutal de deber cumplido.",
      ],
    ],
  },
  {
    id: "carried-the-boats",
    badge: "STAY HARD",
    topCaption: "WHO'S GONNA CARRY THE BOATS?",
    bottomCaption: "¡TÚ, TITÁN!",
    phrases: [
      [
        "¡Los barcos están en la orilla, titán! 🚤🔥",
        "Hoy no negociaste con la pereza ni un segundo. Buen curro, de los que forjan acero.",
      ],
      [
        "¡Disciplina modo leyenda desbloqueada! 💥",
        "Mientras otros buscan excusas, tú te acabas de cargar la rutina entera a la espalda.",
      ],
      [
        "¡Qué mentalidad! Ni un paso atrás hoy ⚡",
        "Cansancio temporal, orgullo eterno. Hoy has cumplido como los grandes.",
      ],
    ],
  },
  {
    id: "escaped-matrix",
    badge: "NO MILEURISTA",
    topCaption: "CERO PANZA DE CURASANES",
    bottomCaption: "ESCAPASTE DE LA MATRIX, BRO",
    phrases: [
      [
        "¡Adiós sofá, adiós Matrix! Menudo entrenaco 🕶️🔥",
        "Hoy le has ganado por goleada a la pereza y a los curasanes. Nivel de bro: legendario.",
      ],
      [
        "¡Vaya nivelazo te acabas de marcar hoy! 💪",
        "Con esta constancia no te para nadie. Ducha, buena comida y a descansar como un rey.",
      ],
      [
        "¡Rutina al saco, máquina! Cero excusas 🚀",
        "Otro día sumando ladrillos mientras el resto sigue scrolleando en el sofá.",
      ],
    ],
  },
  {
    id: "absolute-cinema",
    badge: "OBRA DE ARTE",
    topCaption: "ESTE ENTRENO HA SIDO",
    bottomCaption: "ABSOLUTE CINEMA",
    phrases: [
      [
        "¡Cine puro lo que acabas de hacer hoy! 🎬🏆",
        "Si esto fuera una película, ya tendrías el Óscar al mejor curro del gimnasio.",
      ],
      [
        "¡De pie y aplaudiendo, qué sesión! 👏🔥",
        "Serie a serie, ejercicio a ejercicio, has clavado un entrenamiento para enmarcar.",
      ],
      [
        "¡Obra maestra del hierro completada! ✨💪",
        "Qué gustazo tachar el último ejercicio sabiendo que lo has dado absolutamente todo.",
      ],
    ],
  },
  {
    id: "protein-unlocked",
    badge: "+500 XP FUERZA",
    topCaption: "RUTINA 100 % COMPLETADA",
    bottomCaption: "BATIDO Y TUPPER DESBLOQUEADOS",
    phrases: [
      [
        "¡Bien hecho, bestia! Te has ganado el festín 🍗🥤",
        "Entreno cerrado al 100 %. Ahora toca proteína, ducha de campeón y a presumir de curro.",
      ],
      [
        "¡Qué máquina eres! Rutina fulminada ⚡🏆",
        "Cada gota de sudor de hoy cuenta. Tu yo del futuro te está haciendo la ola.",
      ],
      [
        "¡Nivel subido! Aprobado por el consejo de los gains 👑",
        "Lo más difícil ya está hecho y con matrícula de honor. A recuperar fuerte.",
      ],
    ],
  },
  {
    id: "over-9000",
    badge: "OVER 9000!",
    topCaption: "NIVEL DE DISCIPLINA:",
    bottomCaption: "¡MÁS DE 9000!",
    phrases: [
      [
        "¡Hoy entrenaste en otra dimensión! ⚡🔥",
        "Energía al máximo y racha blindada. Cuando te pones así no hay quien te pare.",
      ],
      [
        "¡Aura de campeón al 100 %! 💥",
        "Has subido el listón otra vez. El radar de constancia acaba de saltar por los aires.",
      ],
      [
        "¡Modo potencia máxima completado! 🚀",
        "Cada repetición de hoy suma fuerza real. Gran trabajo, crack.",
      ],
    ],
  },
  {
    id: "stairs-tomorrow",
    badge: "VALE LA PENA",
    topCaption: "LO HAS DADO TODO",
    bottomCaption: "PERO MAÑANA TOCA SUBIR LAS ESCALERAS DE LADO",
    phrases: [
      [
        "Mañana te acordarás de hoy… con una sonrisa 😄💪",
        "Agujetas de las buenas, señal oficial de que has currado como un auténtico campeón.",
      ],
      [
        "¡Vaya paliza bien merecida! 🏆",
        "Hoy duele bonito, mañana presume el músculo. Qué gustazo acabar así.",
      ],
      [
        "¡Entrenaco firmado y sellado! 🔥",
        "Estira bien, cena rico y prepárate para las agujetas más orgullosas de la semana.",
      ],
    ],
  },
  {
    id: "champion-belt",
    badge: "UNDISPUTED",
    topCaption: "GANADOR POR K.O. TÉCNICO",
    bottomCaption: "CAMPEÓN DEL DÍA",
    phrases: [
      [
        "¡Árbitro, para el combate que lo has bordado! 🥊🏆",
        "Cinturón merecidísimo. Otra victoria limpia directa a tu historial.",
      ],
      [
        "¡Ganador indiscutible de la sesión de hoy! 👑",
        "Ni una sola excusa aguantó el primer asalto. Qué nivelazo.",
      ],
      [
        "¡Título defendido con nota! 💥",
        "Entraste, peleaste cada serie y saliste con el cinturón en alto.",
      ],
    ],
  },
  {
    id: "iron-science",
    badge: "CIENCIA PURA",
    topCaption: "FÓRMULA INFALIBLE:",
    bottomCaption: "CONSTANCIA + HIERRO = ÉXITO",
    phrases: [
      [
        "Ciencia aplicada al sudor: experimento de diez 🧪⚡",
        "Los números no mienten: cada serie de hoy suma resultados reales.",
      ],
      [
        "¡Hipótesis confirmada: eres una máquina! 🔬💪",
        "Dosis exacta de esfuerzo y disciplina. Fórmula probada en laboratorio.",
      ],
      [
        "¡Reacción perfecta de fuerza y constancia! ✨",
        "Otro día sumando evidencia científica a favor de tu mejor versión.",
      ],
    ],
  },
  {
    id: "cum-laude",
    badge: "CUM LAUDE",
    topCaption: "RUTINA DE HOY:",
    bottomCaption: "MATRÍCULA DE HONOR",
    phrases: [
      [
        "Otro día cumpliendo con sobresaliente 🎓✨",
        "Así se construyen los resultados: constancia diaria y cero atajos.",
      ],
      [
        "¡Graduado con honores en la sesión de hoy! 🏆",
        "Asistencia perfecta, actitud de diez y último ejercicio tachado.",
      ],
      [
        "¡Diploma de oro al buen curro! 📜💪",
        "Da gusto ver una rutina cerrada al 100 % con tanta disciplina.",
      ],
    ],
  },
  {
    id: "spartan-mode",
    badge: "CONQUISTADO",
    topCaption: "NI UN PASO ATRÁS",
    bottomCaption: "CONQUISTA DEL DÍA COMPLETADA",
    phrases: [
      [
        "Entraste, sudaste y venciste 🛡️🔥",
        "Así se defiende la racha. Orgullo total por el curro que te has pegado hoy.",
      ],
      [
        "¡Victoria espartana en el gimnasio! ⚔️💪",
        "Firme hasta la última repetición. Nada pudo frenarte hoy.",
      ],
      [
        "¡Territorio conquistado al 100 %! 🏆",
        "Otra batalla ganada a la pereza. Mañana serás todavía más fuerte.",
      ],
    ],
  },
  {
    id: "dopamine-zen",
    badge: "CERO CULPA",
    topCaption: "DEBERES HECHOS",
    bottomCaption: "DOPAMINA AL 100 %, CERO CULPA",
    phrases: [
      [
        "¡Ahora sí, descanso de campeón! ☁️✨",
        "Sofá, cena rica o lo que te apetezca… pero con la conciencia tranquilísima.",
      ],
      [
        "Endorfinas a tope y cabeza despejada 🧘‍♂️💚",
        "Qué paz interior da terminar la rutina sabiendo que hoy has cumplido.",
      ],
      [
        "¡Deberes hechos, modo disfrute activado! 🚀",
        "El resto del día sabe el doble de bien cuando ya dejaste el entreno listo.",
      ],
    ],
  },
];

export const CELEBRATION_BY_ID: Record<CelebrationAnimationId, CelebrationSpec> = Object.fromEntries(
  CELEBRATION_ANIMATIONS.map((m) => [m.id, m]),
) as Record<CelebrationAnimationId, CelebrationSpec>;

const VALID_IDS = new Set<string>(CELEBRATION_ANIMATIONS.map((m) => m.id));

function isCelebrationId(v: unknown): v is CelebrationAnimationId {
  return typeof v === "string" && VALID_IDS.has(v);
}

/**
 * Rota entre las 12 animaciones sin repetir ninguna hasta completar el ciclo,
 * y al reiniciar evita repetir la última mostrada.
 * En el estreno absoluto (sin historial), abre con "go to the fucking gym".
 */
export function pickNextCelebration(
  state: CelebrationRotationState,
  rng: () => number = Math.random,
): { moment: CelebrationMoment; nextState: CelebrationRotationState } {
  if (state.seenIds.length === 0 && state.lastId === null) {
    const featured = CELEBRATION_BY_ID["went-to-the-gym"];
    const phraseIndex = Math.floor(rng() * featured.phrases.length) % featured.phrases.length;
    return {
      moment: { animationId: featured.id, phraseIndex },
      nextState: {
        seenIds: [featured.id],
        lastId: featured.id,
      },
    };
  }

  const seenSet = new Set(state.seenIds);
  let pool = CELEBRATION_ANIMATIONS.filter((m) => !seenSet.has(m.id));
  let resetCycle = false;

  if (pool.length === 0) {
    resetCycle = true;
    pool = CELEBRATION_ANIMATIONS.filter((m) => m.id !== state.lastId);
    if (pool.length === 0) pool = [...CELEBRATION_ANIMATIONS];
  }

  const chosen = pool[Math.floor(rng() * pool.length) % pool.length] ?? CELEBRATION_ANIMATIONS[0];
  const phraseIndex = Math.floor(rng() * chosen.phrases.length) % chosen.phrases.length;

  return {
    moment: { animationId: chosen.id, phraseIndex },
    nextState: {
      seenIds: resetCycle ? [chosen.id] : [...state.seenIds, chosen.id],
      lastId: chosen.id,
    },
  };
}

export function readCelebrationRotation(): CelebrationRotationState {
  if (typeof window === "undefined") return EMPTY_CELEBRATION_ROTATION;
  try {
    const raw = localStorage.getItem(CELEBRATION_STORAGE_KEY);
    if (!raw) return EMPTY_CELEBRATION_ROTATION;
    const parsed = JSON.parse(raw) as Partial<CelebrationRotationState>;
    const seenIds = Array.isArray(parsed.seenIds)
      ? Array.from(new Set(parsed.seenIds.filter(isCelebrationId)))
      : [];
    const lastId = isCelebrationId(parsed.lastId) ? parsed.lastId : null;
    return { seenIds, lastId };
  } catch {
    return EMPTY_CELEBRATION_ROTATION;
  }
}

export function writeCelebrationRotation(state: CelebrationRotationState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CELEBRATION_STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export type ExerciseProgressLike = {
  done: number;
  total: number;
};

/**
 * Devuelve true cuando hay al menos un ejercicio con series y todas las series
 * de todos los ejercicios de la sesión están completadas.
 */
export function isSessionFullyCompleted(exercises: readonly ExerciseProgressLike[]): boolean {
  if (exercises.length === 0) return false;
  let totalSets = 0;
  for (const ex of exercises) {
    if (ex.total < 0) return false;
    totalSets += ex.total;
    if (ex.done < ex.total) return false;
  }
  return totalSets > 0;
}

/**
 * Detecta la transición exacta de «quedaba al menos una serie pendiente»
 * a «toda la rutina de hoy completada al 100 %», sin importar el orden
 * en el que se hayan hecho los ejercicios.
 */
export function didJustCompleteWorkout(
  prevExercises: readonly ExerciseProgressLike[],
  nextExercises: readonly ExerciseProgressLike[],
): boolean {
  return !isSessionFullyCompleted(prevExercises) && isSessionFullyCompleted(nextExercises);
}

/**
 * Pequeña fanfarria de victoria con Web Audio API (sin ficheros externos).
 * Falla en silencio si el navegador bloquea el audio.
 */
export function playVictoryFanfare() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Acorde ascendente de victoria: C5 -> E5 -> G5 -> C6
    const notes: readonly [offset: number, freq: number, dur: number, peak: number][] = [
      [0.0, 523.25, 0.16, 0.12],
      [0.11, 659.25, 0.16, 0.13],
      [0.22, 783.99, 0.2, 0.14],
      [0.34, 1046.5, 0.42, 0.16],
    ];
    for (const [offset, freq, dur, peak] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.03);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {}
}

/** Vibración corta de celebración en móviles compatibles. */
export function triggerCelebrationHaptics() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate?.([70, 50, 70, 50, 170]);
    } catch {}
  }
}
