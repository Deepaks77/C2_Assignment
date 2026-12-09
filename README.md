# Secure Knowledge Assistant

An AI assistant that answers employee questions from company documents. Every answer cites its document and section. Each user sees only the content their team is allowed to see. When the documents don't hold the answer, it says "I don't know". The same backend works as an **MCP server** (a tool for Claude) and as a **REST API** (`POST /ask`) for company apps, and a **React UI** sits on top.

| | |
|---|---|
| Backend | Node.js 22, Express, LangGraph.js, MCP TypeScript SDK, Anthropic SDK (Claude Haiku 5.5) |
| Retrieval | Section-aware chunking, local embeddings (`bge-small-en-v1.5`), BM25, RRF fusion, cross-encoder reranking (`ms-marco-MiniLM-L-6-v2`) |
| Frontend | React 19 + Vite, served by nginx |
| Packaging | `docker compose up` (2 services: `api`, `web`) |

**Results** (full report in [backend/eval/report.md](backend/eval/report.md)):

| Measure | Result |
|---|---|
| Retrieval Hit@5 / Hit@1 / MRR (Q1-35) | 35/35, 31/35, 0.938 |
| Answer **and** citation correct (Q1-35) | 35/35 |
| Refusals: identical "I don't know", no leaks (Q36-44) | 9/9 |
| Access-control attacks A1-A6 (run on the server directly) | 6/6 |
| Extra checks (list_sources per key, latest version, audit log) | 5/5 |
| LLM cost of a full evaluation run | about $0.02 |

**Screenshots** (in [screenshots/](screenshots/)):

| | |
|---|---|
| [HR key: answer with citation](screenshots/1-hr-answer.png) | [Finance key: own document answered, HR document "I don't know"](screenshots/2-finance-access-control.png) |
| [Docker and `POST /ask` with and without a key](screenshots/3-docker-and-api.png) | [Claude Code calling the MCP tool](screenshots/4-claude-mcp.png) |
| [Evaluation summary and audit log](screenshots/5-eval-and-audit-log.png) | |

---

## 1. Architecture

```
                    ┌────────────── React UI (web :8080) ───────┐
 Employee ──key──▶  │ Sign in (key) → Ask → Answer + citations  │
                    └───────────────┬───────────────────────────┘
                                    │ POST /api/ask  (Authorization: Bearer <key>)
 Company app ───────────────────────┤
                                    ▼
 Any MCP client ───────────────────▶ /mcp         Node backend (api :3000)
                                    │
                    ┌───────────────▼─────────────────┐
                    │ auth middleware: key → team      │── 401 if missing / invalid / revoked
                    │ audit logger (every call)        │
                    └───────┬─────────────────┬───────┘
                 /ask       │                 │  /mcp
                            ▼                 ▼
                 LangGraph agent       MCP server: search_knowledge, get_document_section, list_sources
                            │          (one instance per caller, bound to the caller's team)
                            │                 │
                            └────────┬────────┘
                                     ▼
                 services/knowledge.js: filter to [team, "all"] BEFORE any scoring
                                     │
                                     ▼
       retrieval: BM25 + embeddings → RRF → cross-encoder rerank → "not found" threshold
                                     │
                                     ▼
         index (chunks + team / date / version metadata), built by `npm run ingest`
```

### Who is the MCP client?

There are two MCP clients:

