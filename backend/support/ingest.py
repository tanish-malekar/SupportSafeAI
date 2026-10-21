"""Index reviewed local legal sources; never fetch arbitrary URLs or private cases."""
import argparse
import asyncio
from datetime import date
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse
from dotenv import load_dotenv
from openai import AsyncOpenAI
from pymongo import MongoClient, UpdateOne
from pypdf import PdfReader
import tiktoken


def chunks(text, size=700, overlap=100):
    encoding = tiktoken.get_encoding("cl100k_base")
    tokens = encoding.encode(text)
    for start in range(0, len(tokens), size - overlap):
        yield encoding.decode(tokens[start:start + size])
        if start + size >= len(tokens): break


async def ingest(args):
    load_dotenv()
    from backend.support.config import Settings
    settings = Settings()
    if not settings.mongo_uri: raise ValueError("Set MONGODB_URI")
    manifest = json.loads(args.manifest.read_text())
    ids = [row['id'] for row in manifest]
    if not ids or len(set(ids)) != len(ids): raise ValueError("Unique source IDs required")
    with MongoClient(settings.mongo_uri, serverSelectionTimeoutMS=5000) as client:
        collection = client[settings.database][settings.collection]
        async with AsyncOpenAI(timeout=20, max_retries=1) as embeddings:
            for source in manifest:
                required = {"id", "path", "title", "source_url", "jurisdiction", "reviewed_at"}
                if not required <= source.keys(): raise ValueError("Missing source provenance")
                url = urlparse(source['source_url'])
                if url.scheme != 'https' or not url.hostname or url.username or url.password:
                    raise ValueError("Source attribution must be an HTTPS URL")
                if date.fromisoformat(source['reviewed_at']) > date.today():
                    raise ValueError("Review date cannot be in the future")
                path = (args.manifest.parent / source['path']).resolve()
                if not path.is_relative_to(args.manifest.parent.resolve()):
                    raise ValueError("Source files must be inside the manifest directory")
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
                pages = [(n + 1, page.extract_text() or '') for n, page in enumerate(PdfReader(path).pages)] if path.suffix.lower() == '.pdf' else [(1, path.read_text())]
                documents = []
                for page, text in pages:
                    for index, chunk in enumerate(chunks(text)):
                        if not chunk.strip(): continue
                        key = hashlib.sha256(f"{source['id']}:{digest}:{page}:{index}".encode()).hexdigest()[:32]
                        documents.append({"_id": key, "source_id": source['id'], "title": source['title'],
                            "source_url": source['source_url'], "jurisdiction": source['jurisdiction'].strip().casefold(),
                            "reviewed_at": source['reviewed_at'], "page": page, "text": chunk,
                            "embedding_model": settings.embedding_model, "source_sha256": digest, "active": True})
                if not documents: raise ValueError("Source has no extractable text; provide reviewed OCR text")
                for start in range(0, len(documents), 32):
                    batch = documents[start:start+32]
                    response = await embeddings.embeddings.create(model=settings.embedding_model,
                        dimensions=settings.dimensions, input=[row['text'] for row in batch])
                    for vector in response.data:
                        batch[vector.index]['embedding'] = vector.embedding
                collection.bulk_write([UpdateOne({'_id': row['_id']}, {'$set': row}, upsert=True) for row in documents])
                collection.delete_many({'source_id': source['id'], '_id': {'$nin': [row['_id'] for row in documents]}})
                print(json.dumps({'source_id': source['id'], 'chunks': len(documents), 'sha256': digest}))


def main():
    p = argparse.ArgumentParser(); p.add_argument('manifest', type=Path); args = p.parse_args()
    asyncio.run(ingest(args))


if __name__ == '__main__': main()
