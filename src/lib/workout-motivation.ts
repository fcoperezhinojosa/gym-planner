import { activityLabel } from "./kcal";
import { resolveDay, type DayKind, type OverrideLike, type PlanDayLike, type PlanLike } from "./schedule";
import type { PushPayload } from "./reminders";

export type WorkoutTimeSlot = "morning" | "midday" | "afternoon" | "night";
export type WorkoutMessageStyle = "funny" | "hype" | "tough";
export type WorkoutReminderTone = "auto" | WorkoutMessageStyle;

export type WorkoutMotivationTemplate = {
  slot: WorkoutTimeSlot;
  style: WorkoutMessageStyle;
  title: string;
  titleWithPlan: string;
  body: string;
  bodyWithPlan?: string;
};

export const WORKOUT_TIME_SLOT_META: Record<
  WorkoutTimeSlot,
  { emoji: string; label: string; hint: string }
> = {
  morning: {
    emoji: "☀️",
    label: "Mañana",
    hint: "Humor anti-sueño para despegar de la cama",
  },
  midday: {
    emoji: "⚡",
    label: "Mediodía",
    hint: "Chute de energía para romper la rutina",
  },
  afternoon: {
    emoji: "🛋️",
    label: "Tarde / post-curro",
    hint: "Anti-pereza para ganar la batalla al sofá",
  },
  night: {
    emoji: "🌙",
    label: "Noche",
    hint: "Último empujón del club nocturno",
  },
};

export const WORKOUT_REMINDER_TONES: readonly {
  value: WorkoutReminderTone;
  label: string;
  desc: string;
}[] = [
  {
    value: "auto",
    label: "Mix divertido y motivador",
    desc: "Combina humor, buena vibra y algún empujón cañero según la hora",
  },
  {
    value: "funny",
    label: "Humor para reírse",
    desc: "Mensajes graciosos para quitarte el sueño o la pereza con una sonrisa",
  },
  {
    value: "hype",
    label: "Motivación a tope",
    desc: "Energía positiva para empezar la sesión con ganas",
  },
  {
    value: "tough",
    label: "Cañero sin excusas",
    desc: "Toque simpático de entrenador para no negociar con la pereza",
  },
];

export const WORKOUT_TIME_OPTIONS: readonly {
  hour: number;
  minute: 0 | 30;
  value: string;
  label: string;
}[] = Array.from({ length: 38 }, (_, i) => {
  const hour = 5 + Math.floor(i / 2);
  const minute: 0 | 30 = i % 2 === 0 ? 0 : 30;
  const label = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return { hour, minute, value: label, label };
});

export function isValidWorkoutTone(v: unknown): v is WorkoutReminderTone {
  return v === "auto" || v === "funny" || v === "hype" || v === "tough";
}

export function normalizeWorkoutMinute(minute: number): 0 | 30 {
  return minute >= 30 ? 30 : 0;
}

export function timeSlotForHour(hour: number): WorkoutTimeSlot {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 16) return "midday";
  if (h >= 16 && h < 21) return "afternoon";
  return "night";
}

/**
 * Biblioteca de mensajes motivadores y graciosos para arrancar la rutina,
 * adaptados a cada franja horaria (mañana con sueño, mediodía, tarde post-trabajo y noche).
 */
