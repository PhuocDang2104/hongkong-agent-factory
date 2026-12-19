from dataclasses import dataclass

REQUIRED = {"trade_hk": ("invoice", "transport"), "loans": ("application", "statement"), "invoices": ()}


@dataclass(frozen=True)
class CaseSnapshot:
    id: str
    alias: str
    dataset: str
    version: int
    contact: bool
    invoice_id: str | None
    days: int
    documents: tuple[str, ...]

    def missing(self, required=None):
        return [k for k in (required or REQUIRED[self.dataset]) if k not in self.documents]

    def reminder(self, missing):
        names = {
            "invoice": "commercial invoice",
            "transport": "transport document",
            "statement": "bank statement",
            "application": "loan application",
        }
        number = (
            f"We received invoice {self.invoice_id}. "
            if self.invoice_id and "invoice" in self.documents
            else ""
        )
        product = "shipment" if self.dataset == "trade_hk" else "application"
        labels = " and ".join(names[k] for k in missing)
        return f"{number}Please provide the {labels} for this {product} through the agreed channel, quoting {self.id}."
