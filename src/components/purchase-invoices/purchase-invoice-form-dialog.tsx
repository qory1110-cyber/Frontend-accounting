import { useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Plus, Trash2 } from 'lucide-react'
import { useCreatePurchaseInvoice, useUpdatePurchaseInvoice } from '@/hooks/use-purchase-invoices'
import { useSuppliers } from '@/hooks/use-suppliers'
import { useChartOfAccounts, useRecentChartOfAccounts } from '@/hooks/use-chart-of-accounts'
import { getApiErrorMessage } from '@/lib/errors'
import { Combobox } from '@/components/ui/combobox'
import { useRecentSuppliers } from '@/hooks/use-suppliers'
import { useProjects } from '@/hooks/use-projects'
import { useInventoryItems } from '@/hooks/use-inventory-items'

// Baris harus punya barang atau akun. Baris berbarang memakai akun Persediaan
// secara otomatis (diputuskan backend).
const lineSchema = z
  .object({
    purchaseOrderLineId: z.string().optional(),
    projectId: z.string().optional(),
    inventoryItemId: z.string().optional(),
    accountId: z.string(),
    qty: z.number().positive('Qty harus > 0'),
    unitPrice: z.number().min(0, 'Tidak boleh negatif'),
  })
  .refine((l) => !!l.inventoryItemId || !!l.accountId, {
    message: 'Pilih barang atau akun',
    path: ['accountId'],
  })

const invoiceSchema = z.object({
  purchaseOrderId: z.string().optional(),
  supplierId: z.string().min(1, 'Pilih pemasok'),
  issueDate: z.string().min(1, 'Wajib diisi'),
  dueDate: z.string(),
  reference: z.string(),
  description: z.string(),
  lines: z.array(lineSchema).min(1, 'Minimal 1 baris rincian'),
})

type InvoiceFormValues = z.infer<typeof invoiceSchema>

// Error validasi dari schema berupa objek { message }, bukan string biasa.
function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return 'Input tidak valid'
}

// Purchase Order sumber untuk fitur "Copy to Purchase Invoice".
export interface SourceOrder {
  id: string
  reference: string | null
  supplierId: string
  lines: { id: string; accountId: string; qty: string; unitPrice: string; qtyInvoiced: number }[]
}

interface EditingInvoice {
  id: string
  purchaseOrderId?: string | null
  purchaseOrderReference?: string | null
  supplierId: string
  issueDate: string
  dueDate: string | null
  reference: string | null
  description: string | null
  lines: {
    purchaseOrderLineId?: string | null
    projectId?: string | null
    inventoryItemId?: string | null
    accountId: string
    qty: string
    unitPrice: string
  }[]
}

