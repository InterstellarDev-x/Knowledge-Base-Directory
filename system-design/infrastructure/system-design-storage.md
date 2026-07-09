# Storage Systems: Block, Object, and File Storage

## Why Storage Deserves Its Own Chapter

Every system design interview eventually reaches a moment where you need to store something — and the instinct is to say "we'll put it in S3" or "we'll use a database." But interviewers at senior/staff level will ask *why S3 and not a database?* or *why S3 and not a mounted filesystem?* or *how does S3 actually work internally?*

Storage is one of those topics where most engineers have strong intuitions from daily use but shaky mental models of the underlying mechanics. This chapter builds those mental models from scratch, so you can confidently explain trade-offs in any design context.

---

## The Three Fundamental Abstractions

Before diving into specifics, let's establish a clear taxonomy. All storage systems fall into one of three fundamental abstractions:

| Abstraction | What It Looks Like | Examples |
|-------------|-------------------|----------|
| **Block storage** | A raw disk you can format however you want | AWS EBS, Google Persistent Disk, SAN |
| **File storage** | A shared filesystem with directories and files | AWS EFS, NFS, NAS |
| **Object storage** | A flat namespace of keys mapping to blobs | AWS S3, Google Cloud Storage, Azure Blob |

These aren't just different products — they represent genuinely different models of what "storage" means. Understanding the differences will tell you exactly when to use each one.

---

## Block Storage: The Raw Disk

### The mental model

Imagine you buy a physical hard drive and plug it into your laptop. Before you can use it, you format it with a filesystem (ext4, NTFS, APFS). The filesystem creates the concept of files and directories on top of what is otherwise just a sequence of numbered blocks (each typically 4KB).

Block storage is that raw hard drive — delivered over a network. When you attach an EBS volume to an EC2 instance, your operating system sees it as a disk device (`/dev/xvdf`). You format it, mount it, and then interact with it through the normal filesystem abstraction.

### How it works

The OS interacts with block storage through **block I/O**:

```
Application
    ↓  read("/data/users.db", offset=4096, length=4096)
VFS (Virtual Filesystem Layer)
    ↓  translate to: read block #1024 from device /dev/xvdf
Block device driver
    ↓  network call to EBS control plane
    ↓  "give me block 1024 of volume vol-0a1b2c3d"
EBS backend (dedicated SSD hardware in AWS datacenter)
    ↓  returns 4KB of raw bytes
```

The critical insight: the OS controls the filesystem. EBS just stores bytes at addresses. EBS doesn't know if it's storing a PostgreSQL database, a VM image, or a text file.

### Key properties

**Single-attach (usually).** A block volume is typically attached to exactly one EC2 instance at a time, just like a real disk. AWS does offer multi-attach EBS, but it requires the application to manage concurrent writes — the filesystem doesn't protect you.

**Low latency.** Because block I/O bypasses any metadata layer, you get sub-millisecond latency. EBS io2 volumes promise <1ms P99 latency. This is why databases (PostgreSQL, MySQL, MongoDB) run on block storage — they need predictable, fast random I/O.

**Durability via replication.** EBS replicates your data within an Availability Zone automatically. You don't see this; it just happens. But it means EBS volumes are tied to a specific AZ — you can't attach an `us-east-1a` volume to an instance in `us-east-1b`.

**Volume types matter:**
- `gp3` — General purpose SSD. 3,000 IOPS baseline, up to 16,000 IOPS. Good for most workloads.
- `io2 Block Express` — High-performance SSD. Up to 256,000 IOPS. For demanding databases.
- `st1` — Throughput-optimized HDD. High sequential throughput, low IOPS. Good for big data, log processing.
- `sc1` — Cold HDD. Cheapest. For infrequently accessed data.

### When to use block storage

Use block storage when:
- A database needs to run on the instance (PostgreSQL, MySQL, Cassandra)
- You need a VM boot volume (every EC2 instance has a root EBS volume)
- Your application uses the filesystem directly (log files, temp files, application state)
- You need low-latency random I/O

**The single-instance constraint is the defining limitation.** Block storage doesn't scale horizontally — you can't share it between 100 servers. When you need that, you need file storage or object storage.

