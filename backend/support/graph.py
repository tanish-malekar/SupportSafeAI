"""Statute knowledge graph: Act -> Chapter -> Section nodes, cross-references and traversal."""
import re

# Current provision -> the provisions of repealed law that it replaced.
REPLACES = {
    "bns:63": ["ipc:375"], "bns:64": ["ipc:376"], "bns:66": ["ipc:376A"], "bns:67": ["ipc:376B"],
    "bns:68": ["ipc:376C"], "bns:70": ["ipc:376D"], "bns:71": ["ipc:376E"], "bns:72": ["ipc:228A"],
    "bns:74": ["ipc:354"], "bns:75": ["ipc:354A"], "bns:76": ["ipc:354B"], "bns:77": ["ipc:354C"],
    "bns:78": ["ipc:354D"], "bns:79": ["ipc:509"], "bns:80": ["ipc:304B"], "bns:81": ["ipc:493"],
    "bns:82": ["ipc:494", "ipc:495"], "bns:83": ["ipc:496"], "bns:84": ["ipc:498"], "bns:85": ["ipc:498A"],
    "bns:86": ["ipc:498A"], "bns:87": ["ipc:366"], "bns:88": ["ipc:312"], "bns:89": ["ipc:313"],
    "bns:90": ["ipc:314"], "bns:115": ["ipc:323"], "bns:126": ["ipc:341"], "bns:127": ["ipc:342"],
    "bns:308": ["ipc:384"], "bns:316": ["ipc:405", "ipc:406"], "bns:351": ["ipc:503", "ipc:506"],
    "bns:356": ["ipc:499", "ipc:500"],
    "bnss:35": ["crpc:41"], "bnss:43": ["crpc:46"], "bnss:144": ["crpc:125"], "bnss:173": ["crpc:154"],
    "bnss:175": ["crpc:156"], "bnss:176": ["crpc:157"], "bnss:183": ["crpc:164"], "bnss:184": ["crpc:164A"],
    "bnss:396": ["crpc:357A"], "bnss:397": ["crpc:357C"], "bnss:478": ["crpc:436"], "bnss:480": ["crpc:437"],
    "bnss:482": ["crpc:438"], "bnss:483": ["crpc:439"],
    "ss:59": ["mba:4"], "ss:60": ["mba:5"], "ss:62": ["mba:6"], "ss:63": ["mba:7"], "ss:64": ["mba:8"],
    "ss:65": ["mba:9", "mba:10"], "ss:66": ["mba:11"], "ss:67": ["mba:11A"], "ss:68": ["mba:12"],
    "ss:69": ["mba:13"],
}
REPEALED_ACTS = {
    "ipc": ("IPC", "Indian Penal Code, 1860"),
    "crpc": ("CrPC", "Code of Criminal Procedure, 1973"),
    "mba": ("Maternity Benefit Act", "Maternity Benefit Act, 1961"),
}
# How an Act is named after "section N of the ...". Order matters: the first match wins.
ACT_NAMES = [
    ("indian penal code", "ipc"), ("code of criminal procedure", "crpc"), ("maternity benefit", "mba"),
    ("bharatiya nyaya sanhita", "bns"), ("bharatiya nagarik suraksha", "bnss"),
    ("dowry prohibition", "dpa"), ("protection of women from domestic violence", "dv"),
    ("sexual harassment of women", "posh"), ("indecent representation", "irwa"),
    ("information technology", "it"), ("code on social security", "ss"),
]
TOPICS = {
    "domestic violence": r"domestic violence|domestic relationship|shared household|cruelty",
    "residence": r"shared household|residence order|right to reside",
    "dowry": r"dowry",
    "workplace harassment": r"sexual harassment|internal committee|local committee",
    "maternity": r"maternity|miscarriage|cr[eè]che|nursing",
    "sexual offences": r"\brape\b|sexual intercourse|outrage her modesty|voyeurism|sexual act",
    "stalking and online abuse": r"stalking|electronic form|private area|electronic communication",
    "maintenance": r"maintenance|monetary relief",
    "police and complaints": r"police officer|information relating to the commission|complaint",
    "bail and arrest": r"\bbail\b|\barrest",
    "protection orders": r"protection order",
}
NUMBER = r"\d{1,3}[A-Z]{0,2}\b(?:\s?\(\w{1,4}\))*"
REFERENCE = re.compile(rf"(?<![\w-])[Ss]ections?\s+({NUMBER}(?:(?:\s*,\s*|\s+(?:and|or|to)\s+|\s*,\s*(?:and|or)\s+)"
                       rf"(?:sections?\s+)?{NUMBER})*)")


def target_act(following, own_act):
    """Which Act a reference belongs to, judged from the words after the section numbers."""
    match = re.match(r"\s*,?\s*of\s+(this|that|the|said)\s+(.{0,90})", following, re.S)
    if not match:
        return own_act
    determiner, name = match.group(1), match.group(2).casefold()
    if determiner == "this":
        return own_act
    if determiner in ("that", "said"):
        return None
    for phrase, act in ACT_NAMES:
        if name.startswith(phrase):
            return act
    if name.startswith(("act", "sanhita", "code")) and not name.startswith(("code of", "code on")):
        return None  # "of the said Act" style references without a name are ambiguous.
    return None


