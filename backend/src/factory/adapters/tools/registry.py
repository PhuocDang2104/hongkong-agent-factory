from factory.domain.errors import require


class LocalToolRegistry:
    columns = {"Invoice No.": "invoice_id", "發票號碼": "invoice_id", "Amount": "amount", "金額": "amount"}

    def invoke(self, name, fields):
        require(name == "normalize_headers@1", "UNAPPROVED_TOOL")
        normalized = [self.columns.get(k) for k in fields]
        require(len(normalized) == 2 and set(normalized) == {"invoice_id", "amount"}, "MANUAL_REVIEW", 422)
        return normalized
