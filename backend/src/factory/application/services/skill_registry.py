"""The same skills and source bindings are used for planning, preview and Factory."""
from typing import get_args

from factory.settings import verified_registers

from factory.adapters.business_skills import playbooks
from factory.adapters.models.scnet_documents import provider_enabled
from factory.application.ports.documents import REPORT_SOURCES, catalog as document_catalog
from factory.application.ports.studio import Native
from factory.domain.intent import manifests, summarize
from factory.domain.sheets import OPERATORS

SKILLS = list(get_args(Native))

# Only data values with a server compiler. A visible node or a valid SupplierConfig
# field alone never makes a control editable by Pip.
TRACKER_PARAMETERS = {
    "minDays": ("filter", "calendar_day", "Retain contracts waiting at least this many days."),
    "limit": ("filter", "row", "Keep at most this many rows after filtering and sorting."),
    "activeOnly": ("filter", None, "Require an active supplier when enabled."),
    "readyOnly": ("filter", None, "Require a contract ready for signature when enabled."),
    "sort": ("filter", None, "Order by longest wait (age) or supplier name (supplier)."),
    "reminderDays": ("gmail", "calendar_day",
                     "Draft reminders for unready filtered contracts waiting at least this many days."),
    "language": ("gmail", None, "Language of internal reminder drafts."),
}
REPORT_PARAMETERS = {
    "reportRules": ("tableReport", None, "Ordered operations on reviewed report columns."),
}

# Describe the operators implemented by Studio's pipeline.ts and aiSkills.ts.
# In particular, a skill identifier like "analyze" alone suggests a much broader capability.
SKILL_GUIDE = {
    "imageInput": "manual Run, PNG/JPEG with local OCR by default, review text before extraction",
    "documentInput": "manual Run, ATOMS reads text PDF, DOCX, XLSX or PPTX. Optional document tools "
                     "only with separate user confirmation per file. Review text before tableReport",
    "textInput": "manual Run, paste or read UTF-8 TXT / CSV and review up to 6000 characters",
    "tableReport": "extract reviewed text into a summary and source-linked rows with user-defined fields",
    "input": "pasted text lines", "x": "sample X posts", "facebook": "sample Facebook posts",
    "apify": "approved synthetic ATOMS tender board or X, Facebook and LinkedIn supplier post snapshots only",
    "linkedin": "sample LinkedIn updates", "rss": "sample feed stories",
    "parse": "normalize pipe-delimited text", "extract": "strip hashtags and extra spaces",
    "vision": "read pre-labelled sample image text", "merge": "concatenate lines, no relational join",
    "unique": "remove repeated lines", "filter": "keyword match only", "limit": "keep first N lines",
    "analyze": "Novelty agent: exclude previously known lines only",
    "model": "demo output formatting for Novelty (brief or topic counts)",
    "hitl": "pause the flow for manual review of its input, no automatic decision",
    "stt": "sample speech transcript", "tts": "voice script preview",
    "conversationSummary": "first distinct sentences in conversation text",
    "ocr": "sample document text", "informationExtraction": "labelled case, invoice and transport fields",
    "documentSummary": "first distinct sentences in document text",
    "vnSocial": "sample trend text", "sentiment": "keyword sentiment labels",
    "smartbotIn": "sample inbound channel text", "smartbotRag": "cited answers from available policies",
    "smartbotReply": "reply draft preview", "smartbotNotify": "notification draft preview",
}

