# EquipFlow UI

EquipFlow is a maintenance copilot for a factory floor. A technician describes what a machine is doing, three agents search the plant documentation, plan the checks and the safety steps, and draft a work order that an engineer or a supervisor must approve before anyone touches the equipment. The same documentation can be asked a direct question and answers with the manual wording and the page it came from.

This repository is the Angular front end; the API it talks to lives at https://github.com/Ahmed-Elhosiny/iti-equipflow-d5t3.

## Screens

<img src="screenshots/04-diagnose-plan.png" alt="Diagnose screen with the three agents, cited diagnostic steps, safety steps and the draft work order" width="100%">

Diagnosis is the front page. The three agents show their tools and their real durations from the run log, every diagnostic step carries the manual passage behind it, the mandatory safety steps are marked, and the draft work order sits underneath with the actions that move it forward.

<img src="screenshots/07-supervisor-decision.png" alt="Supervisor decision on the same screen" width="100%">

Approving belongs to an Engineer or a Supervisor, routed by who raised the order, and the API refuses it for anyone else. The work order is handed over with one click and decided on the same screen, with the safety steps and the audit line in front of the approver.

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
| `/diagnose` | Technician, Engineer | The front page: symptom in, cited plan and safety steps, draft work order out. |
| `/ask` | Technician, Engineer, Supervisor | Ask the manuals. Quoted answer with its page, or a refusal. Supervisors can add a manual. |
| `/work-orders` | Technician, Engineer, Supervisor | The work order queue. An Engineer or a Supervisor sees what is waiting on their decision. |
| `/work-orders/new` | Technician, Engineer | A work order raised by hand. |
| `/work-orders/:id` | Technician, Engineer, Supervisor | The full record: safety steps, approval history, dispatch. |
| `/machines`, `/machines/:id` | Everyone | The machine registry, and one machine's record. |
| `/documents` | Everyone | The corpus the AI answers from, with the machine and line each document is filed under. Read-only. Machine and line have a column each, filled from the document when the upload recorded them; the seeded corpus predates that, so those rows show a dash. |
| `/budget` | Everyone | The cost governor from the inside: what the allowance has left, what each run cost, and the request-for-more loop. A Manager also sees the requests waiting for a decision, and can set a limit. |
| `/accounts` | Manager | Create and manage the crew's logins. |
| `/login` | — | Sign in as one of the four seeded roles. |

## Architecture

```text
src/app/
  core/       API client, authentication, configuration, models and utilities
  shared/     Citations, rich text, the budget refusal card and the run/cost drawer
  layout/     Application shell and navigation
  pages/      Login, diagnose, ask, work orders, machine, documents, budget, accounts
```

Angular 20 standalone components with signals and Tailwind CSS. There is no state management library.

## Run

1. Make sure the API is running. `src/app/core/config.ts` points at `http://localhost:5036`, which is the port `dotnet run --project src/WebApi` uses; change that constant to `http://localhost:5000` if the API is the Docker stack. The API already allows this app's origin, `http://localhost:4200`.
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
| `technician` | Technician | Ask the manuals, run the three-agent analysis, create work orders and submit them for approval. |
| `engineer` | Engineer | The same AI and work-order access, and it decides what a Technician raises: an order an Engineer raised goes to the Supervisor instead, and nobody decides their own. |
| `manager` | Manager | Accounts, the allowance (including setting a limit and reviewing requests for more) and the machine registry. No AI, no work orders, no manuals. Lands on Machines. |
| `supervisor` | Supervisor | Ask the manuals, decide what an Engineer raised, dispatch and cancel, and add a manual. Not the three-agent analysis. |

## Demo path

1. Sign in as `technician`. You land on **Ask the manuals**; open **Diagnose** from the nav.
2. Type `pump vibrating and losing pressure on line 1`, or press **Use the example symptom**, then **Start diagnosis**.
3. Watch the three agents: symptom matcher, diagnostic and safety planner, work order writer.
4. Read the plan. Each step shows its manual, section and page, and **Read the passage** opens the wording the step came from. The safety steps are listed with the mandatory ones marked.
5. **Create the draft work order**. The safety steps become tickable and the mandatory ones block the submission.
6. Tick the mandatory steps, then **Send for approval**.
7. The order a Technician raises waits on an **Engineer** (an Engineer's own order goes to the Supervisor, and nobody decides their own). **Sign out**, sign in as `engineer`, and open **Work orders**: it is waiting, with its safety record and **Approve**, **Edit and approve** and **Reject**. Then sign out and sign in as `supervisor` to dispatch it from the same record. Each person signs in with their own account; there is no role switcher.
8. Open **How this was made and what it cost** at the bottom of the screen for the run record and the allowance.
9. Go to **Ask the manuals**, ask a covered question, then ask `What is the casing bolt torque on the K-501 compressor?` There is no K-501 in this plant, so the answer is a refusal.
10. As the supervisor, add a manual: **Ask the manuals**, then **Add a manual**.

## The AI parts

Manual search uses hybrid retrieval with reciprocal rank fusion to combine ranked results. The answer is quoted from the retrieved plant documentation, and each result carries its document, section and page citation.

The three-agent workflow searches manuals and fault history, gathers equipment specifications and generates a safety checklist, then drafts and validates a work order. Its tools are `SearchManuals`, `QueryFaultHistory`, `GetEquipmentSpecs`, `GenerateSafetyChecklist`, `DraftWorkOrder` and `ValidateBudget`.

The cost governor estimates and reserves budget for agent work, then reconciles the cost. When the remaining budget is insufficient, the API returns a structured HTTP 402 refusal with the remaining budget, estimated cost and available options; the UI shows it as a wall with the numbers, not as a crash.

## What is honest about this build

- The corpus is synthetic. The screenshots in `screenshots/` were captured against a mock API, not the live backend, and they predate the current build: `07-budget.png` and `10-budget-402.png` show an earlier budget screen, and there is no committed image at all of the documents screen, so the route table above is the only description of it.
- There are no tests.
- The analyze call is one blocking request: the API writes the run events when the whole workflow finishes, so the UI can show the three agents working with an elapsed timer, and their real per-agent timings only once the run log lands. It does not stream per-agent progress.
- Approval is routed in the API: an Engineer decides what the crew raises, a Supervisor decides what an Engineer raises, and nobody decides their own. The analysis is closed to the supervisor, who keeps Ask the manuals. The UI keeps those rules and hands the work order over in one click rather than faking a single-account approval.
- A supervisor reviewing a work order cannot see its run record, because the work order does not store the run id.