export const WORKOUT_MOTIVATION_MESSAGES: readonly WorkoutMotivationTemplate[] = [
  /* ───────────── MAÑANA (05:00 – 11:59) ───────────── */
  {
    slot: "morning",
    style: "funny",
    title: "🚨 Hey, go to the fucking gym!",
    titleWithPlan: "🚨 Hey, go to the fucking gym! Toca {plan}",
    body: "Sin dramas ni excusas mañaneras. Café en vena, cascos puestos y a reventar el hierro 💪",
    bodyWithPlan: "Menos mirar el techo y más levantar discos. Café en vena y a reventar {plan} 💪",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🥐 No seas un mileurista, bro",
    titleWithPlan: "🥐 No seas un mileurista · Hoy toca {plan}",
    body: "Deja la panza de curasanes, sal de la cama y escapa de la Matrix rumbo al gym 💸🏋️",
    bodyWithPlan: "Suelta los curasanes, deja la cama y escapa de la Matrix reventando {plan} 💸🏋️",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🥜 LIGHTWEIGHT, BABY! ¡Arriba!",
    titleWithPlan: "🥜 YEAH BUDDY! Hoy toca {plan}",
    body: "Ronnie Coleman no posponía la alarma, gritaba YEAH BUDDY! Ain't nothin' but a peanut 💪",
    bodyWithPlan: "«Ain't nothin' but a peanut!» Quítate las legañas, sube la música y a destrozar {plan} 💪",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🚤 WHO'S GONNA CARRY THE BOATS?!",
    titleWithPlan: "🚤 WHO'S GONNA CARRY THE BOATS?! ({plan})",
    body: "¿Quién va a cargar los barcos si sigues abrazado al nórdico? Stay hard y tira pal gym 🔥",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🧪 La creatina ya está cargada…",
    titleWithPlan: "🧪 Creatina al 100 % · Toca {plan}",
    body: "No te tomas 5 g al día para hacer cardio dándole vueltas a la almohada. ¡Arriba! 😂",
  },
  {
    slot: "morning",
    style: "funny",
    title: "☕ ¡Despierta, que toca entrenar!",
    titleWithPlan: "☕ ¡Arriba, que hoy toca {plan}!",
    body: "La cama te quiere mucho, pero no te va a poner fuerte. Agua fría en la cara y al lío 💪",
    bodyWithPlan: "La cama te abraza muy bien, pero no te va a sacar {plan}. Agua fría, café y al lío 💪",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🧟‍♂️ De zombi a titán en 15 min",
    titleWithPlan: "🧟‍♂️ Modo zombi OFF · Hoy toca {plan}",
    body: "Sí, ahora pareces un extra de The Walking Dead, pero tras la primera serie te sientes invencible.",
    bodyWithPlan: "Ahora mismo tienes cara de lunes, pero en cuanto calientes con {plan} te vienes arriba seguro.",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🛏️ Tu almohada te está tendiendo una trampa",
    titleWithPlan: "🛏️ Suelta la almohada · Toca {plan}",
    body: "«5 minutitos más» es la mayor estafa piramidal de la historia. Zapatillas puestas y a comerte la mañana.",
  },
  {
    slot: "morning",
    style: "funny",
    title: "✈️ Quita el modo avión a esos músculos",
    titleWithPlan: "✈️ Despegamos · Hoy toca {plan}",
    body: "Tu cerebro aún está cargando al 12 %, pero tus piernas ya saben el camino al gym. ¡Vamos!",
    bodyWithPlan: "Tu cerebro sigue cargando al 12 %, pero ya toca activar el cuerpo con {plan}. ¡Arriba!",
  },
  {
    slot: "morning",
    style: "funny",
    title: "⏰ El despertador ya hizo su parte…",
    titleWithPlan: "⏰ Despertador OK · Turno de {plan}",
    body: "Promesa oficial: nadie se ha arrepentido nunca de entrenar por la mañana (solo de los 3 primeros minutos).",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🥐 Los músculos no desayunan solos",
    titleWithPlan: "🥐 Desayuno de campeones: {plan}",
    body: "Un buen café, cara de persona funcional y a levantar hierro antes de que el mundo se entere.",
    bodyWithPlan: "Un café bien cargado y a comerte {plan} antes de que el resto del mundo se entere.",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🐓 Hasta el gallo pregunta por ti",
    titleWithPlan: "🐓 ¡Buenos días! Hoy toca {plan}",
    body: "Si consigues salir de las sábanas hoy, ya has hecho el ejercicio más difícil del día. Lo demás es paseo.",
  },
  {
    slot: "morning",
    style: "funny",
    title: "🔋 Cargando persona… 34 %",
    titleWithPlan: "🔋 Cargando modo {plan}…",
    body: "El 66 % restante se desbloquea en cuanto suene tu temazo y toques la primera mancuerna 🎧",
  },
  {
    slot: "morning",
    style: "hype",
    title: "🌅 ¡A por la mejor parte del día!",
    titleWithPlan: "🌅 ¡Buenos días! Hoy toca {plan}",
    body: "Entrenar temprano te deja energía de sobra para todo el día. Vamos a empezar sumando una victoria 🔥",
    bodyWithPlan: "Empezar el día cumpliendo con {plan} te pone en modo imparable el resto de la jornada 🔥",
  },
  {
    slot: "morning",
    style: "hype",
    title: "🚀 Arranca el día en modo campeón",
    titleWithPlan: "🚀 Mañana de {plan} · ¡A darle!",
    body: "Tu yo de esta noche te va a dar las gracias por haberlo dado todo ya por la mañana 💪",
  },
  {
    slot: "morning",
    style: "hype",
    title: "✨ Hoy te vas a sentir genial",
    titleWithPlan: "✨ Listo para disfrutar {plan}",
    body: "Solo cuesta arrancar los primeros minutos; luego es todo dopamina, buen rollo y orgullo del bueno.",
  },
  {
    slot: "morning",
    style: "hype",
    title: "🏆 Primera victoria del día a la vista",
    titleWithPlan: "🏆 A conquistar {plan} esta mañana",
    body: "Mientras medio mundo sigue dando vueltas en la cama, tú ya estás construyendo tu mejor versión.",
  },
  {
    slot: "morning",
    style: "tough",
    title: "🏆 Arnold no negociaba con la alarma",
    titleWithPlan: "🏆 Modo Cbum activado · Toca {plan}",
    body: "Cero lloros, cero «5 minutitos más». Arriba y a construir esa espalda de armario empotrado 💪",
  },
  {
    slot: "morning",
    style: "tough",
    title: "🚨 Prohibido posponer la alarma",
    titleWithPlan: "🚨 Sin excusas · Hoy toca {plan}",
    body: "No lo pienses demasiado: pies al suelo, ropa puesta y a entrenar antes de que el sueño negocie contigo.",
    bodyWithPlan: "Cero debate con la almohada: pies al suelo, ropa puesta y a reventar {plan} 💥",
  },
  {
    slot: "morning",
    style: "tough",
    title: "💪 La disciplina madruga contigo",
    titleWithPlan: "💪 A madrugar con {plan}",
    body: "El sueño se quita en 5 minutos; las ganas de haber cumplido te duran todo el día. ¡Vamos!",
  },
  {
    slot: "morning",
    style: "tough",
    title: "⚡ Las pesas no se levantan solas",
    titleWithPlan: "⚡ {plan} te está esperando",
    body: "Se acabó la fase horizontal del día. Ponte vertical, bebe agua y demuestra quién manda aquí.",
  },
  {
    slot: "morning",
    style: "tough",
    title: "🔥 Hoy NO gana la pereza",
    titleWithPlan: "🔥 Pereza 0 – {plan} 1",
    body: "Si hoy no apetece, hoy vale doble. Cruza la puerta y deja que el calentamiento haga el resto.",
  },

  /* ───────────── MEDIODÍA (12:00 – 15:59) ───────────── */
  {
    slot: "midday",
    style: "funny",
    title: "🚨 Hey, go to the fucking gym!",
    titleWithPlan: "🚨 Hey, go to the fucking gym! ({plan})",
    body: "Deja el Excel respirar una hora. Los correos pueden esperar, las ganancias NO 💪",
  },
  {
    slot: "midday",
    style: "funny",
    title: "🍗 Ese tupper de pollo con arroz no se justifica solo",
    titleWithPlan: "🍗 Pollo, arroz y {plan} · El combo sagrado",
    body: "Un buen gymbro cumple al mediodía. Suelta el ratón y a bombear sangre a esos músculos 🔥",
  },
  {
    slot: "midday",
    style: "funny",
    title: "🥜 YEAH BUDDY! Hora de hierro",
    titleWithPlan: "🥜 LIGHTWEIGHT, BABY! Toca {plan}",
    body: "Cambia la silla ergonómica por la barra olímpica. Ain't nothin' but a peanut 🏋️",
  },
  {
    slot: "midday",
    style: "funny",
    title: "🪑 ¡Despega el culo de la silla!",
    titleWithPlan: "🪑 Pausa de silla · Toca {plan}",
    body: "Llevas toda la mañana mirando pantallas. Tu espalda te suplica un cambio de aires y un poco de hierro.",
    bodyWithPlan: "Descansa de pantallas y dale alegría al cuerpo: toca cambio de chip con {plan} 💪",
  },
  {
    slot: "midday",
    style: "funny",
    title: "🧠 Reinicia el cerebro a base de series",
    titleWithPlan: "🧠 Reset de mediodía: {plan}",
    body: "Ni el café más cargado te despierta la tarde como una buena sesión ahora. ¡A despejar la cabeza!",
  },
  {
    slot: "midday",
    style: "funny",
    title: "🥪 Antes o después del tupper… ¡entreno!",
    titleWithPlan: "🥪 Parada técnica para {plan}",
    body: "Aprovecha el hueco del mediodía: menos excusas, más endorfinas y luego la comida sabe el triple de rica.",
  },
  {
    slot: "midday",
    style: "funny",
    title: "📉 Alerta de bajón de mediodía",
    titleWithPlan: "📉 Corta el bajón con {plan}",
    body: "Tienes dos opciones: bostezar mirando el reloj o mover el cuerpo y volver como una moto. Tú eliges 🚀",
  },
  {
    slot: "midday",
    style: "funny",
    title: "🏋️ Tu silla te echa de menos… ¡que espere!",
    titleWithPlan: "🏋️ Cambia la silla por {plan}",
    body: "Escápate un rato a sudar. Los problemas de la mañana seguirán ahí, pero tú volverás el doble de fuerte.",
  },
  {
    slot: "midday",
    style: "hype",
    title: "⚡ Recarga de energía a mitad del día",
    titleWithPlan: "⚡ Mediodía de {plan} · ¡Vamos!",
    body: "Romper el día entrenando es un superpoder: despejas la mente y la tarde se pasa volando 🔥",
  },
  {
    slot: "midday",
    style: "hype",
    title: "💥 Tu momento del día ha llegado",
    titleWithPlan: "💥 Hora de brillar con {plan}",
    body: "Pausa el piloto automático y regálate esta sesión para ti. Saldrás con las pilas al 100 %.",
  },
  {
    slot: "midday",
    style: "hype",
    title: "🎯 Cumple ahora y disfruta la tarde libre",
    titleWithPlan: "🎯 Deja listo {plan} al mediodía",
    body: "Qué gustazo terminar de entrenar pronto y tener el resto del día ya con los deberes hechos 💪",
  },
  {
    slot: "midday",
    style: "tough",
    title: "⏱️ No dejes que se te pase el hueco",
    titleWithPlan: "⏱️ Ahora o nunca · Toca {plan}",
    body: "Si lo pospones para luego, a las 8 te dará el doble de pereza. Zapatillas y a darle caña ya.",
  },
  {
    slot: "midday",
    style: "tough",
    title: "🔥 Corta el piloto automático",
    titleWithPlan: "🔥 A comerse {plan} sin excusas",
    body: "Un buen entreno de mediodía separa un día normal de un gran día. ¡A por ello!",
  },
  {
    slot: "midday",
    style: "tough",
    title: "💪 Cero pereza, máxima eficiencia",
    titleWithPlan: "💪 Turno de {plan} · ¡Al lío!",
    body: "Entras, lo das todo, cumples y sigues el día sintiéndote un titán. No hace falta más.",
  },

  /* ───────────── TARDE / POST-TRABAJO (16:00 – 20:59) ───────────── */
  {
    slot: "afternoon",
    style: "funny",
    title: "🚨 Hey, go to the fucking gym!",
    titleWithPlan: "🚨 Hey, go to the fucking gym! Toca {plan}",
    body: "Sí, has currado todo el día y estás reventado. ¿Y qué? Zapatillas y al hierro, que luego sales nuevo 💪",
    bodyWithPlan: "Da igual lo pesado que haya sido el curro: cascos puestos y a reventar {plan}. Luego lo agradeces 💪",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🥐 Escapa de la Matrix del sofá, bro",
    titleWithPlan: "🥐 Cero panza mileurista · Hoy toca {plan}",
    body: "No seas un mileurista comiendo curasanes en el sofá: levanta hierro y sube de nivel 😂🔥",
    bodyWithPlan: "El sofá y los curasanes son la trampa de la Matrix. Levántate y hazte respetar con {plan} 😂🔥",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🧠 El gym es más barato que el psicólogo",
    titleWithPlan: "🧠 Terapia de hierro: hoy toca {plan}",
    body: "Descarga todo el estrés del jefe y los correos levantando cosas pesadas y volviéndolas a dejar en el suelo 🏋️",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🚤 ¿Cansado? WHO'S GONNA CARRY THE BOATS?!",
    titleWithPlan: "🚤 Sin lloros post-curro · Toca {plan}",
    body: "La pereza te susurra «mañana». Goggins te grita desde la esquina. Ponte las zapatillas ya 🔥",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🦵 Prohibido saltarse el entreno de hoy",
    titleWithPlan: "🦵 No te hagas el loco, hoy toca {plan}",
    body: "Los amigos de verdad no dejan que te quedes en el sofá. Tu yo del verano te está vigilando 👀💪",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🛋️ ¡Aléjate del sofá despacio!",
    titleWithPlan: "🛋️ ¡Cuidado con el sofá! Toca {plan}",
    body: "El sofá te está haciendo ojitos después de trabajar, pero es una trampa mortal: si te sientas, pierdes 😂",
    bodyWithPlan: "El sofá intenta secuestrarte tras el curro, pero hoy toca {plan}. Si te sientas un minuto, ¡cae la trampa!",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "💼 Cierra el portátil, abre el modo bestia",
    titleWithPlan: "💼 Fin del curro · Empieza {plan}",
    body: "Ya sobreviviste a los correos y reuniones de hoy. Ahora toca soltar ese estrés levantando hierro 🔥",
    bodyWithPlan: "Sobreviviste a la jornada laboral. Ahora toca desquitarse a gusto con {plan} 🔥",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🚨 Alerta de pereza post-trabajo",
    titleWithPlan: "🚨 Pereza post-curro detectada · {plan}",
    body: "Tu cerebro dice «hoy estoy cansado, mejor mañana». Tu cerebro miente. Solo ponte la ropa de gym y mira qué pasa.",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🔋 Cansancio mental ≠ cansancio físico",
    titleWithPlan: "🔋 Desconecta del curro con {plan}",
    body: "Después de trabajar parece que no puedes ni con tu alma, pero a los 10 min entrenando sales como nuevo ✨",
    bodyWithPlan: "Salir de trabajar da pereza cósmica, pero a los 10 minutos de {plan} se te olvida todo y sales nuevo ✨",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "😤 Terapia gratuita contra el estrés del curro",
    titleWithPlan: "😤 Terapia post-curro: {plan}",
    body: "Cada serie quema un correo pesado y cada repe borra una reunión eterna. ¡Venga, al gimnasio!",
    bodyWithPlan: "Cada serie de {plan} borra un correo pesado del día. No hay mejor terapia que esta 💪",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "👟 Truco infalible contra la pereza",
    titleWithPlan: "👟 Zapatillas puestas = {plan} hecho",
    body: "No pienses en toda la rutina: solo ponte las zapatillas. El resto ya va en piloto automático 😉",
    bodyWithPlan: "No pienses en las series de {plan}: solo ponte las zapatillas y sal por la puerta. Lo demás sale solo 😉",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "📺 Netflix NO se va a ir a ningún sitio",
    titleWithPlan: "📺 La serie puede esperar · Toca {plan}",
    body: "Ese capítulo seguirá ahí dentro de una hora, y te sabrá el doble de bien recién duchado y con el entreno hecho.",
  },
  {
    slot: "afternoon",
    style: "funny",
    title: "🏃‍♂️ ¡No pises casa o no vuelves a salir!",
    titleWithPlan: "🏃‍♂️ Directo a {plan} sin pasar por el sofá",
    body: "Ley universal de la física: en cuanto te quitas los zapatos en casa, la gravedad se multiplica por 10.",
  },
  {
    slot: "afternoon",
    style: "hype",
    title: "🔥 ¡Tu rato para desconectar de verdad!",
    titleWithPlan: "🔥 Hora de desconectar con {plan}",
    body: "Cambia las obligaciones por música a tope y una sesión para ti. Saldrás con otra cara y otra energía 🎧",
  },
  {
    slot: "afternoon",
    style: "hype",
    title: "💥 Dale la vuelta al día entrenando",
    titleWithPlan: "💥 A cerrar la tarde con {plan}",
    body: "Da igual cómo haya ido el día en el trabajo: si entrenas hoy, el día acaba en victoria 🏆",
    bodyWithPlan: "Da igual lo largo que haya sido el día: te marcas {plan} y lo conviertes en un día redondo 🏆",
  },
  {
    slot: "afternoon",
    style: "hype",
    title: "✨ La ducha de después vale oro",
    titleWithPlan: "✨ Piensa en cómo saldrás tras {plan}",
    body: "Visualiza esa sensación brutal de volver a casa con el deber cumplido, relajado y orgulloso 💪",
  },
  {
    slot: "afternoon",
    style: "hype",
    title: "🎧 Ponte tu playlist y a disfrutar",
    titleWithPlan: "🎧 Cascos puestos · Vamos a por {plan}",
    body: "Ya toca cambiar de chip. Una hora para moverte, superarte y recargar buen humor.",
  },
  {
    slot: "afternoon",
    style: "tough",
    title: "🥜 LIGHTWEIGHT, BABY! Al lío",
    titleWithPlan: "🥜 YEAH BUDDY! A destrozar {plan}",
    body: "Todo el mundo quiere estar fuerte, pero nadie quiere levantar pesas tras currar. Tú sí 🔥",
  },
  {
    slot: "afternoon",
    style: "tough",
    title: "⚡ Los días con pereza valen el doble",
    titleWithPlan: "⚡ Hoy {plan} vale el doble",
    body: "Ir cuando sobran ganas es fácil; ir tras un día de curro es lo que te hace imparable. ¡Vamos!",
  },
  {
    slot: "afternoon",
    style: "tough",
    title: "🚫 Cero negociaciones con la pereza",
    titleWithPlan: "🚫 Sin negociar · Toca {plan}",
    body: "No hace falta hacer el récord del mundo hoy, solo aparecer y cumplir. ¡Al lío!",
    bodyWithPlan: "No busques el día perfecto: aparece, haz {plan} y suma otro ladrillo a tu racha 💪",
  },
  {
    slot: "afternoon",
    style: "tough",
    title: "💪 Tu racha te está mirando",
    titleWithPlan: "💪 Protege tu racha con {plan}",
    body: "Has trabajado todo el día para los demás. Ahora dedícate una hora a ti sin excusas 🔥",
  },
  {
    slot: "afternoon",
    style: "tough",
    title: "🏋️ El sofá te debilita, la barra te fortalece",
    titleWithPlan: "🏋️ Sofá 0 – {plan} 1",
    body: "Cinco minutos para cambiarte y en marcha. Hoy cumples sí o sí.",
  },

  /* ───────────── NOCHE (21:00 – 04:59) ───────────── */
  {
    slot: "night",
    style: "funny",
    title: "🚨 Hey, go to the fucking gym! (turno noche)",
    titleWithPlan: "🚨 Hey, go to the fucking gym! ({plan})",
    body: "El pijama puede esperar. La gloria nocturna (y las máquinas vacías) te están llamando 🦉💪",
  },
  {
    slot: "night",
    style: "funny",
    title: "🥐 Mientras la Matrix ve series, tú entrenas",
    titleWithPlan: "🥐 Cero excusas mileuristas · {plan}",
    body: "Nada de tirarse a comer curasanes antes de dormir: cumple hoy y acuéstate como una bestia 🔥",
  },
  {
    slot: "night",
    style: "funny",
    title: "🥜 YEAH BUDDY! Turno de noche",
    titleWithPlan: "🥜 LIGHTWEIGHT, BABY! Toca {plan}",
    body: "¿Tarde? Los discos no miran el reloj. Entra, revienta la sesión y duerme como un rey 👑",
  },
  {
    slot: "night",
    style: "funny",
    title: "🦉 Club nocturno del hierro abierto",
    titleWithPlan: "🦉 Turno nocturno · Hoy toca {plan}",
    body: "Ventaja de entrenar tarde: menos gente, máquinas libres y luego duermes como un tronco 😴💪",
    bodyWithPlan: "Poca gente, buena música y {plan} solo para ti. Y de regalo, dormirás como un lirón 😴",
  },
  {
    slot: "night",
    style: "funny",
    title: "🦇 Batman también entrena de noche",
    titleWithPlan: "🦇 Modo Batman · Toca {plan}",
    body: "El pijama puede esperar una horita más. Vamos a darle caña y a cerrar el día por todo lo alto.",
  },
  {
    slot: "night",
    style: "funny",
    title: "🌙 Último tren del día hacia el gym",
    titleWithPlan: "🌙 Última llamada para {plan}",
    body: "Sí, la cama ya te llama por tu nombre, pero primero toca sudar un poco para ganártela como toca 😄",
  },
  {
    slot: "night",
    style: "funny",
    title: "🔋 Reserva secreta de energía activada",
    titleWithPlan: "🔋 Último empujón del día: {plan}",
    body: "Parece que no queda gasolina, pero en cuanto calientes aparece el turbo nocturno. ¡A por ello!",
  },
  {
    slot: "night",
    style: "hype",
    title: "🌟 Cierra el día como un campeón",
    titleWithPlan: "🌟 Remata el día con {plan}",
    body: "No hay mejor sensación que irse a dormir sabiendo que hoy también cumpliste 💪",
  },
  {
    slot: "night",
    style: "hype",
    title: "🔥 Último esfuerzo, máxima satisfacción",
    titleWithPlan: "🔥 A disfrutar {plan} antes de cerrar el día",
    body: "Una sesión tranquila a tu ritmo para soltar todo lo del día y descansar de lujo después.",
  },
  {
    slot: "night",
    style: "hype",
    title: "🏆 Acaba el día sumando",
    titleWithPlan: "🏆 Victoria nocturna con {plan}",
    body: "Aunque sea tarde, sacas tu momento y cumples. Eso sí que es compromiso contigo mismo.",
  },
  {
    slot: "night",
    style: "tough",
    title: "💪 Hoy no se queda sin hacer",
    titleWithPlan: "💪 {plan} no se perdona hoy",
    body: "Queda poca jornada, pero tiempo de sobra para entrenar y acostarte orgulloso. ¡Vamos!",
  },
  {
    slot: "night",
    style: "tough",
    title: "⚡ Sin dejarlo para mañana",
    titleWithPlan: "⚡ Hoy toca {plan}, no mañana",
    body: "Mañana te alegrarás muchísimo de no haberte rendido esta noche. ¡A por todas!",
  },
  {
    slot: "night",
    style: "tough",
    title: "🚀 El último empujón siempre merece la pena",
    titleWithPlan: "🚀 A rematar {plan} sin excusas",
    body: "Ponte los cascos, entra y hazlo tuyo. La cama te espera como premio al terminar.",
  },
];

