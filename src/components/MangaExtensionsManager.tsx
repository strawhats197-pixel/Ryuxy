import React, {useState} from 'react';
import {BookOpen, Plus, RotateCcw, Trash2} from 'lucide-react';
import {useVault} from '../context/VaultContext';

export const MangaExtensionsManager: React.FC = () => {
  const {
    mangaExtensions,
    addMangaExtension,
    toggleMangaExtension,
    removeMangaExtension,
    resetMangaExtensions,
  } = useVault();

  const [name, setName] = useState('');
  const [urlTemplate, setUrlTemplate] = useState('https://example.com/search?q={query}');
  const [error, setError] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = name.trim();
    const cleanUrl = urlTemplate.trim();
    if (!cleanName) {
      setError('Enter an extension name.');
      return;
    }
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      setError('URL template must start with http:// or https://');
      return;
    }
    addMangaExtension(cleanName, cleanUrl);
    setName('');
    setUrlTemplate('https://example.com/search?q={query}');
  };

  return (
    <div className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-4 h-4 text-[var(--rx-accent-bright)]" />
          <div>
            <h3 className="font-display text-sm sm:text-base font-semibold text-white">
              Manga Reader Extensions
            </h3>
            <p className="text-xs text-slate-400">
              Toggle or add custom reader sites using <code className="font-mono text-slate-300">{'{query}'}</code>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={resetMangaExtensions}
          className="min-h-[36px] px-2.5 rounded-lg text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      <div className="space-y-2">
        {mangaExtensions.map((ext) => (
          <div
            key={ext.id}
            className="flex items-center justify-between gap-3 rounded-xl bg-[var(--rx-bg)]/75 border border-white/8 px-3.5 py-2.5"
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                role="switch"
                aria-checked={ext.enabled}
                onClick={() => toggleMangaExtension(ext.id)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  ext.enabled ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    ext.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white truncate">
                  {ext.name}
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {ext.urlTemplate}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => removeMangaExtension(ext.id)}
              aria-label={`Remove ${ext.name}`}
              className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary-text)] flex items-center justify-center shrink-0 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Source (e.g. Flame Comics)"
          className="sm:col-span-4 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
        />
        <input
          type="url"
          value={urlTemplate}
          onChange={(e) => setUrlTemplate(e.target.value)}
          placeholder="https://site.com/search?q={query}"
          className="sm:col-span-6 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
        />
        <button
          type="submit"
          className="sm:col-span-2 min-h-[42px] rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </form>
      {error && <p className="text-xs text-[var(--rx-secondary-text)]">{error}</p>}
    </div>
  );
};
