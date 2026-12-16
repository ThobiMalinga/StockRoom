# Decision log

## D-001: Part receipts and over-receipt on purchase orders

**Date:** 16 December 2026
**Decided by:** <Thobile Malinga>
**Status:** Built, with two points to confirm with the client (see below)

### Source
Greenkettle BRD v1.0, section 7.4 Receiving:
- R14: a purchase order has a supplier, a site and item lines.
- R15: stock is received against a PO in one or more deliveries; part delivery is normal.
- R16: receiving more than was ordered is not allowed. The warehouse manager preferred a warning, and the Operations Head decided "not allowed".
- R17: batch number and expiry are compulsory on every received line.

Related: R9 and R10 (stock changes only through recorded transactions that cannot be edited), R13 (simultaneous users must not lose entries), Annexure A.2 (another company's record returns "not found"), acceptance test 5 (a receipt beyond the ordered quantity is refused).

### Rule
A purchase order line can be received in any number of deliveries. Every delivery must carry a batch number and an expiry date. The total received on a line may never exceed the quantity ordered. A delivery that would take it over is refused in full, with an error and not a warning. Open quantity is always ordered minus received.

### How it is built
- Ordered and received quantities are on the PO line, because one PO has several item lines.
- Each delivery is its own receipt record plus one stock movement. Nothing is overwritten.
- The over-receipt check is one atomic database update, so two simultaneous receipts cannot both pass. A database CHECK constraint backs it up.

### Assumptions to confirm with the client
1. Quantities are stored in the smallest unit (BRD rule 1). It is not yet confirmed whether the ordered quantity on a PO is entered in packs or units.
2. A delivery that exceeds the open quantity is rejected entirely. The BRD does not say whether the system should accept up to the open quantity instead.

### Known gap
R10 says each movement shows batch, type and reason. The movements table does not hold these yet, so batch and expiry are stored on the receipt record for now.