'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { classifyModuleLoadError } from '@/lib/dashboard/chunk-recovery';

interface Props {
  moduleName: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  isChunkError: boolean;
  retryKey: number;
}

export class ModuleErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, isChunkError: false, retryKey: 0 };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return classifyModuleLoadError(error);
  }

  componentDidCatch() {
    // Handled gracefully by inline recovery UI without crashing workspace shell
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="viewora-card rounded-2xl border border-amber-200 bg-amber-50/70 p-6 dark:border-amber-900/60 dark:bg-amber-950/30"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                  {this.state.isChunkError
                    ? 'Workspace module could not be loaded'
                    : 'Unable to render workspace module'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {this.state.isChunkError
                    ? `A network interruption or version update prevented the "${this.props.moduleName}" module chunk from loading. Retry loading the module or reload the workspace.`
                    : `An unexpected rendering error occurred in "${this.props.moduleName}". Your saved workspace data remains intact.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  this.setState((prev) => ({
                    hasError: false,
                    isChunkError: false,
                    retryKey: prev.retryKey + 1,
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6941EF] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#5831DF]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry Module
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') window.location.reload();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#7957FF] dark:border-[#263047] dark:bg-[#131C2E] dark:text-slate-200"
              >
                Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return <div key={this.state.retryKey}>{this.props.children}</div>;
  }
}