---

## File Storage: The Shared Filesystem

### The mental model

Block storage is a disk you own. File storage is a network drive that many machines can share simultaneously — like a corporate shared drive where the whole team can read and write the same folder.

The classic protocol for this is **NFS (Network File System)**, invented at Sun Microsystems in 1984. AWS EFS (Elastic File System) is a managed NFS service. The magic is that `ls /mnt/efs/reports` looks and behaves exactly like a local directory, but the files live on a remote server that hundreds of your EC2 instances can all mount simultaneously.

### How it works

```
Machine A: open("/mnt/efs/data.csv")
    ↓ NFS client kernel module
    ↓ RPC call over TCP to EFS mount target
    ↓ EFS LOOKUP operation: "get inode for data.csv"
    ↓ EFS READ operation: "give me bytes 0-4096"

Machine B: open("/mnt/efs/data.csv")  ← Same file, concurrently
    ↓ Same path, same RPC calls
    ↓ EFS handles locking/consistency
```

Unlike block storage, file storage has a **server** that manages the namespace. The server knows about directories, file names, permissions, and can coordinate concurrent access from multiple clients.

### Key properties

**Multi-attach.** This is the defining property. Hundreds of EC2 instances can all mount and read/write the same EFS filesystem simultaneously. This is fundamentally impossible with standard block storage.

**POSIX semantics.** Because it looks like a real filesystem, applications don't need to be rewritten. If your app writes `open("/data/config.yaml")`, it works on EFS without any code changes. This is huge for lifting-and-shifting legacy applications.

**Higher latency than block.** Every file operation involves a network RPC. EFS latency is typically 1–10ms — fine for most use cases, but too slow for a database needing random IOPS.

**Scales automatically.** EFS grows and shrinks as you add/remove files. You don't provision a size upfront like you do with EBS. This removes capacity planning entirely.

**More expensive than object storage.** EFS costs ~$0.30/GB/month. S3 costs ~$0.023/GB/month. That's a 13x price difference. Don't use a shared filesystem when object storage will do.

### When to use file storage

Use file storage when:
- Multiple servers need to read/write the **same files** simultaneously (shared content directory, shared configuration)
- You're migrating a legacy application that uses a local filesystem and you can't easily rewrite it for object storage
- You need POSIX semantics (file locking, append semantics, directory traversal)
- Content management systems, home directories, development environments

**The classic use case:** A fleet of web servers serving user-uploaded images. Instead of each server having its own copy, they all mount EFS. When a user uploads to any server, all servers immediately see the new file. No sync needed.

---

## Object Storage: The Flat Key-Value Store for Blobs

### The mental model

Object storage is the most alien of the three — it deliberately abandons the filesystem metaphor. There are no directories. There are no random reads by block offset. There is no file locking.

Instead, you have a flat namespace: **bucket + key → value (a blob of bytes)**. The API is dead simple:

```
PUT  /my-bucket/photos/vacation.jpg    ← store this blob at this key
GET  /my-bucket/photos/vacation.jpg    ← retrieve the whole blob
DELETE /my-bucket/photos/vacation.jpg  ← delete it
LIST /my-bucket/photos/               ← list keys with this prefix
```

That's essentially it. No partial writes. No "update bytes 100–200." No file locks. You PUT the whole object, you GET the whole object.

### How S3 works internally

S3 is one of Amazon's great engineering achievements, storing trillions of objects across hundreds of thousands of servers. Here's the simplified internal model:

**The data path:**

When you PUT an object, S3 doesn't just write it to one disk. It:

1. Breaks the object into chunks (for large objects)
2. Distributes chunks across multiple storage nodes for redundancy
3. Writes metadata (bucket, key, size, ETag, last-modified) to a **metadata service** (similar to a distributed key-value store)
4. Returns success only after replication reaches a durability threshold

S3 Standard promises **11 nines of durability** (99.999999999%). This is achieved by storing three copies across three Availability Zones. Losing any one AZ loses zero data.

**The naming hierarchy is an illusion:**

