import { useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Combobox } from '@/components/ui/combobox'
import { Plus, Trash2 } from 'lucide-react'
import { useCreateInventoryWriteOff } from '@/hooks/use-inventory-write-offs'
import { useInventoryItems } from '@/hooks/use-inventory-items'
import { useInventoryLocations } from '@/hooks/use-inventory-locations'
import { useChartOfAccounts, useRecentChartOfAccounts } from '@/hooks/use-chart-of-accounts'
import { getApiErrorMessage } from '@/lib/errors'

const lineSchema = z.object({
  inventoryItemId: z.string().min(1, 'Pilih barang'),
  qty: z.number().positive('Qty harus > 0'),
})

const writeOffSchema = z.object({
  writeOffDate: z.string().min(1, 'Wajib diisi'),
  inventoryLocationId: z.string().min(1, 'Pilih lokasi'),
  allocationAccountId: z.string().min(1, 'Pilih akun alokasi'),
  reference: z.string(),
  description: z.string(),
  lines: z.array(lineSchema).min(1, 'Minimal 1 baris barang'),
})

export interface InventoryWriteOffForForm {
  id: string
  inventoryLocationId: string
  allocationAccountId: string
  description: string | null
  lines: { inventoryItemId: string; qty: string }[]
}

// Write-off tidak bisa diedit (sudah memposting jurnal): hanya buat baru atau clone.
export type InventoryWriteOffFormMode = 'create' | 'clone'

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount)
}

// Error validasi dari schema berupa objek { message }, bukan string biasa.
function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return 'Input tidak valid'
}