export function getWorkoutMessagePool(
  slot: WorkoutTimeSlot,
  tone: WorkoutReminderTone,
): { index: number; template: WorkoutMotivationTemplate }[] {
  const result: { index: number; template: WorkoutMotivationTemplate }[] = [];
  for (let i = 0; i < WORKOUT_MOTIVATION_MESSAGES.length; i += 1) {
    const template = WORKOUT_MOTIVATION_MESSAGES[i];
    if (template.slot !== slot) continue;
    if (tone !== "auto" && template.style !== tone) continue;
    result.push({ index: i, template });
  }
  return result;
}

function cleanPlanName(planName: string | null | undefined): string | null {
  const trimmed = (planName ?? "").trim();
  if (!trimmed) return null;
  return trimmed.length > 36 ? `${trimmed.slice(0, 35)}…` : trimmed;
}

export function formatWorkoutMotivationPayload(
  template: WorkoutMotivationTemplate,
  opts: { planName?: string | null; isTest?: boolean } = {},
): PushPayload {
  const plan = cleanPlanName(opts.planName);
  const rawTitle = plan ? template.titleWithPlan.replaceAll("{plan}", plan) : template.title;
  const rawBody =
    plan && template.bodyWithPlan ? template.bodyWithPlan.replaceAll("{plan}", plan) : template.body;

  return {
    title: opts.isTest ? `${rawTitle} (prueba)` : rawTitle,
    body: rawBody,
    url: "/",
    tag: opts.isTest ? "workout-reminder-test" : "workout-reminder",
  };
}