S3 has no actual directories. `photos/vacation/beach.jpg` is literally just a key string with slashes in it. When you "navigate" to `photos/vacation/` in the AWS console, S3 is doing a prefix scan on key strings: `LIST keys WHERE key STARTS WITH "photos/vacation/"`.

This has a subtle performance implication: hot key prefixes become hot partitions. If you have 10,000 keys that all start with `2024-01-15/`, all reads for that "directory" hit the same partition. S3 handles this with automatic prefix sharding, but it's why the old advice was to randomize key prefixes (`a7/photo.jpg` instead of `2024/photo.jpg`). Modern S3 no longer needs this workaround, but it's worth knowing why the advice existed.

**Eventual vs. strong consistency:**

Pre-2020, S3 had a quirk: after a PUT, a subsequent GET might return the old version (eventually consistent). In December 2020, AWS upgraded S3 to **strong read-after-write consistency** for all operations. You can now PUT an object and immediately GET it — you'll always see the latest version. This eliminated an entire class of application bugs.

### Key properties

**Virtually unlimited scale.** S3 can store exabytes. There's no capacity to provision. The largest S3 bucket holds more data than any filesystem ever built.

**Cheap.** S3 Standard is ~$0.023/GB/month. S3 Infrequent Access is $0.0125/GB/month. S3 Glacier is $0.004/GB/month. Compare this to EBS gp3 at ~$0.08/GB/month.

**High throughput, high latency.** S3 GET latency is typically 50–200ms for the first byte (TTFB). Throughput is enormous — S3 can deliver terabytes per second across a bucket. Good for large sequential reads. Terrible for random small I/O.

**Durability by design.** 11 nines. You essentially never lose data in S3 unless you delete it yourself (or you hit a bug in your own code).

**HTTP-native.** S3 objects can be served directly over HTTPS with a public URL. This is the foundation for CDN integration — CloudFront sits in front of S3 and caches objects at edge locations.

**Rich features:**
- **Versioning** — keep every version of an object forever
- **Lifecycle policies** — auto-transition old objects to cheaper storage tiers
- **Server-side encryption** — encrypt at rest with AWS-managed or customer-managed keys
- **Presigned URLs** — time-limited access tokens for private objects (great for secure download links)
- **S3 Select** — query CSV/JSON inside S3 without downloading (filter in S3, not your app)
- **Multipart upload** — upload giant files in parallel chunks; if one chunk fails, retry just that chunk

### When to use object storage

Use object storage when:
- Storing user-uploaded files (images, videos, documents)
- Serving static website assets (HTML, CSS, JS, fonts)
- Storing ML training datasets
- Storing database backups, log archives
- Data lake storage (Parquet files, CSV files for analytics)
- Anything where you write once and read many times

**The defining limitation:** No partial writes, no random I/O. If you need to update byte 5000 of a 1GB file, you must download the whole file, modify it, and re-upload it. This is why databases don't run on object storage — a database needs random-access block I/O.

---

## The Decision Framework: Which Storage Type?

Here's the mental model to apply in interviews:

```
Do multiple servers need to access the same storage simultaneously?
├── No, just one server → Block storage (EBS)
└── Yes, multiple servers →
    ├── Do they need filesystem semantics (directories, POSIX, file locking)?
    │   └── Yes → File storage (EFS)
    └── No, just read/write whole blobs via key?
        └── Object storage (S3) ← almost always the right answer
```

### Common system design mappings

| Design Problem | What to Store | Recommendation |
|---------------|---------------|----------------|
| Google Drive / Dropbox | User files (any size) | S3 (with multipart for large files) |
| YouTube / Netflix | Video files | S3 → CDN (or proprietary CDN like Open Connect) |
| Instagram / Pinterest | User photos | S3 with CDN in front |
| Pastebin | Paste content (text blobs) | S3 (or just the DB if small) |
| PostgreSQL database | Actual DB data | EBS (attached to DB instance) |
| Shared config for web fleet | Config files | EFS (or S3 + polling, or a config service) |
| ML training data | Parquet, CSV files | S3 |
| Log archive | Compressed log files | S3 IA or S3 Glacier |
| Docker images | Layer tarballs | S3-backed registry (ECR, Docker Hub) |

