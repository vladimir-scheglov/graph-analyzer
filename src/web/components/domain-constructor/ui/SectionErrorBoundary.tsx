import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Меняется при выборе другого элемента — граница сбрасывается автоматически. */
  resetKey?: string | number;
  title?: string;
  onReset?: () => void;
}
interface State { error: Error | null; info: string | null; }

export class SectionErrorBoundary extends Component<Props, State> {
  state: State = { error: null, info: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error("[domain-constructor] падение секции:", error, info.componentStack);
    this.setState({ info: info.componentStack ?? null });
  }

  componentDidUpdate(prev: Props): void {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null, info: null });
    }
  }

  private reset = () => {
    this.setState({ error: null, info: null });
    this.props.onReset?.();
  };

  render(): ReactNode {
    const { error, info } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="ent-banner ent-banner--error" style={{ margin: 10, display: "block" }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>
          ✕ {this.props.title ?? "Секция не смогла отрисоваться"}
        </div>
        <div className="ent-hint" style={{ marginBottom: 8 }}>
          {error.message || String(error)}
        </div>
        {info && (
          <details style={{ marginBottom: 8 }}>
            <summary className="ent-hint" style={{ cursor: "pointer" }}>Стек компонентов</summary>
            <pre style={{ fontSize: 10, whiteSpace: "pre-wrap", opacity: 0.8, maxHeight: 160, overflow: "auto" }}>
              {info}
            </pre>
          </details>
        )}
        <button className="ent-btn ent-btn--sm" onClick={this.reset}>↻ Повторить</button>
      </div>
    );
  }
}