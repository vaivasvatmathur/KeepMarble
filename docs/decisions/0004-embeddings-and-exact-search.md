# 0004: gte-small embeddings, exact search, no vector index

**Exact search is fast enough.** 15,000 chunks, 10 people with 1,500 each, `halfvec(384)`, B-tree on `owner_id`. Over 100 queries from Node on the development PC: p50 4.6 ms, p95 5.8 ms. In the database, one query took 1.1 ms. It gives full recall and needs no index storage. The data was 40 real embeddings plus noisy copies, so this measures speed, not search quality; the evals in Phase 3 measure quality.

**Embedding.** About 290 ms a chunk once warm, and 3.8 s a chunk in the first batch. Calls with five chunks hit the runtime's CPU soft limit.

**Decisions**
- Embed one or two chunks per call, from a queue.
- The model reads English best, and at most 512 tokens. State this as a known limit; full-text search covers other languages.
- The runtime warns that built-in inference "is being considered for deprecation". Keep embedding behind one adapter and store the model name with the vectors when Phase 3 fills them.

**Fallback.** Run the same open model in the Next.js server or in the browser. Same 384 dimensions, so the schema stays.
