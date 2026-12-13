# SupportSafe

An AI support platform for women in India, built with **Next.js, FastAPI, MongoDB Atlas,
Gemini on Vertex AI, ElevenLabs and Three.js**.

- **Law Bot** answers questions from the text of central Acts, using graph-based retrieval over
  Atlas Vector Search and a knowledge graph of statute sections, with checked citations.
- **Companion** is a rigged 3D character that holds a supportive conversation, speaks its replies
  and lip-syncs to the audio.

This is information and emotional support, not legal advice or therapy. In an emergency in India,
call 112; the women's helpline is 181.

## Architecture

```text
Next.js /lawbot -> Clerk-authenticated, rate-limited proxy -> FastAPI /legal
    -> gemini-embedding-001 (768 dimensions)
    -> Atlas $vectorSearch: seed chunks -> their sections
    -> $graphLookup over the statute graph, two hops -> re-rank linked sections
    -> Gemini answer -> citation check -> reply, sources, connected sections

Next.js /therapybot -> same proxy -> FastAPI /companion
    -> Gemini structured reply -> ElevenLabs MP3 (browser speech if unavailable)
    -> Three.js avatar: mouth shapes follow the audio, idle and talking animations
```

## Legal corpus and graph

`backend/corpus/statutes.json` holds the sections parsed from [India Code](https://www.indiacode.nic.in) PDFs:

| Act | Sections |
| --- | --- |
| Bharatiya Nyaya Sanhita, 2023 | 358 |
| Bharatiya Nagarik Suraksha Sanhita, 2023 | 531 |
| Protection of Women from Domestic Violence Act, 2005 | 37 |
| Sexual Harassment of Women at Workplace Act, 2013 | 30 |
| Dowry Prohibition Act, 1961 | 13 |
| Indecent Representation of Women (Prohibition) Act, 1986 | 10 |
| Code on Social Security, 2020 (maternity benefit, ss. 59-72) | 14 |
| Information Technology Act, 2000 (ss. 66E, 67, 67A, 67B) | 4 |

The Maternity Benefit Act, 1961 was replaced by Chapter VI of the Code on Social Security on
21 November 2025, so the current provisions are indexed and the old sections appear only as
"replaced by" links. The same applies to the Indian Penal Code and the Code of Criminal Procedure.

The `statutes` collection stores Act -> Chapter -> Section nodes with `parent_id`, `refs` (sections
cited, found by pattern matching and checked by the model), `replaces` (for example BNS s. 85 and
IPC s. 498A) and `topics`. Each text chunk carries a `section_id`. The old-to-new mapping in
`backend/support/graph.py` covers the provisions most relevant here, not all of the repealed codes.

A reply is shown only if every citation in it matches a retrieved chunk. Uncited model text is
replaced by an "insufficient sources" message. Citations do not prove that every sentence is right,
and the texts are as published on the retrieval date: check amendments and state rules.

Rebuild the corpus from India Code with `python -m backend.support.corpus`.

## Companion

The avatar and animations come from the prototype in `ai-avatar/`. The ElevenLabs audio is measured
in the browser to drive the jaw and mouth shapes (amplitude-driven, not phoneme alignment). When
ElevenLabs fails or its free quota is used up, the browser's own speech synthesis reads the reply.
Conversation history stays in page memory and is sent only as bounded context; the service stores
neither conversations nor audio. Providers have their own retention policies, and Google may use
free-tier content to improve its products, so users are asked for consent and to leave out
identifying details.

## Run locally

Python 3.11+, Node.js 20+, MongoDB Atlas (or the `mongodb/mongodb-atlas-local` image), a Google AI
Studio key and Clerk keys.

```sh
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements-support.txt
cp backend/.env.support.example .env          # fill it in
python -m backend.support.ingest              # loads the graph, embeds chunks, creates the index
uvicorn backend.support_api:app --port 8001
```

```sh
cd frontend
cp .env.support.example .env.local            # same SUPPORT_API_TOKEN, plus Clerk keys
npm ci && npm run dev
```

Ingestion can be re-run: finished chunks are skipped, so it resumes after a free-tier limit.
For the deployed database, add `MONGODB_URI` and `GEMINI_API_KEY` as GitHub repository secrets and
run the **ingest** workflow from the Actions tab.

## Deploy on free tiers

| Part | Host | Settings |
| --- | --- | --- |
| Database | MongoDB Atlas M0 | allow network access from Render |
| API | Render Free, from `render.yaml` | secrets listed in `backend/.env.support.example` |
| Web | Vercel Hobby, root directory `frontend` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `SUPPORT_API_URL`, `SUPPORT_API_TOKEN` |
| Sign-in | Clerk free plan | |

Free-tier behaviour to expect:

- Render sleeps after inactivity. The web app pings it when a page opens, but the first request
  can still take up to a minute.
- Vertex AI express mode is free for 90 days. After that, requests fall back to the Gemini API key
  (or set `GEMINI_BACKEND=developer`).
- Gemini and ElevenLabs have daily or monthly quotas. Per-user limits (8 a minute, 100 a day,
  counted per server instance) slow down bursts.

## API

| Route | Input | Output |
| --- | --- | --- |
| `GET /health` | | liveness |
| `POST /legal` | question, jurisdiction, consent | reply, citations, related sections, status |
| `POST /companion` | message, history, consent | reply, expression, optional MP3 |

The POST routes need `Authorization: Bearer <SUPPORT_API_TOKEN>`; only the Next.js server holds it.

## Tests

```sh
pytest backend/tests
# The $graphLookup tests need a MongoDB server:
TEST_MONGODB_URI="mongodb://127.0.0.1:27017/?directConnection=true" pytest backend/tests
```

## Older services

`backend/main.py` (SOS and social posting) depends on paid services. It is not deployed, and its
pages are switched off in the web app.
