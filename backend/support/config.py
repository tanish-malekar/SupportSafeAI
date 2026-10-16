from dataclasses import dataclass, field
from dotenv import load_dotenv
import os

load_dotenv()


@dataclass(frozen=True)
class Settings:
    mongo_uri: str = field(default_factory=lambda: os.getenv("MONGODB_URI", ""))
    database: str = field(default_factory=lambda: os.getenv("SUPPORT_DATABASE", "safe_support"))
    collection: str = "legal_chunks_v1"
    vector_index: str = "legal_embedding_v1"
    embedding_model: str = "text-embedding-3-small"
    dimensions: int = 1536
    project: str = field(default_factory=lambda: os.getenv("GOOGLE_CLOUD_PROJECT", ""))
    location: str = field(default_factory=lambda: os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1"))
    model: str = field(default_factory=lambda: os.getenv("VERTEX_MODEL", ""))
    voice_id: str = field(default_factory=lambda: os.getenv("ELEVENLABS_VOICE_ID", ""))
    api_token: str = field(default_factory=lambda: os.getenv("SUPPORT_API_TOKEN", ""))
    min_score: float = .72

    def validate(self):
        if len(self.api_token) < 32 or not all((self.mongo_uri, self.project, self.model, self.voice_id,
                                               os.getenv("OPENAI_API_KEY"), os.getenv("ELEVENLABS_API_KEY"))):
            raise ValueError("Configure support token, Atlas, Vertex, embedding, and voice credentials")
