import { lazy, Suspense, type ComponentType } from 'react';
import { useGraphStore } from '../../state/useGraphStore';

type GraphState = ReturnType<typeof useGraphStore.getState>;

/**
 * Модалка с ленивой загрузкой чанка по флагу open (P10). Пока закрыта —
 * компонент не монтируется и модуль не грузится; при первом открытии chunk
 * подтягивается динамическим импортом и кэшируется браузером. Флаг open —
 * тот же, что читает сама модалка внутри себя.
 */
export function gatedLazyModal(
    loader: () => Promise<{ default: ComponentType<any> }>,
    selectOpen: (s: GraphState) => boolean,
): ComponentType<any> {
    const Lazy = lazy(loader);
    return function GatedLazyModal(props: any) {
        const open = useGraphStore(selectOpen);
        if (!open) return null;
        return (
            <Suspense fallback={null}>
                <Lazy {...props} />
            </Suspense>
        );
    };
}