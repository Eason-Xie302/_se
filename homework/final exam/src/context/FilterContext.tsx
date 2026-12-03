import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_SHARED_FILTER,
  hasActiveSharedFilter,
} from '../core/eventLogic';
import type {
  DateRangePreset,
  EventCategoryGroup,
  EventSortOption,
  GameEventStatus,
  GameEventType,
  SharedFilterState,
} from '../core/types';

interface FilterContextValue {
  filter: SharedFilterState;
  hasActiveFilter: boolean;
  setSearchQuery: (query: string) => void;
  setSelectedGameIds: (ids: string[] | null) => void;
  toggleGameId: (gameId: string, defaultActiveGameIds: string[]) => void;
  setCategoryGroup: (group: EventCategoryGroup | 'all') => void;
  toggleEventType: (type: GameEventType) => void;
  clearEventTypes: () => void;
  toggleEventStatus: (status: GameEventStatus) => void;
  clearEventStatuses: () => void;
  setDatePreset: (preset: DateRangePreset) => void;
  setCustomDateRange: (start: string | null, end: string | null) => void;
  setHideCompletedOrSkipped: (hide: boolean) => void;
  toggleHideCompletedOrSkipped: () => void;
  setSortBy: (sortBy: EventSortOption) => void;
  resetFilters: () => void;
}

const FilterContext = createContext<FilterContextValue | null>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState<SharedFilterState>(
    DEFAULT_SHARED_FILTER
  );

  const setSearchQuery = useCallback((searchQuery: string) => {
    setFilter((prev) => ({ ...prev, searchQuery }));
  }, []);

  const setSelectedGameIds = useCallback((selectedGameIds: string[] | null) => {
    setFilter((prev) => ({ ...prev, selectedGameIds }));
  }, []);

  const toggleGameId = useCallback(
    (gameId: string, defaultActiveGameIds: string[]) => {
      setFilter((prev) => {
        const current = prev.selectedGameIds ?? defaultActiveGameIds;
        const exists = current.includes(gameId);
        const next = exists
          ? current.filter((id) => id !== gameId)
          : [...current, gameId];
        return { ...prev, selectedGameIds: next };
      });
    },
    []
  );

  const setCategoryGroup = useCallback(
    (categoryGroup: EventCategoryGroup | 'all') => {
      setFilter((prev) => ({ ...prev, categoryGroup }));
    },
    []
  );

  const toggleEventType = useCallback((type: GameEventType) => {
    setFilter((prev) => {
      const exists = prev.selectedTypes.includes(type);
      const selectedTypes = exists
        ? prev.selectedTypes.filter((t) => t !== type)
        : [...prev.selectedTypes, type];
      return { ...prev, selectedTypes };
    });
  }, []);

  const clearEventTypes = useCallback(() => {
    setFilter((prev) => ({ ...prev, selectedTypes: [] }));
  }, []);

  const toggleEventStatus = useCallback((status: GameEventStatus) => {
    setFilter((prev) => {
      const exists = prev.selectedStatuses.includes(status);
      const selectedStatuses = exists
        ? prev.selectedStatuses.filter((s) => s !== status)
        : [...prev.selectedStatuses, status];
      return { ...prev, selectedStatuses };
    });
  }, []);

  const clearEventStatuses = useCallback(() => {
    setFilter((prev) => ({ ...prev, selectedStatuses: [] }));
  }, []);

  const setDatePreset = useCallback((datePreset: DateRangePreset) => {
    setFilter((prev) => ({
      ...prev,
      datePreset,
      ...(datePreset !== 'custom'
        ? { customStartDate: null, customEndDate: null }
        : {}),
    }));
  }, []);

  const setCustomDateRange = useCallback(
    (customStartDate: string | null, customEndDate: string | null) => {
      setFilter((prev) => ({
        ...prev,
        datePreset: 'custom',
        customStartDate,
        customEndDate,
      }));
    },
    []
  );

  const setHideCompletedOrSkipped = useCallback(
    (hideCompletedOrSkipped: boolean) => {
      setFilter((prev) => ({ ...prev, hideCompletedOrSkipped }));
    },
    []
  );

  const toggleHideCompletedOrSkipped = useCallback(() => {
    setFilter((prev) => ({
      ...prev,
      hideCompletedOrSkipped: !prev.hideCompletedOrSkipped,
    }));
  }, []);

  const setSortBy = useCallback((sortBy: EventSortOption) => {
    setFilter((prev) => ({ ...prev, sortBy }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilter(DEFAULT_SHARED_FILTER);
  }, []);

  const hasActiveFilter = useMemo(
    () => hasActiveSharedFilter(filter),
    [filter]
  );

  const value = useMemo<FilterContextValue>(
    () => ({
      filter,
      hasActiveFilter,
      setSearchQuery,
      setSelectedGameIds,
      toggleGameId,
      setCategoryGroup,
      toggleEventType,
      clearEventTypes,
      toggleEventStatus,
      clearEventStatuses,
      setDatePreset,
      setCustomDateRange,
      setHideCompletedOrSkipped,
      toggleHideCompletedOrSkipped,
      setSortBy,
      resetFilters,
    }),
    [
      filter,
      hasActiveFilter,
      setSearchQuery,
      setSelectedGameIds,
      toggleGameId,
      setCategoryGroup,
      toggleEventType,
      clearEventTypes,
      toggleEventStatus,
      clearEventStatuses,
      setDatePreset,
      setCustomDateRange,
      setHideCompletedOrSkipped,
      toggleHideCompletedOrSkipped,
      setSortBy,
      resetFilters,
    ]
  );

  return (
    <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
  );
}

export function useSharedFilter(): FilterContextValue {
  const ctx = useContext(FilterContext);
  if (!ctx) {
    throw new Error('useSharedFilter 必須在 FilterProvider 內使用');
  }
  return ctx;
}