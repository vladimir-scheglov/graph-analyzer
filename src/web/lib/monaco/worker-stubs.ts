// Заглушки DOM-зависимых модулей для сборки marker-worker.
// В воркере выполняются только валидаторы маркеров; команды открытия
// файлов/диалоги/стор графа там не используются.

export const useGraphStore: any = {
  getState: () => ({}),
  setState: () => {},
  subscribe: () => () => {},
};

export const openFileInEditor = (): void => {};

export const confirmDialog = async (): Promise<boolean> => false;
