import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Plus,
  PackageMinus,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react'
import { useInventoryWriteOffs, useDeleteInventoryWriteOff } from '@/hooks/use-inventory-write-offs'
import { useBusiness } from '@/hooks/use-businesses'
import { getApiErrorMessage } from '@/lib/errors'
import {
  InventoryWriteOffFormDialog,
  type InventoryWriteOffFormMode,
} from './inventory-write-off-form-dialog'

interface InventoryWriteOff {
  id: string
  inventoryLocationId: string
  inventoryLocationName: string
  allocationAccountId: string
  allocationAccountName: string
  writeOffDate: string
  reference: string | null
  description: string | null
  lines: {
    id: string
    inventoryItemId: string
    itemName: string
    qty: string
    unitCost: string
    subtotal: number
  }[]
  totalAmount: number
}

const PAGE_SIZE = 10

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount)
}

export function InventoryWriteOffsPage({ businessId }: { businessId: string }) {
  const { data: business } = useBusiness(businessId)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  // Tunda pencarian 300 ms supaya tidak memanggil API di setiap ketikan.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const { data: writeOffsData, isLoading } = useInventoryWriteOffs(businessId, page, PAGE_SIZE, {
    search: debouncedSearch,
    dateFrom,
    dateTo,
  })
  const writeOffs = writeOffsData?.data ?? []
  const pagination = writeOffsData?.pagination

  useEffect(() => {
    if (pagination && pagination.totalPages > 0 && page > pagination.totalPages) setPage(pagination.totalPages)
  }, [pagination, page])

  const deleteWriteOff = useDeleteInventoryWriteOff(businessId)

  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<InventoryWriteOffFormMode>('create')
  const [formWriteOff, setFormWriteOff] = useState<InventoryWriteOff | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const canWrite = business?.role === 'admin' || business?.role === 'accountant'
  const hasFilter = !!search || !!dateFrom || !!dateTo

  function openForm(mode: InventoryWriteOffFormMode, writeOff: InventoryWriteOff | null) {
    setFormMode(mode)
    setFormWriteOff(writeOff)
    setFormOpen(true)
  }

  function clearFilters() {
    setSearch('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }

  function runAction(action: () => Promise<unknown>) {
    setActionError(null)
    action().catch((err) => setActionError(getApiErrorMessage(err, 'Aksi gagal dijalankan')))
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Inventory Write-offs</h1>
        {canWrite && (
          <Button size="sm" onClick={() => openForm('create', null)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Write-off
          </Button>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          placeholder="Cari reference atau deskripsi..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="min-w-60 flex-1"
        />
        <Input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value)
            setPage(1)
          }}
          className="w-40"
          title="Dari tanggal"
        />
        <span className="text-xs text-muted-foreground">s/d</span>
        <Input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value)
            setPage(1)
          }}
          className="w-40"
          title="Sampai tanggal"
        />
        {hasFilter && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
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

      {!isLoading && writeOffs.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border p-10 text-center">
          <PackageMinus className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {hasFilter ? 'Tidak ada Write-off yang cocok.' : 'Belum ada Write-off.'}
          </p>
        </div>
      )}

      {writeOffs.length > 0 && (
        <div className="rounded-lg border bg-background">
          {writeOffs.map((wo) => {
            const expanded = expandedId === wo.id
            return (
              <div key={wo.id} className="border-b last:border-b-0">
                <div className="flex flex-wrap items-center justify-between gap-y-2 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{wo.inventoryLocationName}</span>
                      {wo.reference && (
                        <Badge variant="outline" className="font-mono font-normal">
                          {wo.reference}
                        </Badge>
                      )}
                      <Badge variant="secondary">{wo.allocationAccountName}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {wo.writeOffDate} · Total:{' '}
                      <span className="font-medium text-foreground">{formatCurrency(wo.totalAmount)}</span>
                      {wo.description && <> · {wo.description}</>}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setExpandedId(expanded ? null : wo.id)}
                      title={expanded ? 'Tutup rincian' : 'Lihat rincian'}
                    >
                      {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>

                    {canWrite && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openForm('clone', wo)}
                          title="Clone"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => runAction(() => deleteWriteOff.mutateAsync(wo.id))}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="border-t bg-muted/30 px-4 py-3">
                    <div className="rounded-md border bg-background">
                      <div className="grid grid-cols-[1fr_5rem_8rem_8rem] gap-x-4 border-b px-3 py-2 text-xs font-medium text-muted-foreground">
                        <span>Item</span>
                        <span className="text-right">Qty</span>
                        <span className="text-right">Unit Cost</span>
                        <span className="text-right">Total</span>
                      </div>
                      {wo.lines.map((line) => (
                        <div
                          key={line.id}
                          className="grid grid-cols-[1fr_5rem_8rem_8rem] items-center gap-x-4 border-b px-3 py-2 text-sm last:border-b-0"
                        >
                          <p className="min-w-0 truncate">{line.itemName}</p>
                          <span className="text-right">{Number(line.qty)}</span>
                          <span className="text-right">{formatCurrency(Number(line.unitCost))}</span>
                          <span className="text-right">{formatCurrency(line.subtotal)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}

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

      <InventoryWriteOffFormDialog
        businessId={businessId}
        open={formOpen}
        onOpenChange={setFormOpen}
        writeOff={formWriteOff}
        mode={formMode}
      />
    </div>
  )
}