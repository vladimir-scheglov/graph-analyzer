import type { DomainSchema, LinkageSchema } from "../../types";
import type { LinkageType } from "./linkage-model";

// ============ Склонение имён сущностей ============
const VOWELS = "аеёиоуыэюя";
const IRREGULAR: Record<string, string> = {
  узел: "узлы",
  корень: "корни",
  день: "дни",
  человек: "люди",
};

/** Множественное число русского слова (или латинского идентификатора). */
export function pluralizeRu(word: string): string {
  if (!word) return word;
  // Аббревиатуры и латинские идентификаторы не склоняем по русским правилам.
  if (word.length <= 6 && word === word.toUpperCase() && /[A-ZА-ЯЁ]/.test(word))
    return word;
  if (/^[A-Za-z0-9_.\-]+$/.test(word))
    return /s$/i.test(word) ? word : `${word}s`;

  const lower = word.toLowerCase();
  const cap = (s: string) =>
    word[0] === word[0].toUpperCase()
      ? s.charAt(0).toUpperCase() + s.slice(1)
      : s;

  if (IRREGULAR[lower]) return cap(IRREGULAR[lower]);

  const last = lower.slice(-1);
  const stem = word.slice(0, -1);

  if (!VOWELS.includes(last) && last !== "ь" && last !== "й") {
    return cap(word + (/[жчшщкгх]/.test(last) ? "и" : "ы"));
  }
  if (last === "а") {
    const before = lower.slice(-2, -1);
    return cap(stem + (/[жчшщкгх]/.test(before) ? "и" : "ы"));
  }
  if (last === "я") return cap(stem + "и");
  if (last === "ь" || last === "й") return cap(stem + "и");
  if (last === "е" || last === "ё") return cap(stem + "я");
  if (last === "о") return cap(stem + "а");
  return word;
}

/** «Индикатор компрометации» → «Индикаторы компрометации» (склоняется главное слово). */
export function pluralEntityName(name: string): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return trimmed;
  const parts = trimmed.split(/\s+/);
  parts[0] = pluralizeRu(parts[0]);
  return parts.join(" ");
}

// ============ Глагольные формы по типу связи ============
export function linkageVerbPair(
  type: LinkageType,
  undirected: boolean,
): { s1: string; s2: string } {
  if (type === "1_n") return { s1: "Содержит", s2: "Входит в" };
  if (type === "1_1") return { s1: "Имеет", s2: "Принадлежит" };
  if (undirected) return { s1: "Связан с", s2: "Связан с" };
  return { s1: "Ссылается на", s2: "Упомянут в" };
}

export interface NameSuggestion {
  key: string;
  s1: string;
  s2: string;
  label: string;
  hint: string;
  recommended?: boolean;
}

/**
 * nameFrom.sideN — это название, которое видно НА карточке сущности стороны N
 * и указывает на объекты противоположной стороны. Поэтому в «именном» варианте
 * стороны меняются местами: на карточке Инцидента видны «Индикаторы».
 */
export function suggestLinkageNames(opts: {
  type: LinkageType;
  undirected: boolean;
  side1Name: string;
  side2Name: string;
}): NameSuggestion[] {
  const verbs = linkageVerbPair(opts.type, opts.undirected);
  const out: NameSuggestion[] = [
    {
      key: "verbs",
      s1: verbs.s1,
      s2: verbs.s2,
      label: `${verbs.s1} / ${verbs.s2}`,
      hint:
        opts.type === "1_n"
          ? "глаголы для иерархии"
          : opts.type === "1_1"
            ? "глаголы для 1–1"
            : opts.undirected
              ? "глаголы для ненаправленной N–N"
              : "глаголы для направленной N–N",
      recommended: true,
    },
  ];

  const n1 = (opts.side1Name ?? "").trim();
  const n2 = (opts.side2Name ?? "").trim();
  if (n1 && n2) {
    const p1 = pluralEntityName(n1);
    const p2 = pluralEntityName(n2);
    out.push({
      key: "plural",
      s1: p2,
      s2: p1,
      label: `${p2} / ${p1}`,
      hint: "названия связанных объектов",
    });
    out.push({
      key: "singular",
      s1: n2,
      s2: n1,
      label: `${n2} / ${n1}`,
      hint: "в единственном числе",
    });
  }
  return out;
}

// ============ Детектор параллельных связей ============
export interface DuplicateLinkage {
  linkage: LinkageSchema;
  /** Стороны совпадают в том же направлении. */
  sameDirection: boolean;
  sameType: boolean;
  sameVerbs: boolean;
  /** Практически наверняка дубль: та же пара, тот же тип, направление не различает. */
  exact: boolean;
}

export function normalizeEntityRef(ref: string, domainId: string): string {
  const r = String(ref ?? "")
    .trim()
    .toLowerCase();
  if (!r) return "";
  return r.includes("/") ? r : `${domainId.toLowerCase()}/${r}`;
}

const norm = (s: unknown) =>
  String(s ?? "")
    .trim()
    .toLowerCase();

export function findDuplicateLinkages(
  schema: DomainSchema,
  draft: {
    side1: string;
    side2: string;
    type: LinkageType;
    undirected?: boolean;
    nameFrom?: { side1: string; side2: string };
  },
): DuplicateLinkage[] {
  if (!draft.side1 || !draft.side2) return [];
  const domainId = schema.metadata.id;
  const a = normalizeEntityRef(draft.side1, domainId);
  const b = normalizeEntityRef(draft.side2, domainId);
  const newUndirected = draft.type === "n_n" && !!draft.undirected;
  const v1 = norm(draft.nameFrom?.side1);
  const v2 = norm(draft.nameFrom?.side2);

  const out: DuplicateLinkage[] = [];
  for (const l of schema.linkages) {
    const la = normalizeEntityRef(l.side1, domainId);
    const lb = normalizeEntityRef(l.side2, domainId);
    const same = la === a && lb === b;
    const reverse = la === b && lb === a;
    if (!same && !reverse) continue;

    const existingUndirected = l.type === "n_n" && !!l.undirected;
    const sameType = l.type === draft.type;
    const lv1 = norm(l.nameFrom?.side1);
    const lv2 = norm(l.nameFrom?.side2);
    const sameVerbs =
      !!v1 &&
      !!v2 &&
      ((lv1 === v1 && lv2 === v2) || (reverse && lv1 === v2 && lv2 === v1));

    out.push({
      linkage: l,
      sameDirection: same,
      sameType,
      sameVerbs,
      exact: sameType && (same || newUndirected || existingUndirected),
    });
  }

  const score = (d: DuplicateLinkage) =>
    (d.exact ? 8 : 0) +
    (d.sameVerbs ? 4 : 0) +
    (d.sameDirection ? 2 : 0) +
    (d.sameType ? 1 : 0);
  return out.sort(
    (x, y) =>
      score(y) - score(x) ||
      (x.linkage.name || x.linkage.id).localeCompare(
        y.linkage.name || y.linkage.id,
        "ru",
      ),
  );
}

export function linkageCountWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "связь";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "связи";
  return "связей";
}
