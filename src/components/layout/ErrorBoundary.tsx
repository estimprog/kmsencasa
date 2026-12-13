import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Evita que un fallo puntual deje la app en pantalla en blanco. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KmsEnCasa ErrorBoundary', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-cockpit-950 p-6">
          <div className="panel max-w-lg p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-300">
              <AlertTriangle size={26} />
            </div>
            <h1 className="mt-4 text-lg font-semibold text-slate-100">Algo se rompió en el cockpit</h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Ha ocurrido un error inesperado. Tus datos guardados en el navegador no se han borrado.
            </p>
            <pre className="mt-3 max-h-28 overflow-auto rounded-xl bg-cockpit-950 p-3 text-left text-[0.625rem] text-red-300">
              {this.state.error.message}
            </pre>
            <div className="mt-4 flex justify-center gap-2">
              <button
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-cockpit-950 hover:bg-accent-soft"
              >
                <RefreshCcw size={14} /> Recargar
              </button>
              <button
                onClick={() => {
                  window.location.hash = '/dashboard';
                  this.setState({ error: null });
                }}
                className="rounded-xl border border-cockpit-600 bg-cockpit-800 px-4 py-2 text-sm text-slate-200 hover:border-accent/50"
              >
                Volver al inicio
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
