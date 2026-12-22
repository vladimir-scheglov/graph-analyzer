import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EmptyState, Segmented } from '../entities/ui';
import { ListPreview } from './ListPreview';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

interface Props { viewId: string; raw: any; modelIndex?: any }

/** Предпросмотр tabs_list: вкладки со списочными представлениями. */
export const TabsListPreview: FC<Props> = ({ viewId, raw, modelIndex }) => {
    const schema = useEditorStore((s) => s.schema);
    const tabs = useMemo(() => arr(raw?.tabs).map((t: any) => {
        const vid = str(t?.view);
        const view = arr(schema.views).find((v: any) => str(v?.id) === vid);
        return { vid, label: str(t?.label) || str(view?.label) || vid, view };
    }).filter((t) => t.vid), [raw, schema]);
    const [active, setActive] = useState<string>(str(raw?.defaultTab) || tabs[0]?.vid || '');

    if (!raw) return <EmptyState icon="▤" title="Представление не найдено" />;
    if (!tabs.length) return <EmptyState icon="▤" title="Нет вкладок" hint="Добавьте вкладки со списками (tabs[].view)." />;

    const current = tabs.find((t) => t.vid === active) ?? tabs[0];

    return (
        <div className="tlp">
            <Segmented active={current.vid} onChange={setActive} tabs={tabs.map((t) => ({ key: t.vid, label: t.label }))} />
            {current.view
                ? <ListPreview key={current.vid} viewId={current.vid} raw={current.view} modelIndex={modelIndex} />
                : <EmptyState icon="▤" title="Список не найден" hint={`Вкладка ссылается на «${current.vid}», которого нет в схеме.`} />}
        </div>
    );
};