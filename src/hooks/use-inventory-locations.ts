import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  listInventoryLocations,
  createInventoryLocation,
  updateInventoryLocation,
  deleteInventoryLocation,
} from '@/integrations/generated-clients/accounting-client'

export const inventoryLocationKeys = {
  list: (businessId: string) => ['businesses', businessId, 'inventory-locations'] as const,
}

export interface InventoryLocationFilters {
  search?: string
}

export function useInventoryLocations(
  businessId: string,
  page = 1,
  pageSize = 10,
  filters: InventoryLocationFilters = {},
) {
  return useQuery({
    queryKey: [...inventoryLocationKeys.list(businessId), page, pageSize, filters],
    queryFn: async () => {
      const res = await listInventoryLocations({
        path: { businessId },
        query: { page, pageSize, search: filters.search || undefined },
      })
      if (res.error) throw res.error
      return { data: res.data!.data, pagination: res.data!.pagination }
    },
    enabled: !!businessId,
  })
}

export interface InventoryLocationCreateValues {
  name: string
  code?: string
}

export interface InventoryLocationUpdateValues {
  name?: string
  code?: string | null
}

export function useCreateInventoryLocation(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: InventoryLocationCreateValues) => {
      const res = await createInventoryLocation({ path: { businessId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryLocationKeys.list(businessId) }),
  })
}

export function useUpdateInventoryLocation(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ locationId, body }: { locationId: string; body: InventoryLocationUpdateValues }) => {
      const res = await updateInventoryLocation({ path: { businessId, locationId }, body })
      if (res.error) throw res.error
      return res.data!.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryLocationKeys.list(businessId) }),
  })
}

export function useDeleteInventoryLocation(businessId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (locationId: string) => {
      const res = await deleteInventoryLocation({ path: { businessId, locationId } })
      if (res.error) throw res.error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryLocationKeys.list(businessId) }),
  })
}