export function pickWorkoutMotivationMessage(opts: {
  hour: number;
  tone?: WorkoutReminderTone | string;
  planName?: string | null;
  lastMsgIdx?: number | null;
  isTest?: boolean;
  rng?: () => number;
}): {
  index: number;
  slot: WorkoutTimeSlot;
  style: WorkoutMessageStyle;
  payload: PushPayload;
} {
  const slot = timeSlotForHour(opts.hour);
  const tone: WorkoutReminderTone = isValidWorkoutTone(opts.tone) ? opts.tone : "auto";
  const rng = opts.rng ?? Math.random;

  let pool = getWorkoutMessagePool(slot, tone);
  if (pool.length === 0) {
    pool = getWorkoutMessagePool(slot, "auto");
  }
  const filtered =
    pool.length > 1 && opts.lastMsgIdx !== null && opts.lastMsgIdx !== undefined
      ? pool.filter((item) => item.index !== opts.lastMsgIdx)
      : pool;
  const candidates = filtered.length > 0 ? filtered : pool;
  const chosen = candidates[Math.floor(rng() * candidates.length) % candidates.length] ?? pool[0];

  return {
    index: chosen.index,
    slot,
    style: chosen.template.style,
    payload: formatWorkoutMotivationPayload(chosen.template, {
      planName: opts.planName,
      isTest: opts.isTest,
    }),
  };
}

