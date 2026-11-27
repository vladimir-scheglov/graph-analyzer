import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EntitySelect } from '../../ui/EntitySelect';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field, InlineText, Segmented } from '../entities/ui';
import { addTree } from './trees-handlers';
import { availableTreeHops, fqidOf, shortRef, TREE_TYPES, type TreeType, validateTreeId } from './tree-model';

interface Props {
    open: boolean;
    onClose: () => void;
    presetEntity?: string;
    onCreated?: (treeId: string) => void;
}

export const AddTreeModal: FC<Props> = ({ open, onClose, presetEntity, onCreated }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [entity, setEntity] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [type, setType] = useState<TreeType>('ordinary');
    const [maxDepth, setMaxDepth] = useState<string>('');

    useEffect(() => {
        if (!open) return;
        setEntity(presetEntity ?? null);
        setName(''); setId(''); setIdTouched(false);
        setType('ordinary'); setMaxDepth('');
    }, [open, presetEntity]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.trees.map((t) => t.id)), [schema.trees]);
    const autoId = useMemo(() => {
        if (name.trim()) return suggestId(name, 'pascal', existingIds, 'Tree');
        if (entity) return suggestId(`${shortRef(entity)}Tree`, 'pascal', existingIds, 'Tree');
        return '';
    }, [name, entity, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const hops = useMemo(
        () => (entity ? availableTreeHops(schema, modelIndex, fqidOf(schema, entity)) : []),
        [schema, modelIndex, entity],
    );

    const errors: string[] = [];
    const idErr = validateTreeId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Дерево с таким ID уже есть');
    if (!entity) errors.push('Выберите корневую сущность');
    const depthNum = maxDepth.trim() ? Number(maxDepth) : undefined;
    if (depthNum !== undefined && (!Number.isInteger(depthNum) || depthNum < 1)) {
        errors.push('maxDepth: целое число не меньше 1');
    }
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addTree(d, {
            id: effectiveId,
            entity: entity!,
            name: name.trim() || undefined,
            type,
            maxDepth: depthNum,
        }));
        select(`tree:${effectiveId}`);
        toast.success(`Дерево «${effectiveId}» создано`, 'Соберите иерархию в редакторе.');
        onCreated?.(effectiveId);
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">Новое дерево связей</h3>
                <div className="ent-hint" style={{ marginBottom: 14 }}>
                    Дерево описывает иерархию сущностей: корневой узел и дочерние уровни, соединённые
                    направленными связями. Ненаправленные связи в деревьях не поддерживаются.
                </div>

                <div className="ent-ov__grid">
                    <Field label="Корневая сущность" help="Сущность верхнего уровня иерархии. Дочерние узлы будут соединяться с ней направленными связями.">
                        <EntitySelect
                            value={entity}
                            onChange={setEntity}
                            allowOtherDomains={false}
                            placeholder="— выберите сущность —"
                        />
                    </Field>
                    <Field label="Название">
                        <InlineText value={name} onCommit={setName} placeholder="Например: Размещение оборудования" />
                    </Field>
                    <Field label="ID дерева" help="Data ID: латиница, цифры и _, до 30 символов. Предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            placeholder="EquipmentTree"
                            onChange={(e) => { setIdTouched(true); setId(e.target.value); }}
                            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && canSubmit) submit(); }}
                        />
                    </Field>
                    <Field label="maxDepth" help="Максимальное количество уровней вложенности. Оставьте пустым, чтобы не ограничивать.">
                        <input
                            className="ent-input"
                            type="number"
                            min={1}
                            value={maxDepth}
                            placeholder="без ограничения"
                            onChange={(e) => setMaxDepth(e.target.value)}
                            onKeyDown={(e) => e.stopPropagation()}
                        />
                    </Field>
                </div>

                <Field label="Тип дерева" full>
                    <Segmented
                        className="ent-seg--wide"
                        active={type}
                        onChange={(k) => setType(k as TreeType)}
                        tabs={TREE_TYPES.map((t) => ({ key: t.value, label: `${t.glyph} ${t.label}`, title: t.hint }))}
                    />
                    <div className="ent-hint" style={{ marginTop: 6 }}>{TREE_TYPES.find((t) => t.value === type)?.details}</div>
                </Field>

                {entity && (
                    <div className={cx('ent-banner', hops.length === 0 && 'ent-banner--error')}>
                        {hops.length > 0
                            ? <>Из сущности <b>{shortRef(entity)}</b> доступно направленных переходов: <b>{hops.length}</b>. Иерархию можно собрать пошагово после создания.</>
                            : <>У сущности <b>{shortRef(entity)}</b> нет направленных связей — дерево будет состоять только из корня.</>}
                    </div>
                )}

                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canSubmit} onClick={submit}>
                        Создать дерево
                    </button>
                </div>
            </div>
        </div>
    );
};