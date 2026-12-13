# EquipFlow UI

The Angular front end for the EquipFlow maintenance copilot. It talks to the WebApi in the same
repository (`src/WebApi`), and it is built so the demo can be given from the browser alone.

Four screens, in demo order:

1. **Sign in** with one of the four seeded accounts, and switch role from the sidebar at any time.
2. **Ask and cite**: hybrid retrieval over the plant corpus, with the source document, section, page
   and score shown for every answer.
3. **Work orders**: list, create, detail with safety prerequisites, the approval audit trail, and a
   role-gated action bar (submit, approve, reject, edit-and-approve, dispatch).
4. **Diagnose**: the three-agent workflow, with the pipeline visible, the draft work order it
   produces, and the recorded run that can be inspected afterwards.
5. **Budget**: the cost governor meter, plus the 402 refusal card rendered from the structured body.

---

## Requirements

- Node.js 20.19+ or 22.12+ and npm (built and tested on Node 22).
- The API running on `http://localhost:5036` in the Development environment.
- A browser. Nothing else. Angular CLI is a local dev dependency, no global install needed.

## Run it

**1. Start the backend** (from the repository root, in a separate terminal):

```bash
docker compose up -d          # PostgreSQL with pgvector on host port 5433
dotnet run --project src/WebApi
```

The API listens on `http://localhost:5036`. Its CORS policy already allows `http://localhost:4200`.
The first run seeds 4 users, 12 equipment records, 4 budgets and the document corpus.

If the corpus or users are missing, seed explicitly:

```bash
dotnet run --project src/WebApi -- --seed
```

**2. Start the UI** (from this folder):

```bash
npm install
npm start
```

Open `http://localhost:4200`.

**3. Sign in.** Every seeded account uses the password `password`:

| Username     | Role       | Can do                                                       |
|--------------|------------|--------------------------------------------------------------|
| `technician` | Technician | Search, analyze, create and submit work orders               |
| `engineer`   | Engineer   | Same AI access, deeper diagnostic work                       |
| `manager`    | Manager    | Fleet-wide work order visibility, no approvals               |
| `supervisor` | Supervisor | Approve, reject, edit-and-approve, dispatch. **No AI access** |

The role comes from the JWT. The sidebar has a role switcher that re-authenticates as another seeded
account, so the demo never needs a second browser window.

## Demo path, click by click

1. **Sign in** as `technician`. Land on **Ask and cite**.
2. Click the chip `What are the common causes of P-101 overheating?`.
   - The answer is the troubleshooting guide's section 2, quoted word for word.
   - The panel on the right names the document, the section, page 3, the rank and the fused score.
   - Point at the muted line under the citation: the corpus is synthetic sample documentation.
   - Open one of the "other passages retrieved" rows to show the retrieval found several candidates.
3. **Diagnose**. The example symptom is pre-filled. Press **Run the three agents**.
   - The pipeline shows the three agents and the tools each one may call.
   - The run takes 30 to 120 seconds on CPU inference; the elapsed timer is honest about that.
   - When it returns: the draft work order, the diagnostic steps with their evidence chunks, and the
     safety checklist. Below them, the run read back from `GET /api/runs/{id}` with per-step
     durations and cost.
   - Press **Create this work order**. It creates the draft, then one prerequisite per checklist
     item, and opens the work order.
4. On the work order: add or complete a safety prerequisite if one is still open, then
   **Submit for approval**. The page re-renders in place: status, stepper and audit trail all update.
5. **Switch role** to `supervisor` in the sidebar (this is the part to point at: the action bar
   changed completely).
   - Open the submitted work order from **Approvals**.
   - Type a decision comment, press **Approve**. The page re-renders and **Dispatch to the floor**
     appears.
   - Press it. The audit trail now reads Submitted, Approved, Dispatched.
6. **Budget**. The meter shows consumed, reserved and available, plus the recent runs.
7. Back as `technician`, run **Diagnose** again. To show the refusal, the API has to return 402:
   spend the budget down, or point the API at a budget that is nearly exhausted. The card reads the
   `remaining_budget_usd`, `estimated_cost_usd` and `options` from the 402 body.

Everything in that path was walked end to end in a headless browser against a mock API. See
"Verified" below.

## What each screen proves

- **Ask and cite** is retrieval, not generation. The answer is the retrieved chunk; the citation is
  the proof. There is no model in that path at all, and the screen says so.
