import type { CardStatus } from '../types/waveit';

const ALLOWED_TRANSITIONS: Record<CardStatus, CardStatus[]> = {
  unactivated: ['active', 'retired'],
  active: ['suspended', 'retired'],
  suspended: ['active', 'retired'],
  retired: [],
};

export function canTransitionStatus(from: CardStatus, to: CardStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function getAllowedTransitions(from: CardStatus): CardStatus[] {
  return [...ALLOWED_TRANSITIONS[from]];
}

export function calculateActivationRate(
  activatedCount: number,
  totalEligibleCount: number
): number {
  if (totalEligibleCount <= 0) return 0;
  const pct = (activatedCount / totalEligibleCount) * 100;
  return Math.round(pct * 10) / 10;
}

export function formatStatusLabel(status: CardStatus): string {
  switch (status) {
    case 'unactivated':
      return 'Unactivated';
    case 'active':
      return 'Active';
    case 'suspended':
      return 'Suspended';
    case 'retired':
      return 'Retired';
  }
}

export function formatNfcStatusLabel(status: string): string {
  switch (status) {
    case 'not_programmed':
      return 'Not programmed';
    case 'programmed':
      return 'Programmed';
    case 'tested':
      return 'Tested';
    case 'locked':
      return 'Locked';
    default:
      return status;
  }
}
