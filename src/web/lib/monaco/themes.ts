export interface YamlThemeRule {
  token: string;
  foreground?: string;
  background?: string;
  fontStyle?: string;
}

export interface YamlEditorTheme {
  id: string;
  label: string;
  base: "vs" | "vs-dark" | "hc-black" | "hc-light";
  /** Фон и основной цвет — для превью-свотча в меню. */
  bg: string;
  fg: string;
  accent: string;
  rules: YamlThemeRule[];
  colors?: Record<string, string>;
}

export const YAML_THEMES: YamlEditorTheme[] = [
  {
    id: "dg-dark",
    label: "DG Dark",
    base: "vs-dark",
    bg: "#0d1424",
    fg: "#e2e8f0",
    accent: "#818cf8",
    rules: [
      { token: "comment", foreground: "64748b", fontStyle: "italic" },
      { token: "string", foreground: "a5d6ff" },
      { token: "number", foreground: "fbbf24" },
      { token: "keyword", foreground: "c792ea", fontStyle: "bold" },
      { token: "type", foreground: "22d3ee" },
      { token: "variable", foreground: "4ec9b0" },
      { token: "tag", foreground: "f472b6" },
      { token: "delimiter", foreground: "94a3b8" },
      { token: "operator", foreground: "f1f5f9" },
      { token: "function", foreground: "dcdcaa" },
    ],
    colors: {
      "editor.background": "#0d1424",
      "editor.foreground": "#e2e8f0",
      "editorLineNumber.foreground": "#475569",
      "editorLineNumber.activeForeground": "#94a3b8",
      "editor.selectionBackground": "#6366f140",
      "editor.lineHighlightBackground": "#1e293b80",
      "editorSuggestWidget.background": "#111827",
      "editorSuggestWidget.foreground": "#e2e8f0",
      "editorSuggestWidget.selectedBackground": "#1e293b",
      "editorSuggestWidget.highlightForeground": "#818cf8",
      "editorSuggestWidget.border": "#334155",
      "editorSuggestWidget.selectedForeground": "#f1f5f9",
      "editorSuggestWidget.focusHighlightForeground": "#a78bfa",
    },
  },
  {
    id: "dg-light",
    label: "DG Light",
    base: "vs",
    bg: "#ffffff",
    fg: "#0f172a",
    accent: "#6366f1",
    rules: [
      { token: "comment", foreground: "94a3b8", fontStyle: "italic" },
      { token: "string", foreground: "a31515" },
      { token: "number", foreground: "098658" },
      { token: "keyword", foreground: "0f68c1", fontStyle: "bold" },
      { token: "type", foreground: "267f99" },
      { token: "variable", foreground: "267f99" },
      { token: "tag", foreground: "b91c1c" },
      { token: "delimiter", foreground: "64748b" },
      { token: "operator", foreground: "0f172a" },
      { token: "function", foreground: "795e26" },
    ],
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#0f172a",
      "editorLineNumber.foreground": "#94a3b8",
      "editorLineNumber.activeForeground": "#475569",
      "editor.selectionBackground": "#6366f130",
      "editor.lineHighlightBackground": "#f8fafc",
      "editorSuggestWidget.background": "#ffffff",
      "editorSuggestWidget.foreground": "#0f172a",
      "editorSuggestWidget.selectedBackground": "#f1f5f9",
      "editorSuggestWidget.highlightForeground": "#4f46e5",
      "editorSuggestWidget.border": "#e2e8f0",
      "editorSuggestWidget.selectedForeground": "#0f172a",
      "editorSuggestWidget.focusHighlightForeground": "#4338ca",
    },
  },
  {
    id: "monokai",
    label: "Monokai",
    base: "vs-dark",
    bg: "#272822",
    fg: "#f8f8f2",
    accent: "#f92672",
    rules: [
      { token: "comment", foreground: "75715e", fontStyle: "italic" },
      { token: "string", foreground: "e6db74" },
      { token: "number", foreground: "ae81ff" },
      { token: "keyword", foreground: "f92672", fontStyle: "bold" },
      { token: "type", foreground: "66d9ef" },
      { token: "variable", foreground: "66d9ef" },
      { token: "tag", foreground: "f92672" },
      { token: "delimiter", foreground: "f8f8f2" },
      { token: "operator", foreground: "f92672" },
      { token: "function", foreground: "a6e22e" },
    ],
    colors: {
      "editor.background": "#272822",
      "editor.foreground": "#f8f8f2",
      "editorLineNumber.foreground": "#75715e",
      "editorLineNumber.activeForeground": "#f8f8f2",
      "editor.selectionBackground": "#49483e",
      "editor.lineHighlightBackground": "#3e3d32",
    },
  },
  {
    id: "dracula",
    label: "Dracula",
    base: "vs-dark",
    bg: "#282a36",
    fg: "#f8f8f2",
    accent: "#bd93f9",
    rules: [
      { token: "comment", foreground: "6272a4", fontStyle: "italic" },
      { token: "string", foreground: "f1fa8c" },
      { token: "number", foreground: "bd93f9" },
      { token: "keyword", foreground: "ff79c6", fontStyle: "bold" },
      { token: "type", foreground: "8be9fd" },
      { token: "variable", foreground: "8be9fd" },
      { token: "tag", foreground: "ff79c6" },
      { token: "delimiter", foreground: "f8f8f2" },
      { token: "operator", foreground: "ff79c6" },
      { token: "function", foreground: "50fa7b" },
    ],
    colors: {
      "editor.background": "#282a36",
      "editor.foreground": "#f8f8f2",
      "editorLineNumber.foreground": "#6272a4",
      "editorLineNumber.activeForeground": "#f8f8f2",
      "editor.selectionBackground": "#44475a",
      "editor.lineHighlightBackground": "#44475a80",
    },
  },
  {
    id: "nord",
    label: "Nord",
    base: "vs-dark",
    bg: "#2e3440",
    fg: "#d8dee9",
    accent: "#88c0d0",
    rules: [
      { token: "comment", foreground: "616e88", fontStyle: "italic" },
      { token: "string", foreground: "a3be8c" },
      { token: "number", foreground: "b48ead" },
      { token: "keyword", foreground: "81a1c1", fontStyle: "bold" },
      { token: "type", foreground: "8fbcbb" },
      { token: "variable", foreground: "8fbcbb" },
      { token: "tag", foreground: "bf616a" },
      { token: "delimiter", foreground: "d8dee9" },
      { token: "operator", foreground: "81a1c1" },
      { token: "function", foreground: "88c0d0" },
    ],
    colors: {
      "editor.background": "#2e3440",
      "editor.foreground": "#d8dee9",
      "editorLineNumber.foreground": "#4c566a",
      "editorLineNumber.activeForeground": "#d8dee9",
      "editor.selectionBackground": "#434c5e",
      "editor.lineHighlightBackground": "#3b4252",
    },
  },
  {
    id: "solarized-dark",
    label: "Solarized Dark",
    base: "vs-dark",
    bg: "#002b36",
    fg: "#839496",
    accent: "#268bd2",
    rules: [
      { token: "comment", foreground: "586e75", fontStyle: "italic" },
      { token: "string", foreground: "2aa198" },
      { token: "number", foreground: "d33682" },
      { token: "keyword", foreground: "859900", fontStyle: "bold" },
      { token: "type", foreground: "b58900" },
      { token: "variable", foreground: "268bd2" },
      { token: "tag", foreground: "dc322f" },
      { token: "delimiter", foreground: "839496" },
      { token: "operator", foreground: "859900" },
      { token: "function", foreground: "b58900" },
    ],
    colors: {
      "editor.background": "#002b36",
      "editor.foreground": "#839496",
      "editorLineNumber.foreground": "#586e75",
      "editorLineNumber.activeForeground": "#93a1a1",
      "editor.selectionBackground": "#073642",
      "editor.lineHighlightBackground": "#07364280",
    },
  },
  {
    id: "gruvbox",
    label: "Gruvbox Dark",
    base: "vs-dark",
    bg: "#282828",
    fg: "#ebdbb2",
    accent: "#fabd2f",
    rules: [
      { token: "comment", foreground: "928374", fontStyle: "italic" },
      { token: "string", foreground: "b8bb26" },
      { token: "number", foreground: "d3869b" },
      { token: "keyword", foreground: "fb4934", fontStyle: "bold" },
      { token: "type", foreground: "83a598" },
      { token: "variable", foreground: "83a598" },
      { token: "tag", foreground: "fb4934" },
      { token: "delimiter", foreground: "ebdbb2" },
      { token: "operator", foreground: "fe8019" },
      { token: "function", foreground: "fabd2f" },
    ],
    colors: {
      "editor.background": "#282828",
      "editor.foreground": "#ebdbb2",
      "editorLineNumber.foreground": "#665c54",
      "editorLineNumber.activeForeground": "#ebdbb2",
      "editor.selectionBackground": "#504945",
      "editor.lineHighlightBackground": "#3c3836",
    },
  },
  {
    id: "tokyo-night",
    label: "Tokyo Night",
    base: "vs-dark",
    bg: "#1a1b26",
    fg: "#a9b1d6",
    accent: "#7aa2f7",
    rules: [
      { token: "comment", foreground: "565f89", fontStyle: "italic" },
      { token: "string", foreground: "9ece6a" },
      { token: "number", foreground: "ff9e64" },
      { token: "keyword", foreground: "bb9af7", fontStyle: "bold" },
      { token: "type", foreground: "2ac3de" },
      { token: "variable", foreground: "7dcfff" },
      { token: "tag", foreground: "f7768e" },
      { token: "delimiter", foreground: "a9b1d6" },
      { token: "operator", foreground: "89ddff" },
      { token: "function", foreground: "7aa2f7" },
    ],
    colors: {
      "editor.background": "#1a1b26",
      "editor.foreground": "#a9b1d6",
      "editorLineNumber.foreground": "#3b4261",
      "editorLineNumber.activeForeground": "#737aa2",
      "editor.selectionBackground": "#33467c",
      "editor.lineHighlightBackground": "#1f2335",
    },
  },
  {
    id: "github-dark",
    label: "GitHub Dark",
    base: "vs-dark",
    bg: "#0d1117",
    fg: "#c9d1d9",
    accent: "#58a6ff",
    rules: [
      { token: "comment", foreground: "8b949e", fontStyle: "italic" },
      { token: "string", foreground: "a5d6ff" },
      { token: "number", foreground: "79c0ff" },
      { token: "keyword", foreground: "ff7b72", fontStyle: "bold" },
      { token: "type", foreground: "d2a8ff" },
      { token: "variable", foreground: "ffa657" },
      { token: "tag", foreground: "ff7b72" },
      { token: "delimiter", foreground: "c9d1d9" },
      { token: "operator", foreground: "ff7b72" },
      { token: "function", foreground: "d2a8ff" },
    ],
    colors: {
      "editor.background": "#0d1117",
      "editor.foreground": "#c9d1d9",
      "editorLineNumber.foreground": "#6e7681",
      "editorLineNumber.activeForeground": "#c9d1d9",
      "editor.selectionBackground": "#264f78",
      "editor.lineHighlightBackground": "#161b22",
    },
  },
];

export function registerYamlThemes(monaco: any): void {
  for (const theme of YAML_THEMES) {
    try {
      monaco.editor.defineTheme(theme.id, {
        base: theme.base,
        inherit: true,
        rules: theme.rules,
        colors: theme.colors || {},
      });
    } catch (err) {
      console.warn("[yaml-themes] failed to register", theme.id, err);
    }
  }
}

export function getYamlTheme(id: string | null): YamlEditorTheme | undefined {
  if (!id) return undefined;
  return YAML_THEMES.find((t) => t.id === id);
}
