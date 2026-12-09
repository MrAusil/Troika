export type BackendStatus = 'HEALTHY' | 'UNHEALTHY' | 'DRAINING' | 'DISABLED' | 'RECOVERING';
export type AlgorithmName = 'round-robin' | 'weighted-round-robin' | 'least-connections' | 'random' | 'ip-hash';

export interface BackendConfig { id: string; name: string; url: string; weight: number; enabled?: boolean }
export interface Backend {
  id: string; name: string; url: string; host: string; port: number; weight: number;
  enabled: boolean; status: BackendStatus; activeConnections: number; totalRequests: number;
  failedRequests: number; responseTimesMs: number[]; lastSuccessfulHealthCheck: string | null;
  lastFailedHealthCheck: string | null;
}
export interface SelectionContext { clientIp?: string }
export interface LoadBalancingStrategy { readonly name: AlgorithmName; selectBackend(backends: readonly Backend[], context?: SelectionContext): Backend | null }

export interface AppConfig {
  port: number; host: string; algorithm: AlgorithmName; logLevel: string;
  backends: BackendConfig[];
  health: { path: string; intervalMs: number; timeoutMs: number; failureThreshold: number; successThreshold: number; recoveryIntervalMs: number; expectedStatusCodes: number[] };
  proxy: { timeoutMs: number; maxRequestBytes: number };
  circuitBreaker: { failureThreshold: number; openDurationMs: number };
  trustedProxies: string[];
}