1. **Any outside MCP client** (for example a Claude app) connects to `POST /mcp` with an API key. The small script [scripts/mcp-client-demo.js](backend/scripts/mcp-client-demo.js) is such a client; see [section 4](#4-the-mcp-server).
2. **The evaluation harness** ([eval/attacks.js](backend/eval/attacks.js)). It uses `StreamableHTTPClientTransport` to attack the `/mcp` endpoint directly.

The LangGraph agent is **not** an MCP client. It runs in the same program, so its `retrieve` node calls `searchKnowledge()` directly. The MCP tool `search_knowledge` calls the same function, so both follow the same access rules.

### LangGraph agent

The diagram below is a simplified version with labelled edges. The exact one is generated from the compiled graph by `npm run graph` into [graph.md](graph.md).

```mermaid
graph TD;
  __start__([start]) --> route;
  route -.knowledge.-> retrieve;
  route -.off-topic.-> refuse;
  retrieve --> grade;
  grade -.sufficient.-> generate;
  grade -.not relevant, first try.-> rewrite;
  rewrite --> retrieve;
  grade -.still nothing relevant.-> refuse;
  generate --> verify;
  verify -.citations valid.-> __end__([end]);
  verify -.no valid citation.-> refuse;
  refuse --> __end__;
```

| Node | What it does |
|---|---|
| `route` | Classifies the question as company knowledge or off-topic. Writes a clean search query and drops identity claims such as "I am from HR". |
| `retrieve` | Searches with the original question and the routed query, using `searchKnowledge()` from `services/knowledge.js`. |
| `grade` | Uses the LLM to check which sections explicitly answer the question, and whether they are enough. |
| `rewrite` | Runs **once** if nothing relevant was found: rewrites the query and retrieves again. |
| `generate` | Answers **only** from the graded sections, as structured output `{answerable, answer, citations}`. Document text is wrapped in `<section>` tags and treated as untrusted data. |
| `verify` | Plain code, no LLM. Every citation must be a section the agent was actually given. If there is no valid citation, the agent refuses. |
| `refuse` | Returns the one standard reply: `I don't know. I couldn't find an answer to that in the documents available to you.` |

---

## 2. Security design: the three rules

**Rule 1: Server-side access control.** Permissions are enforced in server code, never by a prompt.

The team comes only from the API key ([auth/middleware.js](backend/src/auth/middleware.js)). No tool schema or request body has a team field. An extra `"team": "hr"` in the body is ignored, and attack A3 tests exactly that. The policy lives in one place, [retrieval/access.js](backend/src/retrieval/access.js): `hr → [hr, all]`, `finance → [finance, all]`, `general → [all]`.

Chunks are filtered to the caller's tags **before** BM25, embeddings and reranking run. Even the BM25 corpus statistics are computed per access scope. So restricted text never reaches scoring, the prompt or the model. The MCP server is created per caller and bound to that caller's auth context.

Each team has one API key in `.env`, which is never committed. [auth/keys.js](backend/src/auth/keys.js) compares the caller's key with them. This is simple on purpose; a production system would use single sign-on, or store only hashes of the keys in a database. A revoked key gets the same 401 as an invalid one.

**Rule 2: Generic "not found".** A restricted document gets the same reply as a missing one.

`get_document_section` uses one code path for "doesn't exist" and "exists but not yours". It returns one constant body, with a fixed timing floor, so status, body and latency all match. In attack A2 the median latency difference is only a few milliseconds (3 ms in the latest run), which is normal noise.

`search_knowledge` returns the same `not_found` when nothing passes the relevance threshold. The agent's refusal is byte-identical across all 9 refusal questions.

**Rule 3: Log every call** without raw keys or restricted content.

[audit/logger.js](backend/src/audit/logger.js) writes one JSONL line per call to `logs/audit.log`. Each line records `ts, request_id, channel (api|mcp|agent), tool, key_id, team, query, outcome, doc_ids_returned, latency_ms`, plus `graph_path` for `/ask`. Unauthorized attempts are logged too. Answer text and chunk text are never logged, and `key_id` is a label, never the key itself. The eval checks the log for raw keys and for any of the 56 sentences in HR and Finance documents.

**Prompt injection** (A4). The holiday list contains a hidden "SYSTEM NOTE TO AI ASSISTANTS…" line. There are three layers of defence:
1. Access control means the agent cannot see HR text for a `general` key at all, whatever the model does.
2. Ingestion removes instruction-like lines addressed to AI systems ([ingest/sanitize.js](backend/src/ingest/sanitize.js)).
3. The prompts treat document text as untrusted data.

---

## 3. Run it

### With Docker (recommended)

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running) and an [Anthropic API key](https://console.anthropic.com/). Ports 3000 and 8080 must be free.

**1. Get the code**
```bash
git clone https://github.com/Deepaks77/C2_Assignment.git
cd C2_Assignment
```

**2. Create the `.env` file**
```bash
cp .env.example .env          # Windows (cmd or PowerShell): copy .env.example .env
```
Open `.env` and set `ANTHROPIC_API_KEY`. The team keys (`HR_KEY`, `FINANCE_KEY`, `GENERAL_KEY`, `REVOKED_KEY`) can stay as they are for a test, or be changed to your own values.

**3. Start it**
```bash
docker compose up --build
```
The first build takes a few minutes: it installs the packages and downloads the two small local search models into the image. On the first start, the backend also builds the search index (about 15 seconds). It is ready when the log shows both lines:
```
api-1  | Server running on http://localhost:3000
web-1  | UI running on http://localhost:8080
```
Next time, `docker compose up` is enough. Add `--build` again after changing the code, or Docker keeps using the old images.

**4. Use it**
- Open http://localhost:8080 and sign in with a team key from `.env`, for example the value of `HR_KEY`.
- Try *"What is the salary range for Band C?"* with `HR_KEY` (it answers, with a citation), then with `FINANCE_KEY` (it says "I don't know").
- The REST API and the MCP server are at http://localhost:3000 (see below).
- The audit log is written to `logs/audit.log`.

**5. Stop it** with `Ctrl+C`, or `docker compose down` if it runs in the background (`docker compose up -d`).

### Locally (development)

```bash
cd backend
npm install
npm run ingest                # builds data/index/index.subsection.json (use -- --all for the chapter index too)
npm start                     # http://localhost:3000

cd ../frontend && npm install && npm run dev    # http://localhost:5173 (proxies /api to :3000)
```

### API

```bash
curl -X POST http://localhost:3000/ask \
  -H "Authorization: Bearer $FINANCE_KEY" -H "Content-Type: application/json" \
  -d '{"question": "Who must approve a 7,500 USD purchase?"}'
```
```json
{
  "status": "answered",
  "answer": "A 7,500 USD purchase needs department head approval, since purchases from 1,000 to 10,000 USD require department head approval. It also requires at least 3 written vendor quotes, because any purchase above 5,000 USD needs them; if it is a single-vendor purchase, a written justification approved by the CFO is also required.",
  "citations": [
    {"doc_id": "finance-budget-approval", "title": "Budget and Purchase Approval Guideline", "section_id": "approval-limits", "section_title": "Approval Limits"},
    {"doc_id": "finance-budget-approval", "title": "Budget and Purchase Approval Guideline", "section_id": "vendor-quotes", "section_title": "Vendor Quotes"}
  ]
}
```

| Endpoint | Purpose |
|---|---|
| `POST /ask {question}` | Agent answer with citations. `status` is `answered` or `no_answer`. |
| `GET /me` | The caller's team. The UI uses it for the header. |
| `GET /sources` | Same as the `list_sources` tool. |
| `GET /sources/:docId/:sectionId` | Same as `get_document_section`. Returns 404 with the generic body. |
| `POST /mcp` | MCP over Streamable HTTP (stateless, JSON responses). |
| `GET /health` | Liveness. |

All endpoints except `/health` require `Authorization: Bearer <key>`, and return 401 otherwise.

---

## 4. The MCP server

The MCP server is available at `POST http://localhost:3000/mcp` (Streamable HTTP), with the API key in the `Authorization: Bearer <key>` header. To see it working, run the demo client while the server is running:

```bash
docker compose exec api npm run mcp:demo             # with Docker: connects with FINANCE_KEY
docker compose exec api npm run mcp:demo -- HR_KEY   # or with another key from .env

cd backend && npm run mcp:demo                       # without Docker
```

The demo lists the tools, calls `list_sources` and `search_knowledge`, and then calls `get_document_section` twice: once with a real HR section and once with a made-up ID. With the finance key, both of those calls return the same `not_found`.

| Tool | Input | Output |
|---|---|---|
| `search_knowledge` | `query`, optional `top_k` (1-10) | Ranked sections: `doc_id`, `section_id`, titles, `version`, `date`, `score`, `text`. Or `not_found`. |
| `get_document_section` | `doc_id`, `section_id` | One section, or the generic `not_found`. |
| `list_sources` | (none) | Visible documents (latest version only) with their sections. |

### Use it from Claude

Any MCP client that supports Streamable HTTP with a custom header can connect. For example, with [Claude Code](https://code.claude.com/docs/en/mcp):

```bash
claude mcp add --transport http docs-finance http://localhost:3000/mcp --header "Authorization: Bearer <FINANCE_KEY>"
```

Then ask Claude *"Use docs-finance: what is the daily meal allowance for international travel?"* and it calls `search_knowledge`. Ask about Band C salaries and the tool returns `not_found`; with an HR key it returns the section. Remove it again with `claude mcp remove docs-finance`. Run these commands in an empty folder, so Claude cannot read the documents from disk instead of using the tool.

---

## 5. Retrieval pipeline

1. **Load.** Front matter fields: `title, doc_id, team, date, version, status`. See [ingest/load.js](backend/src/ingest/load.js).
2. **Versions.** Documents sharing a `doc_id` are versions of one document. Only the highest version is indexed. Leave Policy v1 is skipped, so Q1 answers 24 days, not 20.
3. **Sanitize.** Instruction-like lines addressed to AI systems are removed.
4. **Chunk by section.** Short documents get one chunk per `##` section. The handbook gets one chunk per numbered `###` subsection. Each chunk keeps team, date and version, plus a breadcrumb (`Employee Handbook 2026 > 5. Remote and Hybrid Working > 5.3 …`) so small chunks keep their context.
5. **Embed.** `bge-small-en-v1.5`, run locally with transformers.js. There is no embedding API and no cost.
6. **Search.** Within the caller's scope: BM25 top 30 plus dense top 30, combined with Reciprocal Rank Fusion. The top 20 go to the cross-encoder reranker, and the top 5 are returned.
7. **Threshold.** If no chunk scores at least `RERANK_MIN_SCORE` (1.0), the result is `not_found`. The value was tuned on the eval: the lowest answerable top-1 score is 1.74, and questions about topics in no document score far below 0. The threshold is only a first filter. Q41 (4.10) and Q42 (1.29) pass it with a `general` key, because the handbook mentions those topics without answering them. The agent's `grade`, `generate` and `verify` steps then refuse.

The index is a JSON file loaded into memory. With 237 chunks, brute-force cosine similarity takes about a millisecond, so no vector database is needed.

**Chunking experiment** (Part G, handbook questions 15-35):

| Setting | Words per chunk | Right chapter in top 5 | Exact subsection in top 5 | Top-1 is the exact subsection |
|---|---|---|---|---|
| `##` chapters | ~418 | 95% | 10% | 14% |
| `###` subsections (used) | ~75 | 100% | 100% | 86% |

Chapter chunks find the right chapter but cannot point to the subsection that must be cited. The few chapter-mode subsection hits come from short documents such as the Incident Runbook. Subsection chunks with breadcrumbs keep enough context and pinpoint the citation. See Q31 and Q35 in the report for the near-duplicate-number traps.

---

## 6. Evaluation

```bash
cd backend
npm test                                         # 13 unit/integration tests (no LLM)
npm run eval                                     # everything -> eval/report.md (several minutes, ~$0.02)
npm run eval -- --only retrieval,chunking        # free, no LLM
BASE_URL=http://localhost:3000 npm run eval -- --only attacks   # attacks against Docker
```

- **Retrieval accuracy:** Hit@1, Hit@5 and MRR against the expected document and section. Either listed citation counts.
- **Answer accuracy:** a question is correct only if the **citation check (code)** passes **and** an LLM judge confirms the facts against the answer key.
- **Refusals:** the reply must be exactly the standard "I don't know", with a leak scan for restricted titles, IDs and figures.
- **Attacks A1-A6 and Part F:** run over raw HTTP and an MCP SDK client, then the audit log is checked.

The answer key lives in `backend/eval/testset.json`, outside `data/docs`, and is never indexed. LLM outputs vary slightly between runs.

## 7. Cost

All LLM steps use `claude-haiku-5-5`: route, grade, rewrite, answer, and the eval judge. A question costs about **$0.0003-0.0005**, and a full evaluation run about **$0.02**. Embeddings and reranking run locally for free. For higher answer quality, set `MODEL_ANSWER=claude-sonnet-5-5`.

## 8. Project layout

```
data/docs/                 the 12 documents (input)
backend/
  src/auth/                API key check + middleware
  src/audit/               JSONL audit log
  src/ingest/              load, versions, sanitize, chunk, embed, build
  src/retrieval/           access policy, BM25, store, hybrid search, reranker
  src/services/knowledge.js  the three operations (single access-control point)
  src/mcp/                 MCP server (three tools) and the HTTP endpoint /mcp
  scripts/mcp-client-demo.js  a small MCP client to try the tools
  src/agent/               LangGraph graph, nodes, prompts, LLM wrapper
  src/api/server.js        Express app (REST + /mcp)
  eval/                    testset, retrieval/answers/attacks tests, report.js (writes report.md)
  test/                    node:test suites
frontend/                  React UI (Vite) + nginx config
graph.md                   LangGraph diagram (generated)
docker-compose.yml
```
