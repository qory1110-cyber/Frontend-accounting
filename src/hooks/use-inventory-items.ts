import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  listInventoryItems,
  createInventoryItem,
  updateInventoryItem,
  deleteInventoryItem,
} from '@/integrations/generated-clients/accounting-client'

export const inventoryItemKeys = {
  list: (businessId: string) => ['businesses', businessId, 'inventory-items'] as const,
}

export interface InventoryItemFilters {
  search?: string
}

export function useInventoryItems(businessId: string, page = 1, pageSize = 10, filters: InventoryItemFilters = {}) {
  return useQuery({
    queryKey: [...inventoryItemKeys.list(businessId), page, pageSize, filters],
    queryFn: async () => {
      const res = await listInventoryItems({
        path: { businessId },
        query: { page, pageSize, search: filters.search || undefined },
      })
      if (res.error) throw res.error
      return { data: res.data!.data, pagination: res.data!.pagination }
    },
    enabled: !!businessId,
  })
}

export interface InventoryItemCreateValues {
  name: string
  code?: string
  unitName?: string
  description?: string
  salesUnitPrice?: number
  purchaseUnitPrice?: number
}

export interface InventoryItemUpdateValues {
  name?: string
  code?: string | null
  unitName?: string | null
  description?: string | null
  salesUnitPrice?: number | null
  purchaseUnitPrice?: number | null
}

export function useCreateInventoryItem(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: InventoryItemCreateValues) => {
      const res = await createInventoryItem({ path: { businessId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryItemKeys.list(businessId) }),
  })
}

export function useUpdateInventoryItem(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ itemId, body }: { itemId: string; body: InventoryItemUpdateValues }) => {
      const res = await updateInventoryItem({ path: { businessId, itemId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryItemKeys.list(businessId) }),
  })
}

export function useDeleteInventoryItem(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (itemId: string) => {
      const res = await deleteInventoryItem({ path: { businessId, itemId } })
      if (res.error) throw res.error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryItemKeys.list(businessId) }),
  })
}