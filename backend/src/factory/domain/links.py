"""Links a person writes in a request. Models read where a link points, never the part after ? or #."""
import re
from urllib.parse import unquote

LINK = re.compile(r"https?://[^\s\"<>“”]+", re.I)
END = ".,;:!?)"
# These open something or name someone. What is left of a link only picks a file, a sheet or a view.
PRIVATE_NAME = re.compile(
    r"token|secret|passw|passcode|pwd|credential|signature|session|cookie|jwt|auth|e-?mail|phone|mobile|cccd|cmnd|"
    r"(?:key|sig|otp)$|^(?:pin|code|sid|tel|sdt|ticket|user|username|login)$", re.I)
PRIVATE_VALUE = re.compile(
    r"\beyJ[\w-]{10,}|\bsk-\w|[\w.+-]+@[\w-]+\.\w|(?<!\w)(?:\+?84|0)\d{9}(?!\w)|"
    r"(?:token|secret|passw\w*|api[-_.]?key|sig|signature|auth\w*)=", re.I)


def swap(text: str, change) -> str:
    """Rewrite every link and leave the punctuation of the sentence around it."""
    def one(match):
        link = match[0].rstrip(END)
        return change(link) + match[0][len(link):]
    return LINK.sub(one, text)


def private(part: str) -> bool:
    name, equals, value = part.partition("=")
    if not equals:
        return bool(re.fullmatch(r"[A-Za-z0-9]{32,}", part) or PRIVATE_VALUE.search(unquote(unquote(part))))
    return bool(PRIVATE_NAME.search(unquote(name)) or PRIVATE_VALUE.search(unquote(unquote(value))))


def tidy(link: str) -> str:
    """The same link without a login, access key or contact detail."""
    link = re.sub(r"^(https?://)[^/?#@]*@", r"\1", link, flags=re.I)
    head = re.match(r"[^?#]*", link)[0]
    result, opener = head, ""
    for mark, part in re.findall(r"([?#&])([^?#&]*)", link[len(head):]):
        opener = mark if mark != "&" else opener
        if part and not private(part):
            result += (opener or "&") + part
            opener = ""
    return result


def short(link: str) -> str:
    return re.match(r"[^?#]*", tidy(link))[0]


def hide(text: str) -> str:
    """The text as a model may read it."""
    return swap(text, short)


class Links:
    """Give each link in a conversation a short form for the model, and put the full one back in the brief.

    Two sheets of one workbook share a short form, so the later one is told apart as `…/edit~2`."""

    def __init__(self, said: list[str]):
        places = {}
        for text in said:
            for match in LINK.findall(text):
                full = tidy(match.rstrip(END))
                found = places.setdefault(short(full), [])
                if full not in found:
                    found.append(full)
        self.full = {}
        for place, found in places.items():
            # A link written without its tail keeps its own form. It must never gain a tail.
            found.sort(key=lambda link: link != place)
            self.full |= {f"{place}~{i}" if i > 1 else place: link for i, link in enumerate(found, 1)}
        self.names = {link: name for name, link in self.full.items()}

    def hide(self, text: str) -> str:
        return swap(text, lambda link: self.names.get(tidy(link)) or short(link))

    def restore(self, text: str) -> str:
        return swap(text, lambda link: self.full.get(link, link))

    def plain(self, text: str) -> str:
        """For replies: the short form alone, without the number."""
        return swap(text, lambda link: short(self.full[link]) if link in self.full else link)