export function PurchaseInvoiceFormDialog({
  businessId,
  open,
  onOpenChange,
  editingInvoice,
  sourceOrder,
}: {
  businessId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  editingInvoice?: EditingInvoice | null
  sourceOrder?: SourceOrder | null
}) {
  const createInvoice = useCreatePurchaseInvoice(businessId)
  const updateInvoice = useUpdatePurchaseInvoice(businessId)
  const { data: suppliersData } = useSuppliers(businessId, 1, 100)
  const suppliers = suppliersData?.data
  const { data: recentSuppliers } = useRecentSuppliers(businessId)
  const { data: accounts } = useChartOfAccounts(businessId)
  const { data: recentExpenseAccounts } = useRecentChartOfAccounts(businessId, 'Expense')
  const { data: projectsData } = useProjects(businessId, 1, 100, { status: 'active' })
  const projectOptions = (projectsData?.data ?? []).map((p) => ({
    id: p.id,
    label: p.code ? `${p.code} - ${p.name}` : p.name,
  }))
  const { data: itemsData } = useInventoryItems(businessId, 1, 100)
  const items = itemsData?.data ?? []
  const itemOptions = items.map((i) => ({ id: i.id, label: i.code ? `${i.code} - ${i.name}` : i.name }))
  const itemById = new Map(items.map((i) => [i.id, i]))
  const [serverError, setServerError] = useState<string | null>(null)
  const isEditing = !!editingInvoice
  const isLinked = !!(sourceOrder || editingInvoice?.purchaseOrderId)
  const linkedReference = sourceOrder ? sourceOrder.reference : (editingInvoice?.purchaseOrderReference ?? null)

  // Pemasok/akun yang sedang dipakai draft ini tetap ditampilkan walau sudah di-nonaktifkan,
  // supaya nilainya tidak "hilang" dari pilihan saat edit.
  const selectableSuppliers = (suppliers ?? []).filter(
    (s) => s.isActive || s.id === editingInvoice?.supplierId,
  )
  const usedAccountIds = new Set(editingInvoice?.lines.map((l) => l.accountId))
  const expenseAccounts = (accounts ?? []).filter(
    (a) => a.category === 'Expense' && (a.isActive || usedAccountIds.has(a.id)),
  )

  const emptyLine = { accountId: '', qty: 1, unitPrice: 0 }

  const emptyValues: InvoiceFormValues = {
    purchaseOrderId: undefined,
    supplierId: '',
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    reference: '',
    description: '',
    lines: [emptyLine],
  }

  const form = useForm({
    defaultValues: emptyValues,
    validators: { onSubmit: invoiceSchema },
    onSubmit: async ({ value }) => {
      setServerError(null)
      const payload = {
        ...value,
        purchaseOrderId: value.purchaseOrderId || undefined,
        dueDate: value.dueDate || undefined,
        reference: value.reference || undefined,
        description: value.description || undefined,
        lines: value.lines.map((l) => ({
          purchaseOrderLineId: l.purchaseOrderLineId || undefined,
          projectId: l.projectId || undefined,
          inventoryItemId: l.inventoryItemId || undefined,
          // Baris berbarang: akun diputuskan backend (Persediaan).
          accountId: l.inventoryItemId ? undefined : l.accountId || undefined,
          qty: l.qty,
          unitPrice: l.unitPrice,
        })),
      }
      try {
        if (isEditing) {
          await updateInvoice.mutateAsync({ purchaseInvoiceId: editingInvoice.id, ...payload })
        } else {
          await createInvoice.mutateAsync(payload)
        }
        onOpenChange(false)
      } catch (err) {
        setServerError(getApiErrorMessage(err, isEditing ? 'Gagal menyimpan perubahan' : 'Gagal membuat faktur'))
      }
    },
  })

  useEffect(() => {
    if (open) {
      form.reset(
        editingInvoice
          ? {
              purchaseOrderId: editingInvoice.purchaseOrderId ?? undefined,
              supplierId: editingInvoice.supplierId,
              issueDate: editingInvoice.issueDate,
              dueDate: editingInvoice.dueDate ?? '',
              reference: editingInvoice.reference ?? '',
              description: editingInvoice.description ?? '',
              lines: editingInvoice.lines.map((l) => ({
                purchaseOrderLineId: l.purchaseOrderLineId ?? undefined,
                projectId: l.projectId ?? undefined,
                inventoryItemId: l.inventoryItemId ?? undefined,
                // Baris berbarang: akun otomatis, jadi tidak dimuat ke pilihan akun.
                accountId: l.inventoryItemId ? '' : l.accountId,
                qty: Number(l.qty),
                unitPrice: Number(l.unitPrice),
              })),
            }
          : sourceOrder
            ? {
                ...emptyValues,
                purchaseOrderId: sourceOrder.id,
                supplierId: sourceOrder.supplierId,
                // Hanya baris yang masih ada sisanya; Qty diisi sisa yang belum difakturkan.
                lines: sourceOrder.lines
                  .filter((l) => Number(l.qty) - l.qtyInvoiced > 0)
                  .map((l) => ({
                    purchaseOrderLineId: l.id,
                    accountId: l.accountId,
                    qty: Number(l.qty) - l.qtyInvoiced,
                    unitPrice: Number(l.unitPrice),
                  })),
              }
            : emptyValues,
      )
      setServerError(null)
    }
  }, [open, editingInvoice, sourceOrder])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overflow-x-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Faktur Pembelian (Draft)' : 'Faktur Pembelian Baru'}</DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            form.handleSubmit()
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          {isLinked && (
            <Alert>
              <AlertDescription>
                Faktur ini ditautkan ke Purchase Order{linkedReference ? ` ${linkedReference}` : ''}. Pemasok harus tetap
                sama dengan pemasok PO. {sourceOrder && 'Qty terisi dari sisa yang belum difakturkan.'}
              </AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-4">
            <form.Field name="issueDate">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={field.name}>Issue Date</Label>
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

            <form.Field name="dueDate">
              {(field) => (
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={field.name}>Due Date (opsional)</Label>
                  <Input
                    id={field.name}
                    type="date"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </div>
              )}
            </form.Field>
          </div>

          <form.Field name="supplierId">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label>Supplier</Label>
                <Combobox
                  value={field.state.value}
                  onValueChange={(v) => field.handleChange(v)}
                  recentOptions={(recentSuppliers ?? [])
                    .filter((s) => s.isActive || s.id === editingInvoice?.supplierId)
                    .map((s) => ({ id: s.id, label: s.code ? `${s.code} - ${s.name}` : s.name }))}
                  searchOptions={selectableSuppliers.map((s) => ({
                    id: s.id,
                    label: s.code ? `${s.code} - ${s.name}` : s.name,
                  }))}
                  placeholder="Pilih pemasok"
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                )}
              </div>
            )}
          </form.Field>

          <form.Field name="reference">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor={field.name}>Reference (opsional)</Label>
                <Input
                  id={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder="PINV/2026/09/001"
                />
              </div>
            )}
          </form.Field>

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
                            <div className="flex items-center justify-between">
                              <Label>Item (opsional)</Label>
                              {field.state.value && (
                                <button
                                  type="button"
                                  className="text-xs text-muted-foreground hover:text-foreground"
                                  onClick={() => field.handleChange(undefined)}
                                >
                                  ✕ Hapus
                                </button>
                              )}
                            </div>
                            <Combobox
                              value={field.state.value ?? ''}
                              onValueChange={(v) => {
                                field.handleChange(v || undefined)
                                if (v) {
                                  // Akun otomatis Persediaan, jadi pilihan akun lama dikosongkan.
                                  form.setFieldValue(`lines[${index}].accountId`, '')
                                  // Harga satuan masih 0: isi dengan harga beli bawaan barang.
                                  const price = itemById.get(v)?.purchaseUnitPrice
                                  const currentPrice = Number(form.getFieldValue(`lines[${index}].unitPrice`) ?? 0)
                                  if (price != null && currentPrice === 0) {
                                    form.setFieldValue(`lines[${index}].unitPrice`, price)
                                  }
                                }
                              }}
                              recentOptions={itemOptions}
                              searchOptions={itemOptions}
                              placeholder="Pilih barang"
                            />
                          </div>
                        )}
                      </form.Field>

                      <form.Subscribe selector={(state) => state.values.lines[index]?.inventoryItemId}>
                        {(itemId) =>
                          itemId ? (
                            <div className="flex min-w-45 flex-1 flex-col gap-2">
                              <Label>Account</Label>
                              <div className="flex h-9 items-center rounded-md border bg-muted/30 px-3 text-sm text-muted-foreground">
                                Persediaan (otomatis)
                              </div>
                            </div>
                          ) : (
                            <form.Field name={`lines[${index}].accountId`}>
                              {(field) => (
                                <div className="flex min-w-45 flex-1 flex-col gap-2">
                                  <Label>Account</Label>
                                  <Combobox
                                    value={field.state.value}
                                    onValueChange={(v) => field.handleChange(v)}
                                    recentOptions={(recentExpenseAccounts ?? [])
                                      .filter((a) => a.isActive || usedAccountIds.has(a.id))
                                      .map((a) => ({ id: a.id, label: `${a.code} - ${a.name}` }))}
                                    searchOptions={expenseAccounts.map((a) => ({
                                      id: a.id,
                                      label: `${a.code} - ${a.name}`,
                                    }))}
                                    placeholder="Akun Expense"
                                  />
                                  {field.state.meta.errors.length > 0 && (
                                    <p className="text-xs text-destructive">{errorText(field.state.meta.errors[0])}</p>
                                  )}
                                </div>
                              )}
                            </form.Field>
                          )
                        }
                      </form.Subscribe>

                      <form.Field name={`lines[${index}].projectId`}>
                        {(field) => (
                          <div className="flex min-w-45 flex-1 flex-col gap-2">
                            <div className="flex items-center justify-between">
                              <Label>Proyek (opsional)</Label>
                              {field.state.value && (
                                <button
                                  type="button"
                                  className="text-xs text-muted-foreground hover:text-foreground"
                                  onClick={() => field.handleChange(undefined)}
                                >
                                  ✕ Hapus
                                </button>
                              )}
                            </div>
                            <Combobox
                              value={field.state.value ?? ''}
                              onValueChange={(v) => field.handleChange(v || undefined)}
                              recentOptions={projectOptions}
                              searchOptions={projectOptions}
                              placeholder="Tanpa proyek"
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

                      <form.Field name={`lines[${index}].unitPrice`}>
                        {(field) => (
                          <div className="flex w-36 flex-col gap-2">
                            <Label>Unit Price</Label>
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
                    onClick={() => linesField.pushValue({ ...emptyLine })}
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
                  {isSubmitting ? 'Menyimpan...' : isEditing ? 'Simpan Draft' : 'Buat Faktur (Draft)'}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}