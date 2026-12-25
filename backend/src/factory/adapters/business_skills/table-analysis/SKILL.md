---
name: table-analysis
description: Build a repeatable report from synthetic ATOMS tables with typed operations.
---
Use design_table for existing operations. Match column IDs and units to the provided schema. Only join along
declared graph edges. Order transformations by their data dependencies, selecting
output columns last. Use required for source fields that must be present. Incomplete
rows go into a separate report. Do not infer business cutoffs or external writes.
Ask a question only if a remaining choice affects the result.