def expand_numbers(listing):
    found = []
    bare = re.sub(r"\([^)]*\)", "", listing)
    for part in re.split(r",|\band\b|\bor\b", bare):
        numbers = re.findall(r"\d{1,3}[A-Z]{0,2}", part)
        if len(numbers) == 2 and re.search(r"\bto\b", part) and numbers[0].isdigit() and numbers[1].isdigit():
            low, high = int(numbers[0]), int(numbers[1])
            if 0 < high - low <= 30:
                found.extend(str(n) for n in range(low, high + 1))
                continue
        found.extend(numbers)
    return found


def extract_refs(text, act, own_number=None):
    """Return the ids of sections that `text` cites, in order of first appearance."""
    refs = []
    for match in REFERENCE.finditer(text):
        target = target_act(text[match.end():], act)
        if target is None:
            continue
        for number in expand_numbers(match.group(1)):
            key = f"{target}:{number}"
            if key not in refs and not (target == act and number == own_number):
                refs.append(key)
    return refs


def topics_for(heading, text):
    haystack = f"{heading} {text}".casefold()
    return [topic for topic, pattern in TOPICS.items() if re.search(pattern, haystack)]


def build_graph(corpus, reviewed=None):
    """Turn the parsed corpus into graph nodes. `reviewed` overrides regex refs per section id."""
    reviewed = reviewed or {}
    nodes = {}

    def add(key, **fields):
        node = {"_id": key, "parent_id": None, "refs": [], "cited_by": [], "replaces": [], "replaced_by": [],
                "children": [], "topics": [], "repealed": False, **fields}
        return nodes.setdefault(key, node)

    for act in corpus["acts"]:
        add(act["id"], kind="act", act=act["id"], label=act["short"], heading=act["title"])
        for section in act["sections"]:
            parent = act["id"]
            if section["chapter"]:
                parent = f"{act['id']}:ch{section['chapter']}"
                add(parent, kind="chapter", act=act["id"], label=f"{act['short']} Chapter {section['chapter']}",
                    heading=section["chapter_title"], parent_id=act["id"])
            key = f"{act['id']}:{section['number']}"
            add(key, kind="section", act=act["id"], number=section["number"], parent_id=parent,
                label=f"{act['short']} §{section['number']}", heading=section["heading"],
                topics=topics_for(section["heading"], section["text"]))
            if parent != act["id"]:
                nodes[parent]["children"].append(key)

    def repealed(key):
        act, number = key.split(":")
        short, title = REPEALED_ACTS[act]
        add(act, kind="act", act=act, label=short, heading=f"{title} (repealed)", repealed=True)
        add(key, kind="section", act=act, number=number, parent_id=act, label=f"{short} §{number}",
            heading=f"Repealed provision of the {title}", repealed=True)

    for new, olds in REPLACES.items():
        if new not in nodes:
            continue
        for old in olds:
            repealed(old)
            nodes[new]["replaces"].append(old)
            nodes[old]["replaced_by"].append(new)

    for act in corpus["acts"]:
        for section in act["sections"]:
            key = f"{act['id']}:{section['number']}"
            refs = reviewed.get(key, extract_refs(section["text"], act["id"], section["number"]))
            for ref in refs:
                if ref not in nodes and ref.split(":")[0] in REPEALED_ACTS:
                    repealed(ref)
                if ref in nodes and ref != key and ref not in nodes[key]["refs"]:
                    nodes[key]["refs"].append(ref)
                    nodes[ref]["cited_by"].append(key)

    for node in nodes.values():
        links = node["refs"] + node["cited_by"] + node["replaces"] + node["replaced_by"] + node["children"]
        if node["kind"] == "section" and ":" in (node["parent_id"] or ""):
            links.append(node["parent_id"])
        node["links"] = list(dict.fromkeys(links))
    return list(nodes.values())


def expansion_pipeline(seed_ids, collection_name):
    """Two hops out from the seeds: the seeds' links, then one more $graphLookup level."""
    return [
        {"$match": {"_id": {"$in": seed_ids}}},
        {"$graphLookup": {"from": collection_name, "startWith": "$links", "connectFromField": "links",
                          "connectToField": "_id", "as": "linked", "maxDepth": 1, "depthField": "hop"}},
    ]


def relation(source, target_id):
    for field, name in (("refs", "refers to"), ("replaces", "replaces"), ("replaced_by", "replaced by"),
                        ("cited_by", "referred to by"), ("children", "contains")):
        if target_id in source.get(field, []):
            return name
    return "part of"


def shortest_paths(rows, seed_ids):
    """Map every node within two hops of a seed to the edges that reach it."""
    nodes = {}
    for row in rows:
        for node in row.get("linked", []):
            nodes.setdefault(node["_id"], node)
        nodes[row["_id"]] = row
    paths = {seed: [] for seed in seed_ids if seed in nodes}
    frontier = list(paths)
    for _ in range(2):
        following = []
        # Direct citations and replacements are preferred over "same chapter" routes.
        for named in (True, False):
            for source in frontier:
                for target in nodes[source]["links"]:
                    is_named = relation(nodes[source], target) not in ("part of", "contains")
                    if target in nodes and target not in paths and is_named == named:
                        paths[target] = paths[source] + [
                            {"from": source, "relation": relation(nodes[source], target), "to": target}]
                        following.append(target)
        frontier = following
    return nodes, paths