- **Diagnose** is the agentic workflow: three agents, allow-listed tools, a budget reservation per
  step, and an event log that can be read back after the fact.
- **Work orders** is the domain state machine: Draft, PendingApproval, Approved, Rejected,
  Dispatched, with the approval gate enforced in the domain rather than in the UI.
- **Budget** is the cost governor: reserve before the call, reconcile after, refuse with a structured
  402 instead of an exception.

## What is real and what is not

Real:

- Everything is wired to the actual endpoints. No mock data in the app.
- JWT from `POST /api/auth/login`, stored in `localStorage`, attached by a functional interceptor.
- Route guards on the shell and per-role guards on Ask, Diagnose and Create.
- Every action re-reads the work order from the API afterwards, so what you see is what the server has.

Deliberately not built:

- **No chat/SSE screen.** `POST /api/chat` streams over SSE and would need fetch-based streaming with
  a bearer header; the Diagnose screen covers the agentic story without it.
- **No tests.** One person, one week, demo first.
- **No state management library.** Angular signals plus services.
- **No design system.** Tailwind only, one accent colour.
- **No document upload screen.** `POST /api/documents` exists; ingesting is not part of the demo.

Limitations worth knowing before the demo:

- **Supervisor cannot use the AI screens.** The API restricts `/api/search`, `/api/ai/analyze` and
  work order creation to Technician, Engineer and Manager. The UI hides those routes for a supervisor
  and the guard sends them to the work order list. Do the AI part as the technician, then switch.
- **There is no endpoint that lists approved work orders.** `GET /api/workorders` returns the work
  orders you created; `GET /api/workorders/pending-approvals` returns what is waiting for a decision.
  So approving and dispatching both happen on the detail page, which is why the action bar re-renders
  in place rather than sending you back to a list.
- **The analyze call cannot report live progress.** The workflow appends its events to the database
  when it finishes, so polling `GET /api/runs/{id}` mid-run returns nothing. The progress panel shows
  elapsed time and says so, rather than inventing a percentage. The recorded run appears after the
  call returns.
- **Search needs the embedding model.** Retrieval embeds the query with the same model as the corpus
  (`mxbai-embed-large` through Ollama). If Ollama is not running, search fails with a readable error
  rather than silently returning nothing.

## Configuration

`src/app/core/config.ts`:

```ts
export const API_BASE_URL = 'http://localhost:5036';
```

Change that one line if the API runs elsewhere. The seeded accounts and the ready-made demo questions
live in the same file.

## API details the UI handles explicitly

- The role claim is read from `http://schemas.microsoft.com/ws/2008/06/identity/claims/role`, with
  fallbacks to `role`, `roles` and the WS-Federation URI. Decoding is defensive because the claim
  shape depends on the token handler.
- Enums come back as strings (`JsonStringEnumConverter` is registered on the API), so statuses are
  compared as `PendingApproval`, not `1`.
- `POST /api/workorders` returns the new id as a bare JSON string, which is parsed rather than assumed.
- The 402 body uses snake_case keys on purpose (`remaining_budget_usd`), so the refusal card reads
  those exact names.
- The analyze request sends its own `X-Correlation-Id`, which the API uses as the run id, so the run
  can be read back from `GET /api/runs/{id}` straight after.

## Project layout

```
src/app/
  core/            config, models, JWT decoding, auth service, interceptor, guards, API client, formatting
  shared/          citation panel, audit timeline, budget refusal card, rich text renderer, status badge
  layout/          the app shell: sidebar, role switcher, top bar
  pages/           login, ask, work-orders, work-order-create, work-order-detail, diagnose, budget
```

The rich text renderer turns a retrieved markdown chunk into typed blocks (headings, paragraphs,
lists, tables) and never injects HTML, so document text cannot become markup.

## Verified

What was actually run, on Node 22.24 / Angular 20.3:

- `npm install` and `npm run build` (production, AOT) both succeed. Initial bundle 323 kB raw,
  88 kB gzipped.
- The built app was driven in headless Chromium through: sign in as technician, ask the P-101
  question, open the work order list, open a draft, complete a prerequisite, submit it, switch to
  supervisor, approve, dispatch, open the budget, run the diagnosis, and trigger a 402 refusal. No
  console errors.
- That run used a mock API that served the real seed document text, not the live backend. The UI has
  **not** been run against your running WebApi yet. Do one pass of the demo path on your machine
  before the interview.

## Screenshots

`screenshots/` in this archive shows each step of the demo path as rendered by that headless run.
