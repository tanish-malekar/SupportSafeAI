# Backend services

The legal RAG assistant and 3D support companion use the dedicated
`backend.support_api:app` service and `requirements-support.txt`. See the
[root setup guide](../README.md) for Atlas indexing, Vertex AI authentication,
ElevenLabs speech, and the authenticated Next.js proxy.

The notes below describe the separate legacy SOS and social-media service.

# ProjectX


Steps to start the backend

```
.\.venv\Scripts\Activate  (windows)

pip install -r requirements.txt
fastapi dev backend/main.py

Then open http://127.0.0.1:8000/docs to see the endpoints


pre-commit run --all-files

Render deployment
pip install -r backend/requirements.txt
uvicorn  backend.main:app  --port 9000 --host 0.0.0.0
```
