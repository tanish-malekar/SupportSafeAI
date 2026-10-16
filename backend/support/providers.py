"""Bounded provider clients; credentials and conversation text stay out of logs."""
import base64
import json
import os
import httpx
from google import genai
from google.genai import types
from openai import AsyncOpenAI


class Providers:
    def __init__(self, settings):
        self.settings = settings
        self.embeddings = AsyncOpenAI(timeout=20, max_retries=1)
        self.vertex = genai.Client(vertexai=True, project=settings.project, location=settings.location,
            http_options=types.HttpOptions(api_version="v1", timeout=25000))
        self.http = httpx.AsyncClient(timeout=25, limits=httpx.Limits(max_connections=8))

    async def embed(self, text):
        response = await self.embeddings.embeddings.create(model=self.settings.embedding_model,
            input=text, dimensions=self.settings.dimensions)
        return response.data[0].embedding

    async def generate(self, instruction, payload, schema):
        result = await self.vertex.aio.models.generate_content(model=self.settings.model,
            contents=json.dumps(payload), config=types.GenerateContentConfig(
                system_instruction=instruction, temperature=.2, max_output_tokens=2048,
                response_mime_type="application/json", response_schema=schema))
        return schema.model_validate_json(result.text)

    async def speak(self, text):
        voice = self.settings.voice_id
        if not voice.isalnum(): raise ValueError("Invalid ElevenLabs voice ID")
        # Stream into a bounded buffer rather than saving shared audio files.
        async with self.http.stream("POST", f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
            params={"output_format": "mp3_44100_128"},
            headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
            json={"text": text, "model_id": "eleven_multilingual_v2"}) as response:
            response.raise_for_status()
            chunks, size = [], 0
            async for chunk in response.aiter_bytes():
                size += len(chunk)
                if size > 4_000_000: raise ValueError("Speech exceeds response budget")
                chunks.append(chunk)
        return base64.b64encode(b"".join(chunks)).decode()

    async def close(self):
        await self.embeddings.close()
        await self.vertex.aio.aclose()
        self.vertex.close()
        await self.http.aclose()
