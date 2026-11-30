import { createFileRoute } from '@tanstack/react-router'
import { InventoryItemsPage } from '@/components/inventory-items/inventory-items-page'

export const Route = createFileRoute('/businesses/$businessId/inventory-items')({
  component: RouteComponent,
})

function RouteComponent() {
  const { businessId } = Route.useParams()
  return <InventoryItemsPage businessId={businessId} />
}