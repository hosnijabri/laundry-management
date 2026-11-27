import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IntlMessageFormat } from "intl-messageformat";
import { CONDITIONS, COLOURS, INSTRUCTIONS, STAGES, WORKSHOP_TABS } from "@/lib/rules";

type Tree = { [k: string]: string | Tree };
const load = (l: string) => JSON.parse(readFileSync(join(process.cwd(), "messages", `${l}.json`), "utf8")) as Tree;
const LOCALES = ["ar", "fr", "en"] as const;
const messages = Object.fromEntries(LOCALES.map((l) => [l, load(l)])) as Record<(typeof LOCALES)[number], Tree>;

function flatten(t: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(t)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

const flat = Object.fromEntries(LOCALES.map((l) => [l, flatten(messages[l])])) as Record<(typeof LOCALES)[number], Map<string, string>>;

describe("i18n messages", () => {
  it("have the same keys in ar, fr and en", () => {
    const en = [...flat.en.keys()].sort();
    expect([...flat.ar.keys()].sort()).toEqual(en);
    expect([...flat.fr.keys()].sort()).toEqual(en);
  });

  it("parse as ICU messages and use the same variables in every language", () => {
    type El = { type: number; value?: unknown; options?: Record<string, { value: El[] }> };
    const collect = (els: El[], out: Set<string>): Set<string> => {
      for (const e of els) {
        if (e.type >= 1 && e.type <= 6) out.add(e.value as string); // argument, number, date, time, select, plural
        if (e.options) for (const o of Object.values(e.options)) collect(o.value, out);
      }
      return out;
    };
    const vars = (s: string, l: string) => [...collect(new IntlMessageFormat(s, l).getAst() as El[], new Set())].sort();
    for (const l of LOCALES)
      for (const [k, v] of flat[l]) {
        expect(() => new IntlMessageFormat(v, l), `${l}:${k}`).not.toThrow();
        expect(vars(v, l), `${l}:${k}`).toEqual(vars(flat.en.get(k) ?? "", "en"));
      }
  });

  it("cover every static key used in the code", () => {
    const used = new Set<string>();
    for (const f of sourceFiles(join(process.cwd(), "src")))
      for (const m of readFileSync(f, "utf8").matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) used.add(m[1]);
    const missing = [...used].filter((k) => !flat.en.has(k));
    expect(missing).toEqual([]);
  });

  it("cover dynamic keys (stages, colours, conditions, instructions)", () => {
    const dynamic = [
      ...STAGES.map((s) => `stages.${s}`),
      ...WORKSHOP_TABS.map((s) => `stages.${s}`),
      ...Object.keys(COLOURS).map((c) => `colours.${c}`),
      ...CONDITIONS.map((c) => `conditions.${c}`),
      ...INSTRUCTIONS.map((c) => `instructions.${c}`),
    ];
    expect(dynamic.filter((k) => !flat.en.has(k))).toEqual([]);
  });

  it("translate every error code thrown in the code", () => {
    const codes = new Set<string>();
    for (const f of sourceFiles(join(process.cwd(), "src")))
      for (const m of readFileSync(f, "utf8").matchAll(/RuleError\("([a-z_]+)"\)/g)) codes.add(m[1]);
    expect([...codes].filter((c) => !flat.en.has(`errors.${c}`))).toEqual([]);
  });
});
