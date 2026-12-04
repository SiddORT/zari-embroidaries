import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Eye, FileDown, FileInput, FileSpreadsheet, FileUp, Pencil, Trash2, } from "lucide-react";
import * as XLSX from "xlsx";
import { getGetMeQueryKey, useGetMe, useLogout, } from "@workspace/api-client-react";
import AppLayout from "@/components/layout/AppLayout";
import MasterHeader from "@/components/master/MasterHeader";
import MasterTable, { type Column, type TableRow, } from "@/components/master/MasterTable";
import SearchBar from "@/components/master/SearchBar";
import StatusToggle from "@/components/master/StatusToggle";
import MasterFormModal from "@/components/master/MasterFormModal";
import ConfirmModal from "@/components/ui/ConfirmModal";
import ImportResultModal, { normalizeImportResult, type NormalizedImportResult, } from "@/components/ui/ImportResultModal";
import InputField from "@/components/ui/InputField";
import TextareaField from "@/components/ui/TextareaField";
import { useToast } from "@/hooks/use-toast";
import { useMyPermissions } from "@/hooks/useMyPermissions";
import { MASTERS_VENDOR_TYPES } from "@/constants/permissions";
import {
  fetchVendorTypesForExport,
  useCreateVendorType,
  useDeleteVendorType,
  useImportVendorTypes,
  useUpdateVendorType,
  useUpdateVendorTypeStatus,
  useVendorTypeMasterList,
  type VendorTypeFormData,
  type VendorTypeImportRow,
  type VendorTypeRecord,
  type VendorTypeStatusFilter,
} from "@/hooks/useVendorTypeMaster";

