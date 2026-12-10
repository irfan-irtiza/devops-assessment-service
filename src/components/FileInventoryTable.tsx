import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { REPO_FILES, filterRepoFiles } from '../data/repoCatalog';

const CATEGORY_OPTIONS = [
  { id: 'all', label: 'All Files' },
  { id: 'application', label: 'App & Docker' },
  { id: 'cicd', label: 'CI/CD' },
  { id: 'terraform', label: 'Terraform' },
  { id: 'kubernetes', label: 'Kubernetes' },
  { id: 'observability', label: 'Observability' },
  { id: 'automation', label: 'Scripts' },
];

export function FileInventoryTable() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const filtered = useMemo(() => filterRepoFiles(REPO_FILES, query, category), [query, category]);

  const handleReset = () => {
    setQuery('');
    setCategory('all');
  };

  return (
    <section
      aria-labelledby="repo-inventory-heading"
      className="border border-slate-200 bg-white rounded-lg"
    >
      <div className="flex flex-col gap-4 px-5 py-4 border-b border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2
              id="repo-inventory-heading"
              className="text-base font-semibold text-slate-900"
            >
              Repository File Inventory
            </h2>
            <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
              Showing {filtered.length} of {REPO_FILES.length} key artifacts
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <label htmlFor="repo-file-search" className="sr-only">
              Filter repository files
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="repo-file-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search path or capability..."
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter files by module"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORY_OPTIONS.map((option) => {
            const active = category === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setCategory(option.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">No matching repository files found</p>
          <p className="text-xs text-slate-600 mt-1">
            Clear your search query or select All Files to view the complete project layout.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600 transition-colors"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th scope="col" className="px-5 py-2.5">
                  File Path
                </th>
                <th scope="col" className="px-5 py-2.5">
                  Responsibility
                </th>
                <th scope="col" className="px-5 py-2.5">
                  Implementation Note
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.map((file) => (
                <tr key={file.path} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                    {file.path}
                  </td>
                  <td className="px-5 py-3 text-slate-700">{file.purpose}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">{file.keyDetail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
