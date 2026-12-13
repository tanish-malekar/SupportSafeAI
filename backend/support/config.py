from dataclasses import dataclass, field
from dotenv import load_dotenv
import os

load_dotenv()


def env(name, default=""):
    return field(default_factory=lambda: os.getenv(name, "").strip() or default)


@dataclass(frozen=True)
class Settings:
    mongo_uri: str = env("MONGODB_URI")
    database: str = env("SUPPORT_DATABASE", "safe_support")
    collection: str = "legal_chunks_v2"
    statutes_collection: str = "statutes"
    vector_index: str = "legal_embedding_v2"
    embedding_model: str = "gemini-embedding-001"
    dimensions: int = 768
    # "vertex" uses a Vertex AI express-mode API key and falls back to the Gemini Developer API.
    # "developer" uses only the Gemini Developer API free tier.
    backend: str = env("GEMINI_BACKEND", "vertex")
    vertex_api_key: str = env("VERTEX_API_KEY")
    vertex_model: str = env("VERTEX_MODEL", "gemini-2.5-flash")
    gemini_api_key: str = env("GEMINI_API_KEY")
    gemini_model: str = env("GEMINI_MODEL", "gemini-3.5-flash-lite")
    elevenlabs_api_key: str = env("ELEVENLABS_API_KEY")
    voice_id: str = env("ELEVENLABS_VOICE_ID", "EXAVITQu4vr4xnSDxMaL")
    api_token: str = env("SUPPORT_API_TOKEN")
    min_score: float = field(default_factory=lambda: float(os.getenv("SUPPORT_MIN_SCORE", "").strip() or .65))

    def validate(self):
        if len(self.api_token) < 32:
            raise ValueError("SUPPORT_API_TOKEN must be at least 32 characters")
        # The Developer API key is always needed: express mode does not serve embeddings.
        if not self.mongo_uri or not self.gemini_api_key:
            raise ValueError("Set MONGODB_URI and GEMINI_API_KEY")
        if self.backend not in ("vertex", "developer"):
            raise ValueError("GEMINI_BACKEND must be 'vertex' or 'developer'")
