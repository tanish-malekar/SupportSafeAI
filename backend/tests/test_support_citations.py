import pytest
from backend.support.legal import validate_citations
from backend.support.models import LegalAnswer


def test_citations_must_be_retrieved_and_inline():
    key = "a" * 32
    row = {"_id":key, "title":"Reviewed source", "source_url":"https://example.org/source",
           "page":1, "reviewed_at":"2026-10-10", "text":"Source excerpt", "score":.9}
    answer = LegalAnswer(answer=f"Information from the source [{key}]", citation_ids=[key])
    assert validate_citations(answer, [row])[0]["excerpt"] == row["text"]
    with pytest.raises(ValueError): validate_citations(answer, [])
    with pytest.raises(ValueError): validate_citations(LegalAnswer(answer="Unsupported assertion", citation_ids=[key]), [row])
    with pytest.raises(ValueError): validate_citations(LegalAnswer(answer=f"Claim [{key}]", citation_ids=[key,key]), [row])