const STATUS_OPTIONS: { value: VendorTypeStatusFilter; label: string }[] = [
  { value: "all", label: "All Status" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const EMPTY_FORM: VendorTypeFormData = {
  typeName: "",
  typeCode: "",
  description: "",
  status: true,
};

const asVendorType = (row: TableRow) => row as unknown as VendorTypeRecord;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function VendorTypeMaster() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { can } = useMyPermissions();
  const canView = can(MASTERS_VENDOR_TYPES.VIEW);
  const canManage = can(MASTERS_VENDOR_TYPES.ADD_EDIT);
  const canDelete = can(MASTERS_VENDOR_TYPES.DELETE);
  const canDownload = can(MASTERS_VENDOR_TYPES.DOWNLOAD);
  const token = localStorage.getItem("zarierp_token");
  const { data: user, isLoading: loadingUser } = useGetMe({
    query: { enabled: !!token } as any,
  });
  const logoutMutation = useLogout();

  useEffect(() => {
    if (!token || (!loadingUser && !user)) setLocation("/login");
  }, [token, user, loadingUser, setLocation]);

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } finally {
      localStorage.removeItem("zarierp_token");
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      setLocation("/login");
    }
  };

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<VendorTypeStatusFilter>("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [modalMode, setModalMode] = useState<"create" | "edit" | "view" | null>( null, );
  const [selectedRecord, setSelectedRecord] = useState<VendorTypeRecord | null>( null, );
  const [form, setForm] = useState<VendorTypeFormData>(EMPTY_FORM);
  const [errors, setErrors] = useState< Partial<Record<keyof VendorTypeFormData, string>> >({});
  const [deleteTarget, setDeleteTarget] = useState<VendorTypeRecord | null>( null, );
  const [toggleTarget, setToggleTarget] = useState<VendorTypeRecord | null>( null, );
  const [exporting, setExporting] = useState(false);
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] =
    useState<NormalizedImportResult | null>(null);
  const [importResultOpen, setImportResultOpen] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        importMenuRef.current &&
        !importMenuRef.current.contains(event.target as Node)
      ) {
        setImportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const { data, isLoading } = useVendorTypeMasterList(
    { search: debouncedSearch, status, page, limit },
    canView,
  );
  const rows = data?.data ?? [];
  const createMutation = useCreateVendorType();
  const updateMutation = useUpdateVendorType();
  const updateStatusMutation = useUpdateVendorTypeStatus();
  const deleteMutation = useDeleteVendorType();
  const importMutation = useImportVendorTypes();

  const openCreate = () => {
    setSelectedRecord(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setModalMode("create");
  };

  const openRecord = (
    record: VendorTypeRecord,
    mode: "edit" | "view",
  ) => {
    setSelectedRecord(record);
    setForm({
      typeName: record.typeName,
      typeCode: record.typeCode,
      description: record.description ?? "",
      status: record.status,
    });
    setErrors({});
    setModalMode(mode);
  };

  const validate = () => {
    const nextErrors: Partial<
      Record<keyof VendorTypeFormData, string>
    > = {};
    if (form.typeName.trim().length < 2) {
      nextErrors.typeName = "Vendor type name must be at least 2 characters.";
    } else if (form.typeName.trim().length > 150) {
      nextErrors.typeName = "Vendor type name must be 150 characters or fewer.";
    }
    if (form.typeCode.trim().length < 2) {
      nextErrors.typeCode = "Type code must be at least 2 characters.";
    } else if (form.typeCode.trim().length > 30) {
      nextErrors.typeCode = "Type code must be 30 characters or fewer.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    const payload: VendorTypeFormData = {
      ...form,
      typeName: form.typeName.trim(),
      typeCode: form.typeCode.trim().toUpperCase(),
      description: form.description.trim() || "",
    };
    try {
      if (modalMode === "edit" && selectedRecord) {
        await updateMutation.mutateAsync({
          id: selectedRecord.id,
          data: payload,
        });
        toast({
          title: "Vendor Type Updated",
          description: `"${payload.typeName}" was updated successfully.`,
        });
      } else {
        await createMutation.mutateAsync(payload);
        toast({
          title: "Vendor Type Created",
          description: `"${payload.typeName}" was created successfully.`,
        });
      }
      setModalMode(null);
    } catch (error) {
      toast({
        title: "Save Failed",
        description:
          error instanceof Error ? error.message : "Could not save vendor type.",
        variant: "destructive",
      });
    }
  };

  const handleToggleConfirm = async () => {
    if (!toggleTarget) return;
    try {
      await updateStatusMutation.mutateAsync({
        id: toggleTarget.id,
        status: !toggleTarget.status,
      });
      toast({
        title: "Status Updated",
        description: `"${toggleTarget.typeName}" is now ${
          toggleTarget.status ? "Inactive" : "Active"
        }.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to update status.",
        variant: "destructive",
      });
    } finally {
      setToggleTarget(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast({
        title: "Deleted",
        description: `"${deleteTarget.typeName}" has been deleted.`,
      });
      setDeleteTarget(null);
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to delete record.",
        variant: "destructive",
      });
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const records = await fetchVendorTypesForExport(debouncedSearch, status);
      const worksheet = XLSX.utils.json_to_sheet(
        records.map((record) => ({
          "Type Name": record.typeName,
          "Type Code": record.typeCode,
          Description: record.description ?? "",
          Status: record.status ? "Active" : "Inactive",
          "Created At": record.createdAt,
          "Updated At": record.updatedAt ?? "",
        })),
      );
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Vendor Types");
      XLSX.writeFile(workbook, "Vendor_Types.xlsx");
      toast({
        title: "Export Complete",
        description: `${records.length} record(s) exported.`,
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description:
          error instanceof Error
            ? error.message
            : "Could not fetch vendor types for export.",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const downloadSample = () => {
    const worksheet = XLSX.utils.json_to_sheet([
      {
        typeName: "Fabric Supplier",
        typeCode: "FABRIC",
        description: "Suppliers of fabric materials",
      },
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Vendor Types");
    XLSX.writeFile(workbook, "Vendor_Type_Import_Sample.xlsx");
    setImportMenuOpen(false);
  };

  const handleImportFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportLoading(true);
    setImportMenuOpen(false);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const inputRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

      if (!inputRows.length) {
        toast({
          title: "Empty File",
          description: "The uploaded file contains no data.",
          variant: "destructive",
        });
        return;
      }

      const missing = ["typeName", "typeCode"].filter(
        (column) => !(column in inputRows[0]),
      );

      if (missing.length) {
        toast({
          title: "Invalid Template",
          description: `Missing columns: ${missing.join(", ")}. Use the downloaded sample.`,
          variant: "destructive",
        });
        return;
      }

      // Validate and convert imported rows
      const validatedRows: VendorTypeImportRow[] = inputRows.map((row, index) => {
        if (
          typeof row.typeName !== "string" ||
          typeof row.typeCode !== "string"
        ) {
          throw new Error(
            `Invalid data in Excel row ${index + 2}. Type Name and Type Code must be text.`,
          );
        }

        return {
          typeName: row.typeName.trim(),
          typeCode: row.typeCode.trim().toUpperCase(),
          description:
            typeof row.description === "string" ? row.description : "",
          status:
            typeof row.status === "boolean" ? row.status : true,
        };
      });

      const result = await importMutation.mutateAsync(validatedRows);
      const normalized = normalizeImportResult(result);
      normalized.errors = normalized.errors.map((error) => {
        const row = inputRows[error.row - 2];
        return {
          ...error,
          name: row?.typeCode ? String(row.typeCode) : error.name ?? "",
        };
      });
      setImportResult(normalized);
      setImportResultOpen(true);
    } catch (error) {
      toast({
        title: "Import Failed",
        description:
          error instanceof Error ? error.message : "Could not process file.",
        variant: "destructive",
      });
    } finally {
      setImportLoading(false);
      if (importFileRef.current) importFileRef.current.value = "";
    }
  };

  const columns: Column[] = [
    {
      key: "typeName",
      label: "Vendor Type",
      render: (row) => (
        <span className="font-semibold text-gray-900">
          {asVendorType(row).typeName}
        </span>
      ),
    },
    {
      key: "typeCode",
      label: "Type Code",
      render: (row) => (
        <span className="font-mono">{asVendorType(row).typeCode}</span>
      ),
    },
    {
      key: "description",
      label: "Description",
      render: (row) => (
        <span
          className="block max-w-sm truncate"
          title={asVendorType(row).description ?? ""}
        >
          {asVendorType(row).description || "—"}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) =>
        canManage ? (
          <StatusToggle
            isActive={asVendorType(row).status}
            onToggle={() => setToggleTarget(asVendorType(row))}
            loading={
              updateStatusMutation.isPending &&
              toggleTarget?.id === asVendorType(row).id
            }
          />
        ) : (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              asVendorType(row).status
                ? "bg-emerald-50 text-emerald-700"
                : "bg-gray-100 text-gray-500"
            }`}
          >
            {asVendorType(row).status ? "Active" : "Inactive"}
          </span>
        ),
    },
    {
      key: "createdAt",
      label: "Created At",
      render: (row) => formatDate(asVendorType(row).createdAt),
    },
    {
      key: "updatedAt",
      label: "Updated At",
      render: (row) => formatDate(asVendorType(row).updatedAt),
    },
    {
      key: "actions",
      label: "Actions",
      render: (row) => {
        const record = asVendorType(row);
        return (
          <div className="flex items-center gap-2">
            {canView && (
              <button
                onClick={() => openRecord(record, "view")}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                title="View"
                aria-label={`View ${record.typeName}`}
              >
                <Eye className="h-4 w-4" />
              </button>
            )}
            {canManage && (
              <button
                onClick={() => openRecord(record, "edit")}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                title="Edit"
                aria-label={`Edit ${record.typeName}`}
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {canDelete && (
              <button
                onClick={() => setDeleteTarget(record)}
                disabled={deleteMutation.isPending}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                title="Delete"
                aria-label={`Delete ${record.typeName}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  if (!user) return null;

  return (
    <AppLayout
      username={user.username}
      role={user.role}
      onLogout={handleLogout}
      isLoggingOut={logoutMutation.isPending}
    >
      <div className="mx-auto max-w-screen-xl space-y-5">
        <MasterHeader
          title="Vendor Type Master"
          onAdd={openCreate}
          addLabel="Add Vendor Type"
          addPermission={MASTERS_VENDOR_TYPES.ADD_EDIT}
        />

        {!canView ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            You do not have permission to view vendor types.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex-1">
                <SearchBar
                  value={search}
                  onChange={(value) => {
                    setSearch(value);
                    setPage(1);
                  }}
                  placeholder="Search by vendor type, code, or description..."
                />
              </div>
              <div className="sm:w-44">
                <select
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value as VendorTypeStatusFilter);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-700 shadow-sm outline-none transition focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
                  aria-label="Filter by status"
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              {(search || status !== "all") && (
                <button
                  onClick={() => {
                    setSearch("");
                    setStatus("all");
                    setPage(1);
                  }}
                  className="whitespace-nowrap rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100"
                >
                  Clear Filters
                </button>
              )}
              {canDownload && (
                <button
                  onClick={handleExport}
                  disabled={exporting || isLoading}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FileDown className="h-4 w-4" />
                  {exporting ? "Exporting…" : "Export to Excel"}
                </button>
              )}
              {canManage && (
                <div className="relative" ref={importMenuRef}>
                  <button
                    onClick={() => setImportMenuOpen((open) => !open)}
                    disabled={importLoading}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#C9B45C]/50 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-[#C9B45C] hover:bg-amber-50/40 disabled:opacity-50"
                  >
                    <FileInput className="h-4 w-4 text-[#C6AF4B]" />
                    {importLoading ? "Importing…" : "Import Data"}
                    <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                  </button>
                  {importMenuOpen && (
                    <div className="absolute right-0 top-full z-50 mt-1.5 w-52 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
                      <button
                        onClick={downloadSample}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50"
                      >
                        <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />
                        Download Sample
                      </button>
                      <div className="border-t border-gray-100" />
                      <button
                        onClick={() => {
                          setImportMenuOpen(false);
                          importFileRef.current?.click();
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50"
                      >
                        <FileUp className="h-4 w-4 shrink-0 text-blue-600" />
                        Upload Excel File
                      </button>
                    </div>
                  )}
                  <input
                    ref={importFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                </div>
              )}
            </div>

            <MasterTable
              columns={columns}
              rows={rows as unknown as TableRow[]}
              loading={isLoading}
              rowKey={(row) => asVendorType(row).id}
              emptyText="No vendor types found. Click 'Add Vendor Type' to create one."
              pagination={{
                page,
                limit,
                total: data?.totalRecords ?? 0,
                onPageChange: setPage,
                onLimitChange: (value) => {
                  setLimit(value);
                  setPage(1);
                },
              }}
            />
          </>
        )}
      </div>

      <MasterFormModal
        open={modalMode !== null}
        title={
          modalMode === "create"
            ? "Add Vendor Type"
            : modalMode === "edit"
              ? `Edit Vendor Type — ${selectedRecord?.typeName ?? ""}`
              : `View Vendor Type — ${selectedRecord?.typeName ?? ""}`
        }
        onClose={() => setModalMode(null)}
        onSubmit={handleSubmit}
        submitting={createMutation.isPending || updateMutation.isPending}
        submitLabel={modalMode === "edit" ? "Update" : "Create"}
        showSubmit={modalMode !== "view"}
        submitDisabled={
          form.typeName.trim().length < 2 ||
          form.typeCode.trim().length < 2
        }
      >
        <InputField
          label="Vendor Type Name"
          required
          placeholder="e.g. Fabric Supplier"
          value={form.typeName}
          maxLength={150}
          disabled={modalMode === "view"}
          onChange={(event) => {
            setForm((current) => ({ ...current, typeName: event.target.value }));
            setErrors((current) => ({ ...current, typeName: undefined }));
          }}
          error={errors.typeName}
        />
        <InputField
          label="Type Code"
          required
          placeholder="e.g. FABRIC"
          value={form.typeCode}
          maxLength={30}
          disabled={modalMode === "view"}
          onChange={(event) => {
            setForm((current) => ({
              ...current,
              typeCode: event.target.value.toUpperCase(),
            }));
            setErrors((current) => ({ ...current, typeCode: undefined }));
          }}
          error={errors.typeCode}
        />
        <TextareaField
          label="Description"
          placeholder="Optional description..."
          value={form.description}
          disabled={modalMode === "view"}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              description: event.target.value,
            }))
          }
          rows={3}
        />
        <div className="flex items-center gap-3 pt-1">
          <label className="text-sm font-medium text-gray-700">Status</label>
          <button
            type="button"
            disabled={modalMode === "view"}
            onClick={() =>
              setForm((current) => ({ ...current, status: !current.status }))
            }
            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-gray-900/20 disabled:cursor-not-allowed ${
              form.status ? "bg-gray-900" : "bg-gray-300"
            }`}
            role="switch"
            aria-checked={form.status}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                form.status ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
          <span
            className={`text-sm ${
              form.status
                ? "font-medium text-emerald-600"
                : "text-gray-400"
            }`}
          >
            {form.status ? "Active" : "Inactive"}
          </span>
        </div>
      </MasterFormModal>

      <ConfirmModal
        open={!!toggleTarget}
        title="Change Vendor Type Status"
        message={
          toggleTarget
            ? `Change "${toggleTarget.typeName}" to ${
                toggleTarget.status ? "Inactive" : "Active"
              }?`
            : ""
        }
        confirmLabel="Yes, Change"
        onConfirm={handleToggleConfirm}
        onCancel={() => setToggleTarget(null)}
        loading={updateStatusMutation.isPending}
      />
      <ConfirmModal
        open={!!deleteTarget}
        title="Delete Vendor Type"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.typeName}"?`
            : ""
        }
        confirmLabel="Delete"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        loading={deleteMutation.isPending}
      />
      <ImportResultModal
        open={importResultOpen}
        result={importResult}
        entityName="Vendor Types"
        onClose={() => {
          setImportResultOpen(false);
          setImportResult(null);
        }}
      />
    </AppLayout>
  );
}