---

## S3 Internals: What Interviewers Actually Ask About

When you say "store it in S3," a deep-dive interviewer might ask: *so tell me how S3 handles a file that's 10GB*. Here's what to say:

### Multipart Upload

S3's multipart upload splits large objects into chunks (minimum 5MB, maximum 10,000 parts). This matters for three reasons:

1. **Resilience** — if your network drops at byte 8GB, you don't restart from zero. You retry just the failed chunk.
2. **Parallelism** — you can upload 32 chunks simultaneously, using your full upload bandwidth instead of being limited to one TCP stream.
3. **Resume** — multipart uploads can be paused and resumed.

```
InitiateMultipartUpload → returns UploadId

UploadPart(UploadId, PartNumber=1, bytes 0–100MB)
UploadPart(UploadId, PartNumber=2, bytes 100–200MB)
... (in parallel)
UploadPart(UploadId, PartNumber=N, bytes ...)

CompleteMultipartUpload(UploadId, [all ETags]) → S3 assembles the object
```

### ETags and Content Deduplication

Every S3 object has an **ETag** — typically the MD5 hash of the content (or a composite hash for multipart uploads). ETags serve two purposes:

1. **Cache validation** — HTTP clients use `If-None-Match: <etag>` to ask "has this changed?" If not, they get 304 Not Modified and skip the download.
2. **Integrity verification** — after upload, compare the returned ETag against your local hash to confirm the upload wasn't corrupted.

Note: S3 does NOT deduplicate across customers. If 1000 users upload the same 1GB video, S3 stores it 1000 times. Deduplication at the storage layer requires the application to compute content hashes and check for existing objects before uploading.

### Storage Classes and Cost Optimization

S3 has multiple storage classes with different cost/latency tradeoffs:

| Class | Use Case | First-byte latency | Cost/GB/month |
|-------|----------|-------------------|---------------|
| S3 Standard | Frequently accessed | ms | $0.023 |
| S3 Standard-IA | Infrequent access, once/month | ms | $0.0125 |
| S3 One Zone-IA | Non-critical infrequent access | ms | $0.01 |
| S3 Glacier Instant | Archives, once/quarter | ms | $0.004 |
| S3 Glacier Flexible | Deep archives | minutes–hours | $0.0036 |
| S3 Glacier Deep Archive | Compliance archives | hours | $0.00099 |

**Lifecycle policies** automate transitions:

```
Rule: 
  After 30 days → move to Standard-IA
  After 90 days → move to Glacier Instant
  After 365 days → move to Glacier Deep Archive
  After 2555 days (7 years) → delete
```

For a compliance-heavy system (financial records, medical records), this is how you achieve cheap long-term retention without manual intervention.

### Presigned URLs: Secure Direct Access

A common pattern in system design: your application server generates a **presigned URL** — a URL with a cryptographic signature that grants temporary access to a private S3 object:

```
Server generates:
https://bucket.s3.amazonaws.com/invoice-12345.pdf
  ?X-Amz-Credential=AKID...
  &X-Amz-Expires=3600
  &X-Amz-Signature=a1b2c3...

Client uses this URL directly to download from S3 → server not involved
URL expires after 1 hour
```

This is the right architecture for file downloads. The alternative — proxying the download through your application server — wastes bandwidth and compute. With presigned URLs, S3 serves the bytes directly to the client. Your servers just hand out time-limited tickets.

---

## Database Storage: A Note on RDS and Managed Services

When you run an RDS PostgreSQL instance, what's happening underneath?

