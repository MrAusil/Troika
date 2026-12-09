# Routing Verification

Verified on 2026-12-09 with three local simulator processes behind the running TROIKA proxy. Backend response identities were counted from actual proxied JSON responses. All routes used real HTTP requests.

## Distribution samples

| Algorithm | Requests | Backend 1 | Backend 2 | Backend 3 | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| Round Robin, equal weights | 300 | 100 (33.3%) | 100 (33.3%) | 100 (33.3%) | Exact cyclic distribution |
| Weighted Round Robin, weights 5:3:2 | 1,000 | 500 (50%) | 300 (30%) | 200 (20%) | Exact expected distribution |
| Random | 1,200 | 373 (31.1%) | 412 (34.3%) | 415 (34.6%) | Consistent with uniform selection at this sample size |
| IP Hash, same client identity | 100 | 100 | 0 | 0 | Stable mapping for unchanged membership |
| Least Connections, 90 concurrent 15 ms requests | 90 | 30 | 31 | 29 | Load remained balanced across active request counts |

The least-connections sample is a single short burst, not a proof of optimal scheduling. Request completion and OS scheduling affect the observed split.

## Additional checks

- Round Robin was repeated through the benchmark client at concurrency 10/50/100; response-header distribution was equal to within one request (details in [FINAL-BENCHMARK-REPORT.md](FINAL-BENCHMARK-REPORT.md)).
- Weighted distribution was exact for both 1,000 sequential control requests and benchmark workloads using weights 5:3:2.
- Random selection used the real default RNG in live traffic. Unit tests use an injected deterministic RNG to cover index boundaries.
- IP Hash behavior was deterministic in live IPv4-origin traffic and unit-tested with both IPv4 and IPv6 textual identities. It remains modulo hashing, not consistent hashing.
- The untrusted `X-Forwarded-For` case is covered by the existing integration test. A trusted peer forwarded the supplied chain plus its actual socket IP in the new integration test. Trust is exact-address matching from configured proxy IPs.

## Conclusion

All five strategies selected actual backend instances. No algorithm distribution is inferred from configuration alone; the table reflects observed responses.
