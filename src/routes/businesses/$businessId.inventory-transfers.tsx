import { createFileRoute } from '@tanstack/react-router'
import { InventoryTransfersPage } from '@/components/inventory-transfers/inventory-transfers-page'

export const Route = createFileRoute('/businesses/$businessId/inventory-transfers')({
  component: RouteComponent,
})

function RouteComponent() {
  const { businessId } = Route.useParams()
  return <InventoryTransfersPage businessId={businessId} />
}