- AWS provisions an EC2 instance (you don't see it)
- Attaches an EBS volume (io2 or gp3, depending on instance class)
- PostgreSQL writes its data files to `/var/lib/postgresql/data` on that EBS volume
- Multi-AZ RDS uses **synchronous replication** to a standby instance in another AZ (using PostgreSQL streaming replication)
- Automated backups snapshot the EBS volume to S3

So the storage stack for a production RDS instance is:
```
PostgreSQL process
    ↓
EBS volume (block storage) — hot data, active writes
    ↓
S3 (object storage) — backups, point-in-time recovery
```

This composition of block + object storage is extremely common. Object storage is the long-term durable home; block storage is the fast local working copy.

---

## HDFS: Storage for Big Data Workloads

No storage overview for system design is complete without mentioning HDFS (Hadoop Distributed Filesystem), even though it's being displaced by object storage in modern architectures.

**The core idea:** Instead of storing big data on a central server and pulling it to compute nodes, HDFS stores data across the same machines doing the computation. Move the compute to the data, not the data to the compute.

```
NameNode (metadata server): "Block 1 of bigfile.csv is on DataNode-5, DataNode-12, DataNode-31"
DataNodes: each stores actual 128MB blocks, replicated 3x by default
```

**Why HDFS is being replaced by S3:**

In the original Hadoop era (2006–2015), S3 didn't exist or wasn't performant enough. You had to co-locate compute and storage. Now, S3 is fast enough that you can store data in S3 and spin up compute (EMR, Spark, Databricks) separately. This "compute-storage separation" is the modern data lake architecture:

- Data lives in S3 (cheap, durable, infinite)
- Compute clusters spin up when needed, query S3 directly, then shut down (cost-efficient)
- No need to maintain always-on HDFS clusters

For a system design interview, if you're designing a data pipeline or analytics system, S3 + Spark/Presto/Athena is the modern answer. HDFS still exists in legacy on-prem deployments.

---

## Blob Storage in System Design Interviews: The Complete Pattern

When you're designing a system that stores user-generated content, here's the complete pattern to describe:

### Upload flow

```
Client → POST /api/upload → Application Server
Application Server:
  1. Validate (file type, size, permissions)
  2. Generate unique key: user_id/content_type/uuid.ext
  3. Option A: Return presigned S3 upload URL → client uploads directly to S3
     Option B: Receive file, stream to S3 (for small files or transformation needed)
  4. Store metadata in database: (key, user_id, filename, size, content_type, created_at)
```

**Option A (presigned upload URL) is better** for large files — it offloads the bandwidth from your application servers to S3. Client uploads directly; your server just records the metadata.

### Download flow

```
Client → GET /api/files/{id} → Application Server
Application Server:
  1. Look up file metadata in DB, check permissions
  2. Generate presigned S3 GET URL (expires in 15 minutes)
  3. Return 302 redirect to presigned URL
Client → follows redirect → downloads from S3/CDN directly
```

### CDN integration

```
S3 → CloudFront (CDN) → Client

First request: CDN misses, fetches from S3, caches
Subsequent requests: CDN serves from edge cache, S3 not contacted
```

For public assets (images, videos): set `Cache-Control: public, max-age=31536000, immutable` and use content-hash filenames (e.g., `avatar-a7f3b2.jpg`). This means the CDN caches forever, and when you update a file you change its name — cache invalidation solved by design.

For private files: use short-TTL presigned URLs. Don't put private files through CDN (unless using signed CloudFront URLs).

---

## Key Interview Points

**"Why not just store everything in a database?"**
Databases are optimized for structured data with indexes. Storing blobs in a database (BYTEA in Postgres) wastes database memory (blobs end up in buffer pool), increases backup size, and doesn't give you HTTP serving, CDN integration, or presigned URLs. A 10GB video in your database is a catastrophic mistake.

**"How do you handle deduplication?"**
Hash the content (SHA-256) before upload. Check if that hash already exists in your metadata store. If yes, create a new metadata record pointing to the existing S3 object. Store once, reference many times. Dropbox saved enormous storage costs this way.

**"How do you handle very large files?"**
Chunk on the client side before uploading. Use S3 multipart upload. Track chunk completion in your DB. Allow resume by checking which chunks already exist. This is how Google Drive and Dropbox handle large files.

**"What happens if the upload fails halfway?"**
S3 keeps incomplete multipart uploads until you either complete or abort them. You should set a lifecycle policy to auto-abort multipart uploads older than 7 days (orphaned uploads from crashes), or you'll accumulate storage costs for half-uploaded objects.

---

*Next: [system-design-observability.md](system-design-observability.md) — SLI/SLO/SLA, error budgets, metrics, logs, traces, and alerting philosophy*
