"""Bounded provider clients; credentials and conversation text stay out of logs."""
import asyncio
import base64
import json
import logging

import httpx
from google import genai
from google.genai import errors, types

logger = logging.getLogger("support_api")


class Providers:
    def __init__(self, settings):
        self.settings = settings
        options = types.HttpOptions(timeout=30000)
        self.developer = genai.Client(api_key=settings.gemini_api_key, vertexai=False, http_options=options)
        self.vertex = None
        if settings.backend == "vertex" and settings.vertex_api_key:
            self.vertex = genai.Client(vertexai=True, api_key=settings.vertex_api_key, http_options=options)
        self.http = httpx.AsyncClient(timeout=25, limits=httpx.Limits(max_connections=8))

    async def _embed(self, texts, task_type):
        for attempt in range(6):
            try:
                response = await self.developer.aio.models.embed_content(
                    model=self.settings.embedding_model, contents=texts,
                    config=types.EmbedContentConfig(task_type=task_type,
                                                    output_dimensionality=self.settings.dimensions))
                return [item.values for item in response.embeddings]
            except errors.APIError as exc:
                # Ingestion waits out the per-minute free-tier limit; queries fail fast.
                if exc.code != 429 or task_type != "RETRIEVAL_DOCUMENT" or attempt == 5:
                    raise
                await asyncio.sleep(20 * (attempt + 1))

    async def embed(self, text):
        return (await self._embed([text], "RETRIEVAL_QUERY"))[0]

    async def embed_documents(self, texts):
        return await self._embed(texts, "RETRIEVAL_DOCUMENT")

    async def generate(self, instruction, payload, schema):
        config = types.GenerateContentConfig(
            system_instruction=instruction, temperature=.2, max_output_tokens=8192,
            response_mime_type="application/json", response_schema=schema)
        targets = [(self.developer, self.settings.gemini_model)]
        if self.vertex:
            targets.insert(0, (self.vertex, self.settings.vertex_model))
        for index, (client, model) in enumerate(targets):
            try:
                result = await client.aio.models.generate_content(model=model, contents=json.dumps(payload),
                                                                  config=config)
                return schema.model_validate_json(result.text)
            except Exception as exc:
                if index == len(targets) - 1:
                    raise
                logger.warning("vertex_fallback type=%s code=%s", type(exc).__name__, getattr(exc, "code", None))

    async def speak(self, text):
        voice = self.settings.voice_id
        if not self.settings.elevenlabs_api_key:
            raise ValueError("ElevenLabs is not configured")
        if not voice.isalnum():
            raise ValueError("Invalid ElevenLabs voice ID")
        # Stream into a bounded buffer rather than saving shared audio files.
        async with self.http.stream("POST", f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
                                    params={"output_format": "mp3_44100_128"},
                                    headers={"xi-api-key": self.settings.elevenlabs_api_key},
                                    json={"text": text, "model_id": "eleven_flash_v2_5"}) as response:
            response.raise_for_status()
            chunks, size = [], 0
            async for chunk in response.aiter_bytes():
                size += len(chunk)
                if size > 4_000_000:
                    raise ValueError("Speech exceeds response budget")
                chunks.append(chunk)
        return base64.b64encode(b"".join(chunks)).decode()

    async def close(self):
        await self.developer.aio.aclose()
        if self.vertex:
            await self.vertex.aio.aclose()
        await self.http.aclose()
