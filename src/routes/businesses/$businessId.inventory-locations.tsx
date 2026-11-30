import { createFileRoute } from '@tanstack/react-router'
import { InventoryLocationsPage } from '@/components/inventory-locations/inventory-locations-page'

export const Route = createFileRoute('/businesses/$businessId/inventory-locations')({
  component: RouteComponent,
})

function RouteComponent() {
  const { businessId } = Route.useParams()
  return <InventoryLocationsPage businessId={businessId} />
}