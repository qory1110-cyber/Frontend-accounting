import { useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useCreateInventoryLocation, useUpdateInventoryLocation } from '@/hooks/use-inventory-locations'
import { getApiErrorMessage } from '@/lib/errors'

const locationSchema = z.object({
  name: z.string().trim().min(1, 'Nama lokasi wajib diisi'),
  code: z.string(),
})

export interface InventoryLocationForForm {
  id: string
  code: string | null
  name: string
  isDefault: boolean
}

export type InventoryLocationFormMode = 'create' | 'edit'

// Error validasi dari schema berupa objek { message }, bukan string biasa.
function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return 'Input tidak valid'
}

export function InventoryLocationFormDialog({
  businessId,
  open,
  onOpenChange,
  location,
  mode,
}: {
  businessId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  location?: InventoryLocationForForm | null
  mode: InventoryLocationFormMode
}) {
  const createLocation = useCreateInventoryLocation(businessId)
  const updateLocation = useUpdateInventoryLocation(businessId)
  const [serverError, setServerError] = useState<string | null>(null)

  const isEditing = mode === 'edit' && !!location
  const emptyValues = { name: '', code: '' }

  const form = useForm({
    defaultValues: emptyValues,
    validators: { onSubmit: locationSchema },
    onSubmit: async ({ value }) => {
      setServerError(null)
      try {
        if (isEditing) {
          await updateLocation.mutateAsync({
            locationId: location.id,
            body: { name: value.name.trim(), code: value.code.trim() || null },
          })
        } else {
          await createLocation.mutateAsync({
            name: value.name.trim(),
            code: value.code.trim() || undefined,
          })
        }
        onOpenChange(false)
      } catch (err) {
        setServerError(getApiErrorMessage(err, 'Gagal menyimpan lokasi persediaan'))
      }
    },
  })

  useEffect(() => {
    if (open) {
      form.reset(location ? { name: location.name, code: location.code ?? '' } : emptyValues)
      setServerError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, location, mode])

  const title = isEditing ? 'Edit Inventory Location' : 'New Inventory Location'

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
                  placeholder="Contoh: Gudang Jakarta"
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                )}
              </div>
            )}
          </form.Field>

          <form.Field name="code">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor={field.name}>Code (opsional)</Label>
                <Input
                  id={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder="Contoh: GDG-01"
                />
              </div>
            )}
          </form.Field>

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