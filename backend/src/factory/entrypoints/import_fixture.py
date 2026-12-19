import sys
from factory.bootstrap import Factory
from factory.domain.errors import require
from .seed import read_pdf

if __name__ == "__main__":
    f = Factory()
    require(f.config.qa)
    ds = sys.argv[1]
    ref, kind = {"trade_hk": ("TF-1041", "transport"), "loans": ("LN-1041", "statement")}[ds]
    raw = read_pdf(ds, ref, kind)
    with f.uow() as db:
        f.add_document.execute(db, "importer", ref, kind, raw)
