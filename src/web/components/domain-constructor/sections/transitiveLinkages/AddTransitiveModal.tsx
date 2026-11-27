import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EntitySelect } from '../../ui/EntitySelect';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field, InlineText } from '../entities/ui';
import { addTransitive, validateTransitiveId } from './transitiveLinkages-handlers';
import { fqidOf, shortRef } from './transitive-model';

interface Props {
    open: boolean;
    onClose: () => void;
    presetEntity?: string;
    onCreated?: (treeId: string) => void;
}

export const AddTransitiveModal: FC<Props> = ({ open, onClose, presetEntity, onCreated }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [entity, setEntity] = useState<string | null>(null);
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [description, setDescription] = useState('');

    useEffect(() => {
        if (!open) return;
        setEntity(presetEntity ?? null);
        setId(''); setIdTouched(false); setDescription('');
    }, [open, presetEntity]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const takenEntities = useMemo(
        () => new Set(schema.transitiveLinkages.map((t) => fqidOf(schema, t.entity))),
        [schema],
    );
    const existingIds = useMemo(
        () => new Set(schema.transitiveLinkages.map((t) => t.id)),
        [schema.transitiveLinkages],
    );

    const autoId = entity ? suggestId(`${shortRef(entity)}Chain`, 'pascal', existingIds, 'Chain') : '';
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateTransitiveId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Дерево с таким ID уже есть');
    if (!entity) errors.push('Выберите корневую сущность');
    else if (takenEntities.has(fqidOf(schema, entity))) {
        errors.push('У этой сущности уже есть дерево транзитивных связей');
    }
    const canSubmit = errors.length === 0;

    const linkedCount = entity
        ? schema.linkages.filter((l) => {
            const s1 = fqidOf(schema, l.side1); const s2 = fqidOf(schema, l.side2);
            const me = fqidOf(schema, entity);
            return s1 === me || s2 === me;
        }).length
        : 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addTransitive(d, {
            id: effectiveId, entity: entity!, description: description.trim() || undefined,
        }));
        select(`transitive:${effectiveId}`);
        toast.success(`Дерево «${effectiveId}» создано`, 'Соберите цепочку связей в редакторе.');
        onCreated?.(effectiveId);
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">Новое дерево транзитивных связей</h3>
                <div className="ent-hint" style={{ marginBottom: 14 }}>
                    Дерево описывает, какие данные последовательно связанных объектов можно вывести
                    в колонках, виджетах, фильтрации и поиске. Для одной сущности допускается одно дерево.
                </div>

                <div className="ent-ov__grid">
                    <Field label="Корневая сущность" help="Сущность, от которой строится обход по связям. Сменить её после настройки цепи нельзя без пересборки звеньев.">
                        <EntitySelect
                            value={entity}
                            onChange={setEntity}
                            allowOtherDomains={false}
                            placeholder="— выберите сущность —"
                        />
                    </Field>
                    <Field label="ID дерева" help="Data ID: латиница, цифры и _, до 30 символов. Предлагается автоматически из имени сущности.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            placeholder="EquipmentChain"
                            onChange={(e) => { setIdTouched(true); setId(e.target.value); }}
                            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && canSubmit) submit(); }}
                        />
                    </Field>
                    <Field label="Описание" full>
                        <InlineText
                            multiline
                            value={description}
                            onCommit={setDescription}
                            placeholder="Например: офис и город, в которых находится оборудование"
                        />
                    </Field>
                </div>

                {entity && (
                    <div className={cx('ent-banner', linkedCount === 0 && 'ent-banner--error')}>
                        {linkedCount > 0
                            ? <>Из сущности <b>{shortRef(entity)}</b> доступно связей: <b>{linkedCount}</b>. Цепочку можно собрать пошагово после создания.</>
                            : <>У сущности <b>{shortRef(entity)}</b> нет связей — дерево будет пустым. Сначала создайте связи в разделе «Связи».</>}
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