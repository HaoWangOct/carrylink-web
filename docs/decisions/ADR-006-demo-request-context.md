# 006: Request-time defaults for the marketplace demo

- Status: Accepted for the public showcase only.
- Date: 2026-12-15
- Author: Implementation Engineer
- Decision authority: Project owner for release
- Approval evidence: On December 15, 2026 the project owner explicitly requested publication of the reviewed demo changes through GitHub, merge to main, Vercel deployment and live verification. Real service policies remain pending.
- Related task, research, and architecture: [December record](../progress/2026-12-15-demo-journeys.md), [mock interactions](ADR-002-frontend-mock-interactions.md), [account boundary](ADR-003-account-onboarding.md), [showcase hosting](ADR-005-showcase-hosting.md)
- Supersedes / superseded by: None. ADR-005 records the November release.

## Context and constraints

The November showcase used September fixtures. Public visitors could also enter an account flow that is deliberately disabled on the hosted site. A hard reload resets marketplace state. First paint, hydration and client navigation must agree on the dates and available entry points.

## Options considered

Changing the fixed dates periodically would require more releases. A browser clock could differ from the server at hydration. Probing the account endpoint from public navigation would add an expected 503 on every new visit.

## Decision

Use the existing App Router root layout to pass the server's UTC calendar date and a local-demo UI flag to separate client contexts. The first sample departure is three days later. Keep the original day offsets and hold the generated samples in memory until reload. Honor explicit URL search dates. Only show account navigation on a loopback host in demo mode. The API independently enforces the host, origin and adapter checks.

## Consequences

The root layout reads request headers, so pages using it render dynamically. This trades static page caching for consistent request-time defaults. The demo requires no new persistent state or external service. A shared URL reproduces search inputs, while the available fixtures may differ on a later day. Reverting the layout and fixture changes restores the previous behavior.

## Human approval requirements

The calendar offsets and form limits serve the demonstration only. Live time zones, publication deadlines, identity and transaction policies still require the [recorded human decisions](../architecture/architecture.md#human-decision-gates). No new provider or production setting was approved.

## Validation and follow-up

Verify server-rendered output without JavaScript, in-session dates, URL overrides, trip and request journeys, and local and disabled account modes. See the [test results](../progress/2026-12-15-demo-journeys.md#tests). Review hosting impact and repeat guest checks on a preview deployment before release.
