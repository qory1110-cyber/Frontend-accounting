import { createFileRoute } from '@tanstack/react-router'
import { InventoryWriteOffsPage } from '@/components/inventory-write-offs/inventory-write-offs-page'

export const Route = createFileRoute('/businesses/$businessId/inventory-write-offs')({
  component: RouteComponent,
})

function RouteComponent() {
  const { businessId } = Route.useParams()
  return <InventoryWriteOffsPage businessId={businessId} />
}