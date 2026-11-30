import { useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useCreateInventoryItem, useUpdateInventoryItem } from '@/hooks/use-inventory-items'
import { getApiErrorMessage } from '@/lib/errors'

// Harga boleh kosong, kalau diisi harus angka dan tidak negatif.
const priceText = z.string().refine((v) => {
  const t = v.trim()
  if (t === '') return true
  const n = Number(t)
  return !Number.isNaN(n) && n >= 0
}, 'Harga harus berupa angka dan tidak negatif')

const itemSchema = z.object({
  name: z.string().trim().min(1, 'Nama barang wajib diisi'),
  code: z.string(),
  unitName: z.string(),
  description: z.string(),
  salesUnitPrice: priceText,
  purchaseUnitPrice: priceText,
})

export interface InventoryItemForForm {
  id: string
  code: string | null
  name: string
  unitName: string | null
  description: string | null
  salesUnitPrice: number | null
  purchaseUnitPrice: number | null
}

export type InventoryItemFormMode = 'create' | 'edit'

// Error validasi dari schema berupa objek { message }, bukan string biasa.
function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return 'Input tidak valid'
}

// Teks kosong jadi null (untuk edit) atau undefined (untuk tambah).
function toPrice(text: string): number | null {
  const t = text.trim()
  return t === '' ? null : Number(t)
}

export function InventoryItemFormDialog({
  businessId,
  open,
  onOpenChange,
  item,
  mode,
}: {
  businessId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  item?: InventoryItemForForm | null
  mode: InventoryItemFormMode
}) {
  const createItem = useCreateInventoryItem(businessId)
  const updateItem = useUpdateInventoryItem(businessId)
  const [serverError, setServerError] = useState<string | null>(null)

  const isEditing = mode === 'edit' && !!item

  const emptyValues = {
    name: '',
    code: '',
    unitName: '',
    description: '',
    salesUnitPrice: '',
    purchaseUnitPrice: '',
  }

  const form = useForm({
    defaultValues: emptyValues,
    validators: { onSubmit: itemSchema },
    onSubmit: async ({ value }) => {
      setServerError(null)
      try {
        if (isEditing) {
          await updateItem.mutateAsync({
            itemId: item.id,
            body: {
              name: value.name.trim(),
              code: value.code.trim() || null,
              unitName: value.unitName.trim() || null,
              description: value.description.trim() || null,
              salesUnitPrice: toPrice(value.salesUnitPrice),
              purchaseUnitPrice: toPrice(value.purchaseUnitPrice),
            },
          })
        } else {
          await createItem.mutateAsync({
            name: value.name.trim(),
            code: value.code.trim() || undefined,
            unitName: value.unitName.trim() || undefined,
            description: value.description.trim() || undefined,
            salesUnitPrice: toPrice(value.salesUnitPrice) ?? undefined,
            purchaseUnitPrice: toPrice(value.purchaseUnitPrice) ?? undefined,
          })
        }
        onOpenChange(false)
      } catch (err) {
        setServerError(getApiErrorMessage(err, 'Gagal menyimpan barang'))
      }
    },
  })

  useEffect(() => {
    if (open) {
      form.reset(
        item
          ? {
              name: item.name,
              code: item.code ?? '',
              unitName: item.unitName ?? '',
              description: item.description ?? '',
              salesUnitPrice: item.salesUnitPrice === null ? '' : String(item.salesUnitPrice),
              purchaseUnitPrice: item.purchaseUnitPrice === null ? '' : String(item.purchaseUnitPrice),
            }
          : emptyValues,
      )
      setServerError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item, mode])

  const title = isEditing ? 'Edit Inventory Item' : 'New Inventory Item'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overflow-x-hidden sm:max-w-lg">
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
          <form.Field name="name">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor={field.name}>Name</Label>
                <Input
                  id={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder="Contoh: Kabel Fiber 100m"
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                )}
              </div>
            )}
          </form.Field>

          <div className="grid grid-cols-2 gap-4">
            <form.Field name="code">
              {(field) => (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={field.name}>Code (opsional)</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="Contoh: FBR-001"
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="unitName">
              {(field) => (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={field.name}>Unit name (opsional)</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="Contoh: roll"
                  />
                </div>
              )}
            </form.Field>
          </div>

          <form.Field name="description">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor={field.name}>Description (opsional)</Label>
                <Input
                  id={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>

          <div className="grid grid-cols-2 gap-4">
            <form.Field name="salesUnitPrice">
              {(field) => (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={field.name}>Sales unit price</Label>
                  <Input
                    id={field.name}
                    type="number"
                    step="any"
                    min="0"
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

            <form.Field name="purchaseUnitPrice">
              {(field) => (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={field.name}>Purchase unit price</Label>
                  <Input
                    id={field.name}
                    type="number"
                    step="any"
                    min="0"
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
                  {isSubmitting ? 'Menyimpan...' : 'Simpan'}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}