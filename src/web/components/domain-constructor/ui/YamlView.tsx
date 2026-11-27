import {
    useEffect, useMemo, useRef, useState, type FC, type ReactNode,
} from 'react';
import { copyText, downloadText, safeFileName } from './text-io';

interface Tok { t: string; c: string }
interface Line { n: number; indent: number; toks: Tok[]; foldEnd: number | null; raw: string }

const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(' ');

/** Построчная токенизация YAML: ключи, строки, числа, булевы, теги, якоря, комментарии. */
function tokenize(code: string): Line[] {
    const raws = code.replace(/\t/g, '  ').split('\n');
    const lines: Line[] = [];
    let blockIndent = -1;

    raws.forEach((raw, i) => {
        const indent = raw.match(/^ */)![0].length;
        const trimmed = raw.trim();

        if (blockIndent >= 0) {
            if (trimmed === '' || indent > blockIndent) {
                lines.push({ n: i + 1, indent, toks: [{ t: raw, c: 'y-str' }], foldEnd: null, raw });
                return;
            }
            blockIndent = -1;
        }
        if (trimmed === '') { lines.push({ n: i + 1, indent, toks: [], foldEnd: null, raw }); return; }
        if (trimmed.startsWith('#')) {
            lines.push({ n: i + 1, indent, toks: [{ t: raw, c: 'y-com' }], foldEnd: null, raw });
            return;
        }

        const toks: Tok[] = [];
        let rest = raw;
        const lead = rest.match(/^ */)![0];
        if (lead) { toks.push({ t: lead, c: '' }); rest = rest.slice(lead.length); }

        while (rest.startsWith('- ') || rest === '-') {
            toks.push({ t: '- ', c: 'y-punc' });
            rest = rest.slice(2);
            const sp = rest.match(/^ */)![0];
            if (sp) { toks.push({ t: sp, c: '' }); rest = rest.slice(sp.length); }
        }

        let comment = '';
        let inS = false; let inD = false;
        for (let k = 0; k < rest.length; k++) {
            const ch = rest[k];
            if (ch === "'" && !inD) inS = !inS;
            else if (ch === '"' && !inS) inD = !inD;
            else if (ch === '#' && !inS && !inD && (k === 0 || /\s/.test(rest[k - 1]))) {
                comment = rest.slice(k); rest = rest.slice(0, k); break;
            }
        }

        const keyM = rest.match(/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[A-Za-z_][\w.\-/]*)(\s*:)(\s+|$)/);
        if (keyM) {
            toks.push({ t: keyM[1], c: 'y-key' });
            toks.push({ t: keyM[2], c: 'y-punc' });
            if (keyM[3]) toks.push({ t: keyM[3], c: '' });
            rest = rest.slice(keyM[0].length);
        }

        while (rest.length) {
            const tag = rest.match(/^(![\w!<>.\-]*|&[\w-]+|\*[\w-]+)(\s+|$)/);
            if (tag) {
                toks.push({ t: tag[1], c: tag[1].startsWith('!') ? 'y-tag' : 'y-anchor' });
                if (tag[2]) toks.push({ t: tag[2], c: '' });
                rest = rest.slice(tag[0].length); continue;
            }
            const q = rest.match(/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')/);
            if (q) { toks.push({ t: q[1], c: 'y-str' }); rest = rest.slice(q[1].length); continue; }
            const blk = rest.match(/^([|>][+-]?\d*)(\s*)$/);
            if (blk) {
                toks.push({ t: blk[1], c: 'y-tag' });
                if (blk[2]) toks.push({ t: blk[2], c: '' });
                blockIndent = indent; rest = ''; break;
            }
            const num = rest.match(/^-?\d+(\.\d+)?([eE][+-]?\d+)?(?=\s|$)/);
            if (num) { toks.push({ t: num[0], c: 'y-num' }); rest = rest.slice(num[0].length); continue; }
            const bool = rest.match(/^(true|false|null|~|yes|no|on|off)(?=\s|$)/i);
            if (bool) { toks.push({ t: bool[0], c: 'y-bool' }); rest = rest.slice(bool[0].length); continue; }
            const punc = rest.match(/^[[\]{},]/);
            if (punc) { toks.push({ t: punc[0], c: 'y-punc' }); rest = rest.slice(1); continue; }
            const plain = rest.match(/^[^[\]{},#]+/);
            if (plain) { toks.push({ t: plain[0], c: 'y-val' }); rest = rest.slice(plain[0].length); continue; }
            toks.push({ t: rest[0], c: '' }); rest = rest.slice(1);
        }
        if (comment) toks.push({ t: comment, c: 'y-com' });
        lines.push({ n: i + 1, indent, toks, foldEnd: null, raw });
    });

    for (let i = 0; i < lines.length; i++) {
        const L = lines[i];
        if (L.raw.trim() === '' || L.raw.trim().startsWith('#')) continue;
        let end = i;
        for (let j = i + 1; j < lines.length; j++) {
            const M = lines[j];
            if (M.raw.trim() === '') { end = j; continue; }
            if (M.indent > L.indent) end = j; else break;
        }
        while (end > i && lines[end].raw.trim() === '') end--;
        if (end > i) L.foldEnd = end;
    }
    return lines;
}

interface Props {
    code: string;
    title?: ReactNode;
    filename?: string;
    /** Ограничение высоты для встраивания в скроллящуюся форму. */
    maxHeight?: number;
    /** Занимает всю доступную высоту родителя: одна область прокрутки, без вложенных скроллов. */
    fill?: boolean;
    emptyHint?: string;
    onCopied?: (ok: boolean) => void;
}

export const YamlView: FC<Props> = ({
    code, title = 'YAML', filename = 'fragment.yaml', maxHeight, fill, emptyHint, onCopied,
}) => {
    const [folded, setFolded] = useState<Set<number>>(new Set());
    const [wrap, setWrap] = useState(false);
    const [copied, setCopied] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    const codeRef = useRef<HTMLDivElement | null>(null);

    const lines = useMemo(() => tokenize(code), [code]);
    const baseIndent = useMemo(
        () => lines.filter((l) => l.raw.trim()).reduce((m, l) => Math.min(m, l.indent), 99),
        [lines],
    );

    useEffect(() => () => window.clearTimeout(timer.current), []);
    useEffect(() => { setFolded(new Set()); codeRef.current?.scrollTo({ top: 0 }); }, [code]);

    const hidden = useMemo(() => {
        const set = new Set<number>();
        for (const s of folded) {
            const L = lines[s];
            if (L?.foldEnd != null) for (let j = s + 1; j <= L.foldEnd; j++) set.add(j);
        }
        return set;
    }, [folded, lines]);

    const visible = useMemo(
        () => lines.map((L, i) => ({ L, i })).filter(({ i }) => !hidden.has(i)),
        [lines, hidden],
    );

    const foldableTop = useMemo(
        () => lines.map((L, i) => ({ L, i })).filter(({ L }) => L.foldEnd != null && L.indent === baseIndent),
        [lines, baseIndent],
    );
    const allFolded = foldableTop.length > 0 && foldableTop.every(({ i }) => folded.has(i));

    const toggle = (i: number) => setFolded((prev) => {
        const n = new Set(prev);
        if (n.has(i)) n.delete(i); else n.add(i);
        return n;
    });

    const doCopy = async () => {
        const ok = await copyText(code);
        onCopied?.(ok);
        setCopied(ok);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1600);
    };

    if (!code.trim()) {
        return (
            <div className={cx('yv', 'yv--empty', fill && 'yv--fill')}>
                <div className="yv__emptyicon">≡</div>
                <div className="yv__emptytitle">YAML недоступен</div>
                {emptyHint && <div className="yv__emptyhint">{emptyHint}</div>}
            </div>
        );
    }

    return (
        <div className={cx('yv', fill && 'yv--fill')}>
            <div className="yv__bar">
                <span className="yv__title">{title}</span>
                <span className="yv__badge">{lines.length} строк</span>
                {folded.size > 0 && <span className="yv__badge yv__badge--fold">свёрнуто: {folded.size}</span>}
                <span className="yv__spacer" />
                {foldableTop.length > 0 && (
                    <button
                        type="button"
                        className="yv__btn"
                        title={allFolded ? 'Развернуть все группы' : 'Свернуть все группы верхнего уровня'}
                        onClick={() => setFolded(allFolded ? new Set() : new Set(foldableTop.map(({ i }) => i)))}
                    >{allFolded ? '⊞ Развернуть' : '⊟ Свернуть'}</button>
                )}
                <button
                    type="button"
                    className={cx('yv__btn', wrap && 'yv__btn--on')}
                    title="Перенос длинных строк"
                    onClick={() => setWrap((v) => !v)}
                >↵ Перенос</button>
                <button type="button" className={cx('yv__btn', copied && 'yv__btn--ok')} onClick={doCopy}>
                    {copied ? '✓ Скопировано' : '⧉ Копировать'}
                </button>
                <button
                    type="button"
                    className="yv__btn"
                    title="Скачать фрагмент"
                    onClick={() => downloadText(safeFileName(filename), code, 'application/yaml')}
                >⇩</button>
            </div>

            <div
                className="yv__code"
                ref={codeRef}
                tabIndex={0}
                role="region"
                aria-label="YAML-фрагмент"
                style={fill ? undefined : { maxHeight: maxHeight ?? 460 }}
            >
                <div className={cx('yv__inner', wrap && 'yv__inner--wrap')}>
                    {visible.map(({ L, i }) => {
                        const isFolded = folded.has(i);
                        const canFold = L.foldEnd != null;
                        return (
                            <div key={L.n} className={cx('yv__line', isFolded && 'yv__line--folded')}>
                                <span className="yv__num">{L.n}</span>
                                <button
                                    type="button"
                                    className={cx('yv__fold', !canFold && 'yv__fold--hidden')}
                                    tabIndex={canFold ? 0 : -1}
                                    aria-label={isFolded ? 'Развернуть' : 'Свернуть'}
                                    onClick={() => canFold && toggle(i)}
                                >{canFold ? (isFolded ? '▸' : '▾') : ''}</button>
                                <span className="yv__text" style={{ ['--ind' as never]: L.indent }}>
                                    {L.toks.map((t, k) => (t.c ? <span key={k} className={t.c}>{t.t}</span> : <span key={k}>{t.t}</span>))}
                                    {isFolded && (
                                        <button type="button" className="yv__chip" onClick={() => toggle(i)}>
                                            ⋯ {(L.foldEnd ?? i) - i} строк
                                        </button>
                                    )}
                                </span>
                            </div>
                        );
                    })}
                    <div className="yv__tail" aria-hidden="true" />
                </div>
            </div>
        </div>
    );
};