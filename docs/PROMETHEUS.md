# Prometheus and Grafana status

TROIKA exposes Prometheus text format at `GET /metrics`. A minimal scrape job is:

```yaml
scrape_configs:
  - job_name: troika
    metrics_path: /metrics
    static_configs:
      - targets: ["load-balancer:8080"]
```

Metrics are process-local and reset when TROIKA restarts. The endpoint exposes request/error counters, per-backend requests and connections, health and circuit gauges, request duration histograms, and uptime. Prometheus server configuration, PromQL analytics, Grafana dashboards, and provisioning are not included in the current Compose deployment.
