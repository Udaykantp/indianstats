import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Clock,
  FolderKanban,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import {
  ALL_CATEGORIES,
  ActiveTab,
  ExamCategory,
  PostSection,
  SarkariPost,
} from '../types/portal';
import { getPostPath } from '../utils/routes';

const LS_RECENT_SEARCHES = 'indian_stats_recent_searches_v1';
const MAX_RECENT_SEARCHES = 6;

interface CategoryMeta {
  category: ExamCategory;
  keywords: string;
  searchAliases: string[];
}

const GOVT_CATEGORY_META: CategoryMeta[] = [
  { category: 'SSC', keywords: 'CGL, CHSL, MTS, GD Constable', searchAliases: ['cgl', 'chsl', 'mts', 'cpo', 'gd', 'staff selection'] },
  { category: 'Railway', keywords: 'RRB NTPC, Group D, ALP, RPF', searchAliases: ['rrb', 'ntpc', 'alp', 'rpf', 'group d', 'rail'] },
  { category: 'Banking', keywords: 'SBI, IBPS PO, Clerk, RBI', searchAliases: ['sbi', 'ibps', 'rbi', 'po', 'clerk', 'nabard', 'bank'] },
  { category: 'UPSC', keywords: 'Civil Services, IAS, CDS, EPFO', searchAliases: ['ias', 'ips', 'cse', 'epfo', 'ese', 'civil'] },
  { category: 'Teaching', keywords: 'CTET, KVS, DSSSB, TGT, PGT', searchAliases: ['ctet', 'tet', 'kvs', 'nvs', 'tgt', 'pgt', 'dsssb', 'uptet', 'htet', 'teacher'] },
  { category: 'Police', keywords: 'Constable, Sub Inspector, UP & Bihar', searchAliases: ['si', 'constable', 'uppbpb', 'csbc', 'bpssc', 'daroga'] },
  { category: 'State PSC', keywords: 'UPPSC, UPSSSC, BPSC, RPSC', searchAliases: ['uppsc', 'upsssc', 'bpsc', 'rpsc', 'mppsc', 'pcs', 'pet'] },
  { category: 'Defence', keywords: 'NDA, Agniveer, BSF, CISF, AFCAT', searchAliases: ['army', 'navy', 'airforce', 'nda', 'cds', 'afcat', 'bsf', 'cisf', 'crpf', 'agniveer'] },
  { category: 'Engineering', keywords: 'JE, ISRO, GATE, PSU Apprentice', searchAliases: ['je', 'isro', 'bhel', 'ongc', 'gate', 'diploma', 'iti', 'btech', 'apprentice'] },
  { category: 'Medical', keywords: 'AIIMS NORCET, Nursing, CHO, NEET', searchAliases: ['aiims', 'norcet', 'nursing', 'neet', 'doctor', 'cho', 'pharmacist'] },
];

const PRIVATE_CATEGORY_SUGGESTIONS: Array<{ label: string; keywords: string; query: string }> = [
  { label: 'Engineering', keywords: 'Software, Backend, Frontend, DevOps', query: 'Engineering' },
  { label: 'Data & AI', keywords: 'ML, Analytics, Data Science', query: 'Data' },
  { label: 'Product & Design', keywords: 'PM, UX, UI, Product Strategy', query: 'Product' },
  { label: 'Remote Roles', keywords: 'Work from home & pan-India remote', query: 'Remote' },
  { label: 'Bengaluru', keywords: 'Tech & startup hub openings', query: 'Bengaluru' },
  { label: 'Business & Sales', keywords: 'Enterprise, Partnerships, Growth', query: 'Sales' },
  { label: 'Operations & Supply Chain', keywords: 'Program Management, Logistics', query: 'Operations' },
  { label: 'Finance & Legal', keywords: 'Risk, Compliance, Accounting', query: 'Finance' },
];

type SuggestionItem =
  | { kind: 'recent'; key: string; query: string }
  | { kind: 'category'; key: string; label: string; keywords: string; query: string; count?: number }
  | { kind: 'post'; key: string; post: SarkariPost; title: string };

function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(LS_RECENT_SEARCHES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function writeRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(LS_RECENT_SEARCHES, JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    // ignore storage quota restrictions
  }
}

function renderHighlighted(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const idx = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#8B1E24]/12 dark:bg-[#E05A5F]/20 text-[#8B1E24] dark:text-[#FCA5A5] font-semibold rounded-xs px-0.5">
        {text.slice(idx, idx + trimmed.length)}
      </mark>
      {text.slice(idx + trimmed.length)}
    </>
  );
}

