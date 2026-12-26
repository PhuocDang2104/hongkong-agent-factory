"""Links in a request. The person keeps the whole link, a model reads only where it points."""
import pytest

from factory.application.services.workflow_assistant import Question, context, mask_brief
from factory.domain.links import Links, hide, tidy
from factory.domain.projects import PIP_EXCHANGES

WORD = "https://contoso.sharepoint.com/:w:/r/sites/Finance/_layouts/15/Doc.aspx"
FILE = "?sourcedoc=%7B12345678-90AB-4CDE-8F01-23456789ABCD%7D&file=Theo%20doi.docx&action=default"
SHEET = "https://docs.google.com/spreadsheets/d/1TargetFile/edit"


@pytest.mark.parametrize("link", [
    WORD + FILE, SHEET + "#gid=1874509233", SHEET + "?usp=sharing#gid=0&range=B2:E40", SHEET,
    "https://erp.example/orders/12345678901?view=open&id=202612260001#/lines/3", "http://localhost:8080/a?b=c",
])
def test_the_part_that_picks_a_file_or_sheet_stays(link):
    assert tidy(link) == link
    assert mask_brief(f"Mở {link}, rồi chép.") == f"Mở {link}, rồi chép."
    assert hide(f"Mở {link}, rồi chép.") == f"Mở {link.split('?')[0].split('#')[0]}, rồi chép."


@pytest.mark.parametrize("link,kept", [
    ("https://a.example/x?token=abc&gid=5", "https://a.example/x?gid=5"),
    ("https://a.example/x?gid=5&access_token=abc#gid=7", "https://a.example/x?gid=5#gid=7"),
    ("https://a.example/x#access_token=abc&state=1", "https://a.example/x#state=1"),
    ("https://an:secret@a.example/x?id=5", "https://a.example/x?id=5"),
    ("https://a.example/x?X-Amz-Signature=abc&X-Amz-Credential=b", "https://a.example/x"),
    ("https://a.example/x?api%5Fkey=abc&id=5", "https://a.example/x?id=5"),
    ("https://a.example/x?next=https%3A%2F%2Fb.example%2F%3Ftoken%3Dabc&id=5", "https://a.example/x?id=5"),
    ("https://a.example/x?q=0912345678&to=an%40acb.example&id=5", "https://a.example/x?id=5"),
    ("https://a.example/x?0123456789abcdef0123456789abcdef", "https://a.example/x"),
    ("https://a.example/x?v=eyJhbGciOiJIUzI1NiJ9.e30.x", "https://a.example/x"),
])
def test_logins_keys_and_contact_details_never_stay(link, kept):
    assert tidy(link) == kept == tidy(kept)
    assert mask_brief(link) == kept == mask_brief(kept)


def test_every_brief_link_is_one_the_person_wrote():
    one, two = SHEET + "#gid=0", SHEET + "#gid=1874509233"
    links = Links([f"Từ {one} sang {two}.", f"Xem lại {two}"])
    read = links.hide(f"Từ {one} sang {two}.")
    assert read == f"Từ {SHEET} sang {SHEET}~2."
    assert links.restore(read) == f"Từ {one} sang {two}."
    assert links.plain(read) == f"Từ {SHEET} sang {SHEET}."
    other = "https://evil.example/x"
    assert links.restore(f"{other} {SHEET}~3 {SHEET}/copy") == f"{other} {SHEET}~3 {SHEET}/copy"
    # Written without its tail, a link stays that way even when a fuller one points at the same file.
    for said in [[two, SHEET], [SHEET, two]]:
        links = Links(said)
        assert links.restore(links.hide(SHEET)) == SHEET and links.restore(links.hide(two)) == two


def test_mask_brief_still_hides_everything_outside_a_link():
    text = f"Gọi 0912 345 678, an@acb.example, password: abc. Mở {SHEET}#gid=1874509233"
    assert mask_brief(text) == f"Gọi [number], [email], [secret] Mở {SHEET}#gid=1874509233"
    assert mask_brief(mask_brief(text)) == mask_brief(text)


def test_canvas_model_reads_the_short_link_of_a_stored_brief():
    brief = f"Chép từ {WORD}{FILE} sang {SHEET}#gid=1874509233."
    revision = dict(request=brief, spec=dict(title="Chép dòng", fields=[]))
    session = dict(versions=[revision], messages=[dict(role="You", text=brief)] * (PIP_EXCHANGES * 2 + 3))
    canvas = dict(purpose=brief[:240], source=WORD + FILE, output=SHEET + "#gid=1874509233", steps=["Đọc"], links=[])
    question = Question(desk="new", lang="vi", prompt=f"Đổi link thành {SHEET}?id=5", mode="ask", canvas=canvas)
    view = context(question, "procurement", {"session:new": session})
    asked = view.pop("latest_question")
    assert WORD in str(view) and SHEET in str(view) and "memory_summary" in view
    for part in ["sourcedoc", "gid", "1874509233"]:
        assert part not in str(view)
    # What they type now is an instruction, for example a new address for a step.
    assert asked.endswith("?id=5")
