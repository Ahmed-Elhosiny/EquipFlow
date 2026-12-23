import { environment } from '../../environments/environment';

/**
 * Base URL of the EquipFlow API, from the build's environment file.
 *
 * `ng serve` uses src/environments/environment.ts (the local `dotnet run` port), and the
 * production build swaps in environment.prod.ts through `fileReplacements` in angular.json,
 * so a deployed build points at the deployed API without touching this file.
 *
 * Keep the value free of a trailing slash: auth.interceptor.ts matches every outgoing URL
 * against it with `startsWith` to decide whether to attach the bearer token.
 */
export const API_BASE_URL = environment.apiBaseUrl;

/**
 * Ready-made questions for the demo. The first three are answered from the seeded corpus.
 * The last one is deliberately outside it: there is no K-501 in this plant, so the API
 * refuses instead of inventing an answer (the same case the eval harness scores as GM-036).
 */
export const DEMO_QUESTIONS = [
  'What are the common causes of P-101 overheating?',
  'What steps and PPE does LOTO-001 require before I open a pump?',
  'How do I replace the mechanical seal on P-101?',
  'What is the casing bolt torque on the K-501 compressor?'
];

/** The question used for the refusal beat of the demo. Kept separate so the UI can label it. */
export const DEMO_REFUSAL_QUESTION = DEMO_QUESTIONS[DEMO_QUESTIONS.length - 1];

/** Example symptom used to fill the diagnose form during a demo. */
export const DEMO_SYMPTOM =
  'P-101 on Line-1 is vibrating and losing pressure. The vibration reading climbed from 3.1 to 4.8 mm/s rms this week and the discharge pressure is down about 15%.';
