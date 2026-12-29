"use client";

import { useState } from "react";

/**
 * Cuando nos pases tus capturas reales de WhatsApp con Instinct,
 * solo hay que guardarlas en `public/landing/` y añadirlas aquí:
 *   { src: "/landing/instinct-1.jpg", caption: "Planificación diaria con enlaces directos" }
 * La sección las mostrará automáticamente en marcos de móvil limpios.
 */
const INSTINCT_SCREENSHOTS: readonly { src: string; caption: string }[] = [];

const MEAL_EXAMPLES = [
  {
    prompt: "Bowl de arroz basmati, 200 g de pollo a la plancha, medio aguacate y un huevo cocido",
    kcal: 645,
    protein: 52,
    carbs: 58,
    fat: 21,
    tag: "Almuerzo",
  },
  {
    prompt: "Foto del plato: salmón al horno con patata asada y espárragos verdes",
    kcal: 590,
    protein: 44,
    carbs: 42,
    fat: 26,
    tag: "Cena · Foto IA",
  },
  {
    prompt: "Yogur griego natural con 40 g de avena, arándanos y un cazo de proteína",
    kcal: 410,
    protein: 38,
    carbs: 44,
    fat: 8,
    tag: "Desayuno",
  },
] as const;

export function InstinctShowcase() {
  const [mealIdx, setMealIdx] = useState(0);
  const meal = MEAL_EXAMPLES[mealIdx];

  return (
    <div className="space-y-8">
      {/* Bloque 1: Comidas con IA */}
      <div className="grid gap-6 rounded-3xl border border-line bg-card p-6 shadow-sm sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
            Nutrición con IA
          </span>
          <h3 className="mt-3 font-display text-2xl font-bold text-fg">
            Registra tu comida en segundos, sin pesar cada gramo
          </h3>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">
            Escribe lo que has comido o sube una foto del plato. La IA estima calorías y macros (proteína, carbohidratos
            y grasas) y los compara con tu objetivo diario de pérdida de grasa, recomposición o volumen.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {MEAL_EXAMPLES.map((item, i) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => setMealIdx(i)}
                className={
                  i === mealIdx
                    ? "rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg shadow-sm"
                    : "rounded-xl bg-card-2 px-3 py-1.5 text-xs font-semibold text-muted hover:text-fg"
                }
              >
                {item.tag}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span className="font-semibold text-fg">Entrada natural o foto</span>
              <span className="rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-semibold text-mint-ink">
                Calculado por IA ✨
              </span>
            </div>
            <div className="mt-2.5 rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm text-fg">
              “{meal.prompt}”
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-line bg-card p-3 text-center">
                <div className="text-[11px] font-medium text-muted">Calorías</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-fg tabular">{meal.kcal}</div>
                <div className="text-[10px] text-muted">kcal</div>
              </div>
              <div className="rounded-xl border border-line bg-card p-3 text-center">
                <div className="text-[11px] font-medium text-muted">Proteína</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-accent-text tabular">{meal.protein} g</div>
                <div className="text-[10px] text-muted">músculo</div>
              </div>
              <div className="rounded-xl border border-line bg-card p-3 text-center">
                <div className="text-[11px] font-medium text-muted">Carbos</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-good tabular">{meal.carbs} g</div>
                <div className="text-[10px] text-muted">energía</div>
              </div>
              <div className="rounded-xl border border-line bg-card p-3 text-center">
                <div className="text-[11px] font-medium text-muted">Grasas</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-warn tabular">{meal.fat} g</div>
                <div className="text-[10px] text-muted">hormonal</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bloque 2: Conexión con Instinct (WhatsApp + MCP / API) */}
      <div className="grid gap-6 rounded-3xl border border-line bg-navy p-6 text-white shadow-sm sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-periwinkle">
            🤖 Asistente personal · Instinct + MCP
          </span>
          <h3 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-3xl">
            Trabaja directo desde WhatsApp con tu asistente Instinct
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-white/75">
            Gym Planner incluye <strong className="text-white">API REST y servidor MCP</strong> con token personal.
            Conéctalo con <strong className="text-white">Instinct</strong> para que te diga qué toca hoy, te envíe
            enlaces directos para abrir tu rutina en un toque, cree ejercicios nuevos o te ayude a rellenar tu plan sin
            abrir mil pantallas.
          </p>

          <ul className="mt-5 space-y-2.5 text-sm text-white/85">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 text-good">✓</span>
              <span>
                <strong className="text-white">Enlaces directos</strong> a tu rutina de hoy listos para entrenar en 1 toque.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 text-good">✓</span>
              <span>
                <strong className="text-white">Planificación conversacional</strong>: ajusta tu semana, añade ejercicios o
                pide ideas según cómo te sientas.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 text-good">✓</span>
              <span>
                <strong className="text-white">Control total y seguro</strong>: tokens revocables desde tu perfil, con
                permiso de solo lectura o edición.
              </span>
            </li>
          </ul>
        </div>

        {/* Vista de WhatsApp con Instinct (o galería de capturas reales en cuanto se añadan) */}
        <div className="lg:col-span-6">
          {INSTINCT_SCREENSHOTS.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {INSTINCT_SCREENSHOTS.map((shot) => (
                <figure key={shot.src} className="overflow-hidden rounded-2xl border border-white/15 bg-black/30 p-2">
                  <img src={shot.src} alt={shot.caption} className="w-full rounded-xl object-cover" />
                  <figcaption className="mt-2 px-1 text-center text-xs text-white/75">{shot.caption}</figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="mx-auto max-w-md overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#0b141a] shadow-2xl">
              {/* Cabecera estilo WhatsApp */}
              <div className="flex items-center justify-between border-b border-white/10 bg-[#1f2c34] px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent font-display text-sm font-bold text-white">
                    IN
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">Instinct · Asistente</div>
                    <div className="text-[11px] text-[#25d366]">en línea · conectado a Gym Planner</div>
                  </div>
                </div>
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white/70">MCP</span>
              </div>

              {/* Conversación simulada */}
              <div className="space-y-3 p-4 text-xs leading-relaxed">
                {/* Mensaje de Instinct */}
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-[#1f2c34] p-3 text-white/90 shadow-sm">
                  <p>
                    ¡Buenas! Hoy toca <strong className="text-white">Empuje A (Semana 2)</strong> 💪
                  </p>
                  <p className="mt-1 text-white/75">
                    Llevas 2 sesiones marcando <strong className="text-white">Sobrado</strong> en press inclinado: hoy
                    toca subir a 28 kg. Aquí tienes el enlace directo:
                  </p>
                  <div className="mt-2 rounded-xl border border-white/10 bg-[#111b21] px-3 py-2">
                    <div className="font-semibold text-[#53bdeb]">gym-planner.vercel.app/rutinas/empuje-a</div>
                    <div className="text-[10px] text-white/55">Abrir sesión de hoy · 5 ejercicios</div>
                  </div>
                  <div className="mt-1 text-right text-[10px] text-white/45">13:15</div>
                </div>

                {/* Respuesta del usuario */}
                <div className="ml-auto max-w-[84%] rounded-2xl rounded-tr-sm bg-[#005c4b] p-3 text-white shadow-sm">
                  <p>
                    Brutal 🔥 Hoy voy un poco justo de tiempo, ¿me cambias el viernes por pádel y me dejas el jueves para
                    pierna?
                  </p>
                  <div className="mt-1 text-right text-[10px] text-white/60">13:17 ✓✓</div>
                </div>

                {/* Confirmación de Instinct */}
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-[#1f2c34] p-3 text-white/90 shadow-sm">
                  <p>
                    Hecho ✅ Plan actualizado en Gym Planner: <strong className="text-white">Jueves → Pierna B</strong>{" "}
                    y <strong className="text-white">Viernes → Pádel</strong>.
                  </p>
                  <p className="mt-1 text-white/75">
                    Cuando acabes de comer, pásame foto o dime qué has comido y te lo dejo registrado.
                  </p>
                  <div className="mt-1 text-right text-[10px] text-white/45">13:17</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
