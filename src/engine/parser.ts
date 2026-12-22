import type { Command, Verb } from '../types';

const VALID_VERBS: ReadonlySet<Verb> = new Set([
  'hack',
  'bribe',
  'crack',
  'escape',
  'start',
  'status',
  'help',
  'profile',
  'crew',
]);

const VALID_TARGETS: Record<string, string[]> = {
  hack: ['cctv', 'alarm', 'power', 'server', 'supply', 'keycard', 'keyring'],
  crack: ['safe', 'mainframe', 'terminal'],
  bribe: ['guard', 'insider'],
};

// parseCommand('/heist hack cctv')  -> { verb: 'hack', target: 'cctv', flags: [] }
// parseCommand('/heist start --hard') -> { verb: 'start', flags: ['--hard'] }
// parseCommand('/heist status')       -> { verb: 'status', target: undefined, flags: [] }
export function parseCommand(body: string): Command | null {
  const match = body.match(
    /^\/heist\s+(\w+)(?:\s+([a-z][\w-]*))?((?:\s+--[\w-]+)*)/i
  );
  if (!match) return null;

  const verb = match[1].toLowerCase() as Verb;
  if (!VALID_VERBS.has(verb)) return null;

  const flags = (match[3] ?? '').trim().split(/\s+/).filter(Boolean);
  const target = match[2]?.toLowerCase();

  // Reject invalid targets immediately
  if (target && VALID_TARGETS[verb] && !VALID_TARGETS[verb].includes(target)) {
    return null;
  }

  return {
    verb,
    target,
    flags,
  };
}
