from hashlib import sha256
from factory.domain.errors import require


class PgArtifactStore:
    def put(self, repo, cr, kind, value, provenance):
        data = value.encode()
        return repo.add(
            "artifacts",
            case_run_id=cr["id"],
            agent_id="muc" if kind == "checklist" else "bong",
            content=data,
            digest=sha256(data).hexdigest(),
            case_version=cr["case_version"],
            kind=kind,
            provenance=provenance,
        )["id"]

    def get(self, repo, artifact_id, source=False):
        row = repo.get("documents" if source else "artifacts", artifact_id)
        require(sha256(row["content"]).hexdigest() == row["digest"], "DIGEST_MISMATCH", 409)
        return row["content"]
