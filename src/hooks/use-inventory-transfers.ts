import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  listInventoryTransfers,
  createInventoryTransfer,
  updateInventoryTransfer,
  deleteInventoryTransfer,
} from '@/integrations/generated-clients/accounting-client'

export const inventoryTransferKeys = {
  list: (businessId: string) => ['businesses', businessId, 'inventory-transfers'] as const,
}

export interface InventoryTransferFilters {
  search?: string
  dateFrom?: string
  dateTo?: string
}

export function useInventoryTransfers(
  businessId: string,
  page = 1,
  pageSize = 10,
  filters: InventoryTransferFilters = {},
) {
  const { search, dateFrom, dateTo } = filters
  return useQuery({
    queryKey: [...inventoryTransferKeys.list(businessId), page, pageSize, search ?? '', dateFrom ?? '', dateTo ?? ''],
    queryFn: async () => {
      const res = await listInventoryTransfers({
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

interface InventoryTransferLine {
  inventoryItemId: string
  qty: number
}

interface InventoryTransferCreateValues {
  transferDate: string
  fromLocationId: string
  toLocationId: string
  reference?: string
  description?: string
  lines: InventoryTransferLine[]
}

// Update: field opsional boleh null supaya bisa dikosongkan.
interface InventoryTransferUpdateValues {
  transferDate?: string
  fromLocationId?: string
  toLocationId?: string
  reference?: string | null
  description?: string | null
  lines?: InventoryTransferLine[]
}

export function useCreateInventoryTransfer(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: InventoryTransferCreateValues) => {
      const res = await createInventoryTransfer({ path: { businessId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryTransferKeys.list(businessId) }),
  })
}

export function useUpdateInventoryTransfer(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      transferId,
      ...body
    }: InventoryTransferUpdateValues & { transferId: string }) => {
      const res = await updateInventoryTransfer({ path: { businessId, transferId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryTransferKeys.list(businessId) }),
  })
}

export function useDeleteInventoryTransfer(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (transferId: string) => {
      const res = await deleteInventoryTransfer({ path: { businessId, transferId } })
      if (res.error) throw res.error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryTransferKeys.list(businessId) }),
  })
}