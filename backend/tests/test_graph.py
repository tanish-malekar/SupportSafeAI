import asyncio
import os
import pytest
from backend.support import corpus, ingest
from backend.support.config import Settings
from backend.support.graph import build_graph, expansion_pipeline, extract_refs, shortest_paths
from backend.support.legal import LegalRAG
from backend.support.models import LegalAnswer, LegalQuestion


@pytest.mark.parametrize("text,expected", [
    ("an application under sub-section (1) of section 12, the Magistrate", ["dv:12"]),
    ("under sections 18, 19, 20 and 22 of this Act", ["dv:18", "dv:19", "dv:20", "dv:22"]),
    ("section 498A of the Indian Penal Code (45 of 1860)", ["ipc:498A"]),
    ("section 125 of the Code of Criminal Procedure, 1973", ["crpc:125"]),
    ("as in section 2 of the Dowry Prohibition Act, 1961 (28 of 1961)", ["dpa:2"]),
    ("sections 64 to 67 of this Act", ["dv:64", "dv:65", "dv:66", "dv:67"]),
    ("under section 4 of the Companies Act, 2013", []),
    ("sub -section (2) shall apply", []),
])
def test_cross_reference_extraction(text, expected):
    assert extract_refs(text, "dv") == expected


def test_a_section_does_not_reference_itself():
    assert extract_refs("nothing in section 19 affects section 20", "dv", "19") == ["dv:20"]


@pytest.fixture(scope="module")
def nodes():
    return {node["_id"]: node for node in build_graph(corpus.load())}


def test_graph_structure(nodes):
    assert nodes["dv:17"]["parent_id"] == "dv:chIV"
    assert nodes["dv:chIV"]["parent_id"] == "dv"
    assert "dv:17" in nodes["dv:chIV"]["links"]
    assert "ipc:498A" in nodes["bns:85"]["replaces"]
    assert "bns:85" in nodes["ipc:498A"]["replaced_by"]
    assert "dv:12" in nodes["dv:19"]["refs"] and "dv:19" in nodes["dv:12"]["cited_by"]
    assert all(link in nodes for node in nodes.values() for link in node["links"])


def test_corpus_has_every_section():
    counts = {act["id"]: len(act["sections"]) for act in corpus.load()["acts"]}
    assert counts == {"bns": 358, "bnss": 531, "dv": 37, "posh": 30, "dpa": 13, "irwa": 10, "ss": 14, "it": 4}


@pytest.fixture(scope="module")
def database(nodes):
    """A real MongoDB server, because $graphLookup behaviour is what is under test."""
    uri = os.getenv("TEST_MONGODB_URI")
    if not uri:
        pytest.skip("Set TEST_MONGODB_URI to run the $graphLookup tests")
    from pymongo import MongoClient
    client = MongoClient(uri, serverSelectionTimeoutMS=3000)
    db = client["support_test"]
    client.drop_database(db.name)
    db.statutes.insert_many(list(nodes.values()))
    yield uri, db
    client.drop_database(db.name)
    client.close()


def test_graph_lookup_expansion_stops_at_two_hops(database):
    _, db = database
    rows = list(db.statutes.aggregate(expansion_pipeline(["dv:17"], "statutes")))
    found, paths = shortest_paths(rows, ["dv:17"])
    assert max(len(path) for path in paths.values()) == 2
    assert [step["to"] for step in paths["dv:19"]] == ["dv:chIV", "dv:19"]
    assert "dv:19" in found and "bns:1" not in paths


def test_graph_lookup_follows_replaced_law(database):
    _, db = database
    rows = list(db.statutes.aggregate(expansion_pipeline(["dv:20"], "statutes")))
    _, paths = shortest_paths(rows, ["dv:20"])
    assert [(step["relation"], step["to"]) for step in paths["bnss:144"]] == [
        ("refers to", "crpc:125"), ("replaced by", "bnss:144")]


class FakeProviders:
    """Cites whatever `cite` picks from the sources it is given."""
    def __init__(self, cite):
        self.cite = cite

    async def embed(self, text):
        return [1.0, 0.0]

    async def generate(self, instruction, payload, schema):
        self.payload = payload
        return self.cite(payload["sources"])


def rag_for(database, cite):
    uri, db = database
    settings = Settings(mongo_uri=uri, database=db.name)
    providers = FakeProviders(cite)
    rag = LegalRAG(settings, providers)
    documents = ingest.build_chunks(corpus.load(), settings)
    db[settings.collection].delete_many({})
    db[settings.collection].insert_many([{**row, "embedding": [1.0, 0.1]} for row in documents
                                          if row["source_id"] == "dv"])
    # Atlas $vectorSearch is not available on a plain server, so the seed step is stubbed.
    seed = db[settings.collection].find_one({"section_id": "dv:17"}, {"embedding": 0})
    rag.seeds = lambda vector, jurisdiction: [{**seed, "score": .9}]
    return rag, providers


QUESTION = LegalQuestion(question="Can I be thrown out?", jurisdiction="india", consent=True)


def test_answer_includes_graph_linked_sections(database):
    def cite(sources):
        ids = [row["id"] for row in sources[:2]]
        return LegalAnswer(answer=f"You may stay [{ids[0]}] and may seek an order [{ids[1]}].", citation_ids=ids)
    rag, providers = rag_for(database, cite)
    result = asyncio.run(rag.answer(QUESTION))
    rag.close()
    assert result["status"] == "answered" and len(result["citations"]) == 2
    assert len(providers.payload["sources"]) > 1 and result["related"]
    assert all(item["path"][0]["from"] == "DV Act §17" for item in result["related"])


def test_invented_citation_fails_closed(database):
    rag, _ = rag_for(database, lambda sources: LegalAnswer(answer=f"Claim [{'f' * 32}]", citation_ids=["f" * 32]))
    with pytest.raises(ValueError):
        asyncio.run(rag.answer(QUESTION))
    rag.close()


def test_uncited_answer_is_never_shown(database):
    rag, _ = rag_for(database, lambda sources: LegalAnswer(answer="Trust me, this is the law.", citation_ids=[]))
    result = asyncio.run(rag.answer(QUESTION))
    rag.close()
    assert result["status"] == "insufficient_sources" and "Trust me" not in result["reply"]
    assert result["citations"] == []
