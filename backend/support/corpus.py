"""Download central Acts from India Code and split them into chapters and sections.

Run `python -m backend.support.corpus` to rebuild backend/corpus/statutes.json.
The parsed file is committed so that ingestion does not depend on the PDFs.
"""
import hashlib
import io
import json
import re
import urllib.request
from datetime import date
from pathlib import Path

CORPUS_PATH = Path(__file__).resolve().parent.parent / "corpus" / "statutes.json"
BITSTREAM = "https://indiacode.gov.in/server/api/core/bitstreams/{}/content"

# `only` limits an Act to the listed sections.
ACTS = [
    {"id": "bns", "short": "BNS", "title": "Bharatiya Nyaya Sanhita, 2023",
     "bitstream": "8007a80e-259b-429d-9ca4-1a2f474b5000"},
    {"id": "bnss", "short": "BNSS", "title": "Bharatiya Nagarik Suraksha Sanhita, 2023",
     "bitstream": "c657bce9-5e34-45f7-99d1-44ff288d93ee"},
    {"id": "dv", "short": "DV Act", "title": "Protection of Women from Domestic Violence Act, 2005",
     "bitstream": "d19407a8-9771-45cb-8d92-40eb91c601fd"},
    {"id": "posh", "short": "POSH Act",
     "title": "Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013",
     "bitstream": "2a5ab29a-5f3e-4893-803e-a29aba53f640"},
    {"id": "dpa", "short": "Dowry Act", "title": "Dowry Prohibition Act, 1961",
     "bitstream": "e3cea882-247c-435c-a2a6-c56818c4ea16"},
    {"id": "irwa", "short": "IRW Act", "title": "Indecent Representation of Women (Prohibition) Act, 1986",
     "bitstream": "ed6efabc-d09a-4ffb-8174-53d14092251a"},
    # The Maternity Benefit Act, 1961 was replaced by Chapter VI of this Code on 21 November 2025.
    {"id": "ss", "short": "Social Security Code", "title": "Code on Social Security, 2020 (maternity benefit)",
     "bitstream": "0d5654a4-6119-4ef2-98d5-2a2fecd979dc", "only": [str(n) for n in range(59, 73)]},
    {"id": "it", "short": "IT Act", "title": "Information Technology Act, 2000",
     "bitstream": "770a7d02-48f2-4274-bab9-10d0f48ee264", "only": ["66E", "67", "67A", "67B"]},
]

HEADER = re.compile(r"^\s*(?:\d{1,2}\s?\[\s*)?(\d{1,3})([A-Z]{0,2})\s?\.\s*(?=\S)")
CHAPTER = re.compile(r"^\s*CHAPTER\s*([IVXL]+[A-Z]?)\s*$")
FOOTNOTE = re.compile(
    r"^\s*\d{1,2}\s?\.\s*(Subs\.|Ins\.|Omitted|Added|The words?\b|Vide\b|Rep\.|Certain words|Clause \(|"
    r"Sub-section \(|Now\b|Earlier\b|Section \d+[A-Z]? (omitted|renumbered|ins)|w\.e\.f|"
    r"\d{1,2}(st|nd|rd|th)\s+[A-Z][a-z]+|[A-Z][a-z]+ \d{1,2}(st|nd|rd|th)?, \d{4})")


def clean_page(text):
    """Drop watermarks, page numbers and the footnote block at the foot of a page."""
    lines = []
    for line in text.splitlines():
        if FOOTNOTE.match(line):
            break
        stripped = line.strip()
        if stripped.lower() in {"indiacode", "sections"} or re.fullmatch(r"\d{1,3}|_+|—+", stripped):
            continue
        lines.append(line.rstrip())
    return lines


def tidy(lines):
    text = " ".join(line.strip() for line in lines if line.strip())
    text = re.sub(r"\s+", " ", text)
    # Amendment markers such as "2[or any time]" and "3 * * *".
    text = re.sub(r"\b\d{1,2}\s?\[", "", text).replace("]", "").replace("[", "")
    text = re.sub(r"\s+([,.;:])", r"\1", text)
    return text.strip()


def follows(number, suffix, previous):
    last_number, last_suffix = previous
    if number == last_number:
        return bool(suffix) and suffix > last_suffix
    return number == last_number + 1


def parse_sections(pages):
    """Return [{number, heading, chapter, chapter_title, text, page}] from page texts."""
    lines = [(page_no, line) for page_no, page in enumerate(pages, 1) for line in clean_page(page)]
    enacted = [i for i, (_, line) in enumerate(lines) if re.search(r"enacted\s+by\s+Parliament", line, re.I)]
    if enacted:
        # The arrangement of sections and the preamble come before the enacting formula.
        chapter_before = [i for i in range(max(0, enacted[-1] - 6), enacted[-1]) if CHAPTER.match(lines[i][1])]
        lines = lines[chapter_before[0] if chapter_before else enacted[-1] + 1:]
    sections, current, previous = [], None, (0, "")
    chapter, chapter_title, titling = None, "", False
    for page_no, line in lines:
        if "STATEMENT OF OBJECTS" in line.upper() and len(sections) > 3:
            break
        heading = CHAPTER.match(line)
        if heading:
            chapter, chapter_title, titling, current = heading.group(1), "", True, None
            continue
        if re.match(r"^\s*(THE\s+)?(FIRST\s+|SECOND\s+)?SCHEDULE\b", line) and len(sections) > 3:
            break
        match = HEADER.match(line)
        if match:
            number, suffix = int(match.group(1)), match.group(2)
            # An omitted section can leave a gap; require a heading dash so list items do not count.
            gap = number - previous[0] in (2, 3) and re.search(r"[—–]|\.\s?-", line)
            if follows(number, suffix, previous) or gap:
                previous = (number, suffix)
                current = {"number": f"{number}{suffix}", "chapter": chapter, "chapter_title": tidy([chapter_title]),
                           "lines": [line[match.end():]], "page": page_no}
                sections.append(current)
                titling = False
                continue
            if current and (number, suffix) == previous and len(tidy(current["lines"])) < 200:
                # Some PDFs print the heading on its own line and then repeat it before the text.
                current["lines"] = [line[match.end():]]
                continue
        if titling and line.strip() and line.strip() == line.strip().upper():
            chapter_title += " " + line.strip()
            continue
        if current is not None:
            current["lines"].append(line)
    for section in sections:
        body = tidy(section.pop("lines"))
        split = re.search(r"\s?\.?\s?[—–]|\.\s?-", body[:250])
        if split:
            section["heading"], section["text"] = body[:split.start()].strip(" .“”\""), body[split.end():].strip()
        else:
            section["heading"], section["text"] = body.split(". ")[0][:150], body
    return sections


def read_pages(data):
    from pypdf import PdfReader
    return [page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages]


def build():
    corpus = {"retrieved_at": date.today().isoformat(), "acts": []}
    for act in ACTS:
        url = BITSTREAM.format(act["bitstream"])
        data = urllib.request.urlopen(url, timeout=180).read()
        sections = parse_sections(read_pages(data))
        if "only" in act:
            sections = [s for s in sections if s["number"] in act["only"]]
        corpus["acts"].append({"id": act["id"], "short": act["short"], "title": act["title"], "source_url": url,
                               "sha256": hashlib.sha256(data).hexdigest(), "sections": sections})
        print(act["id"], len(sections), flush=True)
    CORPUS_PATH.write_text(json.dumps(corpus, ensure_ascii=False, indent=1))


def load():
    return json.loads(CORPUS_PATH.read_text())


if __name__ == "__main__":
    build()
