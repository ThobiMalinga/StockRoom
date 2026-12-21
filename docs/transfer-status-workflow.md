# StockRoom Transfer Status Workflow

## 1. Purpose

Define the allowed transfer statuses and transitions
for moving stock between shops.

## 2. Allowed Transfer Statuses

| Status     | Description                                         |
| ---------- | --------------------------------------------------- |
| DRAFT      | Transfer created but not dispatched.                |
| DISPATCHED | Items have left the source shop and are in transit. |
| RECEIVED   | Destination shop has received the items.            |

## 3. Allowed Status Transitions

DRAFT -> DISPATCHED

DISPATCHED -> RECEIVED

No other status transitions are allowed.

## 4. Stock In Transit

- Stock in transit is displayed when a transfer is DISPATCHED.
- The in-transit quantity equals the dispatched quantity
  minus any quantity already received.
- When the transfer is received, the in-transit quantity
  decreases by the received quantity.

## 5. API Validation

- Receiving a transfer that was never dispatched must return an error.
- A received transfer cannot be dispatched again.
- Invalid status transitions must be rejected by the API.

## 6. Database Changes

Add a TransferStatus enum in Prisma:

- DRAFT
- DISPATCHED
- RECEIVED

Add a status field to the Transfer model.
Default status: DRAFT.
