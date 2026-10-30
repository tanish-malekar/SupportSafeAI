# SafeSupportAI

An AI support platform for women, built with **Python, FastAPI, Next.js, MongoDB
Atlas Vector Search, Vertex AI, and ElevenLabs**. The legal assistant retrieves
reviewed source passages and returns cited information. A conversational 3D
companion provides supportive dialogue and synchronized speech animation.

## Architecture

```text
Next.js /lawbot -> authenticated server proxy -> FastAPI /legal
    -> text-embedding-3-small (1536 dimensions)
    -> Atlas $vectorSearch (jurisdiction + approved source filters)
    -> Vertex AI source-grounded response -> citations and excerpts

Next.js /therapybot -> authenticated server proxy -> FastAPI /companion
    -> Vertex AI structured support response -> ElevenLabs MP3
    -> browser audio analyser -> animated React Three Fiber avatar
```

The primary Next.js pages now use `backend.support_api`. The older SOS/social
messaging service in `backend.main` and the standalone avatar experiments in
`ai-avatar/` remain separate applications. The current companion uses a procedural
3D figure, so it does not depend on the older Windows-specific lip-sync executable
or an externally hosted avatar service.

## Legal retrieval

Documents are chunked by tokens with overlap, embedded using the same
`text-embedding-3-small` model for ingestion and queries, and stored as numeric
vectors. The Atlas vector index uses cosine similarity and 1536 dimensions.
Retrieval filters by jurisdiction, active source status, and embedding identity.
The API returns only hits above its configured relevance threshold; vector scores
are ranking signals rather than legal-confidence probabilities.

Each source records a title, attribution URL, jurisdiction, review date, page,
source hash, and chunk ID. Vertex AI receives only retrieved excerpts. Returned
citation IDs must match retrieved chunks and inline citations, or the response
fails closed. The UI displays the actual excerpt and original source link. Missing
sources lead to an explicit insufficient-evidence response. Review sources for
currency, applicability, and jurisdiction before indexing them; citations do not
independently prove every generated statement.

## Conversational 3D companion

Vertex AI generates short, structured supportive replies and a constrained
expression cue. ElevenLabs synthesizes the reply, and the browser measures actual
audio amplitude to animate the avatar's mouth. Facial geometry and head movement
render locally in React Three Fiber. This is amplitude-driven animation rather
than phoneme alignment. Typing or selecting **Stop speech** cancels playback;
**Play reply** handles browsers that require an additional playback gesture.
A voice-provider failure preserves the text answer.

The companion identifies itself as AI emotional support, not a licensed therapist.
It avoids diagnosis, prescriptions, and promises to contact third parties. The UI
asks for consent before sending text to providers and provides a clear-history
control. Conversation history remains in page memory and is sent only as bounded
context; this service does not persist conversations or generated speech. Provider
retention depends on account and service settings.

## Setup

Use Python 3.11+, Node.js 20+, a MongoDB Atlas deployment supporting vector search,
a Vertex-enabled Google Cloud project, an OpenAI embedding key, an ElevenLabs key
and voice, and the existing frontend's Clerk authentication configuration.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements-support.txt
cp backend/.env.support.example .env
# Fill .env, including a random SUPPORT_API_TOKEN of at least 32 characters.
# Configure Application Default Credentials/workload identity for Vertex AI.
uvicorn backend.support_api:app --host 127.0.0.1 --port 8001

cd frontend
cp .env.support.example .env.local
# Add the same SUPPORT_API_TOKEN, SUPPORT_API_URL, and existing Clerk keys.
npm ci
npm run dev
```

Set `VERTEX_MODEL` to an available text model in your configured project/region.
The Python integration pins the Google Gen AI SDK and uses Vertex AI with
Application Default Credentials. Provider keys and the support service token stay
server-side. Next.js authenticates requests through Clerk before proxying them.
Serve both services over TLS, restrict direct API access, and apply request/body
limits and per-user quotas at the hosting gateway for an internet deployment.

## Source ingestion and Atlas index

Keep reviewed source files under an ignored `private-sources/` directory. Create a
JSON array manifest in that directory with records such as:

```json
[{"id":"reviewed-source-01","path":"source.pdf","title":"Reviewed statute",
  "source_url":"https://official-source.example/document","jurisdiction":"india",
  "reviewed_at":"2026-10-10"}]
```

Replace the example metadata with actual reviewed sources. Files must be inside
the manifest directory. Text PDFs and UTF-8 text files are supported; scanned PDFs
need reviewed OCR text. The ingestion command reads local files and does not fetch
attribution URLs. Do not index private support conversations or case records.

```sh
python -m backend.support.ingest private-sources/manifest.json
```

Create the vector-search index described in
[`backend/support/vector-index.json`](backend/support/vector-index.json) on
`safe_support.legal_chunks_v1` (or your configured database). Wait until the Atlas
index is queryable before serving requests. Ingestion creates deterministic chunk
IDs, uploads complete embeddings, and removes obsolete chunks for the same source
after replacement. Use a maintenance window when replacing active sources.
Existing legacy Gemini vectors in other collections are not compatible with this
index and are separate from the legal corpus.

## API and project layout

| Route | Input | Output |
| --- | --- | --- |
| `GET /health` | None | Service liveness |
| `POST /legal` | Question, jurisdiction, consent | Reply, validated citations, status |
| `POST /companion` | Message, bounded history, consent | Reply, expression, optional MP3 |

Support endpoints require `Authorization: Bearer <SUPPORT_API_TOKEN>`. The browser
calls the Next.js proxies, which keep this token private. Outbound operations have
deadlines and bounded concurrency. Error logs contain exception categories rather
than user text or credentials. The dedicated requirements file isolates this
service from older AWS, social-media, and avatar experiments.

- `backend/support/` — provider adapters, legal retrieval, schemas, and ingestion
- `backend/support_api.py` — authenticated FastAPI service
- `frontend/src/app/lawbot/` — source-linked legal interface
- `frontend/src/app/therapybot/` — conversational companion and playback controls
- `frontend/src/components/SupportAvatar.tsx` — local 3D figure and audio animation

References: [OpenAI embeddings](https://developers.openai.com/api/docs/guides/embeddings),
[MongoDB Vector Search](https://www.mongodb.com/docs/atlas/atlas-vector-search/),
[Google Gen AI SDK](https://googleapis.github.io/python-genai/), and
[ElevenLabs speech](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).
