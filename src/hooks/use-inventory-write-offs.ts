import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  listInventoryWriteOffs,
  createInventoryWriteOff,
  deleteInventoryWriteOff,
} from '@/integrations/generated-clients/accounting-client'

export const inventoryWriteOffKeys = {
  list: (businessId: string) => ['businesses', businessId, 'inventory-write-offs'] as const,
}

export interface InventoryWriteOffFilters {
  search?: string
  dateFrom?: string
  dateTo?: string
}

export function useInventoryWriteOffs(
  businessId: string,
  page = 1,
  pageSize = 10,
  filters: InventoryWriteOffFilters = {},
) {
  const { search, dateFrom, dateTo } = filters
  return useQuery({
    queryKey: [...inventoryWriteOffKeys.list(businessId), page, pageSize, search ?? '', dateFrom ?? '', dateTo ?? ''],
    queryFn: async () => {
      const res = await listInventoryWriteOffs({
        path: { businessId },
        query: {
          page,
          pageSize,
          search: search || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        },
      })
      if (res.error) throw res.error
      return { data: res.data!.data, pagination: res.data!.pagination }
    },
    enabled: !!businessId,
  })
}

interface InventoryWriteOffLine {
  inventoryItemId: string
  qty: number
}

interface InventoryWriteOffFormValues {
  writeOffDate: string
  inventoryLocationId?: string
  allocationAccountId: string
  reference?: string
  description?: string
  lines: InventoryWriteOffLine[]
}

function invalidateAll(queryClient: ReturnType<typeof useQueryClient>, businessId: string) {
  queryClient.invalidateQueries({ queryKey: inventoryWriteOffKeys.list(businessId) })
  // Write-off memposting jurnal dan mengurangi stok: saldo akun dan Qty on hand ikut berubah.
  queryClient.invalidateQueries({ queryKey: ['businesses', businessId, 'chart-of-accounts'] })
  queryClient.invalidateQueries({ queryKey: ['businesses', businessId, 'inventory-items'] })
}

export function useCreateInventoryWriteOff(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: InventoryWriteOffFormValues) => {
      const res = await createInventoryWriteOff({ path: { businessId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => invalidateAll(queryClient, businessId),
  })
}

export function useDeleteInventoryWriteOff(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (writeOffId: string) => {
      const res = await deleteInventoryWriteOff({ path: { businessId, writeOffId } })
      if (res.error) throw res.error
    },
    onSuccess: () => invalidateAll(queryClient, businessId),
  })
}