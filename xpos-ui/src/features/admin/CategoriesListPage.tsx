import { useState, useEffect, useMemo } from "react";
import { usePageSizeState } from "@/hooks/usePageSizeState";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@/hooks/useAppSelector";
import { selectToken } from "@/store/selectors/authSelectors";
import { fetchOrgs } from "@/api/orgs";
import {
  fetchCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "@/api/categories";
import type { Org } from "@/types/org";
import { filterActiveOrgs } from "@/types/org";
import type { Category } from "@/types/catalog";
import { PageHeader } from "@/components/PageHeader";
import {
  SlideOver,
  Button,
  IconButton,
  Pagination,
  ConfirmDialog,
  SortableTableHead,
  TableRowNumberHead,
  TableRowNumberCell,
  TableSearchInput,
  TableSkeleton,
  FormLabel,
  tableBodyRow,
  tableBodyRowZebra,
  tableStickyHeadCell,
  tableStickyFirstBody,
  tableEmptyCell,
} from "@/components/ui";
import { useQueryDisplay } from "@/hooks/useQueryDisplay";
import { useServerPaginatedTableSearch } from "@/hooks/useServerPaginatedTableSearch";
import { getApiErrorMessage, getApiErrorRequestId } from "@/utils/apiError";
import { useToast } from "@/contexts/ToastContext";
import { useFormCustomization } from "@/contexts/FormCustomizationContext";
import { useTableCustomization } from "@/contexts/TableCustomizationContext";
import {
  setStoredTablePageSize,
  hasStoredTablePageSize,
} from "@/utils/tablePaginationStorage";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const CATEGORY_TYPES = ["PRODUCT", "MENU", "SERVICE"] as const;

export interface CategoriesListPageProps {
  initialOrgId?: string;
  onOrgChange?: (orgId: string) => void;
}

const CATEGORY_SORT = {
  name: (row: Category) => row.name,
  parent: (row: Category) => row.parentId ?? "",
  type: (row: Category) => row.type,
};

export function CategoriesListPage({ initialOrgId, onOrgChange }: CategoriesListPageProps = {}) {
  const token = useAppSelector(selectToken);
  const queryClient = useQueryClient();
  const toast = useToast();
  const categoryCustom = useFormCustomization("category");
  const tableCustom = useTableCustomization("categories");
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrgId ?? "");
  const [page, setPage] = useState(0);
  const [size, setSize] = usePageSizeState("categories", tableCustom.pageSize || DEFAULT_PAGE_SIZE, [10, 20, 25, 50, 100]);

  useEffect(() => {
    if (!hasStoredTablePageSize("categories") && tableCustom.pageSize && tableCustom.pageSize > 0) {
      setSize(tableCustom.pageSize);
    }
  }, [tableCustom.pageSize]);
  const [slideOpen, setSlideOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formParentId, setFormParentId] = useState<string>("");
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<string>("PRODUCT");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);

  const isCategoryFormValid = useMemo(() => {
    if (!formName.trim()) return false;
    if (categoryCustom.isFieldVisible("type") && categoryCustom.isFieldRequired("type", false) && !formType.trim()) return false;
    return true;
  }, [formName, formType, categoryCustom]);
  const [confirmDelete, setConfirmDelete] = useState<Category | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const { data: orgsData } = useQuery({
    queryKey: ["admin-orgs", token],
    queryFn: () => fetchOrgs(token, { size: 200 }),
    enabled: Boolean(token),
  });

  const categoriesQuery = useQuery({
    queryKey: ["admin-categories", token, selectedOrgId, page, size],
    queryFn: () => fetchCategories(token, selectedOrgId, { page, size }),
    enabled: Boolean(token) && Boolean(selectedOrgId),
  });
  const { data: categoriesData, isError, error, refetch } = categoriesQuery;
  const { isInitialLoad, isRefreshing } = useQueryDisplay(categoriesQuery);

  const { data: allCategoriesData } = useQuery({
    queryKey: ["admin-categories", token, selectedOrgId],
    queryFn: () => fetchCategories(token, selectedOrgId, { size: 500 }),
    enabled: Boolean(token) && Boolean(selectedOrgId) && slideOpen,
  });

  const createMutation = useMutation({
    mutationFn: (body: {
      parentId: string | null;
      name: string;
      type: string;
    }) => createCategory(token, selectedOrgId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["admin-categories", token, selectedOrgId],
      });
      queryClient.invalidateQueries({
        queryKey: ["categories", selectedOrgId],
      });
      setSlideOpen(false);
      setEditingCategory(null);
      resetForm();
      toast.success("Category created.", { title: "Created" });
    },
    onError: (err) => {
      setSubmitLoading(false);
      const requestId = getApiErrorRequestId(err);
      toast.error(getApiErrorMessage(err), {
        detail: requestId ? `Reference: ${requestId}` : undefined,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (body: {
      categoryId: string;
      parentId: string | null;
      name: string;
      type: string;
    }) =>
      updateCategory(token, selectedOrgId, body.categoryId, {
        parentId: body.parentId,
        name: body.name,
        type: body.type,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["admin-categories", token, selectedOrgId],
      });
      queryClient.invalidateQueries({
        queryKey: ["categories", selectedOrgId],
      });
      setSlideOpen(false);
      setEditingCategory(null);
      resetForm();
      toast.success("Category updated.", { title: "Saved" });
    },
    onError: (err) => {
      setSubmitLoading(false);
      const requestId = getApiErrorRequestId(err);
      toast.error(getApiErrorMessage(err), {
        detail: requestId ? `Reference: ${requestId}` : undefined,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (categoryId: string) =>
      deleteCategory(token, selectedOrgId, categoryId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["admin-categories", token, selectedOrgId],
      });
      queryClient.invalidateQueries({
        queryKey: ["categories", selectedOrgId],
      });
      setConfirmDelete(null);
      setDeleteLoading(false);
      toast.success("Category deleted.", { title: "Deleted" });
    },
    onError: (err) => {
      setDeleteLoading(false);
      const requestId = getApiErrorRequestId(err);
      toast.error(getApiErrorMessage(err), {
        detail: requestId ? `Reference: ${requestId}` : undefined,
      });
    },
  });

  const orgs = filterActiveOrgs(orgsData?.content ?? []);
  const categories = categoriesData?.content ?? [];
  const {
    searchQuery,
    setSearchQuery,
    filteredRows: filteredCategories,
    totalElements,
    sortColumn,
    sortDirection,
    toggleSort,
  } = useServerPaginatedTableSearch({
    pageRows: categories,
    serverTotalElements: categoriesData?.totalElements ?? 0,
    page,
    size,
    setPage,
    searchAllQueryKey: ["admin-categories", token, selectedOrgId],
    searchAllQueryFn: (fetchSize) =>
      fetchCategories(token, selectedOrgId, { page: 0, size: fetchSize }),
    searchAllEnabled: Boolean(token) && Boolean(selectedOrgId),
    sortAccessors: CATEGORY_SORT,
  });
  const allCategories = allCategoriesData?.content ?? [];

  const parentOptions = allCategories.filter(
    (c: Category) => !editingCategory || c.id !== editingCategory.id
  );

  useEffect(() => {
    if (initialOrgId) {
      setSelectedOrgId(initialOrgId);
    } else if (!selectedOrgId && orgs.length > 0) {
      setSelectedOrgId(orgs[0].id);
    }
  }, [initialOrgId, orgs, selectedOrgId]);

  const orgSelectOptions = useMemo(
    () => [
      { value: "", label: "Select organization…" },
      ...orgs.map((o: Org) => ({ value: o.id, label: o.name })),
    ],
    [orgs]
  );

  const parentSelectOptions = useMemo(
    () => [
      { value: "", label: "None (root)" },
      ...parentOptions.map((c: Category) => ({ value: c.id, label: c.name })),
    ],
    [parentOptions]
  );

  const categoryTypeOptions = useMemo(
    () => CATEGORY_TYPES.map((t) => ({ value: t, label: t })),
    []
  );

  function resetForm() {
    setFormParentId("");
    setFormName("");
    setFormType("PRODUCT");
    setFormError(null);
  }

  const openCreate = () => {
    setEditingCategory(null);
    resetForm();
    setSlideOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditingCategory(category);
    setFormParentId(category.parentId ?? "");
    setFormName(category.name);
    setFormType(category.type);
    setFormError(null);
    setSlideOpen(true);
  };

  const handleSlideSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = formName.trim();
    if (!trimmed) {
      setFormError("Name is required.");
      return;
    }
    const parentId = formParentId.trim() || null;
    setSubmitLoading(true);
    if (editingCategory) {
      updateMutation.mutate(
        {
          categoryId: editingCategory.id,
          parentId,
          name: trimmed,
          type: formType,
        },
        { onSettled: () => setSubmitLoading(false) }
      );
    } else {
      createMutation.mutate(
        { parentId, name: trimmed, type: formType },
        { onSettled: () => setSubmitLoading(false) }
      );
    }
  };

  const handleSizeChange = (newSize: number) => {
    const clamped = Math.min(newSize, MAX_PAGE_SIZE);
    setSize(clamped);
    setStoredTablePageSize(clamped, "categories");
    setPage(0);
  };

  const parentName = (category: Category) => {
    if (!category.parentId) return "—";
    const parent = allCategories.find((c: Category) => c.id === category.parentId);
    return parent?.name ?? category.parentId;
  };

  const handleDeleteConfirm = () => {
    if (!confirmDelete) return;
    setDeleteLoading(true);
    deleteMutation.mutate(confirmDelete.id);
  };

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <PageHeader
        title="Categories"
        subtitle="Catalog categories for organizing products and menu items."
        fallbackTo="/admin"
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          {orgs.length > 1 && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="category-org-select"
                className="text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Organization
              </label>
              <SearchableSelect
                id="category-org-select"
                options={orgSelectOptions}
                value={selectedOrgId}
                onChange={(next) => {
                  setSelectedOrgId(next);
                  setPage(0);
                  onOrgChange?.(next);
                }}
                placeholder="Search organization…"
                className="w-full sm:w-56"
                controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
              />
            </div>
          )}
          {selectedOrgId && (
            <TableSearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search categories…"
              className="w-full sm:w-64"
            />
          )}
        </div>
        {selectedOrgId && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add category
          </Button>
        )}
      </div>

      {!selectedOrgId ? (
        <div className="rounded-xl border border-sky-200/70 bg-white/90 p-8 text-center text-slate-500 dark:border-slate-600 dark:bg-slate-800/90 dark:text-slate-400">
          Select an organization to view and manage categories.
        </div>
      ) : (
        <>
          {isError && (
            <div
              className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
              role="alert"
            >
              <p>{getApiErrorMessage(error)}</p>
              {getApiErrorRequestId(error) && (
                <p className="mt-2 text-sm opacity-90">
                  Reference:{" "}
                  <code className="rounded bg-red-100 px-1 dark:bg-red-900/50">
                    {getApiErrorRequestId(error)}
                  </code>
                </p>
              )}
            </div>
          )}
          <p className="mb-1 text-center text-[11px] text-slate-400 sm:hidden dark:text-slate-500">← swipe table to see all columns →</p>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="relative min-h-0 flex-1 overflow-auto">
              <div className="pointer-events-none absolute right-0 top-0 z-20 h-full w-6 bg-gradient-to-l from-white/80 to-transparent sm:hidden dark:from-slate-800/80" />
              <table className="w-full divide-y divide-slate-200 dark:divide-slate-700" style={{ minWidth: "480px" }}>
                <thead className="bg-slate-50 dark:bg-slate-700">
                  <tr>
                    {tableCustom.showRowNumbers && (
                      <TableRowNumberHead className={tableCustom.densityStyles.th} />
                    )}
                    {tableCustom.visibleColumns.map((col) => {
                      const isSticky = col.key === "name";
                      return (
                        <SortableTableHead
                          key={col.key}
                          columnKey={col.key}
                          label={col.label}
                          align={col.align}
                          sortColumn={sortColumn}
                          sortDirection={sortDirection}
                          onSort={toggleSort}
                          sortable={col.sortable}
                          className={`${isSticky ? tableStickyHeadCell : ""} ${tableCustom.densityStyles.th}`}
                        />
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {isInitialLoad ? (
                    <TableSkeleton
                      columns={
                        (tableCustom.showRowNumbers ? 1 : 0) +
                        tableCustom.visibleColumns.length
                      }
                    />
                  ) : filteredCategories.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          (tableCustom.showRowNumbers ? 1 : 0) +
                          tableCustom.visibleColumns.length
                        }
                        className={tableEmptyCell}
                      >
                        {categories.length === 0 ? "No categories yet. Add one to organize your catalog." : "No results match your search."}
                      </td>
                    </tr>
                  ) : (
                    filteredCategories.map((cat: Category, index) => {
                      const isEven = index % 2 === 1;
                      const zebraClass =
                        tableCustom.zebraStriping && isEven
                          ? tableBodyRowZebra
                          : "";
                      return (
                        <tr
                          key={cat.id}
                          className={`${tableBodyRow} ${zebraClass}`}
                        >
                          {tableCustom.showRowNumbers && (
                            <TableRowNumberCell
                              page={page}
                              pageSize={size}
                              indexInPage={index}
                              className={tableCustom.densityStyles.td}
                            />
                          )}
                          {tableCustom.visibleColumns.map((col) => {
                            switch (col.key) {
                              case "name":
                                return (
                                  <td
                                    key={col.key}
                                    className={`${tableStickyFirstBody} ${tableCustom.densityStyles.td}`}
                                  >
                                    {cat.name}
                                  </td>
                                );
                              case "parent":
                                return (
                                  <td
                                    key={col.key}
                                    className={tableCustom.densityStyles.td}
                                  >
                                    {parentName(cat)}
                                  </td>
                                );
                              case "type":
                                return (
                                  <td
                                    key={col.key}
                                    className={tableCustom.densityStyles.td}
                                  >
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                      {cat.type}
                                    </span>
                                  </td>
                                );
                              case "actions":
                                return (
                                  <td
                                    key={col.key}
                                    className={tableCustom.densityStyles.td}
                                  >
                                    <div className="flex justify-start gap-2">
                                      <IconButton
                                        onClick={() => openEdit(cat)}
                                        title={`Edit ${cat.name}`}
                                        aria-label={`Edit ${cat.name}`}
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </IconButton>
                                      <IconButton
                                        variant="danger"
                                        onClick={() => setConfirmDelete(cat)}
                                        title={`Delete ${cat.name}`}
                                        aria-label={`Delete ${cat.name}`}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </IconButton>
                                    </div>
                                  </td>
                                );
                              default:
                                return (
                                  <td
                                    key={col.key}
                                    className={tableCustom.densityStyles.td}
                                  >
                                    —
                                  </td>
                                );
                            }
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {totalElements > 0 && (
              <Pagination
                page={page}
                size={size}
                totalElements={totalElements}
                onPageChange={setPage}
                onSizeChange={handleSizeChange}
                storageKey="categories"
                sizeOptions={[10, 20, 25, 50, 100]}
                onRefresh={() => void refetch()}
                isRefreshing={isRefreshing}
              />
            )}
          </div>

          <SlideOver
            open={slideOpen}
            onClose={() => {
              setSlideOpen(false);
              setFormError(null);
            }}
            title={editingCategory ? "Edit category" : "Add category"}
          >
            <form onSubmit={handleSlideSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {formError && (
                <p className="col-span-1 sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-200">
                  {formError}
                </p>
              )}
              {categoryCustom.isFieldVisible("name") && (
                <div style={{ order: categoryCustom.getFieldOrder("name") }} className={categoryCustom.getFieldColSpan("name")}>
                  <FormLabel
                    htmlFor="category-name"
                    className="mb-1"
                    required={categoryCustom.isFieldRequired("name", true)}
                  >
                    {categoryCustom.getFieldLabel("name")}
                  </FormLabel>
                  <input
                    id="category-name"
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                    placeholder={categoryCustom.getFieldPlaceholder("name")}
                    required={categoryCustom.isFieldRequired("name", true)}
                    autoFocus
                  />
                </div>
              )}
              {categoryCustom.isFieldVisible("parentCategory") && (
                <div style={{ order: categoryCustom.getFieldOrder("parentCategory") }} className={categoryCustom.getFieldColSpan("parentCategory")}>
                  <FormLabel
                    htmlFor="category-parent"
                    className="mb-1"
                    required={categoryCustom.isFieldRequired("parentCategory", false)}
                  >
                    {categoryCustom.getFieldLabel("parentCategory")}
                  </FormLabel>
                  <SearchableSelect
                    id="category-parent"
                    options={parentSelectOptions}
                    value={formParentId}
                    onChange={setFormParentId}
                    placeholder={categoryCustom.getFieldPlaceholder("parentCategory")}
                    className="w-full"
                    controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
                  />
                </div>
              )}
              {categoryCustom.isFieldVisible("type") && (
                <div style={{ order: categoryCustom.getFieldOrder("type") }} className={categoryCustom.getFieldColSpan("type")}>
                  <FormLabel
                    htmlFor="category-type"
                    className="mb-1"
                    required={categoryCustom.isFieldRequired("type", false)}
                  >
                    {categoryCustom.getFieldLabel("type")}
                  </FormLabel>
                  <SearchableSelect
                    id="category-type"
                    options={categoryTypeOptions}
                    value={formType}
                    onChange={setFormType}
                    placeholder={categoryCustom.getFieldPlaceholder("type")}
                    className="w-full"
                    controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
                  />
                </div>
              )}
              <div style={{ order: 999 }} className="col-span-1 sm:col-span-2 grid grid-cols-2 gap-3 pt-4">
                <Button type="submit" size="md" className="w-full" disabled={submitLoading || !isCategoryFormValid}>
                  {submitLoading ? "Saving…" : "Save"}
                </Button>
                <Button type="button" variant="secondary" size="md" className="w-full" onClick={() => setSlideOpen(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </SlideOver>

          <ConfirmDialog
            open={Boolean(confirmDelete)}
            onClose={() => setConfirmDelete(null)}
            onConfirm={handleDeleteConfirm}
            title="Delete category?"
            message={
              confirmDelete ? (
                <>
                  <strong>{confirmDelete.name}</strong> will be permanently
                  removed. This fails if it has child categories or items.
                </>
              ) : (
                ""
              )
            }
            confirmLabel="Delete"
            variant="danger"
            loading={deleteLoading}
          />
        </>
      )}
    </div>
  );
}