/** Resuelve el nombre legible del plan del día (nombre de rutina o etiqueta de actividad). */
export function plannedTargetLabel(
  slot: { kind: DayKind; routineId: number | null; activityType: string | null },
  routineNameById: ReadonlyMap<number, string>,
): string | null {
  if (slot.kind === "workout") {
    if (slot.routineId !== null) {
      return routineNameById.get(slot.routineId) ?? null;
    }
    return null;
  }
  if (slot.kind === "activity" && slot.activityType) {
    return activityLabel(slot.activityType);
  }
  return null;
}

export type UpcomingWorkoutReminderDay =
  | { skip: true }
  | { skip: false; title: string; body: string };

export type UpcomingPlanSlot = {
  date: string;
  skip: boolean;
  planName: string | null;
};

/** PRNG determinista (mulberry32) para que la sincronización de 14 días sea estable en un mismo día. */
export function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resuelve los slots de los próximos días (si descansa o qué rutina/actividad toca). */
export function resolveUpcomingPlanSlots(opts: {
  dates: readonly string[];
  plan: PlanLike | null;
  days: PlanDayLike[];
  overrides: OverrideLike[];
  routines: readonly { id: number; name: string }[];
  /** Lo ya hecho hoy: con el entreno empezado, o la actividad del plan registrada, sobra el aviso. */
  done?: { date: string; hasSession: boolean; activityTypes: readonly string[] };
}): UpcomingPlanSlot[] {
  const routineNameById = new Map(opts.routines.map((r) => [r.id, r.name]));
  return opts.dates.map((date) => {
    const resolved = resolveDay(date, opts.plan, opts.days, opts.overrides);
    const alreadyDone =
      opts.done?.date === date &&
      (opts.done.hasSession ||
        (resolved.kind === "activity" &&
          resolved.activityType !== null &&
          opts.done.activityTypes.includes(resolved.activityType)));
    if (alreadyDone || (resolved.source !== "none" && resolved.kind === "rest")) {
      return { date, skip: true, planName: null };
    }
    return {
      date,
      skip: false,
      planName: plannedTargetLabel(resolved, routineNameById),
    };
  });
}