# Virtual capabilities compile to existing sandbox operators with fixed parameters.
MODES = {
    "recordings": ("operation", "@library", "my synthetic call library, recording IDs"),
    "transcribe": ("stt", "@recordings", "Speech to text for recording IDs, returns calls keyed by ID"),
    "postBrief": ("documentSummary", "@posts", "AI Summary per supplier post, preserve source key"),
    "postTone": ("sentiment", "@posts", "AI Sentiment per supplier post"),
    "verifyPosts": ("merge", "@verify-posts", "validate supplier post IDs and source links"),
    "callBrief": ("conversationSummary", "@calls", "AI Summary per call, preserve ID"),
    "callTone": ("sentiment", "@calls", "AI Sentiment per call"),
    "coaching": ("merge", "@rubric", "acknowledgement, ownership, deadline, confirmation per call"),
    "verifyCalls": ("merge", "@verify-calls", "validate transcript, recording ID and format. Reject conflicts. rankCalls cross-checks coaching against verified transcript"),
    "rankSuppliers": ("merge", "@pulse", "keyed join by post path. Group by supplier. 50 + 50*(positive-negative)/(n+2), linked mentions"),
    "rankCalls": ("merge", "@call-rank", "keyed join by call ID, 25 per coaching check, rank 0–100 and suggest practice"),
}
DEPENDENCIES = {
    "rankSuppliers": ["postBrief", "postTone", "verifyPosts"],
    "rankCalls": ["callBrief", "callTone", "verifyCalls", "coaching"],
    "postBrief": ["apify"], "postTone": ["apify"], "verifyPosts": ["apify"],
    "callBrief": ["transcribe"], "callTone": ["transcribe"], "verifyCalls": ["transcribe"],
    "coaching": ["transcribe"], "transcribe": ["recordings"],
    "model": ["analyze"], **{source: ["tableReport"] for source in REPORT_SOURCES},
}
ROW_BOUNDARIES = {
    "register_rows": {"default": "summary", "verified": "typed_rows", "identity": "saved row UUID",
                      "operators": ["=", "!=", "<", "<=", ">", ">="], "actions": ["flag", "filter"],
                      "trigger": "manual", "missing": "separate", "duplicates": "keep",
                      "maxRows": 500, "maxColumns": 14},
    "lines": {"default": "text", "operators": []},
    "report_rows": {"default": "extracted_rows", "operators": []},
}
COMMON = {"operation": "Manual data entry from spec.fields. Table/Board, search, CSV button. Run summarizes by default. "
                       "With acceptance.register, Run compares a numeric column to a confirmed threshold, "
                       "returns individual typed rows with 1/0 flags or filters matches. Connect directly to output.",
          "output": "single terminal",
          "recipe": "ordered line rules. clean removes #, upper/lower, unique, sort, keep/exclude, limit and email",
          "saved": "existing scoped line transformation"}

def dag_skills(input_reports: bool):
    """Operations available to the planner and to the read-only intake check."""
    available = SKILL_GUIDE | {"unique": "dedup by stable post path or call ID for typed inputs, otherwise by normalized line"} | {k: v[2] for k, v in MODES.items()}
    if not input_reports:
        for key in (*REPORT_SOURCES, "tableReport"):
            available.pop(key)
    if input_reports:
        available["tableReport"] = ("Manual Run chooses ONE allowed image, document or text source per run. "
                                    "Review text first. Return up to 20 rows in source order. Verbatim cells, "
                                    "empty when unavailable, one 180-character source excerpt per row, summary.")
    available.update({
        "apify": "board: Case | Reference | Status | Days | Title | Task | Source. "
                 "x/facebook/linkedin/social: keyed supplier post snapshots",
        "merge": "concatenate input lines preserving order and evidence. Reusable in separate graph nodes",
        "hitl": "human inspects incoming rows. Approval passes rows on. Decline blocks all output for revision",
        "filter": "After Apify board, Due this week compares the status column. Otherwise match any comma-separated substring ignoring case and accents",
    })
    if not verified_registers():
        available["operation"] = "Manual entry, search, CSV button and summary totals only. No row flags or numeric filters."
    return COMMON | available


def studio_skills(input_reports: bool):
    return {k: SKILL_GUIDE[k] for k in SKILLS
            if input_reports or k not in (*REPORT_SOURCES, "tableReport")}


def execution_catalog(device=None):
    """Public skill descriptions plus the manifests explicitly shared by this browser profile."""
    recordings = device.recordings if device and device.protocol == 2 else []
    return {
        "recordings": [{"slot": slot, **item.model_dump(exclude={"schema_id", "fingerprint"})}
                       for slot, item in enumerate(recordings, 1)],
        "connectors": {
            "rest": {"code": "text", "service": "text", "acknowledged": "number", "impact": "text"},
            "sheets": {"code": "text", "invoice": "text", "vendor": "text",
                       "amount_kVND": "number", "billed_kVND": "number"},
            "excel": {"code": "text", "rows": "number", "expectedRows": "number",
                      "amount_kVND": "number", "declared_kVND": "number"},
        },
        "browser": {
            "browser.observe": "Read reviewed synthetic excerpts from a user-authorized tab.",
            "browser.inspect": "Inspect labels and visible rows on a destination tab.",
            "browser.navigate": "Switch between granted tabs, scroll, reveal views and reobserve.",
            "browser.edit": "Fill supported editable DOM fields with evidence and approval.",
            "browser.recorded": "Replay a published skill with pinned dynamic column bindings.",
            "browser.verify": "Check the result on the page. No receipt for a remote save.",
        },
    }


