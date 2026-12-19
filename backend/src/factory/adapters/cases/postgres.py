from factory.domain.cases import CaseSnapshot


class PgCaseSource:
    def load(self, repo, ref, lock=False):
        row = repo.get("cases", ref, lock)
        documents = tuple(r["kind"] for r in repo.rows("documents", case_id=ref))
        return CaseSnapshot(
            *(row[k] for k in ("id", "alias", "dataset", "version", "contact", "invoice_id", "days")),
            documents,
        )

    def list_due(self, repo, dataset):
        return [row["id"] for row in repo.rows("cases", dataset=dataset)]
