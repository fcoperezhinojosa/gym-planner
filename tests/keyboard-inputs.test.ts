import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsxFiles(full));
    else if (entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

/** Extrae todas las etiquetas `<input ... />` respetando expresiones `{...}` y comillas. */
function extractInputTags(source: string): string[] {
  const tags: string[] = [];
  let i = 0;
  while (i < source.length) {
    const start = source.indexOf("<input", i);
    if (start === -1) break;
    const afterName = source[start + 6];
    if (afterName && !/[\s/>]/.test(afterName)) {
      i = start + 6;
      continue;
    }
    let j = start + 6;
    let braceDepth = 0;
    let quote: string | null = null;
    while (j < source.length) {
      const ch = source[j];
      if (quote) {
        if (ch === "\\") {
          j += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
      } else if (ch === "{") {
        braceDepth++;
      } else if (ch === "}") {
        braceDepth = Math.max(0, braceDepth - 1);
      } else if (braceDepth === 0 && ch === "/" && source[j + 1] === ">") {
        tags.push(source.slice(start, j + 2));
        j += 2;
        break;
      }
      j++;
    }
    i = j;
  }
  return tags;
}

describe("teclado numérico en móvil", () => {
  it("todos los <input type=\"number\"> tienen inputMode numérico/decimal y ningún input de texto lo usa", () => {
    const files = collectTsxFiles(path.join(ROOT, "src"));
    let numericCount = 0;
    let textCount = 0;

    for (const file of files) {
      const rel = path.relative(ROOT, file);
      const tags = extractInputTags(fs.readFileSync(file, "utf8"));
      for (const tag of tags) {
        const isNumber = /\btype=["']number["']/.test(tag);
        const inputModeMatch = tag.match(/\binputMode=["']([^"']+)["']/);
        const inputMode = inputModeMatch?.[1] ?? null;

        if (isNumber) {
          numericCount++;
          expect(inputMode ?? "", `${rel}: falta inputMode en ${tag}`).toMatch(/^(numeric|decimal)$/);
          if (inputMode === "numeric") {
            expect(tag, `${rel}: falta pattern="[0-9]*" en campo entero ${tag}`).toMatch(/\bpattern=["']\[0-9\]\*["']/);
          } else if (inputMode === "decimal") {
            expect(tag, `${rel}: un campo decimal no debe fijar pattern="[0-9]*" (${tag})`).not.toMatch(/\bpattern=["']\[0-9\]\*["']/);
          }
        } else {
          const isNonText = /\btype=["'](hidden|checkbox|radio|date|email|password)["']/.test(tag);
          if (!isNonText) textCount++;
          expect(inputMode ?? "", `${rel}: un campo no numérico no debe abrir teclado numérico (${tag})`).not.toMatch(/^(numeric|decimal)$/);
        }
      }
    }

    expect(numericCount).toBeGreaterThanOrEqual(16);
    expect(textCount).toBeGreaterThan(0);
  });

  it("Capacitor Android desactiva captureInput para respetar el tipo de teclado nativo del WebView", () => {
    const configPath = path.join(ROOT, "mobile", "capacitor.config.json");
    const cfg = JSON.parse(fs.readFileSync(configPath, "utf8")) as {
      android?: { captureInput?: boolean };
    };
    expect(cfg.android?.captureInput).toBe(false);
  });
});
