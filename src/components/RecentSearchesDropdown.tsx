import React, {useEffect, useState} from 'react';
import {History, X} from 'lucide-react';
import {
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
  subscribeRecentSearches,
} from '../services/searchHistory';

interface RecentSearchesDropdownProps {
  query: string;
  focused: boolean;
  onSelect: (term: string) => void;
}

export const RecentSearchesDropdown: React.FC<RecentSearchesDropdownProps> = ({
  query,
  focused,
  onSelect,
}) => {
  const [items, setItems] = useState<string[]>(() => getRecentSearches());

  useEffect(() => {
    setItems(getRecentSearches());
    return subscribeRecentSearches(() => {
      setItems(getRecentSearches());
    });
  }, []);

  if (!focused || query.trim().length > 0 || items.length === 0) {
    return null;
  }

  return (
    <div
      onMouseDown={(e) => {
        // Prevent input blur before click registers
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-[#0e1422] border border-white/15 shadow-2xl p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--rx-text-muted)]">
          <History className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
          <span>Recent Searches</span>
        </span>
        <button
          type="button"
          onClick={() => clearRecentSearches()}
          className="text-[11px] font-semibold text-[var(--rx-text-muted)] hover:text-rose-300 px-1.5 py-0.5 rounded-md hover:bg-white/5 transition-colors"
        >
          Clear
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((term) => (
          <div
            key={term}
            className="inline-flex items-center rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 overflow-hidden max-w-full transition-colors"
          >
            <button
              type="button"
              onClick={() => onSelect(term)}
              className="pl-2.5 pr-1.5 py-1.5 text-xs font-medium text-slate-100 truncate max-w-[200px] text-left"
            >
              {term}
            </button>
            <button
              type="button"
              aria-label={`Remove ${term} from recent searches`}
              onClick={(e) => {
                e.stopPropagation();
                removeRecentSearch(term);
              }}
              className="pr-2 pl-1 py-1.5 text-slate-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
