# EquipFlow UI

EquipFlow is a maintenance copilot for a factory floor. A technician describes what a machine is doing, three agents search the plant documentation, plan the checks and the safety steps, and draft a work order that a supervisor must approve before anyone touches the equipment. The same documentation can be asked a direct question and answers with the manual wording and the page it came from.

This repository is the Angular front end; the API it talks to lives at https://github.com/Ahmed-Elhosiny/iti-equipflow-d5t3.

## Screens

<img src="screenshots/04-diagnose-plan.png" alt="Diagnose screen with the three agents, cited diagnostic steps, safety steps and the draft work order" width="100%">

Diagnosis is the front page. The three agents show their tools and their real durations from the run log, every diagnostic step carries the manual passage behind it, the mandatory safety steps are marked, and the draft work order sits underneath with the actions that move it forward.

<img src="screenshots/07-supervisor-decision.png" alt="Supervisor decision on the same screen" width="100%">

Approving is a supervisor action and the API refuses it for any other role, so the work order is handed over with one click and decided on the same screen, with the safety steps and the audit line in front of the approver.

<details>
<summary>More screens</summary>

<table>
  <thead>
    <tr><th>Screen</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><img src="screenshots/09-diagnose-drawer.png" alt="How this was made and what it cost" width="100%"><br>The run record and the allowance, folded into one drawer: each agent and its tools, the run id, model calls, tokens, outcome, and what the run cost.</td>
    </tr>
    <tr>
      <td><img src="screenshots/11-ask-refusal.png" alt="A refusal shown as a result" width="100%"><br>Ask something the manuals do not cover and the answer is a refusal with the reason, not an invented torque value.</td>
    </tr>
    <tr>
      <td><img src="screenshots/12-ask-answer.png" alt="A quoted answer with its document, section and page" width="100%"><br>A documentation-grounded answer, quoted word for word, with its source document, section and page.</td>
    </tr>
  </tbody>
</table>
</details>

## Routes

| Route | Who | What it is |
| --- | --- | --- |
| `/diagnose` | Technician, Engineer, Manager; Supervisor with `?workOrder=<id>` | The front page: symptom in, cited plan and safety steps, draft work order out, and the supervisor decision when handed over. |
| `/ask` | Technician, Engineer, Manager | Ask the manuals. Quoted answer with its page, or a refusal. Managers can add a manual. |
| `/work-orders` | Everyone | The work order queue. Supervisors see what is waiting for their decision. |
| `/work-orders/:id` | Everyone | The full record: safety steps, approval history, dispatch. |
| `/documents` | Everyone | The corpus the AI answers from: what is in it and what kind of document each one is. Read-only. Machine and line have a column, filled from the document when the API returns them, which it does not yet, so both cells show a dash. |
| `/budget` | Everyone | The cost governor from the inside: what the allowance has left, what each run cost, and the request-for-more loop. Managers and supervisors also see the requests waiting for their decision. |
| `/fleet` | Manager, Supervisor | Every work order across the plant, filtered and paged by the API rather than in the browser, opening the same detail record. Supervisors can cancel from here. |
| `/decisions` | Supervisor | What that supervisor approved, rejected or cancelled, so an order stays visible after it leaves the pending queue. |
| `/login` | — | Sign in as one of the four seeded roles. |

## Architecture

```text
src/app/
  core/       API client, authentication, configuration, models and utilities
  shared/     Citations, rich text, the budget refusal card and the run/cost drawer
  layout/     Application shell and navigation
  pages/      Login, diagnose, ask, work orders, machine, documents, budget, fleet
```

Angular 20 standalone components with signals and Tailwind CSS. There is no state management library.

## Run

1. Make sure the API is running at `http://localhost:5036`.
2. Install the UI dependencies:

   ```bash
   npm install
   ```

3. Start the Angular development server:

   ```bash
   npm start
   ```

   Open `http://localhost:4200`.

Every seeded user signs in with their own account, and all four use the password `password`:

| Username | Role | What the role can do in the API |
| --- | --- | --- |
| `technician` | Technician | Search manuals, run the three-agent analysis, create work orders and submit them for approval. |
| `engineer` | Engineer | The same AI and work-order access as a technician, for deeper diagnostic work. |
| `manager` | Manager | Use AI and create work orders, with fleet-wide work-order visibility, and add manuals to the corpus. Cannot approve or dispatch. |
| `supervisor` | Supervisor | Review pending work orders, approve, reject, edit-and-approve and dispatch. No AI access, by design. |

## Demo path

1. Sign in as `technician`. You land on **Diagnose**.
2. Type `pump vibrating and losing pressure on line 1`, or press **Use the example symptom**, then **Start diagnosis**.
3. Watch the three agents: symptom matcher, diagnostic and safety planner, work order writer.
4. Read the plan. Each step shows its manual, section and page, and **Read the passage** opens the wording the step came from. The safety steps are listed with the mandatory ones marked.
5. **Create the draft work order**. The safety steps become tickable and the mandatory ones block the submission.
6. Tick the mandatory steps, then **Send for supervisor approval**.
7. **Sign out for the supervisor**, then sign in as `supervisor`. The order is in **Approvals**, with its safety record and **Approve**, **Edit and approve** and **Return for changes**. Each person signs in with their own account; there is no role switcher.
8. Open **How this was made and what it cost** at the bottom of the screen for the run record and the allowance.
9. Go to **Ask the manuals**, ask a covered question, then ask `What is the casing bolt torque on the K-501 compressor?` There is no K-501 in this plant, so the answer is a refusal.
10. Sign in as `manager` to add a manual: **Ask the manuals**, then **Add a manual**.

## The AI parts

Manual search uses hybrid retrieval with reciprocal rank fusion to combine ranked results. The answer is quoted from the retrieved plant documentation, and each result carries its document, section and page citation.

The three-agent workflow searches manuals and fault history, gathers equipment specifications and generates a safety checklist, then drafts and validates a work order. Its tools are `SearchManuals`, `QueryFaultHistory`, `GetEquipmentSpecs`, `GenerateSafetyChecklist`, `DraftWorkOrder` and `ValidateBudget`.

The cost governor estimates and reserves budget for agent work, then reconciles the cost. When the remaining budget is insufficient, the API returns a structured HTTP 402 refusal with the remaining budget, estimated cost and available options; the UI shows it as a wall with the numbers, not as a crash.

## What is honest about this build

- The corpus is synthetic. The screenshots in `screenshots/` were captured against a mock API, not the live backend, and they predate the current build: `07-budget.png` and `10-budget-402.png` show an earlier budget screen, and there is no committed image at all of the documents, fleet or decisions screens, so the route table above is the only description of those three.
- There are no tests.
- The analyze call is one blocking request: the API writes the run events when the whole workflow finishes, so the UI can show the three agents working with an elapsed timer, and their real per-agent timings only once the run log lands. It does not stream per-agent progress.
- Approving is supervisor-only in the API, and the analysis is closed to the supervisor. The UI keeps both rules and hands the work order over in one click rather than faking a single-account approval.
- A supervisor reviewing a work order cannot see its run record, because the work order does not store the run id.
- The supervisor has no AI access by design.
