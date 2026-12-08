import type { ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export type DepKind = "reference" | "linkage" | "mixin" | "transitive" | "sequence";

export interface DepDetail {
  kind: DepKind;
  label: string;
  fqid: string;
  /** Основной элемент (атрибут, id связи, примеси, путь join). */
  subject: string;
  /** Целевая ссылка (если есть). */
  object?: string;
  /** Стороны связи (для linkage). */
  sides?: [string, string];
}

export interface DomainCell {
  reference: number;
  linkage: number;
  mixin: number;
  transitive: number;
  sequence: number;
  total: number;
  details: DepDetail[];
}

export interface DomainMatrix {
  domains: string[];
  /** source → target → cell (source зависит от target). */
  cells: Map<string, Map<string, DomainCell>>;
  outTotal: Map<string, number>;
  inTotal: Map<string, number>;
}

const domainOf = (fqid: string): string => {
  const s = (fqid || "").toLowerCase();
  const slash = s.indexOf("/");
  return slash > 0 ? s.slice(0, slash) : "";
};

const emptyCell = (): DomainCell => ({
  reference: 0,
  linkage: 0,
  mixin: 0,
  transitive: 0,
  sequence: 0,
  total: 0,
  details: [],
});

// ============ Построение ============

export function buildDomainMatrix(index: ModelIndex): DomainMatrix {
  const cells = new Map<string, Map<string, DomainCell>>();
  const domainSet = new Set<string>();
  for (const d of index.domains || []) domainSet.add(d.id.toLowerCase());

  const add = (source: string, target: string, kind: DepKind, detail: Omit<DepDetail, "kind">): void => {
    if (!source || !target || source === target) return;
    domainSet.add(source);
    domainSet.add(target);
    let row = cells.get(source);
    if (!row) { row = new Map(); cells.set(source, row); }
    let cell = row.get(target);
    if (!cell) { cell = emptyCell(); row.set(target, cell); }
    cell[kind]++;
    cell.total++;
    if (cell.details.length < 40) cell.details.push({ kind, ...detail });
  };

  // Reference-атрибуты
  for (const e of index.entities) {
    const src = e.domainId.toLowerCase();
    const visit = (a: { id: string; referenceEntity?: string; itemReferenceEntity?: string; nestedAttributes?: any[] }): void => {
      for (const ref of [a.referenceEntity, a.itemReferenceEntity]) {
        const tgt = domainOf(ref || "");
        if (tgt) add(src, tgt, "reference", { label: `${e.entityId}.${a.id} → ${ref}`, fqid: e.fqid, subject: `${e.entityId}.${a.id}`, object: ref });
      }
      for (const na of a.nestedAttributes || []) visit(na);
    };
    for (const a of e.attributes) visit(a);
    // Последовательности (Identifier.sequence FQID)
    const visitSeq = (a: { id: string; sequence?: string; nestedAttributes?: any[] }): void => {
      const tgt = domainOf(a.sequence || "");
      if (tgt) add(src, tgt, "sequence", { label: `${e.entityId}.${a.id} → ${a.sequence}`, fqid: e.fqid, subject: `${e.entityId}.${a.id}`, object: a.sequence });
      for (const na of a.nestedAttributes || []) visitSeq(na);
    };
    for (const a of e.attributes) visitSeq(a);
  }

  // Связи между доменами
  for (const l of index.entityLinkages) {
    const s1 = domainOf(l.side1Fqid);
    const s2 = domainOf(l.side2Fqid);
    if (s1 && s2 && s1 !== s2) {
      add(s1, s2, "linkage", { label: `${l.id}: ${l.side1Fqid} ↔ ${l.side2Fqid}`, fqid: `${l.domainId}/${l.id}`, subject: l.id, sides: [l.side1Fqid, l.side2Fqid] });
    }
  }

  // Примеси: домен целевой сущности зависит от домена примеси
  for (const m of index.mixins || []) {
    const consumer = domainOf(m.targetEntityFqid);
    const provider = m.domainId.toLowerCase();
    if (consumer && provider && consumer !== provider) {
      add(consumer, provider, "mixin", { label: `${m.id} → ${m.targetEntityFqid}`, fqid: `${m.domainId}/${m.id}`, subject: m.id, object: m.targetEntityFqid });
    }
  }

  // Транзитивные связи: домен корневой сущности → домен связи в joins
  const walkJoins = (joins: any[] | undefined, src: string, ownerFqid: string, path: string): void => {
    for (const j of joins ?? []) {
      const ref = String(j.linkage || "");
      const tgt = domainOf(ref);
      const p = path ? `${path}/${j.id}` : String(j.id);
      if (tgt && tgt !== src) add(src, tgt, "transitive", { label: `${p}: ${ref}`, fqid: ownerFqid, subject: p, object: ref });
      walkJoins(j.joins, src, ownerFqid, p);
    }
  };
  for (const t of index.transitiveLinkages || []) {
    const ent = String(t.entity || "").toLowerCase();
    const src = ent.includes("/") ? domainOf(ent) : t.domainId.toLowerCase();
    walkJoins(t.joins, src, `${t.domainId}/${t.id}`, "");
  }

  const domains = [...domainSet].sort((a, b) => a.localeCompare(b));
  const outTotal = new Map<string, number>();
  const inTotal = new Map<string, number>();
  for (const [src, row] of cells) {
    for (const [tgt, cell] of row) {
      outTotal.set(src, (outTotal.get(src) || 0) + cell.total);
      inTotal.set(tgt, (inTotal.get(tgt) || 0) + cell.total);
    }
  }

  return { domains, cells, outTotal, inTotal };
}