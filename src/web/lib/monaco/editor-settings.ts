/** Настройки редактора «Код» с persist в localStorage. */

export interface EditorSettings {
  wordWrap: boolean;
  fontSize: number;
  tabSize: number;
  renderWhitespace: boolean;
  minimap: boolean;
  stickyScroll: boolean;
  inlayHints: boolean;
  codeLens: boolean;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  wordWrap: false,
  fontSize: 13,
  tabSize: 2,
  renderWhitespace: false,
  minimap: false,
  stickyScroll: true,
  inlayHints: true,
  codeLens: true,
};

const KEY = "dg-yaml-editor-settings";

export function loadEditorSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_EDITOR_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_EDITOR_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_EDITOR_SETTINGS };
  }
}

export function saveEditorSettings(s: EditorSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* ignore */ }
}

/** Опции Monaco, вычисляемые из настроек. */
export function monacoOptionsFromSettings(s: EditorSettings): Record<string, unknown> {
  return {
    wordWrap: s.wordWrap ? "on" : "off",
    fontSize: s.fontSize,
    tabSize: s.tabSize,
    renderWhitespace: s.renderWhitespace ? "all" : "selection",
    minimap: { enabled: s.minimap },
    stickyScroll: { enabled: s.stickyScroll, defaultModel: "indentationModel" },
    inlayHints: { enabled: s.inlayHints },
    codeLens: s.codeLens,
    lightbulb: { enabled: "on" },
    glyphMargin: true,
  };
}