"use client";

import { useEffect, useRef, useState } from "react";
import type { ExercisePlayer, Sex } from "@/vendor/talktofit-player";
import type { ExerciseDemo } from "@/lib/exercise-demos";
import { cx } from "./ui";

const BODIES: { value: Sex; label: string }[] = [
  { value: "male", label: "Hombre" },
  { value: "female", label: "Mujer" },
];

const chip = "inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3 text-sm font-semibold transition";
const chipOff = "border-line bg-card text-fg hover:text-accent-text";
const chipOn = "border-navy bg-navy text-white";

/** Demostración 3D animada. Mientras carga, o si no se puede mostrar, deja a la vista las imágenes fijas. */
export function Exercise3DPlayer({ demo, name, initialSex }: { demo: ExerciseDemo; name: string; initialSex: Sex }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ExercisePlayer | null>(null);
  const [sex, setSex] = useState<Sex>(initialSex);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [visible, setVisible] = useState(true);
  const [result, setResult] = useState<{ key: string; ok: boolean } | null>(null);

  const key = `${demo.slug}/${sex}`;
  const ready = result?.key === key && result.ok;
  const failed = result?.key === key && !result.ok;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let cancelled = false;
    let current: ExercisePlayer | null = null;
    // three.js solo se descarga al abrir una demostración.
    import("@/vendor/talktofit-player")
      .then(async ({ ExercisePlayer }) => {
        if (cancelled) return;
        current = new ExercisePlayer(el, { data: demo.dataUrl });
        const loaded = await current.load(demo.slug, sex, demo.muscleShares);
        if (cancelled || !loaded) return;
        player.current = current;
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
        setResult({ key: `${demo.slug}/${sex}`, ok: true });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("No se pudo cargar la demostración 3D", error);
        setResult({ key: `${demo.slug}/${sex}`, ok: false });
      });
    return () => {
      cancelled = true;
      player.current = null;
      current?.dispose();
    };
  }, [demo.slug, demo.dataUrl, demo.muscleShares, sex]);

  // Fuera de pantalla no se dibuja: ahorra batería.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const p = player.current;
    if (!ready || !p) return;
    p.speed = slow ? 0.5 : 1;
    if (playing && visible) p.play();
    else p.pause();
  }, [ready, playing, slow, visible]);

  return (
    <figure className="space-y-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white sm:aspect-[4/3]">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Demostración 3D de ${name}`}
          className={cx("block h-full w-full cursor-grab transition-opacity active:cursor-grabbing", !ready && "opacity-0")}
        />
        {!ready && (
          <div className="absolute inset-0 grid grid-cols-2 items-center">
            {demo.stills.map((src) => (
              <img key={src} src={src} alt="" className="w-full object-contain" />
            ))}
          </div>
        )}
        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-xs font-medium text-slate-600">
          {failed ? "No se ha podido cargar la animación" : ready ? "" : "Cargando animación…"}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!ready} onClick={() => setPlaying((v) => !v)} className={cx(chip, chipOn, "disabled:opacity-50")}>
          {playing ? "Pausar" : "Reproducir"}
        </button>
        <button type="button" disabled={!ready} aria-pressed={slow} onClick={() => setSlow((v) => !v)} className={cx(chip, slow ? chipOn : chipOff, "disabled:opacity-50")}>
          Cámara lenta
        </button>
        <div role="group" aria-label="Modelo" className="ml-auto flex gap-1">
          {BODIES.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={sex === value} onClick={() => setSex(value)} className={cx(chip, sex === value ? chipOn : chipOff)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <figcaption className="text-xs text-muted">
        Arrastra en horizontal para girar el modelo. En rojo, los músculos que trabajan. Animación:{" "}
        <a className="underline" href="https://github.com/cihataykas/talktofit-3d-exercises" target="_blank" rel="noreferrer">TalktoFit 3D Exercises</a>{" "}
        (<a className="underline" href="/licenses/talktofit-3d-exercises.txt" target="_blank" rel="noreferrer">licencia MIT</a>).
      </figcaption>
    </figure>
  );
}
