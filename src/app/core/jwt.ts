import { Role } from './models';

const ROLE_CLAIM_URI = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';
const ROLE_CLAIM_URI_SHORT = 'http://schemas.microsoft.com/ws/2008/identity/claims/role';
const ROLE_CLAIM_LEGACY = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role';
const NAME_ID_URI = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier';
const NAME_URI = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name';

const KNOWN_ROLES: Role[] = ['Technician', 'Engineer', 'Manager', 'Supervisor'];

export interface TokenClaims {
  [key: string]: unknown;
}

/** Decodes a JWT payload without verifying it. Verification is the API's job. */
export function decodeJwt(token: string): TokenClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) {
      return null;
    }

    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) {
      bytes[index] = binary.charCodeAt(index);
    }

    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    return typeof parsed === 'object' && parsed !== null ? (parsed as TokenClaims) : null;
  } catch {
    return null;
  }
}

function normalizeRole(value: string): Role | null {
  const trimmed = value.trim();
  const match = KNOWN_ROLES.find((role) => role.toLowerCase() === trimmed.toLowerCase());
  return match ?? null;
}

/**
 * Reads the role claim defensively.
 * The API writes ClaimTypes.Role, which can surface as the full WS-Federation URI,
 * a short "role" claim, or an array. All three are handled.
 */
export function readRole(claims: TokenClaims | null): Role | null {
  if (!claims) {
    return null;
  }

  const candidates = [
    claims[ROLE_CLAIM_URI],
    claims[ROLE_CLAIM_URI_SHORT],
    claims['role'],
    claims['roles'],
    claims[ROLE_CLAIM_LEGACY]
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const role = normalizeRole(candidate);
      if (role) {
        return role;
      }
    }

    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        if (typeof item === 'string') {
          const role = normalizeRole(item);
          if (role) {
            return role;
          }
        }
      }
    }
  }

  return null;
}

export function readUsername(claims: TokenClaims | null): string {
  if (!claims) {
    return '';
  }

  const candidates = [claims['unique_name'], claims['name'], claims[NAME_URI], claims['preferred_username']];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate;
    }
  }

  return '';
}

export function readUserId(claims: TokenClaims | null): string {
  if (!claims) {
    return '';
  }

  const candidates = [claims['sub'], claims[NAME_ID_URI], claims['nameid']];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate;
    }
  }

  return '';
}

export function isExpired(claims: TokenClaims | null): boolean {
  const exp = claims?.['exp'];
  if (typeof exp !== 'number') {
    return false;
  }

  return exp * 1000 <= Date.now();
}
