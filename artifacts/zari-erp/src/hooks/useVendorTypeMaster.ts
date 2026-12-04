import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";

export interface VendorTypeRecord {
  id: number;
  typeName: string;
  typeCode: string;
  description: string | null;
  status: boolean;
  isDeleted: boolean;
  createdBy: number | null;
  updatedBy: number | null;
  deletedBy: number | null;
  createdAt: string;
  updatedAt: string | null;
  deletedAt: string | null;
}

export interface VendorTypeFormData {
  typeName: string;
  typeCode: string;
  description: string;
  status: boolean;
}

export interface VendorTypeImportRow {
  typeName: string;
  typeCode: string;
  description?: string | null;
  status?: boolean;
}

export interface VendorTypeImportResult {
  imported: number;
  skipped: number;
  errors: { row: number; typeCode: string; error: string }[];
}

export type VendorTypeStatusFilter = "all" | "active" | "inactive";

interface VendorTypeListResponse {
  data: VendorTypeRecord[];
  totalRecords: number;
  totalPages: number;
  page: number;
  limit: number;
}

const BASE_URL = "/api/vendor-type-master";
const QUERY_KEY = ["vendorTypeMaster"] as const;

export function useVendorTypeMasterList(
  params: {
    search: string;
    status: VendorTypeStatusFilter;
    page: number;
    limit: number;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: [...QUERY_KEY, params],
    queryFn: () => {
      const query = new URLSearchParams({
        search: params.search,
        status: params.status,
        page: String(params.page),
        limit: String(params.limit),
      });
      return customFetch<VendorTypeListResponse>(`${BASE_URL}?${query}`);
    },
    enabled,
    placeholderData: (previous) => previous,
  });
}

async function fetchAllVendorTypes(
  search: string,
  status: VendorTypeStatusFilter,
) {
  const query = new URLSearchParams({ search, status });
  const response = await customFetch<{ data: VendorTypeRecord[] }>(
    `${BASE_URL}/export?${query}`,
  );
  return response.data;
}

export function fetchVendorTypesForExport(
  search: string,
  status: VendorTypeStatusFilter,
) {
  return fetchAllVendorTypes(search, status);
}

export function useCreateVendorType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: VendorTypeFormData) => {
      const response = await customFetch<{ data: VendorTypeRecord }>(BASE_URL, {
        method: "POST",
        body: JSON.stringify(data),
      });
      return response.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export function useUpdateVendorType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: VendorTypeFormData;
    }) => {
      const response = await customFetch<{ data: VendorTypeRecord }>(
        `${BASE_URL}/${id}`,
        { method: "PUT", body: JSON.stringify(data) },
      );
      return response.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export function useUpdateVendorTypeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: number; status: boolean }) => {
      const response = await customFetch<{ data: VendorTypeRecord }>(
        `${BASE_URL}/${id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      return response.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export function useDeleteVendorType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      customFetch<{ data: VendorTypeRecord; message: string }>(
        `${BASE_URL}/${id}`,
        { method: "DELETE" },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export function useImportVendorTypes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: VendorTypeImportRow[]) =>
      customFetch<VendorTypeImportResult>(`${BASE_URL}/import`, {
        method: "POST",
        body: JSON.stringify(rows),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}
