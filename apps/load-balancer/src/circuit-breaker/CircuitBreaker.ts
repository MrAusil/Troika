export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
interface Entry { state: CircuitState; failures: number; openedAt: number; probeInFlight: boolean }

export class CircuitBreaker {
  private readonly entries = new Map<string, Entry>();
  constructor(private readonly failureThreshold: number, private readonly openDurationMs: number, private readonly now: () => number = Date.now) {}
  state(id: string): CircuitState { return this.entry(id).state; }
  isAvailable(id: string): boolean {
    const e = this.entry(id);
    if (e.state === 'CLOSED') return true;
    if (e.state === 'OPEN') return this.now() - e.openedAt >= this.openDurationMs;
    return !e.probeInFlight;
  }
  isEligible(id: string): boolean {
    const e = this.entry(id);
    return e.state === 'CLOSED' || e.state === 'HALF_OPEN' || this.now() - e.openedAt >= this.openDurationMs;
  }
  canRequest(id: string): boolean {
    const e = this.entry(id);
    if (e.state === 'CLOSED') return true;
    if (e.state === 'OPEN' && this.now() - e.openedAt >= this.openDurationMs) { e.state = 'HALF_OPEN'; e.probeInFlight = false; }
    if (e.state === 'HALF_OPEN' && !e.probeInFlight) { e.probeInFlight = true; return true; }
    return false;
  }
  recordSuccess(id: string): CircuitState { const e = this.entry(id); e.state = 'CLOSED'; e.failures = 0; e.probeInFlight = false; return e.state; }
  releaseProbe(id: string): void { const e = this.entry(id); if (e.state === 'HALF_OPEN') e.probeInFlight = false; }
  recordFailure(id: string): CircuitState {
    const e = this.entry(id); e.failures++; e.probeInFlight = false;
    if (e.state === 'HALF_OPEN' || e.failures >= this.failureThreshold) { e.state = 'OPEN'; e.openedAt = this.now(); }
    return e.state;
  }
  private entry(id: string): Entry {
    let entry = this.entries.get(id);
    if (!entry) { entry = { state: 'CLOSED', failures: 0, openedAt: 0, probeInFlight: false }; this.entries.set(id, entry); }
    return entry;
  }
}
