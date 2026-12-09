# Routing algorithms

All strategies implement `LoadBalancingStrategy` and receive immutable backend snapshots. They only select; connection ownership remains with the proxy/registry.

- **Round Robin:** advances a cursor over the current eligible set. Membership is handled by taking modulo the current pool size.
- **Weighted Round Robin:** smooth weighted round robin adds each backend's weight to its current score, selects the largest score, then subtracts the total weight. It gives deterministic proportional scheduling (for weights 5:3:2, 50:30:20 over 100 selections).
- **Least Connections:** chooses the smallest active request count, breaking ties by backend ID.
- **Random:** uniform selection with injectable RNG.
- **IP Hash:** SHA-256 hashes the selected client IP and indexes a backend list sorted by ID. It supports IPv4 and IPv6 textual addresses. Membership changes can remap clients; it is not consistent hashing.

Forwarded client addresses are trusted only when the peer socket IP exactly matches a configured trusted proxy address. Configure proxy networks at the network layer or provide exact trusted addresses.
