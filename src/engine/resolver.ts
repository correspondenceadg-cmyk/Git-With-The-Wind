import type { Command, HeistState, TurnResult } from '../types';
import {
  resolveHack,
  resolveBribe,
  resolveCrack,
  resolveEscape,
  resolveStart,
  resolveStatus,
  resolveHelp,
  resolveCrew,
} from '../game/actions';

// resolveTurn(state, { verb: 'hack', target: 'cctv', flags: [] })
//   -> { success: true, heatDelta: -5, moneyDelta: 0, message: '...', bruteForceDelta: -1 }
export function resolveTurn(state: HeistState, command: Command): TurnResult {
  switch (command.verb) {
    case 'hack':
      return resolveHack(state, command);
    case 'bribe':
      return resolveBribe(state, command);
    case 'crack':
      return resolveCrack(state, command);
    case 'escape':
      return resolveEscape(state, command);
    case 'start':
      return resolveStart(state, command);
    case 'status':
      return resolveStatus(state, command);
    case 'help':
      return resolveHelp(state, command);
    case 'crew':
      return resolveCrew(state);
    case 'profile':
      return { success: true, advanceTurn: false, heatDelta: 0, moneyDelta: 0, message: 'Run /heist profile to see your record.' };
  }
}
