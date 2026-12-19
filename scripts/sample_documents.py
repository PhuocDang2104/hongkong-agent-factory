import json
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas

for ds in ("trade_hk", "loans"):
    path = Path("fixtures", ds, "documents")
    path.mkdir(exist_ok=True)
    for row in json.loads((path.parent / "cases.json").read_text()):
        kinds = row["documents"]
        if row["id"].endswith("1041"):
            kinds.append("transport" if ds == "trade_hk" else "statement")
        for kind in kinds:
            c = Canvas(
                str(path / f"{row['id']}-{kind}.pdf"),
                pagesize=(560, 700),
                invariant=True,
            )
            c.setFillColorRGB(0.06, 0.2, 0.23)
            c.rect(0, 595, 560, 105, fill=1, stroke=0)
            c.setFillColorRGB(0.6, 1, 0.8)
            c.drawString(40, 645, "AI FACTORY    /    SANDBOX    /    " + row["id"])
            c.setFillColorRGB(0.06, 0.2, 0.23)
            c.setFont("Helvetica-Bold", 23)
            c.drawString(40, 530, kind.title() + "   " + row.get("invoice_id", ""))
            c.setFont("Helvetica", 13)
            for i, label in enumerate(
                [
                    kind,
                    "Applicant    " + row["alias"],
                    "Reference    " + row["id"],
                    "Trade Operations   /   Hong Kong",
                    "Synthetic evidence only    -    Page 1 of 1",
                ]
            ):
                c.drawString(40, 470 - i * 60, label)
                c.line(40, 450 - i * 60, 520, 450 - i * 60)
            c.save()
