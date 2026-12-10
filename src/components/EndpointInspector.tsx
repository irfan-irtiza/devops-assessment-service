import { useState } from 'react';
import { ENDPOINT_CONTRACTS } from '../data/repoCatalog';

export function EndpointInspector() {
  const [selectedId, setSelectedId] = useState<string>(ENDPOINT_CONTRACTS[0].id);
  const [viewMode, setViewMode] = useState<'response' | 'log'>('response');

  const active =
    ENDPOINT_CONTRACTS.find((item) => item.id === selectedId) ?? ENDPOINT_CONTRACTS[0];

  return (
    <section
      aria-labelledby="endpoint-inspector-heading"
      className="border border-slate-200 bg-white rounded-lg"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 px-5 py-4 border-b border-slate-200">
        <div>
          <h2
            id="endpoint-inspector-heading"
            className="text-base font-semibold text-slate-900"
          >
            Express Service Contract &amp; Structured Logs
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Inspect the HTTP payload and Pino stdout JSON emitted by{' '}
            <span className="font-mono text-xs text-slate-800">app/src/app.js</span>.
          </p>
        </div>

        <div
          role="group"
          aria-label="Inspect payload or log output"
          className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start lg:self-auto"
        >
          <button
            type="button"
            onClick={() => setViewMode('response')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
              viewMode === 'response'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            HTTP Response
          </button>
          <button
            type="button"
            onClick={() => setViewMode('log')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
              viewMode === 'log'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pino JSON Log
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-200">
          {ENDPOINT_CONTRACTS.map((endpoint) => {
            const isSelected = endpoint.id === active.id;
            return (
              <button
                key={endpoint.id}
                type="button"
                onClick={() => setSelectedId(endpoint.id)}
                className={`w-full text-left px-5 py-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-600 ${
                  isSelected ? 'bg-slate-100' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-sm font-medium text-slate-900">
                    {endpoint.method} {endpoint.path}
                  </span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      endpoint.statusCode >= 400 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    HTTP {endpoint.statusCode}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {endpoint.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 p-5 bg-slate-50/50">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200 text-xs text-slate-600">
            <span className="font-mono text-slate-800">
              {viewMode === 'response'
                ? `${active.method} ${active.path} · ${active.responseContentType}`
                : `stdout · Pino JSON (${active.method} ${active.path})`}
            </span>
            <span className="tabular-nums">Status {active.statusCode}</span>
          </div>
          <pre className="p-4 text-xs leading-relaxed text-slate-800 bg-white border border-slate-200 rounded-md overflow-x-auto font-mono">
            <code>{viewMode === 'response' ? active.responseBody : active.pinoLogSample}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