export function InventoryWriteOffFormDialog({
  businessId,
  open,
  onOpenChange,
  writeOff,
  mode,
}: {
  businessId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  writeOff?: InventoryWriteOffForForm | null
  mode: InventoryWriteOffFormMode
}) {
  const createWriteOff = useCreateInventoryWriteOff(businessId)
  const { data: itemsData } = useInventoryItems(businessId, 1, 100)
  const items = itemsData?.data ?? []
  const { data: locationsData } = useInventoryLocations(businessId, 1, 100)
  const locations = locationsData?.data ?? []
  const { data: accounts } = useChartOfAccounts(businessId)
  const { data: recentExpenseAccounts } = useRecentChartOfAccounts(businessId, 'Expense')
  const [serverError, setServerError] = useState<string | null>(null)

  const defaultLocationId = locations.find((l) => l.isDefault)?.id ?? ''
  const expenseAccounts = (accounts ?? []).filter(
    (a) => a.category === 'Expense' && (a.isActive || a.id === writeOff?.allocationAccountId),
  )
  const itemById = new Map(items.map((i) => [i.id, i]))
  const itemOptions = items.map((i) => ({ id: i.id, label: i.code ? `${i.code} - ${i.name}` : i.name }))
  const locationOptions = locations.map((l) => ({ id: l.id, label: l.code ? `${l.code} - ${l.name}` : l.name }))

  const emptyValues = {
    writeOffDate: new Date().toISOString().slice(0, 10),
    inventoryLocationId: defaultLocationId,
    allocationAccountId: '',
    reference: '',
    description: '',
    lines: [{ inventoryItemId: '', qty: 1 }],
  }

  const form = useForm({
    defaultValues: emptyValues,
    validators: { onSubmit: writeOffSchema },
    onSubmit: async ({ value }) => {
      setServerError(null)
      try {
        await createWriteOff.mutateAsync({
          writeOffDate: value.writeOffDate,
          inventoryLocationId: value.inventoryLocationId,
          allocationAccountId: value.allocationAccountId,
          reference: value.reference || undefined,
          description: value.description || undefined,
          lines: value.lines.map((l) => ({ inventoryItemId: l.inventoryItemId, qty: l.qty })),
        })
        onOpenChange(false)
      } catch (err) {
        setServerError(getApiErrorMessage(err, 'Gagal menyimpan Write-off'))
      }
    },
  })

  useEffect(() => {
    if (open) {
      form.reset(
        writeOff
          ? {
              writeOffDate: emptyValues.writeOffDate,
              inventoryLocationId: writeOff.inventoryLocationId,
              allocationAccountId: writeOff.allocationAccountId,
              // Clone: tanggal hari ini & reference dikosongkan supaya tidak dobel.
              reference: '',
              description: writeOff.description ?? '',
              lines: writeOff.lines.map((l) => ({ inventoryItemId: l.inventoryItemId, qty: Number(l.qty) })),
            }
          : emptyValues,
      )
      setServerError(null)
    }
  }, [open, writeOff, mode, defaultLocationId])

  const title = mode === 'clone' ? 'Clone Write-off' : 'Write-off Baru'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overflow-x-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            form.handleSubmit()
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <Alert>
            <AlertDescription>
              Write-off langsung memposting jurnal (Debit akun alokasi, Kredit Persediaan) sebesar qty × harga rata-rata
              barang, dan mengurangi stok di lokasi yang dipilih. Tidak bisa diedit: untuk koreksi, hapus lalu buat
              ulang.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-2 gap-4">
            <form.Field name="writeOffDate">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={field.name}>Write-off Date</Label>
                  <Input
                    id={field.name}
                    type="date"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                  {field.state.meta.errors.length > 0 && (
                    <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                  )}
                </div>
              )}
            </form.Field>

            <form.Field name="reference">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={field.name}>Reference (opsional)</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="WO/2026/12/001"
                  />
                </div>
              )}
            </form.Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <form.Field name="inventoryLocationId">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label>Inventory Location</Label>
                  <Combobox
                    value={field.state.value}
                    onValueChange={(v) => field.handleChange(v)}
                    recentOptions={locationOptions}
                    searchOptions={locationOptions}
                    placeholder="Pilih lokasi"
                  />
                  {field.state.meta.errors.length > 0 && (
                    <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                  )}
                </div>
              )}
            </form.Field>

            <form.Field name="allocationAccountId">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label>Allocation Account</Label>
                  <Combobox
                    value={field.state.value}
                    onValueChange={(v) => field.handleChange(v)}
                    recentOptions={(recentExpenseAccounts ?? [])
                      .filter((a) => a.isActive || a.id === writeOff?.allocationAccountId)
                      .map((a) => ({ id: a.id, label: `${a.code} - ${a.name}` }))}
                    searchOptions={expenseAccounts.map((a) => ({ id: a.id, label: `${a.code} - ${a.name}` }))}
                    placeholder="Akun Expense"
                  />
                  {field.state.meta.errors.length > 0 && (
                    <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                  )}
                </div>
              )}
            </form.Field>
          </div>

          <form.Field name="description">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor={field.name}>Description (opsional)</Label>
                <Textarea
                  id={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  rows={2}
                  placeholder="Alasan penghapusan, mis. barang rusak atau hilang"
                />
              </div>
            )}
          </form.Field>

          <div className="flex flex-col gap-2">
            <Label>Rincian</Label>
            <form.Field name="lines" mode="array">
              {(linesField) => (
                <div className="flex flex-col gap-3">
                  {linesField.state.value.map((_, index) => (
                    <div key={index} className="flex flex-wrap items-end gap-2 rounded-md border p-3">
                      <form.Field name={`lines[${index}].inventoryItemId`}>
                        {(field) => (
                          <div className="flex min-w-45 flex-1 flex-col gap-2">
                            <Label>Item</Label>
                            <Combobox
                              value={field.state.value}
                              onValueChange={(v) => field.handleChange(v)}
                              recentOptions={itemOptions}
                              searchOptions={itemOptions}
                              placeholder="Pilih barang"
                            />
                            {field.state.value && itemById.get(field.state.value) && (
                              <p className="text-xs text-muted-foreground">
                                Stok total: {itemById.get(field.state.value)!.qtyOnHand}
                              </p>
                            )}
                          </div>
                        )}
                      </form.Field>

                      <form.Field name={`lines[${index}].qty`}>
                        {(field) => (
                          <div className="flex w-24 flex-col gap-2">
                            <Label>Qty</Label>
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              value={field.state.value}
                              onChange={(e) => field.handleChange(Number(e.target.value))}
                            />
                          </div>
                        )}
                      </form.Field>

                      <form.Subscribe selector={(state) => state.values.lines[index]}>
                        {(line) => {
                          const item = line ? itemById.get(line.inventoryItemId) : undefined
                          return (
                            <div className="flex w-36 flex-col gap-2">
                              <Label>Perkiraan Nilai</Label>
                              <p className="flex h-9 items-center text-sm">
                                {formatCurrency((line?.qty ?? 0) * (item?.averageCost ?? 0))}
                              </p>
                            </div>
                          )
                        }}
                      </form.Subscribe>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        disabled={linesField.state.value.length <= 1}
                        onClick={() => linesField.removeValue(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => linesField.pushValue({ inventoryItemId: '', qty: 1 })}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add Line
                  </Button>

                  {linesField.state.meta.errors.length > 0 && (
                    <p className="text-xs text-destructive">{errorText(linesField.state.meta.errors[0])}</p>
                  )}
                </div>
              )}
            </form.Field>

            <form.Subscribe selector={(state) => state.values.lines}>
              {(lines) => (
                <p className="text-right text-sm">
                  Perkiraan Total:{' '}
                  <span className="font-semibold">
                    {formatCurrency(
                      lines.reduce((sum, l) => sum + (l.qty || 0) * (itemById.get(l.inventoryItemId)?.averageCost ?? 0), 0),
                    )}
                  </span>
                </p>
              )}
            </form.Subscribe>
          </div>

          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Menyimpan...' : 'Buat Write-off'}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}