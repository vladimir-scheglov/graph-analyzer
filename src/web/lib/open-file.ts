import { useGraphStore } from "../state/useGraphStore";
import { confirmDialog } from "./dialogs";

/**
 * M4: модалки анализа, из которых возможен прыжок в YAML.
 * Первая открытая становится источником возврата (чип «Назад к …»).
 */
const RETURN_SOURCES: Array<{ flag: string; label: string; open: string }> = [
    { flag: "entityCatalogOpen", label: "Каталогу сущностей", open: "setEntityCatalogOpen" },
    { flag: "attributeFinderOpen", label: "Поиску атрибутов", open: "setAttributeFinderOpen" },
    { flag: "linkageFinderOpen", label: "Поиску связей", open: "setLinkageFinderOpen" },
    { flag: "dataTypeCatalogOpen", label: "Каталогу типов данных", open: "setDataTypeCatalogOpen" },
    { flag: "actionCatalogOpen", label: "Каталогу действий", open: "setActionCatalogOpen" },
    { flag: "domainSchemaOpen", label: "Схеме домена", open: "setDomainSchemaOpen" },
    { flag: "lintOpen", label: "Линтеру схем", open: "setLintOpen" },
    { flag: "modelValidationOpen", label: "Валидации модели", open: "setModelValidationOpen" },
    { flag: "piiOpen", label: "PII-атрибутам", open: "setPiiOpen" },
    { flag: "healthDashboardOpen", label: "Health Dashboard", open: "setHealthDashboardOpen" },
    { flag: "martinOpen", label: "Архитектурным метрикам", open: "setMartinOpen" },
    { flag: "glossaryOpen", label: "Глоссарию", open: "setGlossaryOpen" },
    { flag: "modelCleanupOpen", label: "Чистке модели", open: "setModelCleanupOpen" },
    { flag: "dataRulesMapOpen", label: "Карте правил данных", open: "setDataRulesMapOpen" },
    { flag: "uiRulesAnalyzerOpen", label: "Анализатору UI-правил", open: "setUiRulesAnalyzerOpen" },
    { flag: "rqlMapOpen", label: "Карте RQL", open: "setRqlMapOpen" },
    { flag: "mixinMapOpen", label: "Карте примесей", open: "setMixinMapOpen" },
    { flag: "hierarchyAnalyzerOpen", label: "Анализатору иерархий", open: "setHierarchyAnalyzerOpen" },
    { flag: "entityMatrixOpen", label: "Матрице связей", open: "setEntityMatrixOpen" },
    { flag: "attributeMatrixOpen", label: "Матрице атрибутов", open: "setAttributeMatrixOpen" },
    { flag: "domainMatrixOpen", label: "Матрице доменов", open: "setDomainMatrixOpen" },
    { flag: "entityGraphOpen", label: "Графу сущностей", open: "setEntityGraphOpen" },
    { flag: "viewGraphOpen", label: "Графу views", open: "setViewGraphOpen" },
    { flag: "entityHierarchyOpen", label: "Иерархии сущностей", open: "setEntityHierarchyOpen" },
    { flag: "topoOpen", label: "Порядку установки", open: "setTopoOpen" },
    { flag: "yamlFulltextSearchOpen", label: "Полнотекстовому поиску", open: "setYamlFulltextSearchOpen" },
    { flag: "domainCompareOpen", label: "Сравнению доменов", open: "setDomainCompareOpen" },
];

/** Запомнить открытую модалку анализа как источник возврата (вызывать ДО её закрытия). */
export function captureModalReturn(): void {
    const st = useGraphStore.getState() as any;
    const src = RETURN_SOURCES.find((s) => st[s.flag]);
    st.setYamlViewerReturnTo(src ? { label: src.label, open: src.open } : null);
}

/**
 * Открывает файл в редакторе схем. Возвращает `true`, если файл открыт,
 * `false` — если пользователь отменил переключение (например, из-за
 * несохранённых изменений в текущем файле).
 */
export async function openFileInEditor(
  filePath: string,
  fqid?: string | null,
  domainId?: string | null,
): Promise<boolean> {
  if (!filePath) return false;

  const st = useGraphStore.getState();
  const currentPath = st.yamlViewerFilePath;
  const isDirty = !!st.yamlViewerDirty;
  const isOpen = !!st.yamlViewerOpen;

  // Тот же файл можно «переоткрыть» без предупреждения
  const isSameFile =
    !!currentPath &&
    currentPath.replace(/\\/g, "/") === filePath.replace(/\\/g, "/");

  if (isOpen && isDirty && !isSameFile) {
    const fileName = currentPath?.split(/[\\/]/).pop() || "текущий файл";
    const ok = await confirmDialog(
      "Есть несохранённые изменения в текущем файле",
      {
        detail:
          `Файл «${fileName}» содержит несохранённые правки.\n\n` +
          `Если переключиться на «${filePath.split(/[\\/]/).pop()}», они будут потеряны.`,
        danger: true,
        confirmLabel: "Переключиться и потерять",
        cancelLabel: "Остаться",
      },
    );
    if (!ok) return false;
  }

  // domainId: аргумент → fqid → basename файла
  let effectiveDomainId = domainId ?? null;
  if (!effectiveDomainId && fqid) {
    const slash = fqid.indexOf("/");
    if (slash > 0) effectiveDomainId = fqid.slice(0, slash);
  }
  if (!effectiveDomainId) {
    const base = filePath.split(/[\\/]/).pop()?.replace(/\.ro$/i, "");
    if (base) effectiveDomainId = base;
  }

  st.setYamlViewerFilePath(filePath);
  st.setYamlViewerFqid(fqid ?? null);
  st.setYamlViewerDomainId(effectiveDomainId);
  st.setYamlViewerOpen(true);

  // Добавляем задачу на скролл к сущности
  if (fqid) {
    st.setYamlViewerPendingGoto({ kind: "fqid", fqid, expectedPath: filePath });
  } else {
    st.setYamlViewerPendingGoto(null);
  }

  return true;
}

/**
 * Открывает файл в редакторе и закрывает указанную модалку.
 * Если пользователь отменил переключение (dirty-файл) — модалка
 * восстанавливается.
 */
export async function openFileAndCloseModal(
  modalKey: "domainSchema" | "entityCatalog" | "pii" | "lint" | "yamlFulltext" | "yamlViewer",
  filePath: string,
  fqid: string | null,
  domainId?: string,
): Promise<boolean> {
  const st = useGraphStore.getState();
  const close = () => {
    switch (modalKey) {
      case "domainSchema": st.setDomainSchemaOpen(false); break;
      case "entityCatalog": st.setEntityCatalogOpen(false); break;
      case "pii": st.setPiiOpen(false); break;
      case "lint": st.setLintOpen(false); break;
      case "yamlFulltext": st.setYamlFulltextSearchOpen(false); break;
      case "yamlViewer": st.setYamlViewerOpen(false); break;
    }
  };
  const reopen = () => {
    switch (modalKey) {
      case "domainSchema": st.setDomainSchemaOpen(true); break;
      case "entityCatalog": st.setEntityCatalogOpen(true); break;
      case "pii": st.setPiiOpen(true); break;
      case "lint": st.setLintOpen(true); break;
      case "yamlFulltext": st.setYamlFulltextSearchOpen(true); break;
      case "yamlViewer": st.setYamlViewerOpen(true); break;
    }
  };
  captureModalReturn();
  close();
  const ok = await openFileInEditor(filePath, fqid, domainId);
  if (!ok) reopen();
  return ok;
}