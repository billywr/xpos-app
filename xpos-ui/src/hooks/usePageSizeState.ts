import { useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { TableCustomizationContext } from "@/contexts/TableCustomizationContext";
import {
  getStoredTablePageSize,
  resolveTableIdForStorageKey,
} from "@/utils/tablePaginationStorage";

/**
 * Page-size state for a table that honours the admin default from Settings and
 * re-syncs when that default loads or changes (e.g. org settings arriving after mount).
 */
export function usePageSizeState(
  tableKey: string,
  fallbackSize: number,
  sizeOptions?: number[]
): [number, Dispatch<SetStateAction<number>>] {
  const ctx = useContext(TableCustomizationContext);
  const tableId = resolveTableIdForStorageKey(tableKey) ?? tableKey;
  const adminDefault = ctx ? ctx.getTablePageSize(tableId) : undefined;

  const [size, setSize] = useState(() =>
    getStoredTablePageSize(tableKey, fallbackSize, sizeOptions)
  );

  const optionsKey = sizeOptions?.join(",");
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setSize(getStoredTablePageSize(tableKey, fallbackSize, sizeOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminDefault, tableKey, fallbackSize, optionsKey]);

  return [size, setSize];
}
