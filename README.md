# EquipFlow UI

EquipFlow is a maintenance copilot for a factory floor. A technician asks a question about a machine and gets the answer quoted from the plant documentation with the document, section and page it came from; when a fault needs work, three agents draft a work order that a supervisor must approve before anyone touches the equipment.

This repository is the Angular front end; the API it talks to lives at https://github.com/Ahmed-Elhosiny/iti-equipflow-d5t3.

## Screens

<img src="screenshots/01-login.png" alt="EquipFlow login screen" width="100%">

Shows the sign-in page and the four seeded demo roles.

<img src="screenshots/03-ask-answer.png" alt="Ask and cite answer with document citation" width="100%">

Shows a documentation-grounded answer with its source document, section and page.

<details>
<summary>More screens</summary>

<table>
  <thead>
    <tr><th>Screen</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><img src="screenshots/06-work-order-approval.png" alt="Work order approval screen" width="100%"><br>Shows a submitted work order awaiting a supervisor's decision.</td>
    </tr>
    <tr>
      <td><img src="screenshots/09-diagnose-result.png" alt="Diagnosis result screen" width="100%"><br>Shows the three-agent diagnosis, evidence and drafted work order.</td>
    </tr>
    <tr>
      <td><img src="screenshots/07-budget.png" alt="Budget screen" width="100%"><br>Shows budget consumed, reserved and available for agent runs.</td>
    </tr>
    <tr>
      <td><img src="screenshots/10-budget-402.png" alt="Structured HTTP 402 refusal" width="100%"><br>Shows the structured refusal when a run exceeds the remaining budget.</td>
    </tr>
  </tbody>
</table>
</details>

## Architecture

The Angular front end separates API, authentication and shared rendering logic from the shell and user-facing pages. It calls the API in the linked repository for retrieval, diagnosis, work orders and budget data.

```text
src/app/
  core/       API client, authentication, configuration, models and utilities
  shared/     Reusable UI such as citations, rich text and budget refusal
  layout/     Application shell and navigation
  pages/      Login, ask, chat, work orders, diagnose and budget
```

## Stack

Angular 20 standalone components with signals, Tailwind CSS and TypeScript. There is no state management library.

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

All four seeded users use the password `password`:

| Username | Role | What the role can do in the API |
| --- | --- | --- |
| `technician` | Technician | Search manuals, run analysis, create work orders and submit them for approval. |
| `engineer` | Engineer | Same AI and work-order access as a technician, for deeper diagnostic work. |
| `manager` | Manager | Use AI and create work orders, with fleet-wide work-order visibility; cannot approve or dispatch. |
| `supervisor` | Supervisor | Review pending work orders, approve, reject, edit-and-approve, and dispatch; has no AI access. |

## Demo path

1. Sign in as `technician`, ask the suggested machine question, and inspect its document, section and page citation.
2. Open **Diagnose** and run the three-agent analysis to see its evidence, diagnostic plan and draft work order.
3. Create the work order, complete any safety prerequisites, and submit it for approval.
4. Switch to `supervisor`, review the submitted work order, approve it, then dispatch it.
5. Open **Budget** to view spend and reservations; run analysis with insufficient remaining budget to show the structured 402 refusal.

## The AI parts

Manual search uses hybrid retrieval with reciprocal rank fusion to combine ranked results. The answer is quoted from retrieved plant documentation, and each result carries its document, section and page citation.

The three-agent workflow searches manuals and fault history, gathers equipment specifications and generates a safety checklist, then drafts and validates a work order. Its tools are `SearchManuals`, `QueryFaultHistory`, `GetEquipmentSpecs`, `GenerateSafetyChecklist`, `DraftWorkOrder` and `ValidateBudget`.

The cost governor estimates and reserves budget for agent work, then reconciles the cost. When the remaining budget is insufficient, the API returns a structured HTTP 402 refusal with the remaining budget, estimated cost and available options.

## What is honest about this build

The corpus is synthetic. The screenshots were captured from a run against a mock API, not the live backend. There are no tests. The chat screen can reopen saved conversations and their sources. The supervisor has no AI access by design. The analyze call cannot report live progress.
