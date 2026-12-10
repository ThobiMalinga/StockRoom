# StockRoom Design Document

Status: Draft
Goal: approved by day 7
Scope: company-scoped schema and the immutable movement ledger

## 1. Main tables

| Table | Purpose |
|---|---|
| companies | A tenant; every other record belongs to exactly one company. |
| sites | A physical place (warehouse, store) that a company operates. |
| locations | A specific spot inside a site, such as a shelf, bin or room. |
| staff | A person who works for a company and records stock activity. |
| items | A product or SKU that a company keeps in stock. |
| movements | An append-only record of every stock change: item, quantity, from/to location, staff, time. |

## 2. Company-scoped schema

_To be written._

## 3. Immutable movement ledger

_To be written._

## 4. Open questions

_To be written._