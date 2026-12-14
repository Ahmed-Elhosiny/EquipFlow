import { Role } from './models';

/**
 * Base URL of the EquipFlow API.
 * `dotnet run` on the WebApi project listens here in Development.
 * The API's CORS policy already allows http://localhost:4200.
 */
export const API_BASE_URL = 'http://localhost:5036';

/** Every seeded demo account uses this password (see DatabaseSeeder.SeedUsersAsync). */
export const DEMO_PASSWORD = 'password';

export interface DemoAccount {
  userId: string;
  username: string;
  role: Role;
  blurb: string;
}

/** The four seeded users, in the order the demo walks through them. */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    userId: '00000000-0000-0000-0000-000000000001',
    username: 'technician',
    role: 'Technician',
    blurb: 'Raises and submits work orders'
  },
  {
    userId: '00000000-0000-0000-0000-000000000002',
    username: 'engineer',
    role: 'Engineer',
    blurb: 'Investigates faults and plans maintenance checks'
  },
  {
    userId: '00000000-0000-0000-0000-000000000003',
    username: 'manager',
    role: 'Manager',
    blurb: 'Reviews plant work and manages maintenance priorities'
  },
  {
    userId: '00000000-0000-0000-0000-000000000004',
    username: 'supervisor',
    role: 'Supervisor',
    blurb: 'Approves work before anyone touches the machine'
  }
];

/** Ready-made questions for the demo, matched to sections that exist in the seed corpus. */
export const DEMO_QUESTIONS = [
  'What are the common causes of P-101 overheating?',
  'What steps and PPE does LOTO-001 require before I open a pump?',
  'How do I replace the mechanical seal on P-101?',
  'What are the 500 hour maintenance tasks for the P-101?'
];

/** Example symptom used to fill the diagnose form during a demo. */
export const DEMO_SYMPTOM =
  'P-101 bearing housing is running hot at 85 C about 20 minutes after greasing, and the vibration reading climbed from 3.1 to 4.8 mm/s rms this week.';