interface PortalSearchBarProps {
  activeTab: ActiveTab;
  activeSection: PostSection | 'all';
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNavigatePortal: (section: PostSection | 'all') => void;
}

export const PortalSearchBar: React.FC<PortalSearchBarProps> = ({
  activeTab,
  activeSection,
  searchQuery,
  onSearchChange,
  onNavigatePortal,
}) => {
  const { posts, language, getLocalizedTitle } = usePortal();
  const navigate = useNavigate();
  const location = useLocation();
  const listboxId = useId();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());

  useEffect(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, [location.pathname]);

  const saveRecentSearch = useCallback((rawTerm: string) => {
    const cleaned = rawTerm.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (cleaned.length < 2) return;
    setRecentSearches((prev) => {
      const next = [
        cleaned,
        ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase()),
      ].slice(0, MAX_RECENT_SEARCHES);
      writeRecentSearches(next);
      return next;
    });
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item.toLowerCase() !== term.toLowerCase());
      writeRecentSearches(next);
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    writeRecentSearches([]);
  }, []);

  // Global "/" shortcut focuses search bar and opens suggestions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
      setIsOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Dismiss dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isOpen]);

  // Count live posts per category so category suggestions display authentic counts
  const categoryCounts = useMemo(() => {
    const counts = new Map<ExamCategory, number>();
    for (const cat of ALL_CATEGORIES) counts.set(cat, 0);
    for (const post of posts) {
      if (/sarkari\s*result|sarkariresult\.com/i.test(post.title)) continue;
      counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
    }
    return counts;
  }, [posts]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Filtered recent searches
  const matchingRecents = useMemo<Extract<SuggestionItem, { kind: 'recent' }>[]>(() => {
    const filtered = normalizedQuery
      ? recentSearches.filter((term) => term.toLowerCase().includes(normalizedQuery))
      : recentSearches;
    return filtered.slice(0, 4).map((query) => ({
      kind: 'recent',
      key: `recent:${query.toLowerCase()}`,
      query,
    }));
  }, [recentSearches, normalizedQuery]);

  // Filtered common job categories (govt categories or private departments based on active tab)
  const matchingCategories = useMemo<Extract<SuggestionItem, { kind: 'category' }>[]>(() => {
    if (activeTab === 'private_jobs') {
      const filtered = normalizedQuery
        ? PRIVATE_CATEGORY_SUGGESTIONS.filter(
            (item) =>
              item.label.toLowerCase().includes(normalizedQuery) ||
              item.keywords.toLowerCase().includes(normalizedQuery) ||
              item.query.toLowerCase().includes(normalizedQuery)
          )
        : PRIVATE_CATEGORY_SUGGESTIONS.slice(0, 6);
      return filtered.slice(0, 6).map((item) => ({
        kind: 'category',
        key: `privcat:${item.label}`,
        label: item.label,
        keywords: item.keywords,
        query: item.query,
      }));
    }

    const filtered = normalizedQuery
      ? GOVT_CATEGORY_META.filter(
          (item) =>
            item.category.toLowerCase().includes(normalizedQuery) ||
            item.keywords.toLowerCase().includes(normalizedQuery) ||
            item.searchAliases.some((alias) => alias.includes(normalizedQuery) || normalizedQuery.includes(alias))
        )
      : GOVT_CATEGORY_META.slice(0, 6);

    return filtered.slice(0, 6).map((item) => ({
      kind: 'category',
      key: `cat:${item.category}`,
      label: item.category,
      keywords: item.keywords,
      query: item.category,
      count: categoryCounts.get(item.category) ?? 0,
    }));
  }, [activeTab, normalizedQuery, categoryCounts]);

  // Live notice matches when typing >= 2 chars on non-private routes
  const matchingPosts = useMemo<Extract<SuggestionItem, { kind: 'post' }>[]>(() => {
    if (activeTab === 'private_jobs' || normalizedQuery.length < 2) return [];
    const results: Extract<SuggestionItem, { kind: 'post' }>[] = [];
    for (const post of posts) {
      if (/sarkari\s*result|sarkariresult\.com/i.test(post.title)) continue;
      const localizedTitle = getLocalizedTitle(post);
      const haystack = `${localizedTitle} ${post.title} ${post.organization} ${post.category} ${post.state}`.toLowerCase();
      if (haystack.includes(normalizedQuery)) {
        results.push({
          kind: 'post',
          key: `post:${post.id}`,
          post,
          title: localizedTitle,
        });
        if (results.length >= 4) break;
      }
    }
    return results;
  }, [activeTab, normalizedQuery, posts, getLocalizedTitle]);

  // Flattened ordered list for keyboard ArrowUp / ArrowDown navigation
  const allSuggestions = useMemo<SuggestionItem[]>(
    () => [...matchingRecents, ...matchingCategories, ...matchingPosts],
    [matchingRecents, matchingCategories, matchingPosts]
  );

  useEffect(() => {
    setActiveIndex(-1);
  }, [searchQuery, isOpen]);

  const commitQuerySearch = useCallback(
    (term: string) => {
      const cleaned = term.trim();
      if (cleaned) {
        saveRecentSearch(cleaned);
      }
      onSearchChange(cleaned);
      setIsOpen(false);
      setActiveIndex(-1);

      if (activeTab === 'private_jobs') return;
      if (activeTab !== 'portal') {
        onNavigatePortal(activeSection);
      }
      requestAnimationFrame(() => {
        document.getElementById('sarkari-directory')?.scrollIntoView({ behavior: 'smooth' });
      });
    },
    [activeSection, activeTab, onNavigatePortal, onSearchChange, saveRecentSearch]
  );

  const handleSelectSuggestion = useCallback(
    (item: SuggestionItem) => {
      if (item.kind === 'post') {
        saveRecentSearch(searchQuery.trim() || item.post.category);
        setIsOpen(false);
        setActiveIndex(-1);
        navigate(getPostPath(item.post.id));
        return;
      }
      commitQuerySearch(item.query);
    },
    [commitQuerySearch, navigate, saveRecentSearch, searchQuery]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOpen && activeIndex >= 0 && activeIndex < allSuggestions.length) {
      handleSelectSuggestion(allSuggestions[activeIndex]);
      return;
    }
    commitQuerySearch(searchQuery);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(allSuggestions.length > 0 ? 0 : -1);
      } else if (allSuggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % allSuggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(allSuggestions.length > 0 ? allSuggestions.length - 1 : -1);
      } else if (allSuggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? allSuggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
  };

  const showDropdown = isOpen && (allSuggestions.length > 0 || normalizedQuery.length > 0);
  const activeOptionId =
    activeIndex >= 0 && activeIndex < allSuggestions.length
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  const placeholderText =
    activeTab === 'private_jobs'
      ? 'Filter private roles, companies, Bengaluru, Remote...'
      : language === 'hi'
        ? 'पद, बोर्ड या श्रेणी खोजें (SSC, Railway, Banking)...'
        : language === 'mr'
          ? 'पद, बोर्ड किंवा श्रेणी शोधा (SSC, Railway, Banking)...'
          : 'Search govt & private jobs, results, admit cards...';

  const recentsOffset = 0;
  const categoriesOffset = matchingRecents.length;
  const postsOffset = matchingRecents.length + matchingCategories.length;

  return (
    <div ref={containerRef} className="relative w-full lg:flex-1 lg:max-w-md">
      <form role="search" onSubmit={handleSubmit} className="relative w-full">
        <Search
          className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-label="Search jobs by title or category"
          autoComplete="off"
          value={searchQuery}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onSearchChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={placeholderText}
          className="w-full h-11 sm:h-9 pl-9 pr-9 rounded-xl sm:rounded-lg border border-stone-200/90 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#161B22] text-sm sm:text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:bg-white dark:focus:bg-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#8B1E24]/20 dark:focus:ring-[#E05A5F]/30 focus:border-[#8B1E24] dark:focus:border-[#E05A5F] transition-all duration-150"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              inputRef.current?.focus();
              setIsOpen(true);
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono-tabular text-stone-400 dark:text-stone-500 border border-stone-200/90 dark:border-stone-700 rounded bg-white dark:bg-[#0D1117] pointer-events-none"
          >
            /
          </kbd>
        )}
      </form>

      {/* Dynamic Search Suggestions Dropdown */}
      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className="animate-modal-in absolute left-0 right-0 mt-1.5 z-50 rounded-xl border border-stone-200/95 dark:border-stone-800 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden max-h-[min(26rem,70dvh)] overflow-y-auto subtle-scroll"
        >
          {/* Section 1: Recent Searches */}
          {matchingRecents.length > 0 && (
            <div className="py-1.5 border-b border-stone-200/70 dark:border-stone-800/80">
              <div className="px-3.5 py-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  {language === 'hi'
                    ? 'हाल की खोजें'
                    : language === 'mr'
                      ? 'अलीकडील शोध'
                      : 'Recent Searches'}
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={clearRecentSearches}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-400 hover:text-[#8B1E24] dark:hover:text-[#F87171] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>{language === 'hi' ? 'साफ़ करें' : 'Clear'}</span>
                </button>
              </div>
              <ul>
                {matchingRecents.map((item, idx) => {
                  const flatIndex = recentsOffset + idx;
                  const isActive = flatIndex === activeIndex;
                  return (
                    <li
                      key={item.key}
                      id={`${listboxId}-opt-${flatIndex}`}
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                      className={`flex items-center justify-between gap-2 px-3.5 transition-colors duration-100 ${
                        isActive
                          ? 'bg-stone-100/90 dark:bg-stone-800/80'
                          : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectSuggestion(item)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 py-2 text-left cursor-pointer"
                      >
                        <Clock
                          className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-medium text-stone-800 dark:text-stone-200 truncate">
                          {renderHighlighted(item.query, searchQuery)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRecentSearch(item.query);
                        }}
                        aria-label={`Remove ${item.query} from recent searches`}
                        className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Section 2: Common Job Categories */}
          {matchingCategories.length > 0 && (
            <div className="py-1.5 border-b border-stone-200/70 dark:border-stone-800/80 last:border-b-0">
              <div className="px-3.5 py-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  {activeTab === 'private_jobs'
                    ? 'Popular Roles & Hubs'
                    : language === 'hi'
                      ? 'लोकप्रिय नौकरी श्रेणियाँ'
                      : language === 'mr'
                        ? 'लोकप्रिय नोकरी श्रेणी'
                        : 'Common Job Categories'}
                </span>
                <span className="text-[10px] text-stone-400 dark:text-stone-500">
                  {normalizedQuery ? 'Matching' : 'Quick filter'}
                </span>
              </div>
              <ul>
                {matchingCategories.map((item, idx) => {
                  const flatIndex = categoriesOffset + idx;
                  const isActive = flatIndex === activeIndex;
                  return (
                    <li
                      key={item.key}
                      id={`${listboxId}-opt-${flatIndex}`}
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectSuggestion(item)}
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors duration-100 cursor-pointer ${
                          isActive
                            ? 'bg-stone-100/90 dark:bg-stone-800/80'
                            : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2.5">
                          <FolderKanban
                            className="w-3.5 h-3.5 text-[#8B1E24] dark:text-[#E05A5F] shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {renderHighlighted(item.label, searchQuery)}
                            </p>
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                              {renderHighlighted(item.keywords, searchQuery)}
                            </p>
                          </div>
                        </div>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 shrink-0">
                            {item.count}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Section 3: Matching Live Notices (when typing >= 2 chars) */}
          {matchingPosts.length > 0 && (
            <div className="py-1.5">
              <div className="px-3.5 py-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  {language === 'hi' ? 'संबंधित सूचनाएँ' : 'Matching Notices'}
                </span>
                <span className="text-[10px] text-stone-400 dark:text-stone-500">
                  Direct open
                </span>
              </div>
              <ul>
                {matchingPosts.map((item, idx) => {
                  const flatIndex = postsOffset + idx;
                  const isActive = flatIndex === activeIndex;
                  return (
                    <li
                      key={item.key}
                      id={`${listboxId}-opt-${flatIndex}`}
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectSuggestion(item)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2 text-left transition-colors duration-100 cursor-pointer ${
                          isActive
                            ? 'bg-stone-100/90 dark:bg-stone-800/80'
                            : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">
                            {renderHighlighted(item.title, searchQuery)}
                          </p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                            <span>{item.post.category}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{item.post.state}</span>
                            {item.post.vacancies > 0 && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono-tabular">
                                  {item.post.vacancies.toLocaleString('en-IN')} Posts
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Fallback action when user types a custom query */}
          {normalizedQuery.length > 0 && (
            <div className="border-t border-stone-200/70 dark:border-stone-800/80 bg-[#FAFAF8]/80 dark:bg-[#0D1117]/70 px-3.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commitQuerySearch(searchQuery)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline truncate cursor-pointer"
              >
                <Search className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Search all for &ldquo;{searchQuery.trim()}&rdquo;
                </span>
              </button>
              <span className="hidden sm:inline text-[10px] font-mono-tabular text-stone-400 dark:text-stone-500 shrink-0">
                ↑↓ navigate · Enter
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