def operating_defaults(boundaries):
    """Expose citable facts only for policies the active runtime actually declares."""
    vocabulary = {
        ("trigger", "manual"): ("trigger", "Run on demand"),
        ("missing", "separate"): ("exceptions", "Separate incomplete rows"),
        ("duplicates", "keep"): ("exceptions", "Keep duplicate rows"),
    }
    result = {}
    for mode, spec in boundaries.items():
        for (key, policy), (field, text) in vocabulary.items():
            if spec.get(key) == policy:
                result[f"{mode}.{key}"] = {"field": field, "text": text}
    return result


def capabilities(catalog, input_reports=False, device=None):
    """Only descriptions for the conversation. Planner instructions stay inside Factory."""
    skills = registry(catalog, input_reports, device)
    return {"modes": skills["modes"], "row_boundaries": skills["row_boundaries"],
            "operating_defaults": operating_defaults(skills["row_boundaries"]),
            "effects": manifests(dag_skills(input_reports)),
            "document_tools": skills["execution"]["documents"],
            "tasks": [book["description"] for book in skills["business"].values()],
            "studio": dag_skills(input_reports), "connectors": skills["connectors"],
            "browser_operations": skills["execution"]["browser"],
            "recorded_skills": skills["execution"]["recordings"],
            "connector_fields": skills["execution"]["connectors"],
            "sample_report_defaults": "Read-only ATOMS sample registers. Manual Run. Display a Studio table "
                                      "with record identifiers, relevant comparisons and any exception flags. "
                                      "No scheduled actions, external changes or delivery.",
            "tables": "Filter, sort, join and compute over built-in registers. Missing fields can be separated. "
                      "Custom pure per-row derivations can be written and tested for explicit approval.",
            "review": "HITL gates hold rows until approved. Rejection stops for revision."}


def graph_effects(graph):
    """Only the compiled operators and connections, never sample rows or rule values."""
    return summarize({
        "steps": [{"id": node["id"], "skill": node["data"]["skill"],
                   "operators": [r["op"] for r in (node["data"].get("recipe") or {}).get("steps", [])]}
                  for node in graph["nodes"]],
        "links": [[e["source"], e["target"]] for e in graph["edges"]],
    })


def registry(catalog, input_reports=False, device=None):
    # The DAG compiler itself consumes the mode definitions above.
    from .feasibility import checked_modes
    tables = catalog["tables"]
    skills = catalog["skills"]
    sheet = {k: {"id": skills[k]["id"], "usage": desc}
             for k, desc in OPERATORS.items() if k in skills}
    # The compiler inserts these two steps. A model cannot add its own source or destination.
    for name, usage in (("read", "Read the selected synthetic table"),
                        ("output", "Show the resulting rows in the sandbox")):
        if name in skills:
            sheet[name] = {"id": skills[name]["id"], "usage": usage}
    sheet["partition"] = {"id": "sheet.partition@1", "usage": "Split missing source fields before arithmetic"}
    return {
        "modes": checked_modes(dag_skills(input_reports)),
        "row_boundaries": ROW_BOUNDARIES if verified_registers() else ROW_BOUNDARIES | {
            "register_rows": {"default": "summary", "operators": []}},
        "business": {k: v for k, v in playbooks().items()
                     if set(v["requires"]) <= sheet.keys() and set(v["sources"]) <= tables.keys()},
        "execution": {"studio": studio_skills(input_reports) | {
            name: entry for name, entry in dag_skills(input_reports).items() if name in MODES or name in COMMON
        }, "sheet": sheet, "documents": document_catalog(provider_enabled), **execution_catalog(device)},
        "sources": {k: t["fields"] for k, t in tables.items()},
        "connectors": {**{name: "read_connector: pinned synthetic lookup, read-only"
                          for name in execution_catalog()["connectors"]}, "apify": SKILL_GUIDE["apify"]},
    }
