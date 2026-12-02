import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Plus, Package, Pencil, Trash2, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useInventoryItems, useDeleteInventoryItem } from '@/hooks/use-inventory-items'
import { useBusiness } from '@/hooks/use-businesses'
import { getApiErrorMessage } from '@/lib/errors'
import { InventoryItemFormDialog, type InventoryItemFormMode } from './inventory-item-form-dialog'

interface InventoryItem {
  id: string
  code: string | null
  name: string
  unitName: string | null
  description: string | null
  salesUnitPrice: number | null
  purchaseUnitPrice: number | null
  qtyOnHand: number
  averageCost: number
  updatedAt: string
}

const PAGE_SIZE = 10

function formatCurrency(amount: number | null) {
  if (amount === null) return '-'
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount)
}

export function InventoryItemsPage({ businessId }: { businessId: string }) {
  const { data: business } = useBusiness(businessId)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)

  // Tunda pencarian 300 ms supaya tidak memanggil API di setiap ketikan.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const { data: itemsData, isLoading } = useInventoryItems(businessId, page, PAGE_SIZE, {
    search: debouncedSearch,
  })
  const items = itemsData?.data ?? []
  const pagination = itemsData?.pagination

  useEffect(() => {
    if (pagination && pagination.totalPages > 0 && page > pagination.totalPages) setPage(pagination.totalPages)
  }, [pagination, page])

  const deleteItem = useDeleteInventoryItem(businessId)

  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<InventoryItemFormMode>('create')
  const [formItem, setFormItem] = useState<InventoryItem | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const canWrite = business?.role === 'admin' || business?.role === 'accountant'
  const hasFilter = !!search

  function openForm(mode: InventoryItemFormMode, item: InventoryItem | null) {
    setFormMode(mode)
    setFormItem(item)
    setFormOpen(true)
  }

  function runAction(action: () => Promise<unknown>) {
    setActionError(null)
    action().catch((err) => setActionError(getApiErrorMessage(err, 'Aksi gagal dijalankan')))
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Inventory Items</h1>
        {canWrite && (
          <Button size="sm" onClick={() => openForm('create', null)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Inventory Item
          </Button>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          placeholder="Cari nama atau kode barang..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="min-w-60 flex-1"
        />
        {hasFilter && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('')
              setPage(1)
            }}
          >
            <X className="mr-1 h-4 w-4" />
            Reset
          </Button>
        )}
      </div>

      {actionError && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">Memuat...</p>}

      {!isLoading && items.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border p-10 text-center">
          <Package className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {hasFilter ? 'Tidak ada barang yang cocok.' : 'Belum ada barang.'}
          </p>
        </div>
      )}

      {items.length > 0 && (
        <div className="rounded-lg border bg-background">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-y-2 border-b px-4 py-3 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{item.name}</span>
                  {item.code && (
                    <Badge variant="outline" className="font-mono font-normal">
                      {item.code}
                    </Badge>
                  )}
                  {item.unitName && <Badge variant="secondary">{item.unitName}</Badge>}
                </div>
                                <p className="text-xs text-muted-foreground">
                  Jual:{' '}
                  <span className="font-medium text-foreground">{formatCurrency(item.salesUnitPrice)}</span> · Beli:{' '}
                  <span className="font-medium text-foreground">{formatCurrency(item.purchaseUnitPrice)}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Stok:{' '}
                  <span className="font-medium text-foreground">
                    {item.qtyOnHand}
                    {item.unitName ? ` ${item.unitName}` : ''}
                  </span>{' '}
                  · Harga rata-rata:{' '}
                  <span className="font-medium text-foreground">
                    {item.averageCost > 0 ? formatCurrency(item.averageCost) : '-'}
                  </span>
                </p>
              </div>

              {canWrite && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => openForm('edit', item)}
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => runAction(() => deleteItem.mutateAsync(item.id))}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          ))}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-end gap-1 border-t bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
              <span>
                Halaman {pagination.currentPage} dari {pagination.totalPages}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}

      <InventoryItemFormDialog
        businessId={businessId}
        open={formOpen}
        onOpenChange={setFormOpen}
        item={formItem}
        mode={formMode}
      />
    </div>
  )
}