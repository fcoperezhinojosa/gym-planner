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
  const macroTotal = meal.protein + meal.carbs + meal.fat;

  return (
    <div className="space-y-14">
      {/* Bloque 1: Lente Atmospheric Glass para Nutrición con IA */}
      <div className="grid gap-8 rounded-[1.75rem] border border-white/[0.12] bg-white/[0.06] p-6 backdrop-blur-xl sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-white">
            Registra tu comida en segundos, sin pesar cada gramo
          </h3>
          <p className="mt-3 text-base leading-relaxed text-[#a9b5d6]">
            Escribe lo que has comido o sube una foto del plato. La IA estima calorías y macros y los compara con tu
            objetivo diario de pérdida de grasa, recomposición o volumen.
          </p>

          <div
            className="mt-6 inline-flex flex-wrap rounded-full bg-white/[0.08] p-1"
            role="tablist"
            aria-label="Ejemplos de comida"
          >
            {MEAL_EXAMPLES.map((item, i) => {
              const isActive = i === mealIdx;
              return (
                <button
                  key={item.tag}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setMealIdx(i)}
                  className={
                    isActive
                      ? "rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0b1228] shadow-xs transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-periwinkle"
                      : "rounded-full px-4 py-2 text-sm font-medium text-[#b8c4e4] transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-periwinkle"
                  }
                >
                  {item.tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="border-t border-white/[0.12] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="flex items-center justify-between gap-2 text-sm text-[#a9b5d6]">
              <span className="font-medium text-white">Entrada natural o foto</span>
              <span className="font-medium text-[#6ee7b7]">Calculado por IA</span>
            </div>

            <p className="mt-3 text-base leading-relaxed text-[#edf2ff]">“{meal.prompt}”</p>

            {/* Barra de proporción de macros */}
            <div className="mt-5 flex h-2 w-full overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
              <span
                className="bg-[#7c9aff] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${(meal.protein / macroTotal) * 100}%` }}
              />
              <span
                className="bg-[#34d399] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${(meal.carbs / macroTotal) * 100}%` }}
              />
              <span
                className="bg-[#fbbf24] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${(meal.fat / macroTotal) * 100}%` }}
              />
            </div>

            {/* Lectura limpia sin cajas anidadas */}
            <dl className="mt-6 grid grid-cols-2 gap-y-5 border-t border-white/[0.12] pt-5 sm:grid-cols-4 sm:divide-x sm:divide-white/[0.12]">
              <div className="sm:pr-4">
                <dt className="text-sm text-[#a9b5d6]">Calorías</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-white tabular">{meal.kcal} kcal</dd>
              </div>
              <div className="sm:px-4">
                <dt className="text-sm text-[#a9b5d6]">Proteína</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-[#93adff] tabular">{meal.protein} g</dd>
              </div>
              <div className="sm:px-4">
                <dt className="text-sm text-[#a9b5d6]">Carbos</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-[#6ee7b7] tabular">{meal.carbs} g</dd>
              </div>
              <div className="sm:pl-4">
                <dt className="text-sm text-[#a9b5d6]">Grasas</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-[#fcd34d] tabular">{meal.fat} g</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Bloque 2: Conexión con Instinct (WhatsApp + MCP / API) */}
      <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-white sm:text-3xl">
            Trabaja directo desde WhatsApp con tu asistente Instinct
          </h3>
          <p className="mt-4 text-base leading-relaxed text-[#a9b5d6]">
            Gym Planner incluye <strong className="font-semibold text-white">API REST y servidor MCP</strong> con token
            personal. Conéctalo con <strong className="font-semibold text-white">Instinct</strong> para que te diga qué
            toca hoy, te envíe enlaces directos para abrir tu rutina en un toque o ajuste tu plan conversando.
          </p>

          <ul className="mt-6 space-y-3 text-base leading-relaxed text-[#d4ddf5]">
            <li className="flex items-start gap-3">
              <span className="mt-1 text-[#6ee7b7]" aria-hidden="true">
                ✓
              </span>
              <span>
                <strong className="font-semibold text-white">Enlaces directos</strong> a tu rutina de hoy listos para
                entrenar en 1 toque.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-1 text-[#6ee7b7]" aria-hidden="true">
                ✓
              </span>
              <span>
                <strong className="font-semibold text-white">Planificación conversacional</strong>: ajusta tu semana,
                añade ejercicios o pide ideas según cómo te sientas.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-1 text-[#6ee7b7]" aria-hidden="true">
                ✓
              </span>
              <span>
                <strong className="font-semibold text-white">Control total y seguro</strong>: tokens revocables desde tu
                perfil, con permiso de solo lectura o edición.
              </span>
            </li>
          </ul>
        </div>

        {/* Vista de WhatsApp con Instinct en cristal oscuro */}
        <div className="lg:col-span-6">
          {INSTINCT_SCREENSHOTS.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {INSTINCT_SCREENSHOTS.map((shot) => (
                <figure key={shot.src} className="overflow-hidden rounded-2xl border border-white/15 bg-black/30 p-2">
                  <img src={shot.src} alt={shot.caption} className="w-full rounded-xl object-cover" />
                  <figcaption className="mt-2 px-1 text-center text-sm text-[#a9b5d6]">{shot.caption}</figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="mx-auto max-w-md overflow-hidden rounded-[1.75rem] border border-white/[0.14] bg-[#0b141a]/90 shadow-[0_28px_70px_-20px_rgba(0,0,0,0.65)] backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#1a262e]/95 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent font-display text-sm font-bold text-white">
                    IN
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">Instinct · Asistente</div>
                    <div className="text-xs text-[#6ee7b7]">en línea · conectado a Gym Planner</div>
                  </div>
                </div>
                <span className="text-xs font-medium text-white/65">MCP</span>
              </div>

              <div className="space-y-3 p-4 text-sm leading-relaxed">
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-[#1f2c34] p-3.5 text-white/90">
                  <p>
                    ¡Buenas! Hoy toca <strong className="text-white">Empuje A (Semana 2)</strong> 💪
                  </p>
                  <p className="mt-1.5 text-white/75">
                    Llevas 2 sesiones marcando <strong className="text-white">Sobrado</strong> en press inclinado: hoy
                    toca subir a 28 kg. Aquí tienes el enlace directo:
                  </p>
                  <div className="mt-2.5 rounded-xl border border-white/10 bg-[#111b21] px-3 py-2">
                    <div className="text-xs font-semibold text-[#6cc8f5]">gym-planner.vercel.app/rutinas/empuje-a</div>
                    <div className="text-xs text-white/55">Abrir sesión de hoy · 5 ejercicios</div>
                  </div>
                  <div className="mt-1 text-right text-xs text-white/45 tabular">13:15</div>
                </div>

                <div className="ml-auto max-w-[84%] rounded-2xl rounded-tr-sm bg-[#005c4b] p-3.5 text-white">
                  <p>
                    Brutal 🔥 Hoy voy un poco justo de tiempo, ¿me cambias el viernes por pádel y me dejas el jueves para
                    pierna?
                  </p>
                  <div className="mt-1 text-right text-xs text-white/65 tabular">13:17 ✓✓</div>
                </div>

                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-[#1f2c34] p-3.5 text-white/90">
                  <p>
                    Hecho ✅ Plan actualizado en Gym Planner: <strong className="text-white">Jueves → Pierna B</strong>{" "}
                    y <strong className="text-white">Viernes → Pádel</strong>.
                  </p>
                  <p className="mt-1.5 text-white/75">
                    Cuando acabes de comer, pásame foto o dime qué has comido y te lo dejo registrado.
                  </p>
                  <div className="mt-1 text-right text-xs text-white/45 tabular">13:17</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
