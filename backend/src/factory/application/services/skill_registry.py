"""The same skills and source bindings are used for planning, preview and Factory."""
from typing import get_args

from factory.adapters.business_skills import playbooks
from factory.application.ports.studio import Native
from factory.domain.sheets import OPERATORS

SKILLS = list(get_args(Native))

# Describe the operators implemented by Studio's pipeline.ts and vnptSkills.ts.
# In particular, a skill identifier like "analyze" alone suggests a much broader capability.
SKILL_GUIDE = {
    "imageInput": "manual Run, local OCR for one synthetic PNG/JPEG, review text before extraction",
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

def studio_skills(input_reports: bool):
    return {k: SKILL_GUIDE[k] for k in SKILLS
            if input_reports or k not in ("imageInput", "textInput", "tableReport")}


def capabilities(catalog, input_reports=False):
    """Only descriptions for the conversation. Planner instructions stay inside Factory."""
    skills = registry(catalog, input_reports)
    return {"tasks": [book["description"] for book in skills["business"].values()],
            "studio": list(skills["execution"]["studio"].values()), "connectors": skills["connectors"]}


def registry(catalog, input_reports=False):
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
        "business": {k: v for k, v in playbooks().items()
                     if set(v["requires"]) <= sheet.keys() and set(v["sources"]) <= tables.keys()},
        "execution": {"studio": studio_skills(input_reports), "sheet": sheet},
        "sources": {k: t["fields"] for k, t in tables.items()},
        "connectors": {"rest": "read_connector: sample preview only",
                       "sheets": "read_connector: sample preview only",
                       "excel": "read_connector: sample preview only",
                       "apify": SKILL_GUIDE["apify"]},
    }