/** Genera el mapa fecha -> aviso motivador a partir de los slots resueltos sin repetir días seguidos. */
export function buildUpcomingWorkoutDaysFromSlots(opts: {
  slots: readonly UpcomingPlanSlot[];
  hour: number;
  tone: WorkoutReminderTone | string;
  initialLastIdx?: number | null;
  rng?: () => number;
}): Record<string, UpcomingWorkoutReminderDay> {
  const result: Record<string, UpcomingWorkoutReminderDay> = {};
  let lastIdx: number | null = opts.initialLastIdx ?? null;

  for (const slot of opts.slots) {
    if (slot.skip) {
      result[slot.date] = { skip: true };
      continue;
    }
    const picked = pickWorkoutMotivationMessage({
      hour: opts.hour,
      tone: opts.tone,
      planName: slot.planName,
      lastMsgIdx: lastIdx,
      rng: opts.rng,
    });
    lastIdx = picked.index;
    result[slot.date] = {
      skip: false,
      title: picked.payload.title,
      body: picked.payload.body,
    };
  }

  return result;
}

/**
 * Precalcula los avisos de los próximos días (p. ej. 14 días) para sincronizarlos
 * con la alarma nativa Android, respetando días de descanso y rotando mensajes sin repetir.
 */
export function buildUpcomingWorkoutReminders(opts: {
  dates: readonly string[];
  plan: PlanLike | null;
  days: PlanDayLike[];
  overrides: OverrideLike[];
  routines: readonly { id: number; name: string }[];
  hour: number;
  tone: WorkoutReminderTone | string;
  initialLastIdx?: number | null;
  rng?: () => number;
}): Record<string, UpcomingWorkoutReminderDay> {
  const slots = resolveUpcomingPlanSlots(opts);
  return buildUpcomingWorkoutDaysFromSlots({
    slots,
    hour: opts.hour,
    tone: opts.tone,
    initialLastIdx: opts.initialLastIdx,
    rng: opts.rng,
  });
}
