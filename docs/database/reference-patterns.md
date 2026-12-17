# Marketplace database reference patterns

Research date: 2026-09-12. Sources were inspected for architecture principles only; no upstream schema or code was copied.

## Source-derived observations

### Mercur

- Mercur describes a headless, API-first marketplace engine built on Medusa, with separate core, admin, vendor, and storefront applications. Its marketplace layer adds sellers, commissions, payouts, requests, reviews, and multi-vendor flows. ([repository](https://github.com/mercurjs/mercur), [backend architecture](https://docs.mercurjs.com/v1/components/backend))
- Mercur uses modular plugins so optional marketplace capabilities can evolve without editing the underlying commerce core. Its local prerequisites include PostgreSQL and Redis.
- Mercur inherits general catalog, order, payment, shipping, tax, and inventory concepts from Medusa, then adds vendor/marketplace behavior on top.

### Medusa

- Medusa isolates domain modules; cross-module work is coordinated through workflows rather than direct access to another module's internal models. ([module isolation](https://docs.medusajs.com/learn/fundamentals/modules/isolation))
- Its API routes are external boundaries, while validation is performed before route logic. ([API routes](https://docs.medusajs.com/learn/fundamentals/api-routes), [validation](https://docs.medusajs.com/learn/fundamentals/api-routes/validation))
- Workflows compose steps and compensation for consistency across operations, while module services can use database transactions for local atomic work. ([order module](https://docs.medusajs.com/resources/commerce-modules/order), [database operations](https://docs.medusajs.com/learn/fundamentals/modules/db-operations))
- Order versioning preserves historical facts when order details change. ([order versioning](https://docs.medusajs.com/resources/commerce-modules/order/order-versioning))

## CarryLink decisions

- Keep one Next.js modular monolith and one PostgreSQL database, but make trips, requests, orders, identity, and infrastructure explicit conceptual modules.
- Keep HTTP/UI → application service → repository/transaction coordinator → Prisma → PostgreSQL. A server-rendered page calls the service directly.
- Preserve request/trip versions on saved matches and immutable JSON snapshots on orders. Use explicit order physical, financial, and case states.
- Use local database transactions for capacity consistency and outbox rows for future durable effects. External provider calls will occur outside database locks.
- Add only the tables needed for the current foundation and first transaction; add future modules through reviewed migrations when their rules exist.

## Intentionally not adopted

- No Mercur or Medusa runtime, schema, plugin system, vendor organizations, product catalog, cart, warehouse inventory, split orders, commission precedence, or automated payout policy.
- No Redis from Mercur's local stack. CarryLink's approved local direction is PostgreSQL outbox/job records, and this phase does not implement a worker.
- No separate admin/vendor/storefront applications or public database write APIs.
- No workflow framework. A transaction helper and application services are enough for the current bounded proof; durable cross-provider compensation remains future work.
- No copied source files or schema. CarryLink models itinerary capacity, two participants, and custody rather than merchant stock and fulfillment.
