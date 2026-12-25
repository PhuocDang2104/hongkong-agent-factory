---
name: invoice-reconciliation
description: Compare invoice and purchase order totals in the synthetic procurement register.
---
Use prepare_table with source orders. Each record already pairs code (PO) with invoice.
Use billed (invoice VND) and amount (PO VND) as required fields. Separate incomplete
rows before computing. Missing money is never zero. Amount zero is a valid number.
Unless the user wants the reverse sign, compute ["billed","-","$amount","delta"].
For mismatches filter ["delta","!=","0"]. Select the columns requested, e.g.
["code","invoice","billed","amount","delta"]. Do not add vendor checks or other
policies. Never replace these totals with batches, keyword filters or manual entry.
A fully specified request requires no extra question. The tool tests the plan first.
