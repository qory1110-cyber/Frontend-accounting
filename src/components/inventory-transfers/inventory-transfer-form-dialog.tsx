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
import { useCreateInventoryTransfer, useUpdateInventoryTransfer } from '@/hooks/use-inventory-transfers'
import { useInventoryItems } from '@/hooks/use-inventory-items'
import { useInventoryLocations } from '@/hooks/use-inventory-locations'
import { getApiErrorMessage } from '@/lib/errors'

const lineSchema = z.object({
  inventoryItemId: z.string().min(1, 'Pilih barang'),
  qty: z.number().positive('Qty harus > 0'),
})

const transferSchema = z
  .object({
    transferDate: z.string().min(1, 'Wajib diisi'),
    fromLocationId: z.string().min(1, 'Pilih lokasi asal'),
    toLocationId: z.string().min(1, 'Pilih lokasi tujuan'),
    reference: z.string(),
    description: z.string(),
    lines: z.array(lineSchema).min(1, 'Minimal 1 baris barang'),
  })
  .refine((v) => !v.fromLocationId || !v.toLocationId || v.fromLocationId !== v.toLocationId, {
    message: 'Lokasi asal dan tujuan tidak boleh sama',
    path: ['toLocationId'],
  })

export interface InventoryTransferForForm {
  id: string
  fromLocationId: string
  toLocationId: string
  transferDate: string
  reference: string | null
  description: string | null
  lines: { inventoryItemId: string; qty: string }[]
}

export type InventoryTransferFormMode = 'create' | 'edit' | 'clone'

// Error validasi dari schema berupa objek { message }, bukan string biasa.
function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return 'Input tidak valid'
}

export function InventoryTransferFormDialog({
  businessId,
  open,
  onOpenChange,
  transfer,
  mode,
}: {
  businessId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  transfer?: InventoryTransferForForm | null
  mode: InventoryTransferFormMode
}) {
  const createTransfer = useCreateInventoryTransfer(businessId)
  const updateTransfer = useUpdateInventoryTransfer(businessId)
  const { data: itemsData } = useInventoryItems(businessId, 1, 100)
  const itemOptions = (itemsData?.data ?? []).map((i) => ({
    id: i.id,
    label: i.code ? `${i.code} - ${i.name}` : i.name,
  }))
  const { data: locationsData } = useInventoryLocations(businessId, 1, 100)
  const locations = locationsData?.data ?? []
  const locationOptions = locations.map((l) => ({
    id: l.id,
    label: l.isDefault ? `${l.name} (bawaan)` : l.code ? `${l.code} - ${l.name}` : l.name,
  }))
  const [serverError, setServerError] = useState<string | null>(null)

  const isEditing = mode === 'edit' && !!transfer
  const defaultLocationId = locations.find((l) => l.isDefault)?.id ?? ''

  const emptyValues = {
    transferDate: new Date().toISOString().slice(0, 10),
    fromLocationId: defaultLocationId,
    toLocationId: '',
    reference: '',
    description: '',
    lines: [{ inventoryItemId: '', qty: 1 }],
  }

  const form = useForm({
    defaultValues: emptyValues,
    validators: { onSubmit: transferSchema },
    onSubmit: async ({ value }) => {
      setServerError(null)
      const lines = value.lines.map((l) => ({ inventoryItemId: l.inventoryItemId, qty: l.qty }))
      try {
        if (isEditing) {
          // Edit: field yang dikosongkan dikirim null supaya benar-benar terhapus.
          await updateTransfer.mutateAsync({
            transferId: transfer.id,
            transferDate: value.transferDate,
            fromLocationId: value.fromLocationId,
            toLocationId: value.toLocationId,
            reference: value.reference || null,
            description: value.description || null,
            lines,
          })
        } else {
          await createTransfer.mutateAsync({
            transferDate: value.transferDate,
            fromLocationId: value.fromLocationId,
            toLocationId: value.toLocationId,
            reference: value.reference || undefined,
            description: value.description || undefined,
            lines,
          })
        }
        onOpenChange(false)
      } catch (err) {
        setServerError(getApiErrorMessage(err, 'Gagal menyimpan Transfer'))
      }
    },
  })

  useEffect(() => {
    if (open) {
      form.reset(
        transfer
          ? {
              // Clone: tanggal hari ini & reference dikosongkan supaya tidak dobel.
              transferDate: mode === 'clone' ? emptyValues.transferDate : transfer.transferDate,
              fromLocationId: transfer.fromLocationId,
              toLocationId: transfer.toLocationId,
              reference: mode === 'clone' ? '' : (transfer.reference ?? ''),
              description: transfer.description ?? '',
              lines: transfer.lines.map((l) => ({ inventoryItemId: l.inventoryItemId, qty: Number(l.qty) })),
            }
          : emptyValues,
      )
      setServerError(null)
    }
  }, [open, transfer, mode, defaultLocationId])

  const title = isEditing ? 'Edit Transfer' : mode === 'clone' ? 'Clone Transfer' : 'Transfer Baru'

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
              Transfer memindahkan stok dari satu lokasi ke lokasi lain dan tidak memposting jurnal. Qty tidak boleh
              melebihi stok di lokasi asal.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-2 gap-4">
            <form.Field name="transferDate">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={field.name}>Transfer Date</Label>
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
                    placeholder="TR/2026/12/001"
                  />
                </div>
              )}
            </form.Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <form.Field name="fromLocationId">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label>From (Lokasi Asal)</Label>
                  <Combobox
                    value={field.state.value}
                    onValueChange={(v) => field.handleChange(v)}
                    recentOptions={locationOptions}
                    searchOptions={locationOptions}
                    placeholder="Pilih lokasi asal"
                  />
                  {field.state.meta.errors.length > 0 && (
                    <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                  )}
                </div>
              )}
            </form.Field>

            <form.Field name="toLocationId">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label>To (Lokasi Tujuan)</Label>
                  <Combobox
                    value={field.state.value}
                    onValueChange={(v) => field.handleChange(v)}
                    recentOptions={locationOptions}
                    searchOptions={locationOptions}
                    placeholder="Pilih lokasi tujuan"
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
                  placeholder="Alasan atau keterangan pemindahan"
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
                  {isSubmitting ? 'Menyimpan...' : isEditing ? 'Simpan Perubahan' : 'Buat Transfer'}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}