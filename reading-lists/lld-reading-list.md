# Low-Level Design Patterns: A Complete TypeScript Book

> Every pattern is a named solution to a recurring problem in a context. Learn the *problem* first — the pattern will follow naturally.

---

# Table of Contents

- **Part I — Foundations:** SOLID, GRASP, and Core Principles
- **Part II — Gang of Four Creational:** Singleton, Factory Method, Abstract Factory, Builder, Prototype
- **Part III — Gang of Four Structural:** Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy
- **Part IV — Gang of Four Behavioral:** Chain of Responsibility, Command, Iterator, Mediator, Memento, Observer, State, Strategy, Template Method, Visitor, Interpreter
- **Part V — Concurrency Patterns:** Monitor, Active Object, Thread Pool, Producer-Consumer, Read-Write Lock, Reactor
- **Part VI — Enterprise & Domain Patterns:** Value Object, Aggregate Root, Transaction Script, Domain Model, Repository, Unit of Work, Data Mapper, Active Record, Service Layer, Specification Pattern
- **Part VII — Modern Resilience Patterns:** Circuit Breaker, Retry + Backoff, Bulkhead, Saga (Choreography + Orchestration), CQRS, Event Sourcing, Outbox, Strangler Fig
- **Part VIII — Functional Patterns:** Option/Maybe, Either/Result, Pipeline, Functor, Monad
- **Part IX — API Design Patterns:** REST Patterns, Cursor Pagination, Idempotency, GraphQL DataLoader, gRPC Interceptors
- **Part X — Missing Pieces:** Null Object, DI Container

---

# PART I — THE FOUNDATION: PRINCIPLES BEFORE PATTERNS

Before learning any pattern, you need the principles that justify them. Without principles, patterns are cargo cult — you copy the shape without understanding why.

---

## Chapter 1: SOLID Principles

### 1.1 Single Responsibility Principle (SRP)

Imagine you hired a plumber to fix a leaky pipe. While they're there, they also rewire your lights, repaint the kitchen, and rearrange the furniture — "because they were already in." Sounds efficient? Sure, until the lights flicker three months later. Do you call the plumber? The electrician? You're not sure anymore, because one person took on concerns that don't belong together.

This is exactly what happens in code. Someone adds email logic inside the database layer "just this once." That once stays for three years. When you need to change email templates, you're terrified to touch the file because it also handles critical database transactions.

**The Analogy:** A Swiss Army knife versus a chef's knife. The Swiss Army knife does many things adequately. A chef's knife does one thing excellently. In a professional kitchen, you always reach for the chef's knife — because when you need to chop, nothing beats a tool designed specifically for that single job.

**What it solves:** SRP says a class should have exactly one *reason to change*. If you can imagine two different future changes — say, "the business changes its discounting rules" and "we want to switch from SendGrid to Mailgun" — and both changes would force you to touch the *same* class, that class is doing too much.

**When to use it:** Always. This isn't a pattern you "apply" situationally — it's a discipline you practice constantly. The earlier you split responsibilities, the cheaper it is. Splitting after five years of tangling is a major surgery.

**The key test:** Describe what a class does. If you say the word "and" — "this class handles auth *and* sends emails *and* logs to disk" — that's three responsibilities. Each "and" is a potential split point.

**Other approaches:** Some teams use service orchestrators to keep multiple concerns in one place deliberately (the Transaction Script pattern). This is legitimate at small scale, but as the codebase grows, the lack of separation becomes painful. SRP is the graduation path out of that pain.

**The Problem:** A class that handles user authentication, sends emails, and logs to a file will change for three different reasons. When business rules change, you touch authentication code that's tangled with email code. A bug fix in logging breaks authentication tests.

```typescript
// ❌ Wrong — UserService has three reasons to change
class UserService {
  createUser(email: string, password: string) {
    // 1. business logic
    const user = { id: Math.random(), email, password: this.hash(password) };
    // 2. database
    db.save(user);
    // 3. notification
    emailClient.send(email, "Welcome!");
    // 4. logging
    fs.appendFileSync("app.log", `User created: ${email}`);
    return user;
  }

  private hash(pw: string): string { return pw; }
}

// ✅ Correct — each class has one reason to change
class UserRepository {
  save(user: User): void { db.save(user); }
  findByEmail(email: string): User | null { return db.find(email); }
}

class EmailService {
  sendWelcome(email: string): void { emailClient.send(email, "Welcome!"); }
}

class Logger {
  log(message: string): void { fs.appendFileSync("app.log", message); }
}

class UserService {
  constructor(
    private repo: UserRepository,
    private email: EmailService,
    private logger: Logger
  ) {}

  createUser(email: string, password: string): User {
    const user: User = { id: crypto.randomUUID(), email, passwordHash: hash(password) };
    this.repo.save(user);
    this.email.sendWelcome(email);
    this.logger.log(`User created: ${email}`);
    return user;
  }
}
```

**Rule of thumb:** If you describe what a class does and use the word "and", it has too many responsibilities.

Notice how in the fixed version, if the discount rules change tomorrow, only `UserRepository` changes. If you switch from SendGrid to Mailchimp, only `EmailService` changes. The business logic inside `UserService.createUser` doesn't even know emails exist — it just delegates. This independence is the whole point.

---

### 1.2 Open/Closed Principle (OCP)

Here's a scenario software developers live through constantly: You've shipped payment processing. It works. All tests pass. Then the product team says, "We need to support cryptocurrency." You open the `processPayment` function. There's an if/else chain. You add another branch. The tests for credit cards and PayPal still pass — until they don't, because the new branch shares a variable that was supposed to be private to the credit card path. You've introduced a regression in working code while adding something new.

The Open/Closed Principle says: a module should be open for *extension* but closed for *modification*. Once a piece of code works and is tested, you shouldn't need to touch it to add new behavior. You extend it from the outside.

**The Analogy:** A power strip with standard sockets. When you buy a new appliance, you plug it in — you don't rewire the power strip. The strip is *closed for modification* (you don't crack it open), but *open for extension* (new appliances can use it). The socket is the interface. Every appliance that respects it just works.

**When to apply it:** When you anticipate a dimension of change. If you know you'll keep adding payment processors, or report formats, or notification channels, that's a dimension of change worth closing against modification. Don't apply OCP speculatively to everything — only to the axis of variation you know exists.

**Why it matters:** Every time you modify existing, working code, you risk breaking it. OCP tells you: instead of modifying, add a new class. New classes can't break old behavior. Tests for old behavior still pass. The new class gets its own tests.

**Other approaches:** Configuration-driven behavior (feature flags, strategy registries) is another way to add behavior without modification. But OCP via polymorphism is cleaner when the variations have genuinely different behavior rather than just different data.

**The Problem:** Every time you add a new payment method, you modify the existing `processPayment` function, adding another `if/else`. Each modification risks breaking existing behavior and requires retesting everything.

```typescript
// ❌ Wrong — adding Crypto payment requires modifying this function
function processPayment(type: string, amount: number): void {
  if (type === "credit_card") {
    stripeClient.charge(amount);
  } else if (type === "paypal") {
    paypalClient.pay(amount);
  }
  // Now I need crypto — I have to touch this function
  // else if (type === "crypto") { ... }
}

// ✅ Correct — new payment method = new class, zero modification to existing code
interface PaymentProcessor {
  process(amount: number): void;
}

class CreditCardProcessor implements PaymentProcessor {
  process(amount: number): void {
    console.log(`Charging $${amount} via Stripe`);
  }
}

class PayPalProcessor implements PaymentProcessor {
  process(amount: number): void {
    console.log(`Paying $${amount} via PayPal`);
  }
}

class CryptoProcessor implements PaymentProcessor {
  process(amount: number): void {
    console.log(`Transferring $${amount} in BTC`);
  }
}

// This function never changes
function checkout(processor: PaymentProcessor, amount: number): void {
  processor.process(amount);
}

// Usage — adding Crypto required zero changes to existing code
checkout(new CreditCardProcessor(), 100);
checkout(new CryptoProcessor(), 100);
```

---

### 1.3 Liskov Substitution Principle (LSP)

This principle trips up developers who think inheritance is about code reuse. It's not. It's about behavioral compatibility.

Think about what inheritance *promises*. When you write `class Square extends Rectangle`, you're making a public declaration to every caller: "A Square IS a Rectangle. Anywhere you have a Rectangle, you can put a Square, and things will work exactly the same." That's the contract. If it's not true — if substituting a Square for a Rectangle causes surprising behavior — you've told a lie in your type hierarchy, and callers will get burned.

**The Analogy:** A contract states "a driver's license proves you can drive." A forged license looks exactly like a real one — same card, same format. But if you substitute the forged one expecting a driver who can legally operate a vehicle, you might get someone who causes an accident. The external appearance is correct; the behavioral guarantee is broken.

**What it means in practice:** LSP isn't just about method signatures. It's about *preconditions* (inputs), *postconditions* (outputs), and *invariants* (what's always true). A subclass must not:
- Require stricter preconditions than the base ("I only accept positive numbers when the base accepts any")
- Provide weaker postconditions ("I might not return a value when the base always does")  
- Break invariants ("The area is no longer width × height")

**When to check yourself:** If a subclass overrides a method and either throws `NotImplementedError` or does something radically different than the base, LSP is violated. The fix is usually to use composition or to redesign the hierarchy around a shared *interface* rather than a concrete base class.

**Why it matters to you:** LSP violations create subtle bugs that only appear at runtime when an unexpected subclass is substituted. The type checker won't catch them — the hierarchy looks fine. The behavior is wrong.

**The Problem:** If a subclass can't be used wherever the base class is expected, inheritance is lying about the relationship. The classic violation: `Square extends Rectangle` — because a square constrains width and height to be equal, setting width on a "Rectangle" variable that holds a Square produces unexpected behavior.

```typescript
// ❌ Classic LSP violation — Square breaks Rectangle's contract
class Rectangle {
  constructor(protected width: number, protected height: number) {}
  setWidth(w: number): void { this.width = w; }
  setHeight(h: number): void { this.height = h; }
  area(): number { return this.width * this.height; }
}

class Square extends Rectangle {
  // Violates LSP: setting width must also set height to maintain "squareness"
  setWidth(w: number): void { this.width = w; this.height = w; }
  setHeight(h: number): void { this.height = h; this.width = h; }
}

function scaleToWidth(rect: Rectangle, width: number): void {
  const ratio = rect.area() / rect.width; // existing height ratio
  rect.setWidth(width);
  // caller expects height unchanged, but Square changes it
  console.log(rect.area()); // surprising result with Square
}

// ✅ Fix — model the actual relationship correctly
interface Shape {
  area(): number;
}

class Rectangle implements Shape {
  constructor(private width: number, private height: number) {}
  area(): number { return this.width * this.height; }
  withWidth(w: number): Rectangle { return new Rectangle(w, this.height); }
}

class Square implements Shape {
  constructor(private side: number) {}
  area(): number { return this.side * this.side; }
  withSide(s: number): Square { return new Square(s); }
}

// Now both satisfy the Shape contract without surprising each other
function printArea(shape: Shape): void {
  console.log(`Area: ${shape.area()}`);
}
printArea(new Rectangle(4, 5)); // 20
printArea(new Square(4));        // 16
```

---

### 1.4 Interface Segregation Principle (ISP)

Imagine a class that implements a 20-method interface, but only uses 3 of those methods. Now every change to any of the 20 methods potentially breaks this class — even the ones it doesn't use. The class has been pulled into dependencies it didn't ask for.

ISP is about keeping interfaces lean. If you have a large interface and you notice that most implementors leave half the methods empty (throwing `NotImplemented` or just doing nothing), that interface has grown beyond what any single client actually needs. The solution is to cut it into smaller, more focused interfaces that clients can pick and choose from.

**The Analogy:** A TV remote has 40 buttons, but you only ever use 5. A simpler remote with just those 5 would serve you better. The 35 extra buttons aren't just clutter — they're opportunity for confusion, misclicks, and cognitive overhead. Don't force clients to depend on interfaces they'll never fully use.

**When to apply it:** When you have an interface and you find yourself writing `throw new Error("not supported")` in some implementations, or when you have classes importing an interface just to use 2 of its 8 methods. Those are the signals to split.

**The nuance:** ISP doesn't mean every interface must have one method. It means every interface should be *coherent* — all its methods serve a single, related purpose. A `ReadableStream` interface with `read()`, `readAll()`, `skip()` is fine. A `Worker` interface with `work()`, `eat()`, and `sleep()` is not coherent — not all workers eat.

**How to split:** Look for natural groupings. If some clients only read and never write, split into `Readable` and `Writable`. If some handlers only need `execute()` and never `undo()`, split into `Command` and `ReversibleCommand`.

**The Problem:** A fat interface forces implementors to provide dummy implementations for methods they don't support, hiding design errors behind empty methods or thrown `NotImplementedError`.

```typescript
// ❌ Wrong — forcing all workers to implement lunch break
interface Worker {
  work(): void;
  eat(): void;   // Robots don't eat
  sleep(): void; // Robots don't sleep
}

class RobotWorker implements Worker {
  work(): void { console.log("assembling parts"); }
  eat(): void { throw new Error("Robots don't eat!"); } // ISP violation
  sleep(): void { throw new Error("Robots don't sleep!"); }
}

// ✅ Correct — segregate into focused interfaces
interface Workable {
  work(): void;
}

interface Feedable {
  eat(): void;
}

interface Restable {
  sleep(): void;
}

class HumanWorker implements Workable, Feedable, Restable {
  work(): void { console.log("writing code"); }
  eat(): void { console.log("eating lunch"); }
  sleep(): void { console.log("resting"); }
}

class RobotWorker implements Workable {
  work(): void { console.log("assembling parts"); }
  // No forced dummy implementations
}

// Clients only depend on what they need
function startShift(worker: Workable): void { worker.work(); }
function lunchBreak(worker: Feedable): void { worker.eat(); }
```

---

### 1.5 Dependency Inversion Principle (DIP)

DIP is the most misunderstood SOLID principle because its name sounds backwards. "Inversion" of what? Here's the story.

Before OOP, high-level modules called low-level modules directly. `OrderService` called `MySqlDatabase` directly. The dependency arrow went from high-level → low-level. That's natural but problematic: the business logic becomes tied to a specific database. Test it without MySQL? You can't. Switch to Postgres? You have to change business logic.

DIP *inverts* this. Instead of high-level code calling low-level code, *both* high-level and low-level code depend on an *abstraction* in the middle. `OrderService` depends on an `OrderRepository` interface. `MySqlOrderRepository` implements that interface. Now the direction of knowledge has flipped — the database implementation knows about the interface, not the other way around. The business logic is now fully independent of infrastructure.

**The Analogy:** Your laptop charger doesn't care which power plant generated the electricity. The power plant doesn't know your laptop exists. Both of them depend on a shared standard — the voltage and socket specification. That standard is the abstraction. Changing power plants (hydro → solar) doesn't require changing your laptop. Changing your laptop (MacBook → ThinkPad) doesn't require changing the grid.

**When to use it:** Any time high-level business logic needs to interact with infrastructure (databases, email, HTTP calls, file systems). The rule of thumb: business logic should never `import` from infrastructure directly. Infrastructure should implement abstractions that business logic defines.

**Why it matters:** DIP makes testing trivially easy. Your tests swap out the real `PostgresOrderRepository` for an `InMemoryOrderRepository` without touching a single line of business logic. It also makes your architecture honest — you can read which modules depend on which just by looking at the interfaces they import.

**Other approaches:** Some frameworks (like Spring, NestJS) use metadata-driven dependency injection containers that handle the wiring automatically. DIP is the principle; a DI Container (covered in Part X) is the mechanical tool that automates the wiring.

**The Problem:** When high-level business logic directly constructs low-level dependencies, swapping implementations (e.g., changing database from MySQL to Postgres in tests) requires modifying business logic.

```typescript
// ❌ Wrong — OrderService directly constructs MySqlDatabase
class MySqlDatabase {
  save(order: Order): void { console.log("Saving to MySQL"); }
}

class OrderService {
  private db = new MySqlDatabase(); // hardwired — can't test without MySQL
  placeOrder(order: Order): void { this.db.save(order); }
}

// ✅ Correct — both depend on an abstraction
interface OrderRepository {
  save(order: Order): void;
  findById(id: string): Order | null;
}

// Low-level module implements the abstraction
class MySqlOrderRepository implements OrderRepository {
  save(order: Order): void { console.log(`MySQL: saving order ${order.id}`); }
  findById(id: string): Order | null { return null; }
}

// Fake for tests
class InMemoryOrderRepository implements OrderRepository {
  private store = new Map<string, Order>();
  save(order: Order): void { this.store.set(order.id, order); }
  findById(id: string): Order | null { return this.store.get(id) ?? null; }
}

// High-level module depends on abstraction, not concretion
class OrderService {
  constructor(private repo: OrderRepository) {} // injected

  placeOrder(order: Order): void {
    this.repo.save(order);
    console.log(`Order ${order.id} placed`);
  }
}

// Production
const service = new OrderService(new MySqlOrderRepository());

// Test — no database needed
const testService = new OrderService(new InMemoryOrderRepository());
```

---

### 1.6 Other Core Principles

**DRY — Don't Repeat Yourself**

Every piece of knowledge should have a single, authoritative representation. Duplication isn't just copy-pasted code — it's also diverging logic that expresses the same business rule in two places.

```typescript
// ❌ Wrong — discount logic in three places
class CartService {
  total(items: Item[]): number {
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    return subtotal > 100 ? subtotal * 0.9 : subtotal; // discount here
  }
}

class InvoiceService {
  generate(items: Item[]): Invoice {
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const total = subtotal > 100 ? subtotal * 0.9 : subtotal; // same discount again
    return { items, total };
  }
}

// ✅ Correct — one place for discount logic
function applyDiscount(subtotal: number): number {
  return subtotal > 100 ? subtotal * 0.9 : subtotal;
}

function calcSubtotal(items: Item[]): number {
  return items.reduce((s, i) => s + i.price * i.qty, 0);
}
```

**Law of Demeter (LoD) — Don't Talk to Strangers**

A method should only call methods on: itself, its parameters, objects it creates, and its direct fields. Chains like `a.getB().getC().doSomething()` expose internal structure and create fragile coupling.

```typescript
// ❌ Violates LoD — customer tells wallet to tell creditCard to charge
customer.getWallet().getCreditCard().charge(amount);

// ✅ Correct — customer handles payment internally
customer.pay(amount);
// Customer.pay() internally coordinates wallet and card
```

---

# PART II — GANG OF FOUR: CREATIONAL PATTERNS

The Gang of Four (GoF) is four computer scientists — Erich Gamma, Richard Helm, Ralph Johnson, and John Vlissides — who in 1994 published *Design Patterns: Elements of Reusable Object-Oriented Software*. It's one of the most cited books in software engineering. Their 23 patterns are divided into three groups: Creational, Structural, and Behavioral.

Creational patterns abstract the object creation process. The question they all answer: *who is responsible for creating objects, and how do we decouple the creator from the created type?*

Why does creation matter? Because `new SomeConcrete()` is a hidden dependency. The moment you write `new` in business logic, you've married your code to a specific class. You can't swap it for a fake in tests, you can't change the type later without hunting down every `new`, and you can't vary construction based on environment. Creational patterns move the `new` to a controlled location — a factory, a builder, a registry — so the rest of your code can remain blissfully unaware of what concrete type it's actually using.

---

## Chapter 2: Creational Patterns

### 2.1 Singleton

You have a database connection pool. Establishing connections is expensive — each TCP handshake, TLS negotiation, and authentication takes time. The pool pre-creates connections and hands them out on demand. If you accidentally create *two* pools, you've doubled the memory usage and neither pool has a full picture of available connections. The application starts refusing requests because "all connections are busy" — when in reality, the other pool has 10 idle ones.

Singleton solves this by ensuring a class has exactly one instance, and providing a global access point to it.

**The Analogy:** A country has exactly one president at a time. When you ask "who is the president?", you always get the same person — it's not like asking generates a new one. There is exactly one office, one occupant, and everyone who needs to reach the president goes through the same access point.

**When to use Singleton:**
- Database connection pools (one pool shared by the app)
- Configuration stores (read once from env, accessed everywhere)  
- Thread pools, worker queues
- Service registries or plugin managers
- Logger instances (often, though not always)

**When NOT to use Singleton:** Singleton is global state wearing a classy coat. It makes unit testing painful — every test shares the same instance, so test order matters and one test's side effects bleed into the next. It hides dependencies: when `UserService` calls `DatabasePool.getInstance()` deep inside a method, it's not obvious from the outside that `UserService` needs a database. Prefer dependency injection — create the "one instance" once and pass it around. Your code remains testable and honest.

**Other approaches:** In Node.js, modules are cached after the first `require()`. A module-level export is naturally a singleton without the pattern overhead: `export const pool = new DatabasePool(...)`. This is usually preferable to the classic `getInstance()` pattern.

**The Problem:** Some resources — database connection pools, configuration objects, thread pools — must exist as exactly one instance. Creating multiple instances wastes resources or causes inconsistency.

**When to avoid:** Singleton is global state. It makes testing hard (tests share state), hides dependencies, and creates coupling. Prefer dependency injection — inject the "one instance" rather than having objects reach for it globally.

```typescript
class DatabasePool {
  private static instance: DatabasePool | null = null;
  private connections: string[] = [];
  private readonly maxConnections = 10;

  // Private constructor prevents direct instantiation
  private constructor(private readonly connectionString: string) {
    // Initialize pool
    for (let i = 0; i < this.maxConnections; i++) {
      this.connections.push(`conn_${i}`);
    }
    console.log(`Pool initialized with ${this.maxConnections} connections`);
  }

  // Thread-safe in single-threaded JS; in multi-threaded environments
  // you'd need double-checked locking with a mutex
  static getInstance(connectionString: string): DatabasePool {
    if (!DatabasePool.instance) {
      DatabasePool.instance = new DatabasePool(connectionString);
    }
    return DatabasePool.instance;
  }

  acquire(): string | null {
    return this.connections.pop() ?? null;
  }

  release(conn: string): void {
    this.connections.push(conn);
  }

  availableCount(): number {
    return this.connections.length;
  }
}

// Usage — always returns the same instance
const pool1 = DatabasePool.getInstance("postgres://localhost:5432/mydb");
const pool2 = DatabasePool.getInstance("postgres://localhost:5432/mydb");

console.log(pool1 === pool2); // true — same object

const conn = pool1.acquire();
console.log(pool2.availableCount()); // 9 — same pool, one connection used

// Practical alternative: module-level singleton (idiomatic in Node.js)
// The module system caches imports, so this is naturally a singleton:
// export const pool = new DatabasePool("...");
```

---

### 2.2 Factory Method

Here's a scenario: you're building a framework for data processing pipelines. Your `Pipeline` class runs a series of `Step` objects. You write the base `Pipeline` class, and it works beautifully. Then a client wants to use your framework but needs a *different* kind of `Step` — one that connects to their proprietary system.

Your `Pipeline` has `new ConcreteStep()` hardcoded in three places. The client can't change that without forking your entire framework. You've accidentally locked them out.

Factory Method solves this by pulling the creation of objects into a virtual method — a "factory method" — that subclasses can override. The base class calls `this.createStep()` instead of `new ConcreteStep()`. Subclasses override `createStep()` to return whatever type they need. The rest of the framework stays untouched.

**The Analogy:** A logistics company has standardized operations — plan route, load cargo, deliver, invoice. The `createTransport()` method is the only thing that varies. The Road Logistics division overrides it to return a `Truck`. The Sea Logistics division returns a `Ship`. Clients call `company.deliver()` and don't care whether it arrives by truck or container ship.

**When to use Factory Method:**
- When a framework class needs to create objects but shouldn't be coupled to the concrete types
- When subclasses should decide which class to instantiate
- When you want to offer "extension points" in a framework for users to plug in their own types

**Factory Method vs. a simple factory function:** A plain static factory (`Logger.create("file")`) is just a switch statement with a fancy name. Factory Method is an object-oriented pattern using inheritance — the *subclass* decides what to create, not a switch case. They solve different problems. Use a static factory when you have a fixed set of types determined by a parameter. Use Factory Method when subclasses genuinely need to vary the type independently.

**Other approaches:** Most modern code prefers composition: instead of subclassing to override creation, pass a factory function or factory object in the constructor. This is the Strategy pattern applied to creation, and it's more flexible than inheritance.

**The Problem:** Framework code that needs to create objects but doesn't know (and shouldn't know) the specific type. The type determination is delegated to subclasses.

**Factory Method vs static factory:** A static factory function is just a named constructor. Factory Method is a pattern where a *subclass* decides which class to instantiate. The distinction matters.

```typescript
interface Logger {
  log(level: string, message: string): void;
}

class ConsoleLogger implements Logger {
  log(level: string, message: string): void {
    console.log(`[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`);
  }
}

class FileLogger implements Logger {
  constructor(private filename: string) {}
  log(level: string, message: string): void {
    // In real code: fs.appendFileSync
    console.log(`FILE(${this.filename}): [${level}] ${message}`);
  }
}

class JsonLogger implements Logger {
  log(level: string, message: string): void {
    console.log(JSON.stringify({ timestamp: Date.now(), level, message }));
  }
}

// The factory method — subclasses override createLogger() to return different types
abstract class Application {
  // Factory Method — subclasses decide the concrete logger type
  protected abstract createLogger(): Logger;

  run(): void {
    const logger = this.createLogger(); // call factory method
    logger.log("info", "Application started");
    this.doWork(logger);
  }

  private doWork(logger: Logger): void {
    logger.log("debug", "Processing...");
    logger.log("info", "Done");
  }
}

class DevelopmentApp extends Application {
  protected createLogger(): Logger {
    return new ConsoleLogger();
  }
}

class ProductionApp extends Application {
  protected createLogger(): Logger {
    return new FileLogger("/var/log/app.log");
  }
}

class AuditApp extends Application {
  protected createLogger(): Logger {
    return new JsonLogger(); // structured logs for log aggregators
  }
}

// Client code doesn't know which logger it gets — and doesn't need to
new DevelopmentApp().run();
new ProductionApp().run();
```

---

### 2.3 Abstract Factory

You're building a cross-platform desktop application. It needs to run on Windows and macOS. The UI components — buttons, dialogs, text fields — look and feel completely different on each platform, but they behave the same way from your application's perspective. You need to select the right family of components at startup and then use them throughout without ever referencing the platform again.

If you use if/else checks scattered through the code (`if (platform === "mac") new MacButton() else new WindowsButton()`), adding Linux support means hunting for every such check. Worse, someone might mix a Mac button with a Windows dialog — ugly, inconsistent UI.

Abstract Factory solves this by grouping the creation of related objects behind a single interface. You pick the factory once. The factory guarantees you always get a consistent family.

**The Analogy:** An IKEA furniture series. If you pick "BILLY," you get a BILLY bookshelf, a BILLY desk, BILLY drawer units — all matching in style, proportions, and color. You pick the *series* once, and everything in that series is designed to go together. You don't accidentally get a HEMNES drawer in a BILLY bedroom.

**When to use Abstract Factory:**
- Platform-specific UI (Windows vs macOS vs web vs mobile)
- Database-specific implementations (PostgreSQL vs MySQL vs SQLite variants)
- Theme systems where all components in a theme must match
- Testing vs production environment setups (real services vs fakes)

**Factory Method vs Abstract Factory:** Factory Method produces one product via a virtual method. Abstract Factory produces a *family* of related products via multiple factory methods grouped into an interface. If you need one "thing" that varies, use Factory Method. If you need a *set of things* that must all be consistent, use Abstract Factory.

**Other approaches:** In modern JavaScript/TypeScript, you can achieve the same thing with object literals — `const theme = isDark ? darkTheme : lightTheme` where each theme is an object with component constructor functions. Less formal but equally effective.

**The Problem:** When you need to create *families* of related objects that must be used together, and you want to ensure consistency across the family (no mixing Light Mode buttons with Dark Mode dialogs).

**Factory Method vs Abstract Factory:** Factory Method creates *one product*. Abstract Factory creates *families of products*.

```typescript
// Abstract product interfaces
interface Button {
  render(): void;
  onClick(handler: () => void): void;
}

interface Dialog {
  show(title: string, body: string): void;
}

interface InputField {
  getValue(): string;
  setValue(value: string): void;
}

// Abstract Factory interface — a family of UI components
interface UIFactory {
  createButton(): Button;
  createDialog(): Dialog;
  createInput(): InputField;
}

// --- Light Theme Family ---
class LightButton implements Button {
  private handler?: () => void;
  render(): void { console.log("[LIGHT] Rendering white button"); }
  onClick(handler: () => void): void { this.handler = handler; }
}

class LightDialog implements Dialog {
  show(title: string, body: string): void {
    console.log(`[LIGHT] ┌─────────────────┐`);
    console.log(`[LIGHT] │ ${title.padEnd(15)} │`);
    console.log(`[LIGHT] │ ${body.padEnd(15)} │`);
    console.log(`[LIGHT] └─────────────────┘`);
  }
}

class LightInput implements InputField {
  private value = "";
  getValue(): string { return this.value; }
  setValue(v: string): void { this.value = v; console.log(`[LIGHT] Input: ${v}`); }
}

class LightThemeFactory implements UIFactory {
  createButton(): Button { return new LightButton(); }
  createDialog(): Dialog { return new LightDialog(); }
  createInput(): InputField { return new LightInput(); }
}

// --- Dark Theme Family ---
class DarkButton implements Button {
  render(): void { console.log("[DARK] Rendering dark button"); }
  onClick(handler: () => void): void {}
}

class DarkDialog implements Dialog {
  show(title: string, body: string): void {
    console.log(`[DARK] ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓`);
    console.log(`[DARK] ▓ ${title.padEnd(15)} ▓`);
    console.log(`[DARK] ▓ ${body.padEnd(15)} ▓`);
    console.log(`[DARK] ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓`);
  }
}

class DarkInput implements InputField {
  private value = "";
  getValue(): string { return this.value; }
  setValue(v: string): void { this.value = v; console.log(`[DARK] Input: ${v}`); }
}

class DarkThemeFactory implements UIFactory {
  createButton(): Button { return new DarkButton(); }
  createDialog(): Dialog { return new DarkDialog(); }
  createInput(): InputField { return new DarkInput(); }
}

// Application never knows which theme it's using — fully consistent family
class LoginForm {
  private button: Button;
  private dialog: Dialog;
  private usernameInput: InputField;
  private passwordInput: InputField;

  constructor(factory: UIFactory) {
    this.button = factory.createButton();
    this.dialog = factory.createDialog();
    this.usernameInput = factory.createInput();
    this.passwordInput = factory.createInput();
  }

  render(): void {
    this.button.render();
    this.usernameInput.setValue("alice");
    this.dialog.show("Login", "Welcome back!");
  }
}

// Switch entire UI by swapping the factory — zero other changes
const theme = process.env.THEME === "dark"
  ? new DarkThemeFactory()
  : new LightThemeFactory();

new LoginForm(theme).render();
```

---

### 2.4 Builder

Quick question: what does this create?

```
new HttpRequest("GET", "/api/users", null, null, true, false, null, 30000, "application/json", null)
```

You have no idea. The 10th argument could be authentication, retries, timeout, anything. You'd have to look up the constructor signature every single time. And if you get the order wrong — `true` in position 5 instead of position 6 — the compiler won't complain; it's just a boolean. The bug will appear at runtime.

This is called the *telescoping constructor antipattern*: adding optional parameters until your constructor needs a manual to use.

Builder solves this by separating the construction process from the final product. Instead of one enormous constructor call, you chain named method calls that read like sentences:

```
new HttpRequestBuilder().get("/api/users").withTimeout(30000).withAuth(token).build()
```

Now it's self-documenting. Every method name tells you exactly what it sets.

**The Analogy:** Ordering a custom burger. You start with a base, then say: "add lettuce, add cheese, no tomato, with ketchup." The builder collects your choices and constructs the final burger when you say "I'll take it." You get exactly what you specified. You can also have a "classic burger" blueprint that you reuse and customize, instead of re-specifying every ingredient each time.

**When to use Builder:**
- Objects with 4+ optional parameters where order matters
- Step-by-step construction where intermediate states don't make sense (you can't call `build()` without setting `table` first)
- When the same construction process needs to produce different representations
- Query builders, request builders, email composers, form builders

**When NOT to use Builder:** For simple objects with 1-3 fields, Builder is overkill. Just use named parameters (TypeScript object literals), keyword arguments (Python), or a simple interface. Builder shines when complexity justifies the extra class.

**Validation:** The real power of Builder's `build()` method is validation. The builder accumulates optional settings without complaint. But `build()` is where you check: "Is `table` set? Are there conflicting options? Are numeric values in range?" You get validation at the end of construction, not scattered through method calls.

**Other approaches:** TypeScript's object spread and default parameter patterns can replace Builder for simple cases. Libraries like Zod let you define schema + defaults declaratively. But for complex, stateful construction sequences, Builder remains the cleanest solution.

**The Problem:** A constructor with 10 optional parameters is impossible to use correctly. `new User(null, null, true, false, null, "admin", null, null, null, 25)` — what does `true` mean here? Builder makes construction readable and safe.

```typescript
interface QueryConfig {
  table: string;
  conditions: string[];
  columns: string[];
  orderBy?: string;
  orderDirection: "ASC" | "DESC";
  limit?: number;
  offset?: number;
  joins: string[];
}

class QueryBuilder {
  private config: QueryConfig = {
    table: "",
    conditions: [],
    columns: ["*"],
    orderDirection: "ASC",
    joins: [],
  };

  from(table: string): this {
    this.config.table = table;
    return this; // return this for fluent chaining
  }

  select(...columns: string[]): this {
    this.config.columns = columns;
    return this;
  }

  where(condition: string): this {
    this.config.conditions.push(condition);
    return this;
  }

  join(clause: string): this {
    this.config.joins.push(clause);
    return this;
  }

  orderBy(column: string, direction: "ASC" | "DESC" = "ASC"): this {
    this.config.orderBy = column;
    this.config.orderDirection = direction;
    return this;
  }

  limit(n: number): this {
    this.config.limit = n;
    return this;
  }

  offset(n: number): this {
    this.config.offset = n;
    return this;
  }

  build(): string {
    if (!this.config.table) throw new Error("Table is required");

    const parts: string[] = [];
    parts.push(`SELECT ${this.config.columns.join(", ")}`);
    parts.push(`FROM ${this.config.table}`);

    for (const join of this.config.joins) {
      parts.push(`JOIN ${join}`);
    }

    if (this.config.conditions.length > 0) {
      parts.push(`WHERE ${this.config.conditions.join(" AND ")}`);
    }

    if (this.config.orderBy) {
      parts.push(`ORDER BY ${this.config.orderBy} ${this.config.orderDirection}`);
    }

    if (this.config.limit !== undefined) {
      parts.push(`LIMIT ${this.config.limit}`);
    }

    if (this.config.offset !== undefined) {
      parts.push(`OFFSET ${this.config.offset}`);
    }

    return parts.join("\n");
  }
}

// Crystal-clear intent — reads like a sentence
const query = new QueryBuilder()
  .from("orders")
  .select("orders.id", "users.email", "orders.total")
  .join("users ON orders.user_id = users.id")
  .where("orders.status = 'pending'")
  .where("orders.total > 100")
  .orderBy("orders.created_at", "DESC")
  .limit(20)
  .offset(40)
  .build();

console.log(query);
// SELECT orders.id, users.email, orders.total
// FROM orders
// JOIN users ON orders.user_id = users.id
// WHERE orders.status = 'pending' AND orders.total > 100
// ORDER BY orders.created_at DESC
// LIMIT 20
// OFFSET 40
```

---

### 2.5 Prototype

A game engine renders 1,000 enemy soldiers. Each soldier has the same base stats, weapons, animation rigs, and AI behavior graph. The only difference between them is position and a unique ID. If you create each soldier from scratch — loading textures, parsing config files, initializing the AI state machine — startup takes 30 seconds. Players quit before the first frame renders.

Instead, you create one "prototype" soldier with all the expensive initialization done. Then you clone it 999 times and assign each clone a position. Cloning is cheap — you're copying data structures, not re-running the expensive setup. The game loads in seconds.

This is Prototype: create an expensive object once, then copy it as many times as needed.

**The Analogy:** A rubber stamp. You carve the stamp once — the prototype — and that's the expensive part. Then pressing it onto paper to make copies is trivially fast. Each impression is a distinct copy you can write on without affecting the original stamp or other impressions. You didn't have to re-carve the stamp 100 times.

**When to use Prototype:**
- Object initialization is expensive (database calls, heavy parsing, resource loading)
- You need many objects that differ in only small ways
- You want to preserve object history or checkpoints (clone before modification)
- "Undo to clean state" scenarios (clone the pristine config, hand out clones to operations)

**Deep vs shallow copy:** This is the critical technical detail. A shallow copy copies the object's fields but shares references to nested objects. If you clone a `ServerConfig` that has a `features: string[]` array, the shallow copy points to the *same array*. Modifying the clone's features array also modifies the original. A deep copy duplicates nested structures too. Know which you need before implementing `clone()`.

**Other approaches:** JavaScript's `structuredClone()` (Node 17+, modern browsers) performs a deep clone without writing a custom method. For simple data objects, spread syntax `{ ...original }` gives you a shallow copy. Prototype's custom `clone()` method is most valuable when you need a *deep* copy and the automatic approaches don't work for your class structure.

**The Problem:** Creating an object from scratch is expensive (database reads, network calls, heavy initialization). If you need many similar objects, clone an existing one and modify only what differs.

```typescript
interface Cloneable<T> {
  clone(): T;
}

// A complex configuration object — expensive to create from scratch
class ServerConfig implements Cloneable<ServerConfig> {
  constructor(
    public host: string,
    public port: number,
    public maxConnections: number,
    public timeout: number,
    public features: string[],        // reference type — deep copy needed
    public headers: Record<string, string>
  ) {}

  // Deep clone
  clone(): ServerConfig {
    return new ServerConfig(
      this.host,
      this.port,
      this.maxConnections,
      this.timeout,
      [...this.features],             // shallow copy of array values (strings are immutable)
      { ...this.headers }             // shallow copy of object (values are strings)
    );
  }

  withHost(host: string): ServerConfig {
    const copy = this.clone();
    copy.host = host;
    return copy;
  }

  withPort(port: number): ServerConfig {
    const copy = this.clone();
    copy.port = port;
    return copy;
  }

  withFeature(feature: string): ServerConfig {
    const copy = this.clone();
    copy.features.push(feature);
    return copy;
  }
}

// Create the base prototype once
const baseConfig = new ServerConfig(
  "localhost",
  3000,
  100,
  5000,
  ["auth", "logging"],
  { "X-API-Version": "2" }
);

// Clone and customize — fast, no expensive re-initialization
const productionConfig = baseConfig
  .withHost("api.example.com")
  .withPort(443)
  .withFeature("rate-limiting");

const stagingConfig = baseConfig
  .withHost("staging.example.com")
  .withFeature("debug-logging");

console.log(productionConfig.host);       // api.example.com
console.log(productionConfig.features);  // ["auth", "logging", "rate-limiting"]
console.log(stagingConfig.features);     // ["auth", "logging", "debug-logging"]
console.log(baseConfig.features);        // ["auth", "logging"] — unchanged
```

---

# PART III — GANG OF FOUR: STRUCTURAL PATTERNS

Structural patterns answer: *how do we compose classes and objects into larger structures without tight coupling?*

While creational patterns focused on *who makes objects*, structural patterns focus on *how objects relate to each other*. They solve structural problems: incompatible interfaces, object tree hierarchies, wrapping and extending behavior, controlling access, and managing memory efficiently.

---

## Chapter 3: Structural Patterns

### 3.1 Adapter

You've built a sleek new application. Your `CheckoutService` depends on a `PaymentGateway` interface with methods designed around your domain model: amounts in cents, modern async patterns, structured return types. It works perfectly.

Then the business acquires another company. The acquired company runs on a 15-year-old payment SDK with different method names, amounts in dollars, synchronous calls, and a completely different error model. Your new code and their old code need to work together — but rewriting either side is too expensive.

Adapter lets you write a *translation layer* — a class that wraps the legacy SDK and exposes your modern interface. Your code never knows about the legacy internals. The legacy SDK never knows it's being wrapped.

**The Analogy:** A travel plug adapter. Your laptop charger has a US two-prong plug. The European wall socket expects a different shape. The adapter sits between them, translating one interface into the other. Neither the laptop nor the wall changes — you didn't rewire your laptop, and you didn't rebuild the wall socket. You just added a translator.

**When to use Adapter:**
- Integrating third-party libraries whose interface doesn't match yours
- Wrapping legacy code so new code can consume it through a clean interface
- Making two independently-developed systems work together
- When migrating from one library to another: write an adapter for the new library that exposes the old interface, then swap gradually

**Object Adapter vs Class Adapter:** The version above is an *Object Adapter* — it *wraps* the legacy object via composition. A *Class Adapter* uses multiple inheritance to simultaneously extend the legacy class and implement the target interface. TypeScript doesn't support multiple inheritance directly, so Object Adapter is the standard approach. Class Adapter is common in Java/C++ via `extends LegacyClass implements TargetInterface`.

**Other approaches:** Sometimes you can use a pure function as an adapter: `function adaptLegacyPayment(legacy: LegacySDK): PaymentGateway { return { charge: ..., refund: ... } }`. This is lighter-weight than a class-based adapter and equally valid.

**The Problem:** You want to use an existing class, but its interface doesn't match what your code expects. This is common when integrating third-party libraries, legacy systems, or when two independently-developed subsystems need to collaborate.

```typescript
// Your application's payment interface
interface PaymentGateway {
  charge(amountInCents: number, currency: string, cardToken: string): Promise<string>;
  refund(transactionId: string, amountInCents: number): Promise<boolean>;
}

// Legacy payment library — different interface you can't change
class LegacyPaymentSDK {
  processPayment(params: {
    amount: number;     // in dollars, not cents
    currency_code: string;
    card: string;
  }): { success: boolean; txn_id: string } {
    console.log(`Legacy SDK: charging $${params.amount} ${params.currency_code}`);
    return { success: true, txn_id: `txn_${Date.now()}` };
  }

  reverseTransaction(txnId: string, refundAmount: number): boolean {
    console.log(`Legacy SDK: reversing ${txnId} for $${refundAmount}`);
    return true;
  }
}

// Adapter — wraps LegacyPaymentSDK and exposes PaymentGateway interface
class LegacyPaymentAdapter implements PaymentGateway {
  constructor(private legacy: LegacyPaymentSDK) {}

  async charge(amountInCents: number, currency: string, cardToken: string): Promise<string> {
    const result = this.legacy.processPayment({
      amount: amountInCents / 100,     // cents → dollars
      currency_code: currency,
      card: cardToken,
    });

    if (!result.success) throw new Error("Payment failed");
    return result.txn_id;
  }

  async refund(transactionId: string, amountInCents: number): Promise<boolean> {
    return this.legacy.reverseTransaction(transactionId, amountInCents / 100);
  }
}

// New Stripe gateway — also adapts to the same interface
class StripeGateway implements PaymentGateway {
  async charge(amountInCents: number, currency: string, cardToken: string): Promise<string> {
    console.log(`Stripe: charging ${amountInCents}¢ ${currency}`);
    return `pi_${Date.now()}`;
  }

  async refund(transactionId: string, amountInCents: number): Promise<boolean> {
    console.log(`Stripe: refunding ${transactionId}`);
    return true;
  }
}

// Application code — works with any PaymentGateway, never knows which
class CheckoutService {
  constructor(private gateway: PaymentGateway) {}

  async processOrder(amount: number, cardToken: string): Promise<void> {
    const txnId = await this.gateway.charge(amount, "USD", cardToken);
    console.log(`Order paid: ${txnId}`);
  }
}

// Swap between legacy and Stripe with zero changes to CheckoutService
const legacyService = new CheckoutService(
  new LegacyPaymentAdapter(new LegacyPaymentSDK())
);
const stripeService = new CheckoutService(new StripeGateway());
```

---

### 3.2 Bridge

Imagine you're building a drawing library. You have shapes: Circle, Rectangle, Triangle. And you have renderers: SVG, Canvas, WebGL. Without thinking carefully, you might model this as:

- `SVGCircle`, `SVGRectangle`, `SVGTriangle`
- `CanvasCircle`, `CanvasRectangle`, `CanvasTriangle`
- `WebGLCircle`, `WebGLRectangle`, `WebGLTriangle`

That's 3 × 3 = 9 classes already. Add a new shape? 3 more classes. Add a new renderer? 3 more classes. The class count grows as **N × M** — multiplicatively — with every addition.

Bridge breaks this multiplication. Instead of encoding both dimensions in the class name, a Shape *has a* Renderer. Circle holds a reference to an SVGRenderer. You swap renderers by passing a different one at construction. Now adding a new shape adds 1 class, not N. Adding a new renderer adds 1 class, not M. The growth becomes **N + M** — additive.

**The Analogy:** A TV remote and a TV are two separate hierarchies that communicate through a shared protocol (IR signals). You can pair any universal remote with any TV brand. The remote doesn't know the TV's internals; the TV doesn't know the remote's button layout. Both evolve independently, as long as both respect the protocol. Bridge is that protocol.

**When to use Bridge:**
- You have two independent dimensions of variation (shape × renderer, UI × platform, notification × channel)
- You need to switch implementations at runtime
- You want to extend both hierarchies without touching existing code
- The class explosion problem: you're thinking "I'll need FooBarA, FooBarB, FooBazA, FooBazB..."

**Bridge vs Strategy:** They look nearly identical in implementation — both use composition to delegate to an interface. The conceptual difference: Bridge is a structural pattern focused on *decoupling an abstraction from its implementation* as a permanent architectural decision. Strategy is a behavioral pattern focused on making an *algorithm interchangeable at runtime*. In practice, choose by intent: if you're managing a hierarchy that would explode, it's Bridge. If you're making one behavior pluggable, it's Strategy.

**The Problem:** When you have a hierarchy in two dimensions that would lead to a class explosion. Example: `Shape` × `Color` without Bridge → `RedCircle`, `BlueCircle`, `RedSquare`, `BlueSquare` (N×M classes). With Bridge: `Circle` and `Square` hold a reference to a `Color` — N+M classes.

```typescript
// Implementor interface — the "implementation" side of the bridge
interface Renderer {
  renderCircle(radius: number): void;
  renderRectangle(w: number, h: number): void;
}

// Concrete Implementors
class SVGRenderer implements Renderer {
  renderCircle(radius: number): void {
    console.log(`<circle r="${radius}" fill="none" stroke="black"/>`);
  }
  renderRectangle(w: number, h: number): void {
    console.log(`<rect width="${w}" height="${h}"/>`);
  }
}

class CanvasRenderer implements Renderer {
  renderCircle(radius: number): void {
    console.log(`ctx.arc(0, 0, ${radius}, 0, 2*Math.PI)`);
  }
  renderRectangle(w: number, h: number): void {
    console.log(`ctx.fillRect(0, 0, ${w}, ${h})`);
  }
}

// Abstraction — holds a reference to the Implementor
abstract class Shape {
  constructor(protected renderer: Renderer) {} // the Bridge

  abstract draw(): void;
  abstract resize(factor: number): void;
}

// Refined Abstractions
class Circle extends Shape {
  constructor(renderer: Renderer, private radius: number) {
    super(renderer);
  }

  draw(): void {
    this.renderer.renderCircle(this.radius);
  }

  resize(factor: number): void {
    this.radius *= factor;
  }
}

class Rectangle extends Shape {
  constructor(renderer: Renderer, private width: number, private height: number) {
    super(renderer);
  }

  draw(): void {
    this.renderer.renderRectangle(this.width, this.height);
  }

  resize(factor: number): void {
    this.width *= factor;
    this.height *= factor;
  }
}

// Mix and match freely — no class explosion
const svgCircle = new Circle(new SVGRenderer(), 50);
const canvasCircle = new Circle(new CanvasRenderer(), 50);
const svgRect = new Rectangle(new SVGRenderer(), 100, 60);

svgCircle.draw();     // <circle r="50" .../>
canvasCircle.draw();  // ctx.arc(0, 0, 50, ...)
svgRect.draw();       // <rect width="100" .../>
```

---

### 3.3 Composite

Think about a file system. There are files and there are directories. A directory can contain files *and* other directories. When you ask "how big is this?" — whether you're pointing at a single file or a deeply nested directory — you expect a size back. The question is the same. The thing you're pointing at might be simple or arbitrarily complex, but the interface is identical.

Now imagine writing code for this without Composite. You'd have:
```
if (item instanceof File) { return item.bytes; }
else if (item instanceof Directory) { 
  let total = 0;
  for (const child of item.children) {
    if (child instanceof File) { total += child.bytes; }
    else { total += this.calculateDirSize(child); } // recursive, scattered
  }
  return total;
}
```

This instanceof-checking proliferates everywhere. Every new item type forces you to update every switch. Every recursive operation has to be re-implemented separately.

Composite solves this by making files and directories implement the same interface. The recursion lives *inside* the composite (Directory), hidden from callers. You call `item.size()` regardless of what it is, and the right thing happens.

**The Analogy:** A company's organizational chart. An individual employee is a leaf. A department is a node containing employees and sub-departments. Both respond to `getSalary()`. When HR asks a department "what's the total payroll?", the department sums its children — some of whom are employees (leaf, return their own salary) and some of whom are departments (composite, recurse deeper). HR uses the same interface for both a single person and an entire division.

**When to use Composite:**
- Tree structures where operations should apply uniformly to leaves and nodes (file systems, org charts, menu systems, expression trees)
- UI widget hierarchies (a Panel contains Buttons and other Panels — all are renderable)
- Mathematical expression trees (a Sum node contains subexpressions; an Atom is a leaf)
- Bill of Materials in manufacturing (a product contains sub-assemblies which contain parts)

**The recursive part:** The key insight is that a Composite contains components, which are the same interface. So a Directory's `children` is `FileSystemItem[]` — it can hold both `File` (leaf) and `Directory` (composite). The recursion is automatic.

**When not to use it:** Composite works when *both* leaves and composites genuinely share the same interface. If your operations only make sense for one type (e.g., "add child" only makes sense for directories, not files), you've added complexity with little benefit. Consider whether the leaf/composite distinction is worth making uniform.

**The Problem:** When you need to treat individual objects and compositions of objects uniformly. The recursive structure is the key — a container holds components, which can themselves be containers.

```typescript
interface FileSystemItem {
  name: string;
  size(): number;
  print(indent?: string): void;
}

// Leaf — a simple file, no children
class File implements FileSystemItem {
  constructor(
    public name: string,
    private readonly bytes: number
  ) {}

  size(): number { return this.bytes; }

  print(indent = ""): void {
    console.log(`${indent}📄 ${this.name} (${this.bytes} bytes)`);
  }
}

// Composite — a directory contains other FileSystemItems (including other directories)
class Directory implements FileSystemItem {
  private children: FileSystemItem[] = [];

  constructor(public name: string) {}

  add(item: FileSystemItem): this {
    this.children.push(item);
    return this;
  }

  remove(name: string): void {
    this.children = this.children.filter(c => c.name !== name);
  }

  // Recursively sums all children — same call whether leaf or composite
  size(): number {
    return this.children.reduce((total, child) => total + child.size(), 0);
  }

  print(indent = ""): void {
    console.log(`${indent}📁 ${this.name}/ (${this.size()} bytes)`);
    for (const child of this.children) {
      child.print(indent + "  ");
    }
  }
}

// Build a tree
const root = new Directory("project")
  .add(new File("package.json", 512))
  .add(new File("tsconfig.json", 256))
  .add(
    new Directory("src")
      .add(new File("index.ts", 1024))
      .add(new File("types.ts", 2048))
      .add(
        new Directory("components")
          .add(new File("Button.tsx", 4096))
          .add(new File("Modal.tsx", 8192))
      )
  )
  .add(
    new Directory("tests")
      .add(new File("index.test.ts", 3072))
  );

root.print();
// 📁 project/ (19260 bytes)
//   📄 package.json (512 bytes)
//   📄 tsconfig.json (256 bytes)
//   📁 src/ (15360 bytes)
//     📄 index.ts (1024 bytes)
//     ...

// Uniform treatment — same method, leaf or composite
console.log(root.size());                              // total tree size
console.log((root as any).children[2].size());        // just src/ directory
```

---

### 3.4 Decorator

You have an HTTP client. It makes requests. Simple. Now the product team says: "Add authentication headers." You add that. Then: "Add retry logic for 500 errors." You add that. Then: "Add request logging." Then "Add caching." Then "Add rate limiting."

You could put all of this into one `HttpClient` class. But now that class is enormous, tangled, and impossible to test in isolation. You can't test caching without also running retry logic. You can't have an authenticated-but-not-cached client without rewriting the class.

Alternatively, you could subclass: `LoggingHttpClient extends HttpClient`, `CachingLoggingHttpClient extends LoggingHttpClient`. But subclasses are static — you can't change the layers at runtime. And the combinations explode: `AuthCachingRetryLoggingHttpClient`?

Decorator wraps objects dynamically. Each decorator adds one piece of behavior and delegates everything else to the wrapped object. You compose them like layers of a cake — any order, any combination, swappable at runtime.

**The Analogy:** A coffee shop. You start with an Espresso (the base). The barista wraps it with milk — it becomes a Latte. They wrap that with vanilla syrup — now it's a Vanilla Latte. They wrap that with caramel drizzle. Each step wraps the previous, adds to the bill, and doesn't require a separate `VanillaLatteWithCaramelDrizzleAndExtraShot` class. The same wrapping mechanism works for any combination.

**When to use Decorator:**
- Adding cross-cutting concerns to objects: logging, authentication, caching, validation, monitoring
- When subclassing would cause an explosion of combinations
- When you need to add/remove behaviors at runtime rather than compile-time
- Middleware pipelines (the web framework middleware pattern is Decorator)

**The ordering matters:** Decorators execute in the order they're wrapped. If Cache wraps Auth, the cache check happens *before* authentication — meaning unauthenticated requests might get served from cache. Usually you want Auth → Cache → Retry → Logging (outermost to innermost). Think about what the "first thing to happen" should be.

**Decorator vs Inheritance:** Both add behavior. Inheritance adds it at compile time and permanently. Decorator adds it at object-construction time, dynamically, and composably. Use inheritance when behavior is *intrinsic* to the class identity. Use Decorator when behavior is a concern that can be mixed and matched across instances.

**Other approaches:** Middleware chains (Express, Koa, Next.js) are essentially Decorator. Higher-order functions (`withAuth(fetch)`, `withCache(withAuth(fetch))`) are a functional equivalent. Aspect-Oriented Programming (AOP) automates cross-cutting concerns via metadata — a more automated form of the same idea.

**The Problem:** You want to add behavior to an object at runtime, without modifying the class and without creating an explosion of subclasses for every combination.

```typescript
interface Request {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

interface Response {
  status: number;
  body: string;
  headers: Record<string, string>;
}

// Component interface
interface HttpClient {
  send(request: Request): Promise<Response>;
}

// Concrete component — the plain HTTP client
class BaseHttpClient implements HttpClient {
  async send(request: Request): Promise<Response> {
    console.log(`→ ${request.method} ${request.url}`);
    // Real implementation would use fetch/axios
    return { status: 200, body: '{"ok":true}', headers: {} };
  }
}

// Base decorator — implements HttpClient and wraps another HttpClient
abstract class HttpClientDecorator implements HttpClient {
  constructor(protected wrapped: HttpClient) {}
  abstract send(request: Request): Promise<Response>;
}

// Decorator 1: adds authentication header
class AuthDecorator extends HttpClientDecorator {
  constructor(wrapped: HttpClient, private getToken: () => string) {
    super(wrapped);
  }

  async send(request: Request): Promise<Response> {
    return this.wrapped.send({
      ...request,
      headers: {
        ...request.headers,
        Authorization: `Bearer ${this.getToken()}`,
      },
    });
  }
}

// Decorator 2: adds retry logic
class RetryDecorator extends HttpClientDecorator {
  constructor(wrapped: HttpClient, private maxRetries: number) {
    super(wrapped);
  }

  async send(request: Request): Promise<Response> {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.wrapped.send(request);
        if (response.status < 500) return response;
        throw new Error(`Server error: ${response.status}`);
      } catch (err) {
        lastError = err as Error;
        console.log(`Attempt ${attempt} failed, retrying...`);
        await new Promise(r => setTimeout(r, 100 * attempt));
      }
    }
    throw lastError;
  }
}

// Decorator 3: adds logging
class LoggingDecorator extends HttpClientDecorator {
  async send(request: Request): Promise<Response> {
    const start = Date.now();
    console.log(`[HTTP] ${request.method} ${request.url}`);

    const response = await this.wrapped.send(request);

    const elapsed = Date.now() - start;
    console.log(`[HTTP] ${response.status} ${elapsed}ms`);
    return response;
  }
}

// Decorator 4: adds caching
class CacheDecorator extends HttpClientDecorator {
  private cache = new Map<string, Response>();

  async send(request: Request): Promise<Response> {
    if (request.method !== "GET") return this.wrapped.send(request);

    const key = request.url;
    const cached = this.cache.get(key);
    if (cached) {
      console.log(`[CACHE] HIT ${key}`);
      return cached;
    }

    const response = await this.wrapped.send(request);
    this.cache.set(key, response);
    return response;
  }
}

// Compose decorators — layer in any order, any combination
const client: HttpClient = new LoggingDecorator(
  new CacheDecorator(
    new RetryDecorator(
      new AuthDecorator(
        new BaseHttpClient(),
        () => "my-jwt-token"
      ),
      3
    )
  )
);

// One call goes through: Logging → Cache → Retry → Auth → BaseHttpClient
await client.send({ method: "GET", url: "/api/users", headers: {} });
```

---

### 3.5 Facade

Imagine you've hired a wedding planner. Without them, you'd need to separately contact the caterer, the venue, the florist, the DJ, the photographer, the officiant, arrange the seating chart, coordinate timing, handle RSVPs, manage vendor payments. Each vendor has their own process, jargon, and requirements.

With a wedding planner, you say: "I want a garden wedding for 80 people on June 15." They handle everything. You still have access to each vendor individually if you want to customize, but the default is "tell the planner, the planner orchestrates."

That's Facade: a unified, simple interface over a complex subsystem.

**The Analogy:** A car dashboard. You press the start button and the car starts. Behind the dashboard: the battery engages the starter motor, the fuel pump activates, the engine management system runs diagnostics, injectors prime, the cooling loop initializes. All 40+ subsystems coordinate in a specific sequence. You interact with a single button — a facade — not with each subsystem directly.

**When to use Facade:**
- When a subsystem has many classes that must be used in a specific order
- When you want to provide a "simplified API" for the most common use cases, while still allowing access to the full subsystem for advanced users
- When you're building a library and want to provide a beginner-friendly entry point
- When integrating legacy systems — wrap the complexity behind a clean interface

**Facade vs Adapter:** Adapter changes an interface to match another (translation). Facade simplifies a complex interface (reduction). Adapter doesn't simplify; it translates. Facade doesn't translate; it simplifies.

**The simplification caveat:** Facade can become a "kitchen sink" class if you keep adding to it. Keep the Facade focused on the most common workflows. Let advanced users reach into the subsystem directly for edge cases. A Facade with 30 methods is not a facade — it's a reimplementation of the subsystem.

**The Problem:** A complex subsystem exposes too many classes and requires callers to orchestrate them in the right order. Facade provides a single simple entry point.

```typescript
// Complex home theater subsystem — each class has detailed API
class Amplifier {
  setVolume(level: number): void { console.log(`Amplifier: volume → ${level}`); }
  on(): void { console.log("Amplifier: ON"); }
  off(): void { console.log("Amplifier: OFF"); }
}

class Projector {
  on(): void { console.log("Projector: ON"); }
  off(): void { console.log("Projector: OFF"); }
  setInput(source: string): void { console.log(`Projector: input → ${source}`); }
  setMode(mode: string): void { console.log(`Projector: mode → ${mode}`); }
}

class StreamingPlayer {
  on(): void { console.log("Streaming player: ON"); }
  off(): void { console.log("Streaming player: OFF"); }
  play(movie: string): void { console.log(`Streaming player: playing "${movie}"`); }
  stop(): void { console.log("Streaming player: STOP"); }
}

class SmartLights {
  dim(level: number): void { console.log(`Lights: ${level}%`); }
  on(): void { console.log("Lights: full brightness"); }
}

class SurroundSound {
  on(): void { console.log("Surround sound: ON"); }
  off(): void { console.log("Surround sound: OFF"); }
  setSurroundMode(): void { console.log("Surround sound: Dolby Atmos mode"); }
}

// Facade — simplifies the subsystem into two methods
class HomeTheaterFacade {
  constructor(
    private amp: Amplifier,
    private projector: Projector,
    private player: StreamingPlayer,
    private lights: SmartLights,
    private sound: SurroundSound
  ) {}

  watchMovie(movie: string): void {
    console.log("\n🎬 Get ready to watch a movie...");
    this.lights.dim(10);
    this.amp.on();
    this.amp.setVolume(25);
    this.sound.on();
    this.sound.setSurroundMode();
    this.projector.on();
    this.projector.setInput("streaming");
    this.projector.setMode("cinema");
    this.player.on();
    this.player.play(movie);
    console.log(`\n✅ Enjoy "${movie}"!\n`);
  }

  endMovie(): void {
    console.log("\n🏠 Shutting down home theater...");
    this.player.stop();
    this.player.off();
    this.projector.off();
    this.sound.off();
    this.amp.off();
    this.lights.on();
    console.log("✅ Done\n");
  }
}

// Usage — two methods instead of 12 subsystem calls
const theater = new HomeTheaterFacade(
  new Amplifier(),
  new Projector(),
  new StreamingPlayer(),
  new SmartLights(),
  new SurroundSound()
);

theater.watchMovie("Dune: Part Two");
// ... watch movie ...
theater.endMovie();
```

---

### 3.6 Flyweight

A real-time strategy game spawns 10,000 soldiers on the map. Each soldier has:
- A 512KB texture atlas
- A 2KB animation rig
- A 1KB shader program
- An AI behavior tree
- A position (x, y) — 8 bytes
- A health value — 4 bytes

Without optimization: 10,000 × (512KB + 2KB + 1KB + AI) ≈ 5GB of RAM. Game crashes on launch.

But look at the data again. Every soldier of the same type has *identical* textures, animation rigs, and AI — that data is shared. Only position and health are unique per soldier. The insight: share the 515KB of common data. Each soldier only stores its 12 bytes of unique state plus a reference to the shared data.

Memory: 515KB × (number of distinct types) + 12B × 10,000 soldiers ≈ a few MB. Game runs.

This is Flyweight: separate *shared, immutable* state (intrinsic) from *unique, per-instance* state (extrinsic). Store intrinsic state once. Pass extrinsic state as parameters.

**The Analogy:** A book uses 26 letters of the alphabet. A 500-page book doesn't store 2 million unique letter objects — it stores 26 glyph definitions (intrinsic: shape, weight, font metrics) and 2 million references to those glyphs plus position coordinates (extrinsic). The letter 'A' on page 1 and 'A' on page 500 share the same glyph definition — they're different instances of the *same flyweight*. This is literally how font rendering engines work.

**When to use Flyweight:**
- Large numbers of similar objects (thousands to millions)
- The shared data is significantly larger than the unique data per instance
- Memory is constrained (embedded systems, mobile, large-scale simulations)
- Particle systems, text rendering engines, tile-based game maps

**The critical design step:** Before implementing Flyweight, identify which state is intrinsic (same for all "same type" instances) vs extrinsic (varies per instance). Intrinsic state goes into the flyweight. Extrinsic state is stored externally (in a separate "context" or "instance" structure) and passed to the flyweight's methods when needed.

**Factory is mandatory:** Always use a factory to get flyweights (`TreeFactory.getTree(...)`). The factory checks the pool first — if the flyweight already exists, it returns the existing one. If not, it creates and caches it. Without the factory, callers would create duplicate flyweights and lose the benefit entirely.

**Other approaches:** For simpler cases, data normalization achieves the same goal without the pattern overhead. In databases, you normalize shared data into a separate table. In game development, component-entity systems separate data from behavior entirely. But when you're working with in-memory objects and memory is the bottleneck, Flyweight is the most direct solution.

**The Problem:** A large number of objects consume too much memory because they each contain the same duplicated data. Flyweight splits the object's state into *intrinsic* (shared, immutable) and *extrinsic* (unique per instance, passed in by the caller).

```typescript
// Intrinsic state — shared, immutable, stored once in the Flyweight
interface TreeType {
  species: string;
  texture: string;  // base64-encoded texture data (expensive to store)
  color: string;
}

// The Flyweight — holds only intrinsic (shared) state
class Tree {
  constructor(private type: TreeType) {} // shared reference

  // Extrinsic state (x, y, age) is passed in — not stored in the flyweight
  render(x: number, y: number, age: number): void {
    const size = Math.max(5, age * 2);
    console.log(
      `Rendering ${this.type.species} at (${x},${y}), size=${size}, ` +
      `color=${this.type.color}`
    );
  }
}

// Flyweight Factory — ensures shared instances, never duplicates
class TreeFactory {
  private static pool = new Map<string, Tree>();

  static getTree(species: string, texture: string, color: string): Tree {
    const key = `${species}_${texture}_${color}`;
    if (!TreeFactory.pool.has(key)) {
      console.log(`Creating new flyweight for species: ${species}`);
      TreeFactory.pool.set(key, new Tree({ species, texture, color }));
    }
    return TreeFactory.pool.get(key)!;
  }

  static poolSize(): number { return TreeFactory.pool.size; }
}

// Context — stores extrinsic state + reference to flyweight
interface TreeContext {
  x: number;
  y: number;
  age: number;
  tree: Tree; // shared flyweight reference
}

// Forest — manages thousands of trees efficiently
class Forest {
  private trees: TreeContext[] = [];

  plantTree(x: number, y: number, age: number, species: string): void {
    const tree = TreeFactory.getTree(
      species,
      `${species}_texture.png`, // in reality: actual texture data
      species === "Oak" ? "darkgreen" : species === "Pine" ? "green" : "lightgreen"
    );
    this.trees.push({ x, y, age, tree });
  }

  render(): void {
    for (const ctx of this.trees) {
      ctx.tree.render(ctx.x, ctx.y, ctx.age);
    }
  }

  stats(): void {
    console.log(`Trees: ${this.trees.length}, Flyweight pool size: ${TreeFactory.poolSize()}`);
    // With 100,000 trees and 3 species: 100,000 contexts + 3 flyweights
    // Without Flyweight: 100,000 full Tree objects with duplicated texture data
  }
}

const forest = new Forest();

// Plant 10,000 trees across 3 species
for (let i = 0; i < 10_000; i++) {
  const species = ["Oak", "Pine", "Birch"][i % 3];
  forest.plantTree(
    Math.floor(Math.random() * 1000),
    Math.floor(Math.random() * 1000),
    Math.floor(Math.random() * 50),
    species
  );
}

forest.stats();
// Trees: 10000, Flyweight pool size: 3  ← only 3 unique flyweights regardless of tree count
```

---

### 3.7 Proxy

You open a web page with 50 images. Your browser doesn't download all 50 immediately — that would take 10 seconds. Instead, it renders placeholder boxes and starts downloading images as they scroll into view. If you never scroll to the bottom, images 40-50 are never downloaded. This is lazy loading — loading only what's actually needed, when it's actually needed.

Implementing this in code: `new RealImage(url)` triggers a network request in the constructor. But you want to *defer* that until `render()` is actually called. You need a stand-in that looks like a `RealImage` but doesn't actually load it until necessary. That stand-in is a Proxy.

Proxy is a surrogate that stands in for another object. The caller doesn't know they're talking to a proxy — the interface is identical. But the proxy controls *how and when* the real object is accessed.

**The Analogy:** A celebrity's publicist. Journalists who want an interview go through the publicist — they never contact the celebrity directly. The publicist can vet requests ("too personal, declined"), schedule them ("available on Thursday"), and add overhead ("the interview fee is $5,000"). The journalist's experience is the same: they got an interview. But the publicist controlled access, quality, and cost. The celebrity (real subject) never had to deal with the logistics.

**The four proxy types — and when to choose each:**

**Virtual Proxy** — defer expensive object creation until it's actually needed. Use for lazy loading, lazy initialization of heavy resources. If you have 100 report objects but users only view 3, you don't want to load all 100 into memory upfront.

**Protection Proxy** — control access based on permissions or roles. Use for authorization logic that you want to keep separate from business logic. A `viewer` user gets a protection proxy that blocks write/delete operations; an `admin` gets direct access.

**Cache Proxy** — cache results of expensive operations. The proxy remembers the last answer and returns it for identical requests. Use for expensive read operations that repeat with the same inputs (database queries, API calls).

**Remote Proxy** — represent an object that lives in another address space (another machine, another process). RPC stubs and GraphQL schema proxies are remote proxies. The caller thinks they're calling a local object; the proxy serializes the call and sends it over the network.

**Proxy vs Decorator:** Both wrap an object and implement the same interface. The difference is *intent*. Decorator *adds behavior* to the object (like adding logging). Proxy *controls access* to the object (like lazy loading or permission checks). Decorators are usually composed together at runtime; Proxies are usually singular intermediaries.

**The Problem:** You need to control access to an object — either because it's expensive to create (virtual/lazy), because access should be restricted (protection), because results can be cached (cache), or because the object is remote (remote proxy). The Proxy pattern provides a substitute that controls how the real object is accessed.

```typescript
interface ImageLoader {
  render(container: string): void;
  getDimensions(): { width: number; height: number };
}

// Real Subject — expensive to load
class RealImage implements ImageLoader {
  private loaded = false;
  private width = 0;
  private height = 0;

  constructor(private url: string) {
    this.load(); // Expensive operation
  }

  private load(): void {
    // Simulates expensive I/O
    console.log(`Loading image from ${this.url}...`);
    this.width = 1920;
    this.height = 1080;
    this.loaded = true;
    console.log(`Image loaded: ${this.width}×${this.height}`);
  }

  render(container: string): void {
    console.log(`Rendering ${this.url} in ${container}`);
  }

  getDimensions(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }
}

// Virtual Proxy — defers loading until first render() call
class LazyImageProxy implements ImageLoader {
  private real: RealImage | null = null;

  constructor(private url: string) {
    // Does NOT call new RealImage() here — deferred
    console.log(`Proxy created for ${this.url} (not loaded yet)`);
  }

  private getReal(): RealImage {
    if (!this.real) {
      this.real = new RealImage(this.url); // loaded on first use
    }
    return this.real;
  }

  render(container: string): void {
    this.getReal().render(container); // trigger load if needed
  }

  getDimensions(): { width: number; height: number } {
    return this.getReal().getDimensions();
  }
}

// Protection Proxy — guards access by role
interface ApiService {
  readData(resource: string): string;
  writeData(resource: string, data: string): void;
  deleteData(resource: string): void;
}

class RealApiService implements ApiService {
  readData(resource: string): string { return `data:${resource}`; }
  writeData(resource: string, data: string): void { console.log(`Writing ${data} to ${resource}`); }
  deleteData(resource: string): void { console.log(`Deleted ${resource}`); }
}

type Role = "admin" | "editor" | "viewer";

class ProtectedApiProxy implements ApiService {
  constructor(
    private real: RealApiService,
    private userRole: Role
  ) {}

  readData(resource: string): string {
    return this.real.readData(resource); // all roles can read
  }

  writeData(resource: string, data: string): void {
    if (this.userRole !== "admin" && this.userRole !== "editor") {
      throw new Error(`Access denied: ${this.userRole} cannot write`);
    }
    this.real.writeData(resource, data);
  }

  deleteData(resource: string): void {
    if (this.userRole !== "admin") {
      throw new Error(`Access denied: only admins can delete`);
    }
    this.real.deleteData(resource);
  }
}

// Virtual proxy example
const img1 = new LazyImageProxy("hero-banner.jpg");
const img2 = new LazyImageProxy("product-photo.jpg");
// Neither image is loaded yet
img1.render("hero"); // loads img1 here
// img2 still not loaded

// Protection proxy example
const viewerApi = new ProtectedApiProxy(new RealApiService(), "viewer");
viewerApi.readData("/users");     // OK
try {
  viewerApi.deleteData("/users"); // Throws: only admins can delete
} catch (e) {
  console.log((e as Error).message);
}
```

---

# PART IV — GANG OF FOUR: BEHAVIORAL PATTERNS

Behavioral patterns handle communication and responsibility distribution between objects. They ask: how should objects *talk* to each other? Who does what? How do we pass information without creating hard dependencies?

If creational patterns are about birth (how objects come to exist) and structural patterns are about anatomy (how objects connect), then behavioral patterns are about behavior (how objects act and react). They're often the trickiest to learn because the right pattern depends heavily on *which problem* you're actually trying to solve — and many behavioral patterns look similar at first glance.

---

## Chapter 4: Behavioral Patterns

### 4.1 Chain of Responsibility

Every web server you've ever used runs on Chain of Responsibility without advertising it. When a request comes in, it passes through authentication, then rate limiting, then authorization, then validation, then the route handler, then response formatting, then logging. Each step is independent. Each step can either continue the chain or short-circuit it (return an error response immediately).

This is Chain of Responsibility: a series of handlers, each of which either processes a request or passes it to the next handler in the chain. The sender doesn't know which handler will ultimately process the request. The handlers don't know who came before or after them.

**The Analogy:** A customer service escalation chain. Your complaint goes to Level 1 support. They can resolve basic billing issues. For technical problems, they escalate to Level 2. For account disputes, Level 2 escalates to management. Each level handles what it can; passes up what it can't. Neither you (the sender) nor Level 3 (the final handler) need to know the entire chain structure — you just call Level 1.

**When to use Chain of Responsibility:**
- Middleware pipelines (HTTP, logging, validation)
- Escalation flows where multiple handlers might handle a request
- When the handler for a request isn't known at compile time
- When you want to change the chain at runtime (add/remove/reorder handlers without touching others)

**Variations:**
- *Short-circuit chain*: a handler either handles the request (and stops the chain) OR passes it. The first successful handler wins. This is the validation pattern: the first failed rule returns an error.
- *All-handlers chain*: every handler processes the request, regardless of what previous ones did. This is the middleware/logging pattern: all middleware runs, the chain doesn't stop.

**Other approaches:** Responsibility chains can also be built as arrays of functions: `const handlers = [auth, rateLimit, authz]; for (const h of handlers) { result = h(req, result); }`. This is simpler and more readable for linear pipelines without branching. The class-based Chain of Responsibility shines when handlers need state and when the chain can be assembled from different pieces at runtime.

**The Problem:** You want to decouple the sender of a request from its receivers. Multiple objects may handle the request, and the handler isn't known ahead of time.

```typescript
interface HttpRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: unknown;
  userId?: string;
  rateCount?: number;
}

interface HttpResponse {
  status: number;
  body: unknown;
}

// Handler interface — each middleware is a handler in the chain
abstract class Middleware {
  private next: Middleware | null = null;

  setNext(middleware: Middleware): Middleware {
    this.next = middleware;
    return middleware; // enables chaining: a.setNext(b).setNext(c)
  }

  protected passToNext(req: HttpRequest): HttpResponse | null {
    return this.next ? this.next.handle(req) : null;
  }

  abstract handle(req: HttpRequest): HttpResponse | null;
}

// Handler 1: Authentication
class AuthMiddleware extends Middleware {
  private validTokens = new Set(["token_alice", "token_bob"]);

  handle(req: HttpRequest): HttpResponse | null {
    const token = req.headers["authorization"]?.replace("Bearer ", "");
    if (!token || !this.validTokens.has(token)) {
      return { status: 401, body: { error: "Unauthorized" } };
    }
    req.userId = token.replace("token_", ""); // set on request context
    console.log(`Auth: passed for user ${req.userId}`);
    return this.passToNext(req);
  }
}

// Handler 2: Rate limiting
class RateLimitMiddleware extends Middleware {
  private counts = new Map<string, number>();
  private readonly limit = 100;

  handle(req: HttpRequest): HttpResponse | null {
    const user = req.userId ?? "anonymous";
    const count = (this.counts.get(user) ?? 0) + 1;
    this.counts.set(user, count);

    if (count > this.limit) {
      return { status: 429, body: { error: "Rate limit exceeded" } };
    }
    console.log(`Rate limit: ${user} has made ${count}/${this.limit} requests`);
    return this.passToNext(req);
  }
}

// Handler 3: Authorization (role-based)
class AuthzMiddleware extends Middleware {
  private adminOnlyPaths = ["/admin", "/users/delete"];

  handle(req: HttpRequest): HttpResponse | null {
    if (this.adminOnlyPaths.some(p => req.path.startsWith(p))) {
      if (req.userId !== "alice") { // alice is admin
        return { status: 403, body: { error: "Forbidden" } };
      }
    }
    console.log(`Authz: ${req.userId} can access ${req.path}`);
    return this.passToNext(req);
  }
}

// Handler 4: Request logging
class LoggingMiddleware extends Middleware {
  handle(req: HttpRequest): HttpResponse | null {
    console.log(`LOG: ${req.method} ${req.path} by ${req.userId}`);
    const response = this.passToNext(req);
    console.log(`LOG: responded with ${response?.status}`);
    return response;
  }
}

// Final handler — the actual route handler
class RouteHandler extends Middleware {
  handle(req: HttpRequest): HttpResponse | null {
    return { status: 200, body: { path: req.path, user: req.userId } };
  }
}

// Build the chain
const auth = new AuthMiddleware();
const rateLimit = new RateLimitMiddleware();
const authz = new AuthzMiddleware();
const logging = new LoggingMiddleware();
const route = new RouteHandler();

auth.setNext(rateLimit).setNext(authz).setNext(logging).setNext(route);

// Entry point
function handleRequest(req: HttpRequest): HttpResponse {
  return auth.handle(req) ?? { status: 500, body: { error: "No handler" } };
}

console.log(handleRequest({ method: "GET", path: "/users", headers: { authorization: "Bearer token_alice" } }));
console.log(handleRequest({ method: "GET", path: "/admin", headers: { authorization: "Bearer token_bob" } }));
console.log(handleRequest({ method: "GET", path: "/users", headers: {} }));
```

---

### 4.2 Command

You're building a text editor. Users type text, select ranges, delete words, format paragraphs. Now you need Ctrl+Z (undo). And Ctrl+Y (redo). And a macro recorder that replays a sequence of actions. And a command history panel showing "what did I do in the last 10 minutes?"

Without Command, all of this is nearly impossible. Operations like "insert 'Hello' at position 5" are floating calls — you can't capture them, store them, replay them, or reverse them after the fact.

Command turns each operation into an *object*. An object that says: "I know how to execute this action. I also know how to undo it." Now your editor stores a list of Command objects. Ctrl+Z just calls `history.pop().undo()`. Macros are arrays of Commands you replay. Audit logs are Command objects serialized to disk.

**The Analogy:** A restaurant order slip. When a waiter takes your order, they write it on a slip and pass it to the kitchen. That slip is a Command: it encapsulates the request ("burger, medium, no pickles"), stores context (table 7), and can be queued. The kitchen can prioritize slips, hold them, or repeat the same order (replay). The waiter doesn't cook — they just issue commands. The kitchen doesn't interact with customers — it fulfills commands.

**When to use Command:**
- Undo/redo functionality (text editors, photo editors, design tools)
- Queuing and scheduling operations (job queues, task schedulers)
- Transactional operations that can be rolled back
- Macro recording and playback
- Audit logging — you need a full record of what changed and when

**The four roles in Command:**
1. **Command** — interface with `execute()` and optionally `undo()`
2. **ConcreteCommand** — knows how to do one specific action, holds the receiver reference and all context needed to execute/undo
3. **Invoker** — stores commands and calls `execute()`/`undo()` (like the Editor's history stack)
4. **Receiver** — the actual object that does the work (the `TextDocument`)

**Other approaches:** For simple undo/redo, the Memento pattern stores full state snapshots instead of inverse operations. Command is better when: operations are cheap to describe but expensive to replay from scratch (e.g., you can't replay 100 operations to get to state 50 — you need direct undo). Memento is better when operations are hard to reverse but state is cheap to copy.

**The Problem:** You want to parameterize objects with operations, support undo/redo, implement transaction-like rollback, or queue operations to be executed later.

```typescript
interface Command {
  execute(): void;
  undo(): void;
  description: string;
}

// Document model
class TextDocument {
  private lines: string[] = [];

  insertLine(lineNumber: number, text: string): void {
    this.lines.splice(lineNumber, 0, text);
  }

  deleteLine(lineNumber: number): string {
    const [removed] = this.lines.splice(lineNumber, 1);
    return removed;
  }

  replaceLine(lineNumber: number, newText: string): string {
    const old = this.lines[lineNumber];
    this.lines[lineNumber] = newText;
    return old;
  }

  getContent(): string { return this.lines.join("\n"); }
  getLine(n: number): string { return this.lines[n]; }
  lineCount(): number { return this.lines.length; }
}

// Concrete Commands
class InsertLineCommand implements Command {
  readonly description: string;

  constructor(
    private doc: TextDocument,
    private lineNumber: number,
    private text: string
  ) {
    this.description = `Insert "${text}" at line ${lineNumber}`;
  }

  execute(): void { this.doc.insertLine(this.lineNumber, this.text); }
  undo(): void { this.doc.deleteLine(this.lineNumber); }
}

class DeleteLineCommand implements Command {
  readonly description: string;
  private deletedText = "";

  constructor(private doc: TextDocument, private lineNumber: number) {
    this.description = `Delete line ${lineNumber}`;
  }

  execute(): void { this.deletedText = this.doc.deleteLine(this.lineNumber); }
  undo(): void { this.doc.insertLine(this.lineNumber, this.deletedText); }
}

class ReplaceLineCommand implements Command {
  readonly description: string;
  private oldText = "";

  constructor(
    private doc: TextDocument,
    private lineNumber: number,
    private newText: string
  ) {
    this.description = `Replace line ${lineNumber} with "${newText}"`;
  }

  execute(): void { this.oldText = this.doc.replaceLine(this.lineNumber, this.newText); }
  undo(): void { this.doc.replaceLine(this.lineNumber, this.oldText); }
}

// Invoker — manages the command history (undo/redo stack)
class Editor {
  private history: Command[] = [];
  private redoStack: Command[] = [];

  constructor(private document: TextDocument) {}

  execute(command: Command): void {
    command.execute();
    this.history.push(command);
    this.redoStack = []; // new action clears redo stack
    console.log(`✓ ${command.description}`);
  }

  undo(): void {
    const command = this.history.pop();
    if (!command) { console.log("Nothing to undo"); return; }
    command.undo();
    this.redoStack.push(command);
    console.log(`↩ Undid: ${command.description}`);
  }

  redo(): void {
    const command = this.redoStack.pop();
    if (!command) { console.log("Nothing to redo"); return; }
    command.execute();
    this.history.push(command);
    console.log(`↪ Redid: ${command.description}`);
  }

  showHistory(): void {
    console.log("History:", this.history.map(c => c.description));
  }
}

// Demo
const doc = new TextDocument();
const editor = new Editor(doc);

editor.execute(new InsertLineCommand(doc, 0, "Hello, World!"));
editor.execute(new InsertLineCommand(doc, 1, "This is line 2"));
editor.execute(new InsertLineCommand(doc, 2, "This is line 3"));
editor.execute(new ReplaceLineCommand(doc, 1, "REPLACED line 2"));
editor.execute(new DeleteLineCommand(doc, 2));

console.log("\nDocument:\n" + doc.getContent());
editor.undo();
editor.undo();
console.log("\nAfter 2 undos:\n" + doc.getContent());
editor.redo();
console.log("\nAfter redo:\n" + doc.getContent());
```

---

### 4.3 Iterator

Imagine you're writing a `printAll()` function that should work for arrays, linked lists, binary trees, database query results, and lazy file streams. Without Iterator, you'd need a different `printAll` for each type — one that knows how arrays are indexed, one that knows how linked lists are traversed, one that knows how trees are walked.

With Iterator, each collection says: "I'll give you an object that knows how to traverse me. Just call `next()` and `hasNext()`." The `printAll` function works with any collection because it only depends on that traversal contract.

This also enables *lazy* iteration: a database cursor that fetches rows one by one, never loading all results into memory. A generator that yields values on demand. An infinite sequence. None of these could work if you required the full collection upfront.

**The Analogy:** A playlist on a music app. Whether your library is sorted by date, alphabetically, shuffled, or filtered to jazz, you interact with it the same way: `next()` to advance, `hasNext()` to check if there are more songs. The app's play button doesn't know whether it's reading a sorted array or a weighted random shuffle — it just calls `next()`.

**When to use Iterator:**
- Traversing complex data structures (trees, graphs, linked lists) without exposing internals
- Lazy/streaming access to large datasets (database cursors, file streams)
- When you want multiple independent traversals of the same collection simultaneously
- When you want to swap traversal algorithms without changing the collection

**JavaScript's built-in Iterator protocol:** JavaScript has a native iteration protocol: an object is iterable if it has a `[Symbol.iterator]()` method that returns an object with `next()`. When you write `for...of someList`, you're using this protocol. TypeScript's generator functions (`function*`) return iterators automatically. You should use these built-in mechanisms rather than implementing the GoF Iterator pattern from scratch — but understanding the pattern explains *why* they exist.

**The Problem:** You need to traverse a collection without exposing its internal structure. Different collections (arrays, trees, graphs, database cursors) need a uniform traversal interface.

```typescript
interface Iterator<T> {
  hasNext(): boolean;
  next(): T;
  reset(): void;
}

interface Iterable<T> {
  createIterator(): Iterator<T>;
}

// A custom range collection
class Range implements Iterable<number> {
  constructor(
    private start: number,
    private end: number,
    private step: number = 1
  ) {}

  createIterator(): Iterator<number> {
    return new RangeIterator(this.start, this.end, this.step);
  }
}

class RangeIterator implements Iterator<number> {
  private current: number;

  constructor(
    private start: number,
    private end: number,
    private step: number
  ) {
    this.current = start;
  }

  hasNext(): boolean { return this.current <= this.end; }

  next(): number {
    if (!this.hasNext()) throw new Error("No more elements");
    const value = this.current;
    this.current += this.step;
    return value;
  }

  reset(): void { this.current = this.start; }
}

// Binary Tree — in-order traversal (left, root, right)
class TreeNode<T> {
  left: TreeNode<T> | null = null;
  right: TreeNode<T> | null = null;
  constructor(public value: T) {}
}

class BinarySearchTree<T extends number> implements Iterable<T> {
  private root: TreeNode<T> | null = null;

  insert(value: T): void {
    const node = new TreeNode(value);
    if (!this.root) { this.root = node; return; }

    let current = this.root;
    while (true) {
      if (value < current.value) {
        if (!current.left) { current.left = node; return; }
        current = current.left;
      } else {
        if (!current.right) { current.right = node; return; }
        current = current.right;
      }
    }
  }

  createIterator(): Iterator<T> {
    return new InOrderIterator(this.root);
  }
}

class InOrderIterator<T> implements Iterator<T> {
  private stack: TreeNode<T>[] = [];
  private rootRef: TreeNode<T> | null;

  constructor(private root: TreeNode<T> | null) {
    this.rootRef = root;
    this.pushLeft(root);
  }

  private pushLeft(node: TreeNode<T> | null): void {
    while (node) {
      this.stack.push(node);
      node = node.left;
    }
  }

  hasNext(): boolean { return this.stack.length > 0; }

  next(): T {
    if (!this.hasNext()) throw new Error("No more elements");
    const node = this.stack.pop()!;
    this.pushLeft(node.right);
    return node.value;
  }

  reset(): void {
    this.stack = [];
    this.pushLeft(this.rootRef);
  }
}

// Usage — uniform interface across different data structures
const range = new Range(1, 10, 2);
const rangeIter = range.createIterator();
const nums: number[] = [];
while (rangeIter.hasNext()) nums.push(rangeIter.next());
console.log("Range 1-10 step 2:", nums); // [1, 3, 5, 7, 9]

const bst = new BinarySearchTree<number>();
[5, 3, 7, 1, 4, 6, 8].forEach(n => bst.insert(n));
const treeIter = bst.createIterator();
const sorted: number[] = [];
while (treeIter.hasNext()) sorted.push(treeIter.next());
console.log("BST in-order:", sorted); // [1, 3, 4, 5, 6, 7, 8]
```

---

### 4.4 Mediator

Picture a complex UI form: a checkbox that enables a text field, a dropdown that changes the available radio button options, a "submit" button that activates only when all required fields are filled, and validation messages that appear/disappear as fields change.

If each component talks to every other component directly, you get a tangle: the checkbox imports the text field, the text field imports the dropdown, the dropdown imports the submit button... Every component knows about every other. Adding a new field means updating every existing component. Changing the checkbox means touching the text field code.

Mediator introduces a central coordinator. Each component only talks to the Mediator: "I changed." The Mediator decides what that means for everyone else: "The checkbox changed to checked — enable the text field, show this validation message, check if submit should enable." Components become independent; they only know about the Mediator.

**The Analogy:** An air traffic control tower. Fifteen planes are approaching an airport. If each plane had to negotiate landing sequences with every other plane — radio frequency, approach path, timing — the communication would be chaotic and error-prone. Instead, every plane talks only to the tower. The tower sees the whole picture and coordinates: "Flight 101, hold at 3,000 feet. Flight 205, you're cleared to land." The planes don't know about each other — only about the tower.

**When to use Mediator:**
- Form components that have complex interdependencies
- Chat rooms, game lobbies where participants need to communicate through a central hub
- When you have N objects that all need to react to changes in each other, and the direct connections become unmanageable
- Workflow orchestration where one component's action should trigger reactions in several others

**Mediator vs Observer:** They're related but different. Observer lets objects subscribe to *events* without knowing who published. Mediator has a central coordinator that *knows all participants* and routes messages between them. Observer is many-to-many via events. Mediator is many-to-one-to-many via the mediator. Mediator is more explicit and tightly controlled; Observer is more loosely coupled.

**The problem with Mediator:** The Mediator can become a "God class" that knows too much and does too much. If the logic inside the mediator keeps growing, you've just moved the complexity from distributed (many connections) to centralized (one big class). Watch for this — split the mediator if it grows beyond its purpose.

**The Problem:** When many objects communicate with each other directly, the coupling becomes a spaghetti web. A mediator centralizes communication — objects only know about the mediator, not about each other.

```typescript
interface Colleague {
  setMediator(mediator: Mediator): void;
  receive(message: string, from: string): void;
}

interface Mediator {
  register(name: string, colleague: Colleague): void;
  send(message: string, from: string, to?: string): void; // to=undefined → broadcast
}

// UI Mediator — coordinates form components
class FormMediator implements Mediator {
  private colleagues = new Map<string, Colleague>();

  register(name: string, colleague: Colleague): void {
    this.colleagues.set(name, colleague);
    colleague.setMediator(this);
  }

  send(message: string, from: string, to?: string): void {
    if (to) {
      this.colleagues.get(to)?.receive(message, from);
    } else {
      for (const [name, col] of this.colleagues) {
        if (name !== from) col.receive(message, from);
      }
    }
  }
}

abstract class FormComponent implements Colleague {
  protected mediator: Mediator | null = null;
  constructor(protected name: string) {}

  setMediator(mediator: Mediator): void { this.mediator = mediator; }
  abstract receive(message: string, from: string): void;
}

class Checkbox extends FormComponent {
  private checked = false;

  toggle(): void {
    this.checked = !this.checked;
    console.log(`Checkbox ${this.name}: ${this.checked ? "checked" : "unchecked"}`);
    this.mediator?.send(
      this.checked ? "checked" : "unchecked",
      this.name
    );
  }

  receive(message: string, from: string): void {
    if (message === "disable") {
      console.log(`Checkbox ${this.name}: disabled (triggered by ${from})`);
    }
  }
}

class TextInput extends FormComponent {
  private enabled = true;
  private value = "";

  setValue(value: string): void {
    if (!this.enabled) { console.log(`Input ${this.name}: disabled, ignoring`); return; }
    this.value = value;
    console.log(`Input ${this.name}: value = "${value}"`);
    this.mediator?.send(`changed:${value}`, this.name);
  }

  receive(message: string, from: string): void {
    if (message === "disable") { this.enabled = false; console.log(`Input ${this.name}: disabled`); }
    if (message === "enable") { this.enabled = true; console.log(`Input ${this.name}: enabled`); }
  }
}

class SubmitButton extends FormComponent {
  private enabled = false;

  click(): void {
    if (!this.enabled) { console.log("Submit: disabled"); return; }
    console.log("Submit: form submitted!");
    this.mediator?.send("submitted", this.name);
  }

  receive(message: string, from: string): void {
    if (message === "checked") { this.enabled = true; console.log("Submit: enabled"); }
    if (message === "unchecked") { this.enabled = false; console.log("Submit: disabled"); }
  }
}

// Wire it up — components only know the mediator, not each other
const mediator = new FormMediator();
const termsCheckbox = new Checkbox("terms");
const emailInput = new TextInput("email");
const submitBtn = new SubmitButton("submit");

mediator.register("terms", termsCheckbox);
mediator.register("email", emailInput);
mediator.register("submit", submitBtn);

emailInput.setValue("alice@example.com");
submitBtn.click();                     // disabled — terms not checked
termsCheckbox.toggle();                // check terms → submit enabled
submitBtn.click();                     // works
```

---

### 4.5 Memento

A graphic designer is working on a complex illustration. They've spent two hours adding layers, adjusting gradients, moving elements. They make one bad decision — delete a crucial layer. Ctrl+Z brings it back. They continue working. Later they realize the design was better three steps ago. Ctrl+Z, Ctrl+Z, Ctrl+Z — there it is.

This is Undo/Redo, and Memento is the pattern behind it. At each step, the application saves a *snapshot* of the object's internal state. When the user undoes, it restores a previous snapshot. The key is that snapshots are opaque to the outside world — the editor doesn't need to understand what's inside the snapshot, only that it can restore state from it.

**The Analogy:** A game save file. You're deep in a dungeon. Before fighting the final boss, you save. The boss defeats you. You load the save and try again. The save file is the Memento — it captured your exact game state (position, inventory, health, map revealed) at a moment in time. The game can restore from it without the save format being visible or understandable to you.

**When to use Memento:**
- Undo/redo in editors (text, graphic, code, spreadsheet)
- Transaction rollback — save state before a risky operation, restore on failure
- Versioning/history — show users what changed over time
- "Before and after" comparisons in design tools

**Memento vs Command:** Both support undo. The tradeoff: Command stores the *operation* and knows how to reverse it. Memento stores the *state* and restores it wholesale. Use Command when: operations are well-defined and reversible, and state is expensive to copy. Use Memento when: operations are hard to reverse, but state is cheap to snapshot, or when you need to jump to arbitrary past states (not just one step back).

**Encapsulation preservation:** The critical rule: only the *Originator* (the object being snapshotted) can create and consume its own Mementos. The Caretaker (history manager) just stores them as blobs. This preserves encapsulation — the internal state details aren't exposed to the history manager.

**Memory considerations:** If you're saving full state every keystroke, memory grows fast. Real applications use "chunked" snapshots (save every N operations, store deltas in between) or garbage-collect old snapshots.

**The Problem:** You need to capture and restore an object's internal state without violating encapsulation. The state snapshot must be stored externally without exposing the object's internals.

```typescript
// The object whose state we need to save/restore
class CanvasEditor {
  private shapes: Array<{ type: string; x: number; y: number; color: string }> = [];
  private backgroundColor = "#ffffff";
  private zoom = 1.0;

  addShape(type: string, x: number, y: number, color: string): void {
    this.shapes.push({ type, x, y, color });
    console.log(`Added ${type} at (${x},${y})`);
  }

  setBackground(color: string): void {
    this.backgroundColor = color;
    console.log(`Background: ${color}`);
  }

  setZoom(level: number): void {
    this.zoom = level;
    console.log(`Zoom: ${level}x`);
  }

  // Creates a Memento — deep copy of internal state
  save(): Memento {
    return new Memento({
      shapes: this.shapes.map(s => ({ ...s })), // deep copy
      backgroundColor: this.backgroundColor,
      zoom: this.zoom,
    });
  }

  // Restores from a Memento
  restore(memento: Memento): void {
    const state = memento.getState();
    this.shapes = state.shapes.map(s => ({ ...s }));
    this.backgroundColor = state.backgroundColor;
    this.zoom = state.zoom;
    console.log(`Restored: ${this.shapes.length} shapes, bg=${this.backgroundColor}`);
  }

  describe(): string {
    return `Canvas: ${this.shapes.length} shapes, bg=${this.backgroundColor}, zoom=${this.zoom}x`;
  }
}

// Memento — stores the snapshot; encapsulated (only CanvasEditor reads state)
class Memento {
  private readonly timestamp: Date;

  constructor(private readonly state: {
    shapes: Array<{ type: string; x: number; y: number; color: string }>;
    backgroundColor: string;
    zoom: number;
  }) {
    this.timestamp = new Date();
  }

  getState() { return this.state; }
  getTimestamp(): Date { return this.timestamp; }
}

// Caretaker — manages the history of Mementos (doesn't peek inside them)
class HistoryManager {
  private history: Memento[] = [];
  private redoStack: Memento[] = [];

  save(memento: Memento): void {
    this.history.push(memento);
    this.redoStack = [];
  }

  undo(): Memento | null {
    const current = this.history.pop();
    if (current) this.redoStack.push(current);
    return this.history[this.history.length - 1] ?? null;
  }

  redo(): Memento | null {
    const memento = this.redoStack.pop();
    if (memento) this.history.push(memento);
    return memento ?? null;
  }

  historyLength(): number { return this.history.length; }
}

// Demo
const canvas = new CanvasEditor();
const history = new HistoryManager();

history.save(canvas.save()); // save initial state

canvas.addShape("circle", 100, 100, "red");
history.save(canvas.save());

canvas.addShape("square", 200, 200, "blue");
canvas.setBackground("#f0f0f0");
history.save(canvas.save());

canvas.setZoom(2.0);
// Didn't save this — it's a "work in progress"

console.log("\n" + canvas.describe());

// Undo zoom (restore last saved state)
const prev = history.undo();
if (prev) canvas.restore(prev);
console.log(canvas.describe());

// Undo background + square
const prev2 = history.undo();
if (prev2) canvas.restore(prev2);
console.log(canvas.describe());
```

---

### 4.6 Observer

Imagine a stock trading application. The stock price changes. The price chart needs to redraw. The portfolio value widget needs to recalculate. The alert system needs to check if any price alerts were triggered. The trading algorithm needs to re-evaluate its strategy.

Without Observer, the code that updates the stock price would need to know about all of these: the chart, the portfolio widget, the alert system, the algorithm. Adding a new consumer means changing the price-update code. Removing one means updating it. The price-update code becomes a dependency dumping ground.

Observer inverts this. The stock price object is the *Subject*. It maintains a list of *Observers*. When its price changes, it iterates the list and notifies each observer. The subject doesn't know who the observers are — they just implement the `update()` interface. New consumers subscribe themselves; removed consumers unsubscribe. The subject's code never changes.

**The Analogy:** A newsletter subscription. The publisher is the Subject. Subscribers are Observers. When the publisher releases a new article, every subscriber gets it automatically. The publisher doesn't maintain a hardcoded list of specific readers — anyone can subscribe or unsubscribe. The publisher just knows to announce to whoever's on the list.

**When to use Observer:**
- Event systems: UI events, DOM events, game events
- Data binding: when UI components need to stay synchronized with data models (React state, MobX observables, Angular change detection)
- Notification systems: email alerts, push notifications
- Logging, auditing, monitoring side-effects
- Any "when X changes, update Y" relationship, especially when Y is multiple and dynamic

**Push vs Pull:** Two flavors of Observer. *Push*: the Subject sends all the relevant data in the notification. Subscribers get everything they need. *Pull*: the Subject just says "I changed." Subscribers then query the Subject for the specific data they need. Push is simpler but sends potentially irrelevant data. Pull is more flexible but requires the observer to have a reference back to the subject.

**Dangers:** If observers subscribe and never unsubscribe, you have a memory leak — the subject holds a reference to the observer indefinitely. In garbage-collected languages, this prevents the observer from being collected. Always pair `subscribe` with `unsubscribe` (or use weak references). Also, if observers trigger changes that notify other observers, you can get cascading update chains — watch for infinite update loops.

**The Problem:** When a change in one object requires updating others, and you don't know how many objects need to change. Direct coupling between the subject and its observers creates a rigid, unmaintainable dependency web.

```typescript
type EventMap = Record<string, unknown>;

// Type-safe event emitter — the generic Observer infrastructure
class EventEmitter<Events extends EventMap> {
  private listeners = new Map<keyof Events, Set<(data: unknown) => void>>();

  on<K extends keyof Events>(event: K, handler: (data: Events[K]) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler as (data: unknown) => void);

    // Return unsubscribe function
    return () => this.off(event, handler);
  }

  off<K extends keyof Events>(event: K, handler: (data: Events[K]) => void): void {
    this.listeners.get(event)?.delete(handler as (data: unknown) => void);
  }

  emit<K extends keyof Events>(event: K, data: Events[K]): void {
    for (const handler of this.listeners.get(event) ?? []) {
      handler(data);
    }
  }
}

// Stock price tracker
interface StockEvents {
  priceChanged: { symbol: string; oldPrice: number; newPrice: number; change: number };
  thresholdBreached: { symbol: string; price: number; threshold: number; direction: "above" | "below" };
  volumeSpike: { symbol: string; volume: number; avgVolume: number };
}

class StockTicker extends EventEmitter<StockEvents> {
  private prices = new Map<string, number>();
  private volumes = new Map<string, number[]>();

  updatePrice(symbol: string, newPrice: number, volume: number = 0): void {
    const oldPrice = this.prices.get(symbol) ?? newPrice;
    this.prices.set(symbol, newPrice);

    const change = ((newPrice - oldPrice) / oldPrice) * 100;
    this.emit("priceChanged", { symbol, oldPrice, newPrice, change });

    // Check thresholds
    const thresholds = this.thresholds.get(symbol) ?? [];
    for (const { price, direction } of thresholds) {
      const breached = direction === "above" ? newPrice > price && oldPrice <= price
                                              : newPrice < price && oldPrice >= price;
      if (breached) {
        this.emit("thresholdBreached", { symbol, price: newPrice, threshold: price, direction });
      }
    }

    // Check volume spike
    const history = this.volumes.get(symbol) ?? [];
    history.push(volume);
    if (history.length > 20) history.shift();
    this.volumes.set(symbol, history);

    const avg = history.reduce((s, v) => s + v, 0) / history.length;
    if (volume > avg * 2) {
      this.emit("volumeSpike", { symbol, volume, avgVolume: avg });
    }
  }

  private thresholds = new Map<string, Array<{ price: number; direction: "above" | "below" }>>();

  addThreshold(symbol: string, price: number, direction: "above" | "below"): void {
    const list = this.thresholds.get(symbol) ?? [];
    list.push({ price, direction });
    this.thresholds.set(symbol, list);
  }
}

// Observers — independent subscribers
const ticker = new StockTicker();

ticker.addThreshold("AAPL", 200, "above");
ticker.addThreshold("AAPL", 150, "below");

// Observer 1: Alert system
const unsubAlert = ticker.on("thresholdBreached", ({ symbol, price, threshold, direction }) => {
  console.log(`🚨 ALERT: ${symbol} is ${direction} $${threshold} (current: $${price})`);
});

// Observer 2: Dashboard
ticker.on("priceChanged", ({ symbol, newPrice, change }) => {
  const arrow = change > 0 ? "▲" : "▼";
  console.log(`📊 ${symbol}: $${newPrice.toFixed(2)} ${arrow}${Math.abs(change).toFixed(2)}%`);
});

// Observer 3: Volume alerts
ticker.on("volumeSpike", ({ symbol, volume, avgVolume }) => {
  console.log(`📈 Volume spike on ${symbol}: ${volume} vs avg ${avgVolume.toFixed(0)}`);
});

ticker.updatePrice("AAPL", 155, 50_000);
ticker.updatePrice("AAPL", 175, 150_000); // volume spike + price change
ticker.updatePrice("AAPL", 205, 60_000);  // threshold breached (above 200)
ticker.updatePrice("AAPL", 145, 70_000);  // threshold breached (below 150)

// Unsubscribe alert observer
unsubAlert();
ticker.updatePrice("AAPL", 100, 40_000);  // no alert, only dashboard
```

---

### 4.7 State

A vending machine has different behavior depending on its current state. If you press "select item" before inserting money — it says "please insert coins." If you insert money but not enough — it says "insufficient funds." If you insert enough money — it dispenses the item and gives change. If you press the coin return — it returns coins only if money was inserted.

Without State pattern, this is a nest of if/else:
```
if (state === "idle" && action === "select") { ... }
else if (state === "idle" && action === "insert_coin") { ... }
else if (state === "has_money" && action === "select") { ... }
// ...and so on for every state × action combination
```

This grows to dozens of branches. Adding a new state means updating this giant conditional. The logic for each state is scattered across multiple branches rather than grouped in one place.

State pattern makes each state a class. Each state class handles all actions for that state. The vending machine just delegates: "I'm in state X, handle this action." Adding a new state adds a new class, not a new branch in every existing conditional.

**The Analogy:** A traffic light. It has three physical states — Red, Green, Yellow. In each state, only certain transitions make sense: Red → Green, Green → Yellow, Yellow → Red. The light doesn't have a giant if/else; each state object knows what comes next. Adding a fourth state (flashing amber for nighttime) is adding a new state object, not modifying the existing three.

**When to use State:**
- Objects with finite, well-defined states where behavior changes dramatically per state (vending machines, ATMs, traffic lights, order lifecycle, user authentication flow)
- When you have a growing if/else chain that dispatches on a "current state" variable
- Finite State Machines (FSMs) — State is the OOP implementation of an FSM
- When state transitions have complex preconditions or side effects

**State vs Strategy:** Both replace conditional logic with objects. The difference: State objects transition *between* each other (the state machine transitions). Strategy objects are *selected once* and don't know about other strategies. State is about an object changing its own behavior over time; Strategy is about selecting one algorithm.

**The hidden coupling:** State objects often need a reference back to the Context (the vending machine) to trigger state transitions (`context.setState(new DispenseState())`). This couples state objects to the context class. It's acceptable — the Context and its States form a coherent FSM — but be aware you're not getting complete decoupling.

**The Problem:** An object's behavior depends on its internal state, and that state changes at runtime. Long `if/else` or `switch` chains that check state flags become unmaintainable as states and transitions grow.

```typescript
// Context interface — what the State implementation receives
interface VendingMachineContext {
  setState(state: VendingMachineState): void;
  releaseItem(): void;
  refundMoney(): void;
  getBalance(): number;
  addBalance(amount: number): void;
}

// State interface — all states implement this
interface VendingMachineState {
  insertCoin(amount: number): void;
  pressDispense(): void;
  pressRefund(): void;
  stateName(): string;
}

// States
class IdleState implements VendingMachineState {
  constructor(private machine: VendingMachineContext) {}

  insertCoin(amount: number): void {
    this.machine.addBalance(amount);
    console.log(`Coin inserted: $${amount}. Balance: $${this.machine.getBalance()}`);
    this.machine.setState(new HasMoneyState(this.machine));
  }

  pressDispense(): void { console.log("Please insert a coin first."); }
  pressRefund(): void { console.log("No money to refund."); }
  stateName(): string { return "Idle"; }
}

class HasMoneyState implements VendingMachineState {
  private readonly ITEM_PRICE = 1.5;

  constructor(private machine: VendingMachineContext) {}

  insertCoin(amount: number): void {
    this.machine.addBalance(amount);
    console.log(`Coin inserted: $${amount}. Balance: $${this.machine.getBalance()}`);
  }

  pressDispense(): void {
    if (this.machine.getBalance() < this.ITEM_PRICE) {
      console.log(`Need $${this.ITEM_PRICE}. Current balance: $${this.machine.getBalance()}`);
      return;
    }
    this.machine.releaseItem();
    const change = this.machine.getBalance() - this.ITEM_PRICE;
    if (change > 0) console.log(`Change returned: $${change.toFixed(2)}`);
    this.machine.setState(new DispensingState(this.machine));
  }

  pressRefund(): void {
    this.machine.refundMoney();
    this.machine.setState(new IdleState(this.machine));
  }

  stateName(): string { return "HasMoney"; }
}

class DispensingState implements VendingMachineState {
  constructor(private machine: VendingMachineContext) {
    // Automatically transition back to idle after dispensing
    setTimeout(() => {
      console.log("Item dispensed. Ready for next customer.");
      this.machine.setState(new IdleState(this.machine));
    }, 500);
  }

  insertCoin(amount: number): void { console.log("Please wait, dispensing..."); }
  pressDispense(): void { console.log("Already dispensing, please wait."); }
  pressRefund(): void { console.log("Cannot refund during dispensing."); }
  stateName(): string { return "Dispensing"; }
}

// Context — the VendingMachine delegates all behavior to the current State
class VendingMachine implements VendingMachineContext {
  private state: VendingMachineState;
  private balance = 0;

  constructor() {
    this.state = new IdleState(this);
  }

  setState(state: VendingMachineState): void {
    console.log(`State: ${this.state.stateName()} → ${state.stateName()}`);
    this.state = state;
  }

  insertCoin(amount: number): void { this.state.insertCoin(amount); }
  pressDispense(): void { this.state.pressDispense(); }
  pressRefund(): void { this.state.pressRefund(); }
  getStatus(): string { return `State: ${this.state.stateName()}, Balance: $${this.balance}`; }

  // VendingMachineContext implementation
  releaseItem(): void { console.log("🥤 *clunk* Item released!"); this.balance = 0; }
  refundMoney(): void { console.log(`Refunding $${this.balance}`); this.balance = 0; }
  getBalance(): number { return this.balance; }
  addBalance(amount: number): void { this.balance += amount; }
}

const vm = new VendingMachine();
vm.pressDispense();      // Please insert a coin first
vm.insertCoin(1.0);
vm.pressDispense();      // Need $1.50
vm.insertCoin(0.5);
vm.pressDispense();      // Item dispensed!
```

---

### 4.8 Strategy

You're building a data export feature. Users can export to CSV, JSON, or Excel. Initially you write:

```typescript
function export(data, format) {
  if (format === "csv") { /* csv logic */ }
  else if (format === "json") { /* json logic */ }
  else if (format === "excel") { /* excel logic */ }
}
```

Now the product team adds XML. You modify the function, re-test everything, hope you didn't break CSV. They add PDF. You modify again. The export function is now 200 lines with five distinct code paths that don't share anything.

Strategy extracts each algorithm into its own class. The export function receives an `ExportStrategy` and calls `strategy.export(data)`. Adding XML export means adding one new class — the export function doesn't change. The CSV implementation doesn't care about XML.

**The Analogy:** A GPS navigation app. You enter your destination. The app shows three routes: Fastest, Shortest, Avoid Tolls. Each is a different algorithm (strategy) for solving the same problem. You pick one. You can switch mid-journey — the app recalculates using the new strategy. The "navigate to destination" logic doesn't change — only the routing algorithm swapped out.

**When to use Strategy:**
- Multiple algorithms for the same task (sorting, searching, serialization, validation, pricing)
- When algorithm selection happens at runtime based on user input or configuration
- When you want to test algorithms independently
- When you want to add new algorithms without modifying existing code (OCP)

**Strategy is just OCP in practice:** The Open/Closed Principle says "open for extension, closed for modification." Strategy is how you achieve that for algorithms. Each new algorithm extends the system (new class) without modifying the Context.

**When a simple function is better:** If the algorithm doesn't have internal state and is a single function, a function parameter beats a Strategy class: `sort(data, compareFunction)`. The GoF Strategy pattern shines when: (1) the "algorithm" has multiple methods or significant internal state, (2) you need to swap implementations behind a polymorphic interface for dependency injection/testing, or (3) you have a large codebase where clear class names help documentation.

**Strategy vs Template Method:** Strategy uses composition (pass in the algorithm object). Template Method uses inheritance (override the algorithm's steps in a subclass). Strategy is more flexible — you can swap at runtime, and the algorithm isn't locked to one class hierarchy. Template Method is simpler when the algorithm's overall structure is fixed.

**The Problem:** A class that has multiple algorithms for doing something, selectable at runtime. Without Strategy, you end up with a growing `if/switch` block that couples the class to every algorithm.

```typescript
interface SortStrategy<T> {
  sort(data: T[], comparator: (a: T, b: T) => number): T[];
  name: string;
}

class BubbleSort<T> implements SortStrategy<T> {
  name = "BubbleSort";

  sort(data: T[], cmp: (a: T, b: T) => number): T[] {
    const arr = [...data];
    for (let i = 0; i < arr.length - 1; i++) {
      for (let j = 0; j < arr.length - i - 1; j++) {
        if (cmp(arr[j], arr[j + 1]) > 0) {
          [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
        }
      }
    }
    return arr;
  }
}

class MergeSort<T> implements SortStrategy<T> {
  name = "MergeSort";

  sort(data: T[], cmp: (a: T, b: T) => number): T[] {
    if (data.length <= 1) return data;
    const mid = Math.floor(data.length / 2);
    const left = this.sort(data.slice(0, mid), cmp);
    const right = this.sort(data.slice(mid), cmp);
    return this.merge(left, right, cmp);
  }

  private merge(left: T[], right: T[], cmp: (a: T, b: T) => number): T[] {
    const result: T[] = [];
    let i = 0, j = 0;
    while (i < left.length && j < right.length) {
      if (cmp(left[i], right[j]) <= 0) result.push(left[i++]);
      else result.push(right[j++]);
    }
    return [...result, ...left.slice(i), ...right.slice(j)];
  }
}

class QuickSort<T> implements SortStrategy<T> {
  name = "QuickSort";

  sort(data: T[], cmp: (a: T, b: T) => number): T[] {
    if (data.length <= 1) return data;
    const pivot = data[Math.floor(data.length / 2)];
    const left = data.filter(x => cmp(x, pivot) < 0);
    const middle = data.filter(x => cmp(x, pivot) === 0);
    const right = data.filter(x => cmp(x, pivot) > 0);
    return [...this.sort(left, cmp), ...middle, ...this.sort(right, cmp)];
  }
}

// Context — uses whichever strategy is currently set
class DataSorter<T> {
  constructor(private strategy: SortStrategy<T>) {}

  setStrategy(strategy: SortStrategy<T>): void {
    console.log(`Strategy changed to: ${strategy.name}`);
    this.strategy = strategy;
  }

  sort(data: T[], comparator: (a: T, b: T) => number): T[] {
    const start = performance.now();
    const result = this.strategy.sort(data, comparator);
    const elapsed = (performance.now() - start).toFixed(2);
    console.log(`${this.strategy.name}: sorted ${data.length} items in ${elapsed}ms`);
    return result;
  }
}

const nums = Array.from({ length: 1000 }, () => Math.floor(Math.random() * 10000));
const numCmp = (a: number, b: number) => a - b;

const sorter = new DataSorter(new BubbleSort<number>());
sorter.sort(nums, numCmp);

sorter.setStrategy(new MergeSort<number>());
sorter.sort(nums, numCmp);

sorter.setStrategy(new QuickSort<number>());
sorter.sort(nums, numCmp);

// Real-world: choose strategy based on data size
function bestStrategy(dataSize: number): SortStrategy<number> {
  if (dataSize < 20) return new BubbleSort();
  if (dataSize < 1000) return new QuickSort();
  return new MergeSort(); // stable sort for large datasets
}
```

---

### 4.9 Template Method

You're writing data processors that read data, transform it, and write it to a destination. You have:
- `CsvToDatabase`: reads CSV, processes rows, writes to a DB
- `JsonToFile`: reads JSON, processes items, writes to a file
- `XmlToApi`: reads XML, processes nodes, posts to an API

Each follows the same *skeleton*: read → process → write. The skeleton never changes. What changes is the specific implementation of each step.

Without Template Method, you either duplicate the skeleton in each class, or you end up with a tangled mix of shared and specific code. Template Method defines the skeleton once in a base class, marks the variable steps as abstract, and lets subclasses fill them in.

**The Analogy:** A recipe template. "To make pasta: (1) boil water, (2) cook pasta, (3) add sauce, (4) serve." This structure is the same regardless of pasta type. Step 2 is different for spaghetti (10 minutes) vs ramen (3 minutes) vs risotto (20 minutes of stirring). Step 3 is different for carbonara vs pesto vs marinara. The recipe defines the invariant skeleton; each specific dish fills in the variable steps.

**When to use Template Method:**
- Multiple classes share the same algorithm structure but differ in specific steps
- You want to prevent subclasses from changing the overall algorithm (only individual steps)
- "Document processing" pipelines, data migration scripts, test lifecycle methods (setUp/test/tearDown)
- Frameworks that define an algorithm skeleton for users to fill in (JUnit's `@Before`/`@Test`/`@After` is Template Method)

**The "hook" variant:** Template Method can include optional "hooks" — methods with a default (often empty) implementation that subclasses can *optionally* override. Unlike abstract steps (which *must* be overridden), hooks are available customization points. `beforeProcess()` might be a hook that does nothing by default but lets subclasses add logging if they want.

**Template Method vs Strategy:** Same goal (algorithm variation) via different mechanisms. Template Method uses *inheritance*: override steps in a subclass. Strategy uses *composition*: pass in an algorithm object. Template Method is simpler when you have a fixed class hierarchy and variation is within that hierarchy. Strategy is more flexible because you can swap algorithms at runtime and compose behavior from outside the class.

**The inheritance warning:** Template Method requires inheritance, which creates a tight coupling between the base class and its subclasses. Every change to the base class's algorithm structure potentially breaks all subclasses. In modern TypeScript, many developers prefer the Strategy approach for this reason.

**The Problem:** Several classes implement the same algorithm but with variations in specific steps. Without Template Method, the invariant algorithm structure is duplicated in each class.

```typescript
// The template defines the algorithm skeleton
abstract class DataProcessor {
  // Template Method — final, defines the algorithm structure
  process(source: string): ProcessResult {
    console.log(`\n--- Processing: ${source} ---`);

    const raw = this.readData(source);        // step 1 — varies
    const validated = this.validate(raw);      // step 2 — hook (optional override)
    const transformed = this.transform(validated); // step 3 — varies
    this.save(transformed);                    // step 4 — varies
    const report = this.generateReport(transformed); // step 5 — default impl

    return report;
  }

  // Abstract steps — subclasses MUST implement
  protected abstract readData(source: string): RawData;
  protected abstract transform(data: ValidatedData): ProcessedData;
  protected abstract save(data: ProcessedData): void;

  // Hook — default implementation, subclasses MAY override
  protected validate(data: RawData): ValidatedData {
    console.log(`Validating ${data.rows.length} rows (default validator)`);
    return { rows: data.rows.filter(r => r !== null), source: data.source };
  }

  // Concrete step — same for all subclasses
  private generateReport(data: ProcessedData): ProcessResult {
    return {
      rowsProcessed: data.rows.length,
      source: data.source,
      timestamp: new Date().toISOString(),
    };
  }
}

interface RawData { rows: (unknown | null)[]; source: string; }
interface ValidatedData { rows: unknown[]; source: string; }
interface ProcessedData { rows: unknown[]; source: string; }
interface ProcessResult { rowsProcessed: number; source: string; timestamp: string; }

// CSV processor
class CsvDataProcessor extends DataProcessor {
  protected readData(filepath: string): RawData {
    console.log(`Reading CSV from ${filepath}`);
    // Simulate parsing CSV
    return { rows: ["row1,data", "row2,data", null, "row3,data"], source: filepath };
  }

  protected transform(data: ValidatedData): ProcessedData {
    console.log("Transforming CSV rows → objects");
    const rows = data.rows.map(r => {
      const [name, value] = (r as string).split(",");
      return { name, value };
    });
    return { rows, source: data.source };
  }

  protected save(data: ProcessedData): void {
    console.log(`Saving ${data.rows.length} records to database`);
  }

  // Override hook — stricter validation for CSV
  protected validate(data: RawData): ValidatedData {
    console.log("CSV validator: checking row format");
    const valid = data.rows.filter(r => r !== null && (r as string).includes(","));
    return { rows: valid, source: data.source };
  }
}

// JSON processor — different read/transform/save, uses default validation
class JsonDataProcessor extends DataProcessor {
  protected readData(apiEndpoint: string): RawData {
    console.log(`Fetching JSON from ${apiEndpoint}`);
    return {
      rows: [{ id: 1, name: "Alice" }, null, { id: 2, name: "Bob" }],
      source: apiEndpoint
    };
  }

  protected transform(data: ValidatedData): ProcessedData {
    console.log("Enriching JSON records");
    const rows = data.rows.map(r => ({ ...(r as object), processed: true }));
    return { rows, source: data.source };
  }

  protected save(data: ProcessedData): void {
    console.log(`Pushing ${data.rows.length} records to Elasticsearch`);
  }
}

// Same algorithm structure, different implementations
const csvResult = new CsvDataProcessor().process("/data/users.csv");
const jsonResult = new JsonDataProcessor().process("https://api.example.com/users");

console.log("\nCSV result:", csvResult);
console.log("JSON result:", jsonResult);
```

---

### 4.10 Visitor

You have an Abstract Syntax Tree (AST): nodes for numbers, strings, binary operations, function calls. You need to: pretty-print it, evaluate it, collect all variables, generate code, run type-checking.

Each operation visits every node type. Without Visitor, you add a method to each node class for each operation: `prettyPrint()`, `evaluate()`, `collectVariables()`, `generateCode()`. Ten operations × five node types = fifty methods scattered across five classes.

What's worse: adding a new operation requires modifying all five node classes. If you're shipping a library where users can write their own analysis passes, they can't — they can't modify your Node classes.

Visitor separates operations from the data structure. Operations become Visitor classes. Each node just calls `visitor.visit(this)` — a technique called "double dispatch." Adding a new operation adds one Visitor class. The Node classes don't change. Users can write their own visitors without touching your code.

**The Analogy:** A building inspector who conducts different types of inspections: fire safety, electrical, structural. Each inspector visits each room type (kitchen, bedroom, bathroom) and applies type-specific rules. A kitchen has gas lines to check; a bathroom has moisture concerns. Adding a new type of inspection (pest control) means adding one new inspector class — you don't modify the rooms. The rooms just say "an inspector is here, let them do their job."

**When to use Visitor:**
- When you have a stable class hierarchy (node types won't change often) but many operations need to be added over time
- Compiler/interpreter phases: parsing, type checking, optimization, code generation — each is a Visitor pass
- Document renderers: an AST can be visited by a HTML renderer, a PDF renderer, a markdown renderer
- Analytics over complex data structures

**The double dispatch trick:** Java/TypeScript use single dispatch — when you call `obj.method()`, the method is chosen based on `obj`'s type alone. But Visitor needs dispatch based on *two* types: the visitor type AND the node type. The trick: `node.accept(visitor)` dispatches on the node type, then inside `accept()`, `visitor.visitNumberNode(this)` dispatches on the visitor type. Two dispatches, hence "double dispatch."

**The tradeoff:** Visitor works beautifully when node types are stable. If you add a new node type, you have to update every existing Visitor — the problem just moved. The pattern is best for structures that are *closed for new types* but *open for new operations*. If you're adding node types constantly, simpler approaches (method per operation) work better.

**The Problem:** You need to perform many distinct and unrelated operations on an object structure, but you don't want to pollute the classes with all those operations. Visitor lets you add new operations without changing the classes being operated on.

**Tradeoff:** Adding a new operation (Visitor) is easy. Adding a new element type (a new class in the structure) is hard — all existing visitors need updating.

```typescript
// Element interface — accepts visitors
interface AstNode {
  accept<T>(visitor: AstVisitor<T>): T;
}

// Concrete elements — AST nodes
class NumberLiteral implements AstNode {
  constructor(public value: number) {}
  accept<T>(visitor: AstVisitor<T>): T { return visitor.visitNumber(this); }
}

class StringLiteral implements AstNode {
  constructor(public value: string) {}
  accept<T>(visitor: AstVisitor<T>): T { return visitor.visitString(this); }
}

class BinaryExpression implements AstNode {
  constructor(
    public left: AstNode,
    public operator: "+" | "-" | "*" | "/",
    public right: AstNode
  ) {}
  accept<T>(visitor: AstVisitor<T>): T { return visitor.visitBinary(this); }
}

class VariableRef implements AstNode {
  constructor(public name: string) {}
  accept<T>(visitor: AstVisitor<T>): T { return visitor.visitVariable(this); }
}

class FunctionCall implements AstNode {
  constructor(public name: string, public args: AstNode[]) {}
  accept<T>(visitor: AstVisitor<T>): T { return visitor.visitFunctionCall(this); }
}

// Visitor interface — one method per element type
interface AstVisitor<T> {
  visitNumber(node: NumberLiteral): T;
  visitString(node: StringLiteral): T;
  visitBinary(node: BinaryExpression): T;
  visitVariable(node: VariableRef): T;
  visitFunctionCall(node: FunctionCall): T;
}

// Visitor 1: Pretty Printer
class PrettyPrinter implements AstVisitor<string> {
  visitNumber(node: NumberLiteral): string { return String(node.value); }
  visitString(node: StringLiteral): string { return `"${node.value}"`; }
  visitVariable(node: VariableRef): string { return node.name; }
  visitBinary(node: BinaryExpression): string {
    return `(${node.left.accept(this)} ${node.operator} ${node.right.accept(this)})`;
  }
  visitFunctionCall(node: FunctionCall): string {
    const args = node.args.map(a => a.accept(this)).join(", ");
    return `${node.name}(${args})`;
  }
}

// Visitor 2: Evaluator (with variable bindings)
class Evaluator implements AstVisitor<number | string> {
  constructor(private env: Record<string, number | string> = {}) {}

  visitNumber(node: NumberLiteral): number { return node.value; }
  visitString(node: StringLiteral): string { return node.value; }
  visitVariable(node: VariableRef): number | string {
    if (!(node.name in this.env)) throw new Error(`Undefined: ${node.name}`);
    return this.env[node.name];
  }
  visitBinary(node: BinaryExpression): number {
    const l = node.left.accept(this) as number;
    const r = node.right.accept(this) as number;
    switch (node.operator) {
      case "+": return l + r;
      case "-": return l - r;
      case "*": return l * r;
      case "/": return l / r;
    }
  }
  visitFunctionCall(node: FunctionCall): number {
    const args = node.args.map(a => a.accept(this)) as number[];
    if (node.name === "max") return Math.max(...args);
    if (node.name === "min") return Math.min(...args);
    throw new Error(`Unknown function: ${node.name}`);
  }
}

// Visitor 3: Variable collector
class VariableCollector implements AstVisitor<Set<string>> {
  visitNumber(): Set<string> { return new Set(); }
  visitString(): Set<string> { return new Set(); }
  visitVariable(node: VariableRef): Set<string> { return new Set([node.name]); }
  visitBinary(node: BinaryExpression): Set<string> {
    return new Set([...node.left.accept(this), ...node.right.accept(this)]);
  }
  visitFunctionCall(node: FunctionCall): Set<string> {
    return new Set(node.args.flatMap(a => [...a.accept(this)]));
  }
}

// Build AST: max(x * 2, y + 10)
const ast: AstNode = new FunctionCall("max", [
  new BinaryExpression(new VariableRef("x"), "*", new NumberLiteral(2)),
  new BinaryExpression(new VariableRef("y"), "+", new NumberLiteral(10)),
]);

const printer = new PrettyPrinter();
console.log("AST:", ast.accept(printer)); // max((x * 2), (y + 10))

const evaluator = new Evaluator({ x: 5, y: 8 });
console.log("Result:", ast.accept(evaluator)); // max(10, 18) = 18

const collector = new VariableCollector();
console.log("Variables:", ast.accept(collector)); // Set {"x", "y"}
```

---

### 4.11 Interpreter

You're building an access control system. You need expressions like:
- `role == "admin"`
- `role == "admin" OR department == "engineering"`
- `NOT (status == "suspended") AND (role == "viewer" OR role == "editor")`

These rules come from a configuration file, not hardcoded. New rules get added without code changes. The rules can be arbitrarily complex, combining AND, OR, NOT logic.

This is a *little language* — a domain-specific grammar with its own syntax and evaluation rules. Interpreter defines a class per grammar rule. Leaf expressions represent terminal symbols (literal comparisons). Compound expressions (AND, OR, NOT) compose leaves recursively. The whole expression becomes a tree you can evaluate against a context.

**The Analogy:** A calculator app. You type `3 + 4 * 2`. The app parses this string into an expression tree: `+(3, *(4, 2))`. Multiplication has higher precedence, so it's a subtree. Evaluate the tree bottom-up: `*(4, 2)` → 8, then `+(3, 8)` → 11. Each operator is a grammar rule with an `interpret()` method. Adding new operators (modulo, power) adds new classes without changing existing ones.

**When to use Interpreter:**
- Domain-specific languages (SQL, search query syntax, filter expressions, formula languages)
- Configuration-driven rule engines (business rules, access control policies)
- Mathematical expression parsers
- Template engines (simple variable substitution, conditionals)

**When NOT to use Interpreter:** For complex grammars (real programming languages), Interpreter scales poorly — the class hierarchy becomes enormous. Use a proper parser generator (ANTLR, PEG.js, nearley) or an expression engine library instead. Interpreter shines for *simple grammars* that you want to evaluate in-process without a full compiler pipeline.

**Interpreter vs Visitor:** An interpreted expression tree can also be walked with Visitor. The difference: Interpreter puts `interpret()` on each node — evaluation is built into the node. Visitor separates the walk from the evaluation — one AST, multiple analysis passes. Use Interpreter when evaluation is the *only* operation you need. Use Visitor when you need multiple passes over the same AST.

**The Problem:** You need to define a grammar for a language (a query DSL, a rule engine, a formula evaluator) and build an interpreter for it. The pattern maps directly: each grammar rule becomes a class.

```typescript
// Context — variable bindings and state during interpretation
class Context {
  private variables = new Map<string, boolean>();

  set(name: string, value: boolean): void { this.variables.set(name, value); }
  get(name: string): boolean {
    if (!this.variables.has(name)) throw new Error(`Undefined variable: ${name}`);
    return this.variables.get(name)!;
  }
}

// Abstract expression
interface BooleanExpression {
  interpret(context: Context): boolean;
  toString(): string;
}

// Terminal expressions — the leaves
class VariableExpression implements BooleanExpression {
  constructor(private name: string) {}
  interpret(context: Context): boolean { return context.get(this.name); }
  toString(): string { return this.name; }
}

class ConstantExpression implements BooleanExpression {
  constructor(private value: boolean) {}
  interpret(_: Context): boolean { return this.value; }
  toString(): string { return String(this.value); }
}

// Non-terminal expressions — the composites
class NotExpression implements BooleanExpression {
  constructor(private expr: BooleanExpression) {}
  interpret(context: Context): boolean { return !this.expr.interpret(context); }
  toString(): string { return `NOT(${this.expr})`; }
}

class AndExpression implements BooleanExpression {
  constructor(private left: BooleanExpression, private right: BooleanExpression) {}
  interpret(context: Context): boolean {
    return this.left.interpret(context) && this.right.interpret(context);
  }
  toString(): string { return `AND(${this.left}, ${this.right})`; }
}

class OrExpression implements BooleanExpression {
  constructor(private left: BooleanExpression, private right: BooleanExpression) {}
  interpret(context: Context): boolean {
    return this.left.interpret(context) || this.right.interpret(context);
  }
  toString(): string { return `OR(${this.left}, ${this.right})`; }
}

// Access control rule engine using Interpreter
// Rule: user can access resource if:
// (isLoggedIn AND hasPermission) OR isAdmin
const rule: BooleanExpression = new OrExpression(
  new AndExpression(
    new VariableExpression("isLoggedIn"),
    new VariableExpression("hasPermission")
  ),
  new VariableExpression("isAdmin")
);

console.log("Rule:", rule.toString());

function checkAccess(isLoggedIn: boolean, hasPermission: boolean, isAdmin: boolean): void {
  const ctx = new Context();
  ctx.set("isLoggedIn", isLoggedIn);
  ctx.set("hasPermission", hasPermission);
  ctx.set("isAdmin", isAdmin);

  const result = rule.interpret(ctx);
  console.log(`loggedIn=${isLoggedIn}, perm=${hasPermission}, admin=${isAdmin} → ${result ? "ALLOW" : "DENY"}`);
}

checkAccess(true, true, false);   // ALLOW (logged in + has perm)
checkAccess(true, false, false);  // DENY  (logged in but no perm)
checkAccess(false, false, true);  // ALLOW (admin)
checkAccess(false, false, false); // DENY
```

---

# PART V — CONCURRENCY PATTERNS

---

## Chapter 5: Concurrency Patterns

JavaScript is single-threaded, but async I/O creates concurrency. These patterns apply to async coordination, task queues, and resource contention.

One important context: in traditional multi-threaded languages (Java, Go, C++), concurrency problems involve threads running truly in parallel, sharing memory, racing on writes. In JavaScript (Node.js), the event loop is single-threaded — only one piece of code runs at a time. But async operations (I/O, timers, network) create *logical concurrency*: many operations can be "in flight" simultaneously, even though they don't run on separate CPU cores. The patterns in this section address both the coordination of async operations and the conceptual parallels with classical thread-based concurrency.

### 5.1 Thread Pool / Task Queue

You're building a Node.js service that processes image uploads. When 100 users upload simultaneously, you could fire off 100 concurrent image-processing jobs — but each job is CPU-intensive and your server has 4 cores. Running 100 jobs at once doesn't make them faster; it thrashes the CPU with context switches and may OOM-kill the process.

Instead, you maintain a queue. Accept all 100 uploads, put the jobs in the queue, and process at most 4 at a time. When one finishes, the next job starts. Users wait proportionally — if you can do 4 jobs per second, user #100's job finishes in ~25 seconds. Without the queue, all 100 jobs compete and all of them take 25+ seconds.

**The Analogy:** A restaurant kitchen with 4 chefs. When 20 orders come in simultaneously, the restaurant doesn't hire 20 chefs for the evening (spawning a thread per task — wasteful and resource-exhausting). Orders go on a ticket rail. Four chefs work through the tickets. When a chef finishes one order, they pull the next ticket. The kitchen runs at full capacity without chaos.

**When to use Task Queue:**
- Rate-limiting concurrent I/O (outbound API calls, database queries)
- CPU-bound tasks where over-parallelization hurts rather than helps
- Background job processing (image resizing, report generation, email sending)
- Any scenario where "unlimited concurrency" would crash the server

**Why not just `Promise.all`?** `Promise.all(tasks)` starts all tasks simultaneously. For 1,000 tasks, that's 1,000 concurrent operations — possibly 1,000 database connections, 1,000 API calls. Task Queue gives you controlled concurrency: at most N tasks simultaneously.

**In production:** Use a library like `p-limit` (npm) for simple concurrency limiting. For durable job queues with retry, persistence, and distributed workers, use BullMQ (Redis-backed), Celery (Python), or Sidekiq (Ruby). The Task Queue pattern here is the conceptual foundation for all of these.

```typescript
type Task<T> = () => Promise<T>;

interface TaskResult<T> {
  taskId: number;
  result?: T;
  error?: Error;
  duration: number;
}

class TaskQueue<T = void> {
  private queue: Array<{
    task: Task<T>;
    resolve: (result: TaskResult<T>) => void;
    id: number;
  }> = [];

  private running = 0;
  private taskCounter = 0;

  constructor(private concurrency: number) {}

  submit(task: Task<T>): Promise<TaskResult<T>> {
    return new Promise(resolve => {
      this.queue.push({ task, resolve, id: ++this.taskCounter });
      this.drain();
    });
  }

  private drain(): void {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const item = this.queue.shift()!;
      this.running++;

      const start = Date.now();
      item.task()
        .then(result => item.resolve({ taskId: item.id, result, duration: Date.now() - start }))
        .catch(error => item.resolve({ taskId: item.id, error, duration: Date.now() - start }))
        .finally(() => {
          this.running--;
          this.drain(); // pick up next task when one finishes
        });
    }
  }

  get pendingCount(): number { return this.queue.length; }
  get runningCount(): number { return this.running; }
}

// Demo — 10 tasks, max 3 concurrent
const pool = new TaskQueue<string>(3);

const tasks = Array.from({ length: 10 }, (_, i) => async () => {
  const duration = Math.random() * 500 + 200;
  await new Promise(r => setTimeout(r, duration));
  return `Task ${i + 1} done in ${duration.toFixed(0)}ms`;
});

Promise.all(tasks.map(t => pool.submit(t))).then(results => {
  results.forEach(r => console.log(`[${r.taskId}] ${r.result ?? r.error?.message}`));
});

console.log(`Submitted 10 tasks, max concurrency: 3`);
```

---

### 5.2 Producer-Consumer

A web scraper downloads pages (producer) and a parser processes them (consumer). The scraper is fast — HTTP requests fire rapidly. The parser is slow — parsing HTML takes time. Without coordination, the scraper generates 1,000 pages before the parser has processed 10. The unprocessed pages pile up in memory until it runs out.

The Producer-Consumer pattern introduces a *bounded buffer* between them. The buffer holds at most N items. The producer adds to the buffer — if it's full, the producer *blocks* (waits). The consumer takes from the buffer — if it's empty, the consumer *blocks*. This natural back-pressure ensures the system doesn't run ahead of itself.

**The Analogy:** An assembly line in a car factory. The welding station (producer) sends car frames down the line. The painting station (consumer) picks them up. If the painting station falls behind, a buffer area holds frames waiting to be painted — but only up to 10 spaces. When all 10 spaces are full, the welding station pauses until the painter catches up. When the buffer empties, the painter waits. The two stations work at their natural pace, coordinated by the buffer's capacity.

**When to use Producer-Consumer:**
- Decoupling production speed from consumption speed (scraper + parser, download + process)
- Buffering between fast publishers and slow subscribers
- Rate smoothing — absorbing bursty load before processing
- Log aggregation pipelines, event processing pipelines, streaming data systems

**The "bounded" part is critical:** An *unbounded* buffer lets producers race ahead indefinitely — a potential memory exhaustion. Always bound the buffer. The size determines the maximum lag between producer and consumer, and the memory budget for buffered items. Too small: producers stall frequently (wasted throughput). Too large: memory risk. Tune based on item size and acceptable lag.

**Real-world examples:** Kafka topics, RabbitMQ queues, Node.js stream backpressure — all implement Producer-Consumer with bounded buffers. Understanding this pattern explains *why* Kafka has consumer lag metrics and *why* stream backpressure exists.

```typescript
class BoundedChannel<T> {
  private buffer: T[] = [];
  private waitingProducers: Array<{ item: T; resolve: () => void }> = [];
  private waitingConsumers: Array<{ resolve: (item: T) => void }> = [];

  constructor(private capacity: number) {}

  async send(item: T): Promise<void> {
    // If a consumer is waiting, give it directly (bypass buffer)
    const waiting = this.waitingConsumers.shift();
    if (waiting) {
      waiting.resolve(item);
      return;
    }

    // If buffer has space, enqueue
    if (this.buffer.length < this.capacity) {
      this.buffer.push(item);
      return;
    }

    // Buffer full — block until space is available
    await new Promise<void>(resolve => {
      this.waitingProducers.push({ item, resolve });
    });
  }

  async receive(): Promise<T> {
    // If buffer has items, dequeue
    if (this.buffer.length > 0) {
      const item = this.buffer.shift()!;
      // Wake up a waiting producer
      const waiting = this.waitingProducers.shift();
      if (waiting) {
        this.buffer.push(waiting.item);
        waiting.resolve();
      }
      return item;
    }

    // Buffer empty — block until item is available
    return new Promise<T>(resolve => {
      this.waitingConsumers.push({ resolve });
    });
  }

  get size(): number { return this.buffer.length; }
}

// Demo
async function runProducerConsumer(): Promise<void> {
  const channel = new BoundedChannel<number>(3);

  // Producer — sends 8 items
  async function producer(id: number): Promise<void> {
    for (let i = 0; i < 4; i++) {
      const item = id * 10 + i;
      await channel.send(item);
      console.log(`Producer ${id}: sent ${item} (buffer: ${channel.size})`);
      await new Promise(r => setTimeout(r, Math.random() * 100));
    }
  }

  // Consumer — receives items
  async function consumer(id: number): Promise<void> {
    for (let i = 0; i < 4; i++) {
      const item = await channel.receive();
      console.log(`  Consumer ${id}: received ${item}`);
      await new Promise(r => setTimeout(r, Math.random() * 200)); // slower than producer
    }
  }

  await Promise.all([
    producer(1),
    producer(2),
    consumer(1),
    consumer(2),
  ]);
}

runProducerConsumer();
```

---

### 5.3 Mutex / Semaphore (Async)

Two async operations both try to update the same user's balance. Op1 reads balance: $100. Op2 reads balance: $100. Op1 adds $50, writes $150. Op2 adds $30, writes $130 — overwriting Op1's update. The user's balance should be $180; it's $130. You've lost money. This is a *race condition*.

In traditional multi-threaded code, a Mutex (Mutual Exclusion lock) prevents this: only one thread can hold the lock at a time. In JavaScript's async model, "locking" works differently — you can't block a thread. Instead, you serialize access by queuing promises. An async mutex ensures that only one async operation is in the "critical section" at a time.

A Semaphore is a generalization: while a Mutex allows one holder, a Semaphore allows N holders simultaneously. Use a Semaphore to limit concurrent database connections, API calls, or resource acquisitions.

**The Analogy:** A fitness studio with 5 shower rooms. A Semaphore with count=5 manages access. When all 5 are occupied, newcomers wait in a queue. When someone exits, one waiting person gets in. A Mutex is a Semaphore with count=1 — only one person in the bathroom at a time, represented by holding the single bathroom key.

**When to use:**
- **Mutex:** protecting shared mutable state accessed by concurrent async operations (balance updates, counter increments, cache writes)
- **Semaphore:** limiting concurrent access to a finite resource (connection pool slots, API rate limits, download concurrency)

**The JavaScript nuance:** Because JavaScript is single-threaded, you can't have true simultaneous memory corruption (no two lines of synchronous code run at the same time). Race conditions in JS happen across `await` boundaries: between `const balance = await readBalance()` and `await writeBalance(balance + amount)`, another operation can run. The mutex's critical section spans the `await`.

**In production:** For distributed systems (multiple servers), an in-process mutex isn't enough — you need a distributed lock (Redis SETNX, etcd, Zookeeper). The async mutex pattern here applies to single-process coordination.

```typescript
class AsyncMutex {
  private locked = false;
  private waitQueue: Array<() => void> = [];

  async acquire(): Promise<() => void> {
    if (!this.locked) {
      this.locked = true;
      return this.release.bind(this);
    }

    // Wait for the lock to be released
    await new Promise<void>(resolve => this.waitQueue.push(resolve));
    return this.release.bind(this);
  }

  private release(): void {
    if (this.waitQueue.length > 0) {
      const next = this.waitQueue.shift()!;
      next(); // wake up the next waiter — they get the lock
    } else {
      this.locked = false;
    }
  }

  // Convenience wrapper
  async run<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

// Semaphore — allows N concurrent holders (generalization of Mutex)
class AsyncSemaphore {
  private current = 0;
  private waitQueue: Array<() => void> = [];

  constructor(private readonly max: number) {}

  async acquire(): Promise<void> {
    if (this.current < this.max) {
      this.current++;
      return;
    }
    await new Promise<void>(resolve => this.waitQueue.push(resolve));
    this.current++;
  }

  release(): void {
    this.current--;
    const next = this.waitQueue.shift();
    if (next) next();
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}

// Demo: shared counter with mutex
async function mutexDemo(): Promise<void> {
  const mutex = new AsyncMutex();
  let counter = 0;

  async function increment(name: string, times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
      await mutex.run(async () => {
        const current = counter;
        await new Promise(r => setTimeout(r, 1)); // simulate async work
        counter = current + 1;
        console.log(`${name}: counter = ${counter}`);
      });
    }
  }

  await Promise.all([
    increment("Worker A", 3),
    increment("Worker B", 3),
  ]);

  console.log(`Final counter: ${counter} (expected: 6)`);
}

mutexDemo();
```

---

### 5.4 Reactor Pattern (Event Loop)

Before Node.js and async web servers, a common web server design used one thread per request. A client connects. A thread is assigned to handle it. While waiting for the database response, the thread *sits idle*, consuming memory and a thread-pool slot. With 1,000 concurrent users and a 50ms average database wait time, most of your threads are sleeping.

The Reactor pattern replaces this with a single event loop. One thread monitors all I/O channels. When I/O completes (database responds, file read finishes, connection arrives), the event loop dispatches the corresponding handler. The thread is never idle — it handles other events while waiting for I/O. One thread handles thousands of concurrent connections.

This is the foundation of Node.js, Nginx, Redis, and every high-performance single-threaded server.

**The Analogy:** A hotel receptionist. They don't follow each guest around (blocking). They sit at the desk. Guests come with requests — "please hold my luggage," "book a restaurant," "call a taxi." The receptionist notes the request, delegates it (porter handles luggage, concierge handles bookings), and immediately serves the next guest. When the delegated task completes ("taxi is here"), they're notified and handle the follow-up. One person, many concurrent guests, zero idle time.

**When to use Reactor:**
- This isn't something you typically implement — you use it by choosing the right runtime/framework
- Node.js, Nginx, and Redis *are* Reactor implementations
- Understanding Reactor explains why Node.js can handle 10,000 concurrent connections and why blocking I/O is catastrophic in Node (it blocks the single thread, freezing all other requests)

**What NOT to do in a Reactor:** CPU-intensive work in the event loop blocks it. `while(true)` hangs the entire server. Long synchronous operations (large JSON parsing, heavy computation) starve other connections. Offload CPU work to worker threads or child processes.

**The pattern in context:** Reactor is the architectural pattern; the event loop is its implementation. When you write `await fetch(url)`, you're using Reactor without realizing it — the thread is released while waiting, and resumed when the response arrives.

```typescript
type EventType = string;
type EventHandler = (data: unknown) => void | Promise<void>;

class EventReactor {
  private handlers = new Map<EventType, EventHandler[]>();
  private queue: Array<{ type: EventType; data: unknown }> = [];
  private running = false;

  register(eventType: EventType, handler: EventHandler): void {
    const list = this.handlers.get(eventType) ?? [];
    list.push(handler);
    this.handlers.set(eventType, list);
  }

  dispatch(eventType: EventType, data: unknown): void {
    this.queue.push({ type: eventType, data });
    if (!this.running) this.run();
  }

  private async run(): Promise<void> {
    this.running = true;
    while (this.queue.length > 0) {
      const event = this.queue.shift()!;
      const handlers = this.handlers.get(event.type) ?? [];
      for (const handler of handlers) {
        await handler(event.data);
      }
    }
    this.running = false;
  }
}

// Simple HTTP-like server using reactor pattern
const reactor = new EventReactor();

reactor.register("request:GET:/users", async (data) => {
  const req = data as { id?: string };
  console.log(`Handling GET /users${req.id ? `/${req.id}` : ""}`);
  await new Promise(r => setTimeout(r, 10)); // simulate DB query
  console.log(`→ Response: user data`);
});

reactor.register("request:POST:/users", async (data) => {
  console.log(`Handling POST /users:`, data);
  await new Promise(r => setTimeout(r, 20));
  console.log(`→ Response: user created`);
});

reactor.register("error", (data) => {
  console.error(`Error:`, data);
});

// Simulate incoming requests
reactor.dispatch("request:GET:/users", {});
reactor.dispatch("request:POST:/users", { name: "Alice", email: "alice@example.com" });
reactor.dispatch("request:GET:/users", { id: "123" });
```

---

# PART VI — ENTERPRISE & DOMAIN PATTERNS

---

## Chapter 6: Domain & Data Patterns (Fowler's PoEAA)

Martin Fowler's book *Patterns of Enterprise Application Architecture* (PoEAA, 2002) catalogued the recurring patterns in business software — how to model data, persist it, query it, and organize the logic that operates on it. Eric Evans' *Domain-Driven Design* (DDD, 2003) brought a complementary vocabulary: Aggregates, Value Objects, Entities, Repositories, Domain Events.

These patterns don't come from clever engineering puzzles. They come from hard-won experience in large systems — the discovery that certain ways of organizing code survive scaling and time better than others. You can write working software without them. But as systems grow, teams that didn't learn these patterns often rediscover them the hard way, through bugs, inconsistency, and impossible-to-test code.

### 6.0 Value Objects and Aggregate Roots

These two DDD building blocks must come before Repository — because a Repository stores *Aggregates*, and Aggregates are composed of *Value Objects* and *Entities*. Without understanding these, Repository is just a fancy DAO.

**The big picture:** In Domain-Driven Design, your code's classes should mirror the real-world concepts in your domain. An `Order` is a real concept. An `OrderLine` is a real concept. Money is a real concept. DDD gives you precise tools for modeling these: Value Object for things whose identity is their *value*, Entity for things with a persistent *identity*, and Aggregate for clusters of entities that enforce business rules together.

---

**Value Object** — an object defined entirely by its value, with no identity of its own.

Here's a pain you've probably felt: you pass `amount: number` and `currency: string` through five layers of code. Somewhere deep in an invoice calculation, someone passes them in the wrong order — `transfer("USD", 100)` instead of `transfer(100, "USD")`. The types are both primitives; the compiler doesn't complain. The test doesn't catch it because the test uses the same wrong order. The bug reaches production. A customer gets charged $0.00 USD in a USD amount field showing "100."

This is *primitive obsession* — representing domain concepts as raw primitives. The fix is a Value Object: a class that wraps the primitive(s) and adds type safety, validation, and domain operations.

**The Analogy:** Money. $10 is $10 regardless of which bill you use. Two $10 bills are interchangeable — you don't care about the serial number. Compare to a Person: two people named "Alice Smith" are different people with different identities. Money is a Value Object (identity = value). A Person is an Entity (identity = ID).

**Why immutability:** If you shared a `Money` object and someone mutated it, everyone sharing that object would see the change. Instead, `money.add(other)` returns a *new* Money object. The original is unchanged. This makes reasoning about code dramatically easier — you never need to ask "did someone modify this value?"

Rules for Value Objects:
1. **Immutable** — never mutate; produce new instances instead
2. **Equality by value** — two VOs with the same fields are equal
3. **No identity** — no `id` field
4. **Self-validating** — reject invalid state in the constructor

**When to use Value Objects:** Any concept in your domain that is defined by its attributes, not by a tracked identity: Money, Email, Address, PhoneNumber, DateRange, Coordinates, Color, Quantity with Unit, URL, IP Address. If two instances with the same data are interchangeable, it's a Value Object.

```typescript
// ❌ Primitive Obsession — money as a raw number
function transfer(amount: number, currency: string): void { /* easy to pass wrong order */ }
transfer(100, "USD");
transfer("USD", 100 as unknown as string); // oops — compiler won't catch this

// ✅ Value Object — Money
class Money {
  private constructor(
    public readonly amount: number,
    public readonly currency: string
  ) {
    if (amount < 0) throw new Error("Money amount cannot be negative");
    if (!currency.match(/^[A-Z]{3}$/)) throw new Error(`Invalid currency: ${currency}`);
    // Freeze to enforce immutability at runtime
    Object.freeze(this);
  }

  static of(amount: number, currency: string): Money {
    return new Money(Math.round(amount * 100) / 100, currency); // 2dp precision
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.amount + other.amount, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    const result = this.amount - other.amount;
    if (result < 0) throw new Error("Result would be negative");
    return Money.of(result, this.currency);
  }

  multiply(factor: number): Money {
    return Money.of(this.amount * factor, this.currency);
  }

  equals(other: Money): boolean {
    return this.amount === other.amount && this.currency === other.currency;
  }

  isGreaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.amount > other.amount;
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
  }

  toString(): string { return `${this.currency} ${this.amount.toFixed(2)}`; }
}

// More Value Object examples
class Email {
  private constructor(public readonly value: string) { Object.freeze(this); }

  static of(raw: string): Email {
    const normalized = raw.trim().toLowerCase();
    if (!normalized.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      throw new Error(`Invalid email: ${raw}`);
    }
    return new Email(normalized);
  }

  domain(): string { return this.value.split("@")[1]; }
  equals(other: Email): boolean { return this.value === other.value; }
  toString(): string { return this.value; }
}

class Address {
  private constructor(
    public readonly street: string,
    public readonly city: string,
    public readonly country: string,
    public readonly postalCode: string
  ) { Object.freeze(this); }

  static of(street: string, city: string, country: string, postalCode: string): Address {
    if (!street || !city || !country) throw new Error("Address fields required");
    return new Address(street.trim(), city.trim(), country.trim(), postalCode.trim());
  }

  withStreet(street: string): Address {
    return Address.of(street, this.city, this.country, this.postalCode);
  }

  equals(other: Address): boolean {
    return this.street === other.street
      && this.city === other.city
      && this.country === other.country
      && this.postalCode === other.postalCode;
  }

  toString(): string { return `${this.street}, ${this.city}, ${this.country} ${this.postalCode}`; }
}

// Usage — type safety + validation at creation
const price = Money.of(99.99, "USD");
const tax = Money.of(8.50, "USD");
const total = price.add(tax);
console.log(`Total: ${total}`); // USD 108.49

const discounted = total.multiply(0.9);
console.log(`After 10% discount: ${discounted}`); // USD 97.64

const email = Email.of("  Alice@EXAMPLE.COM  ");
console.log(email.value);   // alice@example.com (normalized)
console.log(email.domain()); // example.com
```

---

**Aggregate Root** — a cluster of domain objects treated as a single unit for data changes. The root is the only entry point; external code never holds direct references to internal objects.

Without an Aggregate Root, business rules get scattered. `OrderLine.updateQuantity(5)` is called directly without checking whether the Order is still in "draft" status. Currency mismatches between the order and a line item aren't caught anywhere. The total item count exceeds 20 because nobody enforced it. Invariants — the business rules that must *always* be true — erode one "just this once" at a time until the data is inconsistent.

The Aggregate Root centralizes all invariant enforcement. You can't modify an order line except through `Order.updateLineQuantity()`. The Order checks: "Is this still a draft? Is the new quantity valid? Does the currency match?" All rules enforced in one place. The data is *always* consistent.

**The Analogy:** An order at a restaurant. The order has line items, a delivery address, payment info. You never interact with a line item directly — you tell the *order* (the root) to add/remove/modify items. The order enforces all invariants: "total items ≤ 20", "can't modify after confirmed", "all items must use same currency". Line items are children — internal to the aggregate, not accessible directly from outside.

Rules for Aggregates:
1. **Single entry point** — all changes go through the root
2. **Invariants enforced internally** — the root guarantees consistency; no invariant should rely on external code
3. **Only root has a repository** — you `repo.save(order)`, never `repo.save(orderLine)` directly
4. **Reference other aggregates by ID only** — `Order` holds `customerId: string`, not a `Customer` object reference. This prevents deep object graphs and enforces boundaries.

**Domain events:** When an aggregate changes state significantly — Order confirmed, Payment processed — it records a domain event. After saving the aggregate, the service layer publishes these events. Other parts of the system react (inventory reserved, email sent) without the aggregate knowing they exist. This keeps aggregates focused on business rules while enabling loose coupling.

```typescript
// Entity base — has identity, mutable state
abstract class Entity<TId> {
  constructor(protected readonly id: TId) {}

  equals(other: Entity<TId>): boolean {
    return this.id === other.id;
  }

  getId(): TId { return this.id; }
}

// Child entity — only accessible through the Aggregate Root
class OrderLine extends Entity<string> {
  private quantity: number;

  constructor(
    id: string,
    public readonly productId: string,
    public readonly productName: string,
    public readonly unitPrice: Money,
    quantity: number
  ) {
    super(id);
    if (quantity <= 0) throw new Error("Quantity must be positive");
    this.quantity = quantity;
  }

  updateQuantity(newQty: number): void {
    if (newQty <= 0) throw new Error("Quantity must be positive");
    this.quantity = newQty;
  }

  lineTotal(): Money { return this.unitPrice.multiply(this.quantity); }
  getQuantity(): number { return this.quantity; }
}

type OrderStatus = "draft" | "confirmed" | "shipped" | "delivered" | "cancelled";

// Domain event — produced by the aggregate, consumed externally
interface DomainEvent { type: string; aggregateId: string; occurredAt: Date; }
interface OrderConfirmedEvent extends DomainEvent { type: "OrderConfirmed"; total: Money; }
interface OrderCancelledEvent extends DomainEvent { type: "OrderCancelled"; reason: string; }

// Aggregate Root — the Order
class Order extends Entity<string> {
  private lines: Map<string, OrderLine> = new Map();
  private status: OrderStatus = "draft";
  private shippingAddress: Address | null = null;
  private readonly domainEvents: DomainEvent[] = [];
  private readonly MAX_LINES = 20;

  constructor(
    id: string,
    public readonly customerId: string,
    public readonly currency: string
  ) {
    super(id);
  }

  // All mutations go through the root — it enforces all invariants
  addLine(productId: string, productName: string, unitPrice: Money, quantity: number): void {
    this.assertDraft();
    if (this.lines.size >= this.MAX_LINES) {
      throw new Error(`Order cannot have more than ${this.MAX_LINES} lines`);
    }
    if (unitPrice.currency !== this.currency) {
      throw new Error(`Price currency ${unitPrice.currency} does not match order currency ${this.currency}`);
    }

    const lineId = `${this.id}_line_${this.lines.size + 1}`;
    this.lines.set(productId, new OrderLine(lineId, productId, productName, unitPrice, quantity));
  }

  updateLineQuantity(productId: string, quantity: number): void {
    this.assertDraft();
    const line = this.lines.get(productId);
    if (!line) throw new Error(`Product ${productId} not in order`);
    line.updateQuantity(quantity);
  }

  removeLine(productId: string): void {
    this.assertDraft();
    if (!this.lines.delete(productId)) {
      throw new Error(`Product ${productId} not in order`);
    }
  }

  setShippingAddress(address: Address): void {
    this.assertDraft();
    this.shippingAddress = address;
  }

  confirm(): void {
    this.assertDraft();
    if (this.lines.size === 0) throw new Error("Cannot confirm empty order");
    if (!this.shippingAddress) throw new Error("Shipping address required");

    this.status = "confirmed";
    // Record domain event — external systems will react to this
    this.domainEvents.push({
      type: "OrderConfirmed",
      aggregateId: this.id,
      occurredAt: new Date(),
      total: this.total(),
    } as OrderConfirmedEvent);
  }

  cancel(reason: string): void {
    if (this.status === "shipped" || this.status === "delivered") {
      throw new Error(`Cannot cancel ${this.status} order`);
    }
    this.status = "cancelled";
    this.domainEvents.push({
      type: "OrderCancelled",
      aggregateId: this.id,
      occurredAt: new Date(),
      reason,
    } as OrderCancelledEvent);
  }

  // Query methods — read-only views
  total(): Money {
    const totals = Array.from(this.lines.values()).map(l => l.lineTotal());
    return totals.reduce(
      (sum, t) => sum.add(t),
      Money.of(0, this.currency)
    );
  }

  getLines(): ReadonlyArray<OrderLine> {
    return Array.from(this.lines.values());
  }

  getStatus(): OrderStatus { return this.status; }

  // Caretakers (repositories) drain domain events after persisting
  flushDomainEvents(): DomainEvent[] {
    const events = [...this.domainEvents];
    this.domainEvents.length = 0;
    return events;
  }

  private assertDraft(): void {
    if (this.status !== "draft") {
      throw new Error(`Order is ${this.status}, cannot modify`);
    }
  }
}

// Demo
const order = new Order("order_001", "customer_123", "USD");

order.addLine("prod_1", "TypeScript Handbook", Money.of(29.99, "USD"), 2);
order.addLine("prod_2", "Clean Code", Money.of(39.99, "USD"), 1);
order.setShippingAddress(Address.of("123 Main St", "San Francisco", "USA", "94102"));

console.log(`Order total: ${order.total()}`); // USD 99.97

order.confirm();
console.log(`Status: ${order.getStatus()}`); // confirmed

const events = order.flushDomainEvents();
console.log(`Events:`, events.map(e => e.type)); // ["OrderConfirmed"]

// Attempting to modify after confirm — aggregate enforces invariant
try {
  order.addLine("prod_3", "Refactoring", Money.of(44.99, "USD"), 1);
} catch (e) {
  console.log((e as Error).message); // "Order is confirmed, cannot modify"
}
```

---

### 6.1 Repository Pattern

Imagine your business logic scattered with SQL:

```typescript
class UserService {
  async getAdmins() {
    return db.query(`SELECT * FROM users WHERE role = 'admin'`);
  }
  async deactivateUser(id: string) {
    await db.query(`UPDATE users SET active = false WHERE id = ?`, [id]);
  }
}
```

Now imagine you want to switch from PostgreSQL to MongoDB. Or test without a database. Or add a read replica for queries. Every one of those SQL strings is a coupling point — it needs to be found and changed.

Repository abstracts away data access behind a collection-like interface. Your service says `userRepo.findAll({ role: 'admin' })`. It doesn't know or care whether that translates to SQL, MongoDB queries, an HTTP call, or an in-memory scan. The database becomes an interchangeable plug behind the interface.

**The Analogy:** A library's catalog system. You tell the librarian: "Find me all books about distributed systems published after 2010." You don't know if the books are on shelves, in a basement storage, or in a reading room. The librarian — the repository — abstracts all that away. From your perspective, the library is just a searchable collection. You query it; it returns objects. You save objects to it. You never touch the stacks directly.

**When to use Repository:**
- When you want to switch databases without changing business logic
- When you need to test business logic without a real database (use InMemoryRepository)
- When multiple business operations need the same data access patterns (don't repeat SQL in every service)
- In domain-driven design — Repository is the persistence interface for Aggregate Roots

**The in-memory implementation is not just for tests:** It's also a design tool. By writing `InMemoryUserRepository` first, you validate that your interface makes sense before writing a single line of SQL. If the interface feels awkward in memory, it'll be awkward with a real database too.

**Repository vs DAO:** A DAO (Data Access Object) is close in concept. The difference: a Repository is *domain-oriented* (it works in terms of your domain objects, enforcing invariants), while a DAO is *data-oriented* (it maps to database operations more directly). Repository is the DDD evolution of DAO.

```typescript
interface User {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  createdAt: Date;
}

// Repository interface — collection-like abstraction over persistence
interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findAll(filter?: Partial<Pick<User, "role">>): Promise<User[]>;
  save(user: User): Promise<void>;
  delete(id: string): Promise<void>;
  exists(id: string): Promise<boolean>;
}

// In-memory implementation — perfect for tests
class InMemoryUserRepository implements UserRepository {
  private store = new Map<string, User>();

  async findById(id: string): Promise<User | null> {
    return this.store.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    for (const user of this.store.values()) {
      if (user.email === email) return user;
    }
    return null;
  }

  async findAll(filter?: Partial<Pick<User, "role">>): Promise<User[]> {
    const users = Array.from(this.store.values());
    if (!filter?.role) return users;
    return users.filter(u => u.role === filter.role);
  }

  async save(user: User): Promise<void> {
    this.store.set(user.id, { ...user });
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }

  async exists(id: string): Promise<boolean> {
    return this.store.has(id);
  }
}

// PostgreSQL implementation — same interface
class PostgresUserRepository implements UserRepository {
  constructor(private db: { query: (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }> }) {}

  async findById(id: string): Promise<User | null> {
    const result = await this.db.query("SELECT * FROM users WHERE id = $1", [id]);
    return result.rows[0] as User ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const result = await this.db.query("SELECT * FROM users WHERE email = $1", [email]);
    return result.rows[0] as User ?? null;
  }

  async findAll(filter?: Partial<Pick<User, "role">>): Promise<User[]> {
    if (filter?.role) {
      const result = await this.db.query("SELECT * FROM users WHERE role = $1", [filter.role]);
      return result.rows as User[];
    }
    const result = await this.db.query("SELECT * FROM users", []);
    return result.rows as User[];
  }

  async save(user: User): Promise<void> {
    await this.db.query(
      "INSERT INTO users VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO UPDATE SET email=$2, name=$3, role=$4",
      [user.id, user.email, user.name, user.role, user.createdAt]
    );
  }

  async delete(id: string): Promise<void> {
    await this.db.query("DELETE FROM users WHERE id = $1", [id]);
  }

  async exists(id: string): Promise<boolean> {
    const result = await this.db.query("SELECT 1 FROM users WHERE id = $1", [id]);
    return result.rows.length > 0;
  }
}

// Service layer — depends on the interface, not the implementation
class UserService {
  constructor(private repo: UserRepository) {}

  async registerUser(email: string, name: string): Promise<User> {
    const existing = await this.repo.findByEmail(email);
    if (existing) throw new Error(`Email ${email} already registered`);

    const user: User = {
      id: crypto.randomUUID(),
      email,
      name,
      role: "user",
      createdAt: new Date(),
    };

    await this.repo.save(user);
    console.log(`User registered: ${user.id}`);
    return user;
  }

  async promoteToAdmin(userId: string): Promise<void> {
    const user = await this.repo.findById(userId);
    if (!user) throw new Error(`User ${userId} not found`);

    await this.repo.save({ ...user, role: "admin" });
    console.log(`${user.name} promoted to admin`);
  }
}

// Tests use InMemory, production uses Postgres
const service = new UserService(new InMemoryUserRepository());
await service.registerUser("alice@example.com", "Alice");
await service.registerUser("bob@example.com", "Bob");
```

---

### 6.2 Unit of Work

An order processing system loads an Order, updates its status, loads the related Customer, updates their purchase history, and creates an Invoice. These are three separate objects, each requiring a database write. How do you ensure all three writes succeed together, or none at all? If the Order write succeeds but the Invoice write fails, you've created an inconsistency.

The naive solution: wrap each write in a try/catch and undo manually. The scalable solution: Unit of Work.

Unit of Work tracks all objects loaded in a business transaction and all the changes made to them. When you commit, it figures out exactly what changed and writes everything in a single atomic database transaction. If anything fails, it rolls back everything. You never have to think about "did I write this yet?" or "do I need to save this object separately?"

**The Analogy:** A shopping basket at the grocery store. You walk around picking up items (loading objects), putting some back, swapping brands (making changes). None of this affects the store inventory until you reach checkout. At checkout, a cashier processes everything at once (commit). If your card declines (commit fails), you don't take anything home — the basket is abandoned, nothing changes. The store's inventory is only affected by the final committed transaction.

**When to use Unit of Work:**
- When a single business transaction modifies multiple objects that must succeed or fail together
- When you want to batch database writes for performance (fewer round trips)
- When you need change detection: "what's actually dirty?" rather than saving everything blindly
- ORM frameworks like Hibernate, Entity Framework, TypeORM implement Unit of Work internally

**Unit of Work and Repository work together:** Repositories load objects and hand them to the Unit of Work. The UoW tracks their state. When you call `uow.commit()`, it goes through all tracked objects and persists only the changes. This is exactly how ORMs work — when you do `entityManager.flush()` in Hibernate, that's Unit of Work committing.

**When NOT to use it:** Unit of Work adds significant complexity. For simple CRUD operations where you're always saving the entire object and atomicity doesn't require multi-object coordination, a simple Repository is enough. Unit of Work shines in complex transactional workflows.

**The Problem:** Multiple repository operations in a business transaction must either all succeed or all fail. Unit of Work tracks changes and commits them atomically.

```typescript
type EntityState = "new" | "dirty" | "deleted" | "clean";

interface Entity {
  id: string;
}

class UnitOfWork {
  private identityMap = new Map<string, Entity>();
  private stateMap = new Map<string, EntityState>();
  private pendingOperations: Array<() => Promise<void>> = [];

  // Register an entity loaded from the DB as "clean"
  registerClean(entity: Entity): void {
    this.identityMap.set(entity.id, { ...entity });
    this.stateMap.set(entity.id, "clean");
  }

  // Track a new entity to be inserted
  registerNew(entity: Entity, insertFn: () => Promise<void>): void {
    this.stateMap.set(entity.id, "new");
    this.pendingOperations.push(insertFn);
  }

  // Mark an entity as modified
  registerDirty(entity: Entity, updateFn: () => Promise<void>): void {
    const current = this.stateMap.get(entity.id);
    if (current === "deleted") throw new Error("Cannot modify a deleted entity");
    if (current !== "new") {
      this.stateMap.set(entity.id, "dirty");
      this.pendingOperations.push(updateFn);
    }
  }

  // Mark an entity for deletion
  registerDeleted(entity: Entity, deleteFn: () => Promise<void>): void {
    this.stateMap.set(entity.id, "deleted");
    this.pendingOperations.push(deleteFn);
  }

  // Execute all pending operations atomically
  async commit(): Promise<void> {
    if (this.pendingOperations.length === 0) {
      console.log("UoW: nothing to commit");
      return;
    }

    console.log(`UoW: committing ${this.pendingOperations.length} operations`);
    // In a real implementation, wrap in a database transaction
    // BEGIN; ... all operations ... COMMIT; / ROLLBACK on error
    try {
      for (const op of this.pendingOperations) {
        await op();
      }
      this.pendingOperations = [];
      console.log("UoW: committed successfully");
    } catch (err) {
      this.pendingOperations = [];
      console.error("UoW: commit failed, rolling back");
      throw err;
    }
  }

  rollback(): void {
    this.pendingOperations = [];
    console.log("UoW: rolled back");
  }
}

// Usage: transfer money between accounts
interface Account extends Entity {
  ownerId: string;
  balance: number;
}

async function transferFunds(
  from: Account,
  to: Account,
  amount: number,
  db: { update: (account: Account) => Promise<void> }
): Promise<void> {
  if (from.balance < amount) throw new Error("Insufficient funds");

  const uow = new UnitOfWork();
  uow.registerClean(from);
  uow.registerClean(to);

  from.balance -= amount;
  to.balance += amount;

  uow.registerDirty(from, () => db.update(from));
  uow.registerDirty(to, () => db.update(to));

  try {
    await uow.commit(); // both updates or neither
    console.log(`Transferred $${amount}: ${from.id} → ${to.id}`);
  } catch (err) {
    uow.rollback();
    throw err;
  }
}
```

---

### 6.3 Active Record vs. Data Mapper

When you first learn object-relational mapping, you encounter two very different philosophies. They make different tradeoffs, and choosing the wrong one for your context causes pain.

**Active Record** says: let the domain object know how to persist itself. The `User` class has `user.save()`, `User.find(id)`, `user.delete()`. Simple, convenient, and the object handles its own persistence.

**Data Mapper** says: keep domain objects completely ignorant of persistence. A separate `UserMapper` knows how to translate between the `User` domain object and the database. The `User` class has no `save()` method — it knows nothing about databases.

**The tradeoff:** Active Record is faster to write and perfect for simple CRUD applications (blogs, admin panels, small services). Data Mapper is more complex but essential for rich domain models — because if your `User` class has `user.save()`, it's impossible to use `User` without a database connection. Tests become slow. Domain logic becomes coupled to persistence.

Ruby on Rails popularized Active Record. Enterprise Java applications favor Data Mapper (Hibernate, JPA). TypeScript/Node developers use both: Sequelize/Mongoose lean Active Record; Prisma and raw repositories lean Data Mapper.

Two approaches to persistence — understanding the tradeoff is essential.

```typescript
// =====================================================
// ACTIVE RECORD — object owns its persistence logic
// Simple, but couples domain model to database schema
// =====================================================
class UserAR {
  id: string;
  email: string;
  name: string;
  private static db = new Map<string, object>(); // simulated DB

  constructor(attrs: { id?: string; email: string; name: string }) {
    this.id = attrs.id ?? crypto.randomUUID();
    this.email = attrs.email;
    this.name = attrs.name;
  }

  // Persistence lives ON the object
  async save(): Promise<void> {
    UserAR.db.set(this.id, { id: this.id, email: this.email, name: this.name });
    console.log(`AR: saved user ${this.id}`);
  }

  async delete(): Promise<void> {
    UserAR.db.delete(this.id);
  }

  // Static finders
  static async find(id: string): Promise<UserAR | null> {
    const row = UserAR.db.get(id) as { id: string; email: string; name: string } | undefined;
    if (!row) return null;
    return new UserAR(row);
  }

  static async findByEmail(email: string): Promise<UserAR | null> {
    for (const row of UserAR.db.values()) {
      const r = row as { id: string; email: string; name: string };
      if (r.email === email) return new UserAR(r);
    }
    return null;
  }

  // Domain logic mixed with persistence
  async changeEmail(newEmail: string): Promise<void> {
    this.email = newEmail;
    await this.save(); // domain + persistence intertwined
  }
}

// =====================================================
// DATA MAPPER — separate mapper handles persistence
// Complex, but domain object is pure and testable
// =====================================================
class UserDM {
  constructor(
    public readonly id: string,
    public email: string,
    public name: string
  ) {}

  // Pure domain logic — no database awareness
  changeEmail(newEmail: string): void {
    if (!newEmail.includes("@")) throw new Error("Invalid email");
    this.email = newEmail;
  }

  isAdmin(): boolean { return this.email.endsWith("@company.com"); }
}

// The Mapper — handles persistence separately
class UserMapper {
  private store = new Map<string, { id: string; email: string; name: string }>();

  async findById(id: string): Promise<UserDM | null> {
    const row = this.store.get(id);
    if (!row) return null;
    return new UserDM(row.id, row.email, row.name);
  }

  async findAll(): Promise<UserDM[]> {
    return Array.from(this.store.values()).map(r => new UserDM(r.id, r.email, r.name));
  }

  async insert(user: UserDM): Promise<void> {
    this.store.set(user.id, { id: user.id, email: user.email, name: user.name });
  }

  async update(user: UserDM): Promise<void> {
    if (!this.store.has(user.id)) throw new Error("User not found");
    this.store.set(user.id, { id: user.id, email: user.email, name: user.name });
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
}

// Data Mapper usage
const mapper = new UserMapper();
const user = new UserDM(crypto.randomUUID(), "alice@example.com", "Alice");
await mapper.insert(user);

user.changeEmail("alice@company.com"); // pure domain operation
console.log(`Is admin: ${user.isAdmin()}`); // true
await mapper.update(user); // persistence is separate
```

---

### 6.4 Service Layer

You have repositories, domain objects, external APIs. Who coordinates them? When a user places an order: you check inventory, create the order aggregate, charge payment, send a confirmation email, update analytics. None of these individual components should know about each other — the `Order` aggregate shouldn't know about the payment API; the payment API shouldn't know about the `Order` structure.

Service Layer is the coordinator. It sits between the web/API layer (HTTP controllers) and the domain layer (repositories, domain objects). It receives a command ("place order"), orchestrates the required steps, handles the transaction boundary, and returns the result. It doesn't contain business logic — that lives in the domain. It contains *workflow* logic: in what order to call things, what to do on failure.

**The Analogy:** A hotel concierge. They don't carry your bags (that's the porter), cook your food (that's the chef), or clean your room (that's housekeeping). They coordinate. You come to the concierge with a request ("arrange a dinner reservation, book a taxi, check my bags"). The concierge orchestrates the hotel's specialists. They know who to call and in what order. That's the Service Layer.

**When to use Service Layer:**
- When a use case involves multiple domain objects, repositories, or external services
- When you need to define transaction boundaries (everything in one service method is atomic)
- When multiple delivery mechanisms (HTTP API, CLI, message queue consumer) need to run the same business operation — they all call the same Service method
- When controllers are growing fat with orchestration logic

**What Service Layer is NOT:**
- It's not where business rules live. "An order must have at least one line item" belongs in the Order aggregate, not the OrderService.
- It's not where queries live. Complex read queries belong in query services, projections, or read models.

**Service Layer vs Application Service:** In DDD terminology, a Service Layer method is an "Application Service" — it represents one use case in the application. It's the entry point for a single user intent ("place order", "cancel order", "update profile").

```typescript
// Domain objects
interface OrderItem { productId: string; quantity: number; price: number; }
interface Order { id: string; userId: string; items: OrderItem[]; status: string; total: number; }
interface Product { id: string; name: string; stock: number; price: number; }

// Application service — orchestrates domain objects, repos, and external services
class OrderService {
  constructor(
    private orderRepo: { save: (order: Order) => Promise<void>; findById: (id: string) => Promise<Order | null> },
    private productRepo: { findById: (id: string) => Promise<Product | null>; updateStock: (id: string, delta: number) => Promise<void> },
    private paymentGateway: { charge: (userId: string, amount: number) => Promise<string> },
    private emailService: { send: (userId: string, subject: string, body: string) => Promise<void> }
  ) {}

  // One service method = one use case
  async placeOrder(userId: string, items: Array<{ productId: string; quantity: number }>): Promise<Order> {
    // 1. Validate + enrich items
    const orderItems: OrderItem[] = [];
    for (const item of items) {
      const product = await this.productRepo.findById(item.productId);
      if (!product) throw new Error(`Product ${item.productId} not found`);
      if (product.stock < item.quantity) throw new Error(`Insufficient stock for ${product.name}`);
      orderItems.push({ productId: item.productId, quantity: item.quantity, price: product.price });
    }

    const total = orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0);

    // 2. Charge payment
    const txnId = await this.paymentGateway.charge(userId, total);
    console.log(`Payment charged: ${txnId}`);

    // 3. Create order
    const order: Order = {
      id: crypto.randomUUID(),
      userId,
      items: orderItems,
      status: "confirmed",
      total,
    };

    // 4. Reserve stock
    for (const item of orderItems) {
      await this.productRepo.updateStock(item.productId, -item.quantity);
    }

    // 5. Persist order
    await this.orderRepo.save(order);

    // 6. Notify user
    await this.emailService.send(
      userId,
      "Order Confirmed",
      `Your order ${order.id} for $${total} has been placed.`
    );

    return order;
  }

  async cancelOrder(orderId: string, userId: string): Promise<void> {
    const order = await this.orderRepo.findById(orderId);
    if (!order) throw new Error(`Order ${orderId} not found`);
    if (order.userId !== userId) throw new Error("Not your order");
    if (order.status !== "confirmed") throw new Error(`Cannot cancel ${order.status} order`);

    // Restore stock
    for (const item of order.items) {
      await this.productRepo.updateStock(item.productId, item.quantity);
    }

    order.status = "cancelled";
    await this.orderRepo.save(order);
    await this.emailService.send(userId, "Order Cancelled", `Order ${orderId} cancelled.`);
  }
}
```

---

### 6.5 Specification Pattern

A product catalog needs to support filtering: show products that are in stock. Show products that are highly rated. Show bestsellers. Show products that are in stock AND highly rated. Show products that are in stock AND highly rated AND NOT already in the user's cart.

Without Specification, each combination is a separate method: `findInStockAndHighlyRated()`, `findBestsellersInStock()`. Adding a new filter criterion requires modifying every existing combination. Your service becomes a sprawling list of filter methods. Business rules for product selection are embedded in method names and query conditions, scattered and impossible to reuse.

Specification extracts each rule into an object with one method: `isSatisfiedBy(product)`. Rules compose: `inStock.and(highlyRated).and(bestseller)`. The same specification objects can filter in-memory arrays, generate SQL WHERE clauses, or build Elasticsearch queries — the rule is written once.

**The Analogy:** A job posting. A company specifies: "Must have 5 years of TypeScript experience AND (a Bachelor's degree OR significant open-source contributions) AND NOT a current employee." Each criterion is separate. They compose with AND, OR, NOT. HR can reuse "5 years TypeScript experience" across multiple job postings without rewriting it. Adding "Must have cloud experience" is one new specification class, not a rewrite of all existing postings.

**When to use Specification:**
- When business rules for selecting/validating objects need to be reused across multiple contexts
- When rules need to be combined dynamically (user-driven filters, search facets)
- When you want to validate domain objects against a set of composable rules
- When the same rule needs to generate a SQL query AND filter in-memory (the specification can do both)

**The double use:** Specification has two common uses: *selection* (filter a collection) and *validation* (check if an object satisfies the spec). The `isSatisfiedBy()` method serves both. A `MinimumAgeSpecification` can filter candidates from a list AND validate whether a specific applicant qualifies.

**Specification vs simple predicates:** In TypeScript, a plain function `(product: Product) => product.stock > 0` is a predicate that does the same as a Specification in simple cases. Specification adds: named composition (`.and()`, `.or()`, `.not()`), the ability to generate SQL from the spec (query specification), and testability as a first-class object. For simple filtering, predicates are fine. For complex, reusable, combinable business rules, Specification is worth the structure.

**The Problem:** Business rules for selecting objects end up scattered across service methods as `if` conditions, duplicated in queries, and impossible to combine or reuse. Specification encapsulates a single selection criterion as an object with a `isSatisfiedBy(candidate)` method. Rules become first-class, composable values.

```typescript
// Base Specification interface
interface Specification<T> {
  isSatisfiedBy(candidate: T): boolean;
  and(other: Specification<T>): Specification<T>;
  or(other: Specification<T>): Specification<T>;
  not(): Specification<T>;
}

// Abstract base — provides and/or/not for free; subclasses only implement isSatisfiedBy
abstract class CompositeSpecification<T> implements Specification<T> {
  abstract isSatisfiedBy(candidate: T): boolean;

  and(other: Specification<T>): Specification<T> {
    return new AndSpecification(this, other);
  }

  or(other: Specification<T>): Specification<T> {
    return new OrSpecification(this, other);
  }

  not(): Specification<T> {
    return new NotSpecification(this);
  }
}

class AndSpecification<T> extends CompositeSpecification<T> {
  constructor(private left: Specification<T>, private right: Specification<T>) { super(); }
  isSatisfiedBy(candidate: T): boolean {
    return this.left.isSatisfiedBy(candidate) && this.right.isSatisfiedBy(candidate);
  }
}

class OrSpecification<T> extends CompositeSpecification<T> {
  constructor(private left: Specification<T>, private right: Specification<T>) { super(); }
  isSatisfiedBy(candidate: T): boolean {
    return this.left.isSatisfiedBy(candidate) || this.right.isSatisfiedBy(candidate);
  }
}

class NotSpecification<T> extends CompositeSpecification<T> {
  constructor(private spec: Specification<T>) { super(); }
  isSatisfiedBy(candidate: T): boolean { return !this.spec.isSatisfiedBy(candidate); }
}

// Domain: Product filtering for an e-commerce catalog
interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  stock: number;
  rating: number;
  tags: string[];
}

// Concrete specifications — each is one focused rule
class InStockSpec extends CompositeSpecification<Product> {
  isSatisfiedBy(product: Product): boolean { return product.stock > 0; }
}

class PriceRangeSpec extends CompositeSpecification<Product> {
  constructor(private min: number, private max: number) { super(); }
  isSatisfiedBy(product: Product): boolean {
    return product.price >= this.min && product.price <= this.max;
  }
}

class CategorySpec extends CompositeSpecification<Product> {
  constructor(private category: string) { super(); }
  isSatisfiedBy(product: Product): boolean {
    return product.category === this.category;
  }
}

class MinRatingSpec extends CompositeSpecification<Product> {
  constructor(private minRating: number) { super(); }
  isSatisfiedBy(product: Product): boolean { return product.rating >= this.minRating; }
}

class HasTagSpec extends CompositeSpecification<Product> {
  constructor(private tag: string) { super(); }
  isSatisfiedBy(product: Product): boolean { return product.tags.includes(this.tag); }
}

// Repository method accepts a Specification — no need for 20 different query methods
class ProductCatalog {
  constructor(private products: Product[]) {}

  findSatisfying(spec: Specification<Product>): Product[] {
    return this.products.filter(p => spec.isSatisfiedBy(p));
  }

  // Can also translate to SQL for large datasets:
  // toSql(spec): string { ... } — requires a separate SQL visitor
}

// Domain rules as named, reusable specifications
const isInStock = new InStockSpec();
const isAffordable = new PriceRangeSpec(0, 50);
const isElectronics = new CategorySpec("electronics");
const isHighlyRated = new MinRatingSpec(4.5);
const isBestseller = new HasTagSpec("bestseller");

// Compose rules freely — reads like business language
const featuredProducts = isInStock
  .and(isHighlyRated)
  .and(isBestseller);

const budgetElectronics = isElectronics
  .and(isAffordable)
  .and(isInStock);

const premiumOrBestseller = isHighlyRated
  .or(isBestseller)
  .and(isInStock);

// Sample catalog
const catalog = new ProductCatalog([
  { id: "1", name: "USB-C Cable",   price: 15, category: "electronics", stock: 50,  rating: 4.7, tags: ["bestseller"] },
  { id: "2", name: "Mechanical Keyboard", price: 149, category: "electronics", stock: 10, rating: 4.8, tags: ["bestseller", "premium"] },
  { id: "3", name: "HDMI Cable",    price: 12, category: "electronics", stock: 0,   rating: 4.2, tags: [] },
  { id: "4", name: "Desk Lamp",     price: 35, category: "furniture",   stock: 20,  rating: 4.6, tags: ["bestseller"] },
  { id: "5", name: "4K Monitor",    price: 399, category: "electronics", stock: 5,  rating: 4.9, tags: ["premium"] },
]);

console.log("Featured products:");
catalog.findSatisfying(featuredProducts).forEach(p => console.log(` - ${p.name} ($${p.price})`));
// - USB-C Cable ($15)
// - Mechanical Keyboard ($149)
// Note: Desk Lamp excluded (wrong category irrelevant here — but only bestseller+instock+highrated)

console.log("\nBudget electronics:");
catalog.findSatisfying(budgetElectronics).forEach(p => console.log(` - ${p.name} ($${p.price})`));
// - USB-C Cable ($15)
// HDMI Cable excluded (out of stock)

// Specifications are also useful for validation — not just querying
class OrderEligibilitySpec extends CompositeSpecification<Product> {
  isSatisfiedBy(product: Product): boolean {
    return product.stock > 0 && product.price > 0;
  }
}

function canAddToCart(product: Product): boolean {
  return new OrderEligibilitySpec().isSatisfiedBy(product);
}

// Specifications can carry their own explanation
abstract class ExplainableSpec<T> extends CompositeSpecification<T> {
  abstract explain(): string;
}

class LowStockSpec extends ExplainableSpec<Product> {
  constructor(private threshold: number = 5) { super(); }
  isSatisfiedBy(product: Product): boolean { return product.stock <= this.threshold && product.stock > 0; }
  explain(): string { return `Stock ≤ ${this.threshold}`; }
}

const lowStock = new LowStockSpec(10);
const urgentRestock = lowStock.and(isHighlyRated);
console.log("\nUrgent restock (low stock + high rating):");
catalog.findSatisfying(urgentRestock).forEach(p =>
  console.log(` - ${p.name}: ${p.stock} remaining, rating ${p.rating}`)
);
```

---

# PART VII — MODERN RESILIENCE PATTERNS

---

## Chapter 7: Resilience Patterns

The patterns in this part emerged from the hard lessons of building distributed systems at scale. When you run dozens of microservices, each depending on others, failures become inevitable. The question isn't "will services fail?" — it's "what happens to the *rest* of the system when one service fails?"

Without resilience patterns, a single slow database causes cascading failures: requests pile up waiting for the database, threads/connections are exhausted, the service becomes unresponsive, other services that depend on it time out, those services exhaust *their* resources... one database slowdown ripples into a full system outage. These patterns are your defense against cascades.

### 7.1 Circuit Breaker

In December 2012, Amazon had a major outage. A single dependency failure cascaded through services because every service kept calling the failing dependency, waiting for timeouts, exhausting connection pools, and collapsing. The lesson learned: when a downstream service is failing, *stop calling it*. Give it time to recover. This is the Circuit Breaker.

Without Circuit Breaker, every user request to your service calls the failing downstream service and waits 30 seconds for a timeout. 1,000 users × 30 seconds = 30,000 connection-seconds consumed waiting for something you know is down. Your service exhausts its thread pool. Your service also becomes unresponsive — not because of *your* failure, but because of *theirs*.

Circuit Breaker solves this: after N consecutive failures, stop calling the downstream service (open the circuit). Return a fast error immediately instead of waiting for a timeout. After a recovery timeout, try one probe request (half-open). If it succeeds, resume normal operation. If not, stay open longer.

**The Analogy:** An electrical circuit breaker in your home. When a short circuit occurs, the breaker trips — it opens the circuit instantly rather than letting the wire overheat and start a fire. After you've fixed the problem, you flip the breaker back. It stays closed until the next fault. The breaker protects the house from a single faulty appliance by cutting it off before it causes more damage.

**Three states:**
- **Closed** — normal operation; requests pass through; failures are counted
- **Open** — failure threshold exceeded; requests fail fast without calling downstream
- **Half-Open** — after a timeout, allow a probe request to test if the service recovered

```typescript
type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

interface CircuitBreakerOptions {
  failureThreshold: number;     // failures before opening
  successThreshold: number;     // successes in half-open before closing
  timeout: number;              // ms before trying half-open after open
  volumeThreshold: number;      // min requests before breaker can open
}

class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failureCount = 0;
  private successCount = 0;
  private requestCount = 0;
  private lastFailureTime = 0;

  constructor(
    private readonly name: string,
    private readonly options: CircuitBreakerOptions
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.checkStateTransition();

    if (this.state === "OPEN") {
      throw new Error(`CircuitBreaker(${this.name}): OPEN — failing fast`);
    }

    this.requestCount++;

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private checkStateTransition(): void {
    if (this.state === "OPEN") {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed >= this.options.timeout) {
        console.log(`CircuitBreaker(${this.name}): OPEN → HALF_OPEN (probing)`);
        this.state = "HALF_OPEN";
        this.successCount = 0;
      }
    }
  }

  private onSuccess(): void {
    if (this.state === "HALF_OPEN") {
      this.successCount++;
      if (this.successCount >= this.options.successThreshold) {
        console.log(`CircuitBreaker(${this.name}): HALF_OPEN → CLOSED`);
        this.state = "CLOSED";
        this.failureCount = 0;
        this.requestCount = 0;
      }
    } else {
      this.failureCount = Math.max(0, this.failureCount - 1); // decay failures on success
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (
      this.state !== "OPEN" &&
      this.requestCount >= this.options.volumeThreshold &&
      this.failureCount >= this.options.failureThreshold
    ) {
      console.log(
        `CircuitBreaker(${this.name}): ${this.state} → OPEN ` +
        `(${this.failureCount} failures)`
      );
      this.state = "OPEN";
    }
  }

  getState(): CircuitState { return this.state; }

  getMetrics(): object {
    return {
      name: this.name,
      state: this.state,
      failures: this.failureCount,
      requests: this.requestCount,
    };
  }
}

// Demo
async function callExternalService(shouldFail: boolean): Promise<string> {
  await new Promise(r => setTimeout(r, 10));
  if (shouldFail) throw new Error("Service unavailable");
  return "OK";
}

const breaker = new CircuitBreaker("payment-service", {
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 1000,
  volumeThreshold: 3,
});

async function demo(): Promise<void> {
  // Normal operation
  for (let i = 0; i < 3; i++) {
    try { await breaker.execute(() => callExternalService(false)); console.log("Success"); }
    catch (e) { console.log((e as Error).message); }
  }

  // Service starts failing
  for (let i = 0; i < 4; i++) {
    try { await breaker.execute(() => callExternalService(true)); }
    catch (e) { console.log((e as Error).message); }
  }

  // Breaker is open — fast fail
  try { await breaker.execute(() => callExternalService(false)); }
  catch (e) { console.log((e as Error).message); }

  // Wait for timeout → half-open
  await new Promise(r => setTimeout(r, 1100));

  // Service recovered
  for (let i = 0; i < 3; i++) {
    try { await breaker.execute(() => callExternalService(false)); console.log("Recovered!"); }
    catch (e) { console.log((e as Error).message); }
  }

  console.log(breaker.getMetrics());
}

demo();
```

---

### 7.2 Retry with Exponential Backoff

Your service calls a third-party payment API. The API returns a 503 "Service Temporarily Unavailable" — it's under load. What do you do?

Option A: Fail immediately and tell the user "payment failed." They lose trust.
Option B: Retry immediately. If 1,000 users hit the same error and all retry at once, you send 1,000 simultaneous retries, making the API's load problem *worse*. The API stays down longer.
Option C: Retry with exponential backoff. Wait 1 second, retry. If still failing, wait 2 seconds, retry. Then 4 seconds, 8 seconds. The wait time *doubles* each attempt. This gives the struggling service time to recover between attempts.

Adding *jitter* (random variation to the wait time) prevents the "thundering herd" problem: if all 1,000 users waited exactly 1 second and then all retried simultaneously, you'd still hammer the API with a burst. Jitter spreads retries over a time window.

**The Analogy:** Calling a friend whose phone is busy. You try again in a minute. Still busy — you wait 2 minutes. Then 4 minutes. You don't spam-call every second (immediate retry without backoff) — that just frustrates you and annoys them. The exponential delay is polite and effective: it gives them time to finish while ensuring you'll eventually get through.

**When to use Retry + Backoff:**
- Transient failures: network blips, momentary overload (503), rate limit responses (429)
- Idempotent operations: retrying a GET request is safe; retrying a payment charge is not (use idempotency keys — see Section 9.2)
- Always configure a maximum retry count; infinite retries can mask bugs

**When NOT to retry:**
- Non-transient errors: 400 Bad Request, 404 Not Found, 422 Validation Error — retrying won't help
- Non-idempotent operations without idempotency keys (you might charge the user twice)
- When the Circuit Breaker is open — don't retry through an open circuit

**Jitter:** Without jitter, if a service recovers and all waiting clients retry at the same instant, you create a new load spike. Add random jitter (e.g., `delay = baseDelay * (0.5 + Math.random() * 0.5)`) to spread load across time.

```typescript
interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitter: boolean;                          // randomize delay to avoid thundering herd
  retryIf?: (error: Error) => boolean;      // only retry on certain errors
}

class RetryError extends Error {
  constructor(
    message: string,
    public readonly attempts: number,
    public readonly lastError: Error
  ) {
    super(message);
  }
}

async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const { maxAttempts, baseDelayMs, maxDelayMs, jitter, retryIf } = options;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err as Error;

      // Check if we should retry this error
      if (retryIf && !retryIf(lastError)) {
        throw lastError; // non-retryable error — fail immediately
      }

      if (attempt === maxAttempts) break;

      // Exponential backoff: baseDelay * 2^(attempt-1), capped at maxDelay
      const exponential = baseDelayMs * Math.pow(2, attempt - 1);
      const cappedDelay = Math.min(exponential, maxDelayMs);
      // Jitter: add random ±50% to prevent synchronized retries
      const delay = jitter
        ? cappedDelay * (0.5 + Math.random() * 0.5)
        : cappedDelay;

      console.log(
        `Attempt ${attempt}/${maxAttempts} failed: ${lastError.message}. ` +
        `Retrying in ${delay.toFixed(0)}ms...`
      );

      await new Promise(r => setTimeout(r, delay));
    }
  }

  throw new RetryError(
    `All ${maxAttempts} attempts failed`,
    maxAttempts,
    lastError!
  );
}

// Usage
let attempt = 0;
await withRetry(
  async () => {
    attempt++;
    if (attempt < 4) throw new Error("Service unavailable");
    return "success";
  },
  {
    maxAttempts: 5,
    baseDelayMs: 100,
    maxDelayMs: 5000,
    jitter: true,
    retryIf: (err) => err.message.includes("unavailable"), // only retry on 503-like errors
  }
).then(r => console.log("Result:", r));
```

---

### 7.3 Saga Pattern

In a monolith with a single database, you use a database transaction: `BEGIN; UPDATE orders; UPDATE inventory; UPDATE payments; COMMIT;` — all or nothing. Elegant.

In a microservices architecture, the Order Service has its own database. The Inventory Service has its own database. The Payment Service has its own database. You can't do a database transaction across three databases owned by three different services. But you still need "all or nothing" semantics for placing an order: reserve inventory, charge payment, create the shipment. If any step fails, undo the preceding ones.

The Saga pattern replaces the distributed transaction with a sequence of local transactions linked by events or an orchestrator. Each step succeeds or fails locally. If a step fails, you run *compensating transactions* — local operations that undo the effect of prior steps (cancel the inventory reservation, refund the payment).

**The Analogy:** Booking a holiday package. You independently book a flight (Step 1), then a hotel (Step 2), then a rental car (Step 3). If the rental car company is fully booked (Step 3 fails), you cancel the hotel (compensate Step 2) and then cancel the flight (compensate Step 1). Each booking is independent; there's no system that holds all three "in pending" simultaneously. You compensate by reversing what you did.

**The two flavors — Choreography vs Orchestration:**

**Choreography:** Services communicate via events. OrderService emits `OrderPlaced`. InventoryService listens and emits `InventoryReserved`. PaymentService listens and charges payment. No central coordinator. Like a jazz band: everyone listens to each other and responds. Decoupled, but hard to trace the overall flow.

**Orchestration:** An Orchestrator (Saga Orchestrator) tells each service what to do: "InventoryService, reserve this. PaymentService, charge this." Like a conductor: one person coordinates the sequence. Easier to trace, but the orchestrator is a coupling point.

**Idempotency is critical:** Compensating transactions might be called multiple times (network retries, duplicate messages). Every compensation step must be idempotent — calling "cancel reservation for order-123" five times should have the same effect as calling it once.

**When to use Saga:** Any business operation that spans multiple services and needs eventual consistency with compensation on failure. Order placement, hotel booking systems, bank transfer between accounts at different banks.

**The Problem:** In a microservices architecture, a business transaction spans multiple services, each with its own database. You can't use a traditional ACID transaction across service boundaries. The Saga pattern breaks the transaction into a sequence of local transactions, where each failure triggers compensating transactions that undo prior steps.

**Two implementations:**

| | Choreography | Orchestration |
|---|---|---|
| Control | Decentralized — events trigger next steps | Centralized — orchestrator sends commands |
| Coupling | Services coupled to events | Services coupled only to orchestrator |
| Visibility | Hard to see the overall flow | Flow is explicit in the orchestrator |
| Failure | Cyclic event dependencies possible | Orchestrator is a single point of failure |
| Best for | Simple sagas, few steps | Complex sagas with many decision points |

```typescript
// =====================================================
// CHOREOGRAPHY SAGA — services react to each other's events
// =====================================================

interface SagaEvent {
  type: string;
  sagaId: string;
  payload: unknown;
  timestamp: Date;
}

class SagaEventBus {
  private handlers = new Map<string, Array<(event: SagaEvent) => Promise<void>>>();

  subscribe(eventType: string, handler: (event: SagaEvent) => Promise<void>): void {
    const list = this.handlers.get(eventType) ?? [];
    list.push(handler);
    this.handlers.set(eventType, list);
  }

  async publish(event: SagaEvent): Promise<void> {
    console.log(`[EventBus] ${event.type} (saga: ${event.sagaId})`);
    const handlers = this.handlers.get(event.type) ?? [];
    for (const handler of handlers) {
      await handler(event);
    }
  }
}

// Each service listens for events and reacts
class PaymentService {
  constructor(private bus: SagaEventBus) {
    // Listen: when order is placed → charge payment
    bus.subscribe("OrderPlaced", async (event) => {
      const { orderId, amount } = event.payload as { orderId: string; amount: number };
      try {
        console.log(`PaymentService: charging $${amount} for order ${orderId}`);
        // Simulate success
        await bus.publish({ type: "PaymentCharged", sagaId: event.sagaId, payload: { orderId, transactionId: `txn_${orderId}` }, timestamp: new Date() });
      } catch {
        await bus.publish({ type: "PaymentFailed", sagaId: event.sagaId, payload: { orderId }, timestamp: new Date() });
      }
    });

    // Listen: compensate when inventory reservation fails
    bus.subscribe("InventoryReservationFailed", async (event) => {
      const { orderId, transactionId } = event.payload as { orderId: string; transactionId: string };
      console.log(`PaymentService: refunding ${transactionId} for order ${orderId}`);
      await bus.publish({ type: "PaymentRefunded", sagaId: event.sagaId, payload: { orderId }, timestamp: new Date() });
    });
  }
}

class InventoryService {
  private reservations = new Map<string, boolean>();

  constructor(private bus: SagaEventBus, private failOnOrder?: string) {
    // Listen: when payment charged → reserve inventory
    bus.subscribe("PaymentCharged", async (event) => {
      const { orderId } = event.payload as { orderId: string; transactionId: string };

      if (orderId === this.failOnOrder) {
        console.log(`InventoryService: FAILED to reserve inventory for ${orderId}`);
        await bus.publish({
          type: "InventoryReservationFailed",
          sagaId: event.sagaId,
          payload: { orderId, transactionId: (event.payload as { transactionId: string }).transactionId },
          timestamp: new Date()
        });
        return;
      }

      console.log(`InventoryService: reserving items for ${orderId}`);
      this.reservations.set(orderId, true);
      await bus.publish({ type: "InventoryReserved", sagaId: event.sagaId, payload: { orderId }, timestamp: new Date() });
    });

    // Listen: compensate when payment refunded
    bus.subscribe("PaymentRefunded", async (event) => {
      const { orderId } = event.payload as { orderId: string };
      console.log(`InventoryService: releasing reservation for ${orderId}`);
      this.reservations.delete(orderId);
    });
  }
}

class ShippingService {
  constructor(private bus: SagaEventBus) {
    bus.subscribe("InventoryReserved", async (event) => {
      const { orderId } = event.payload as { orderId: string };
      console.log(`ShippingService: scheduling shipment for ${orderId}`);
      await bus.publish({ type: "ShipmentScheduled", sagaId: event.sagaId, payload: { orderId }, timestamp: new Date() });
      // Saga complete — all steps succeeded
      console.log(`✅ Saga ${event.sagaId} COMPLETE`);
    });
  }
}

// Wire up choreography saga
const bus = new SagaEventBus();
new PaymentService(bus);
new InventoryService(bus); // normal
new ShippingService(bus);

console.log("\n--- Choreography Saga: Happy Path ---");
await bus.publish({
  type: "OrderPlaced",
  sagaId: "saga_001",
  payload: { orderId: "order_001", amount: 99.99 },
  timestamp: new Date()
});

// Simulate inventory failure
const bus2 = new SagaEventBus();
new PaymentService(bus2);
new InventoryService(bus2, "order_002"); // will fail for order_002
new ShippingService(bus2);

console.log("\n--- Choreography Saga: Compensation Path ---");
await bus2.publish({
  type: "OrderPlaced",
  sagaId: "saga_002",
  payload: { orderId: "order_002", amount: 149.99 },
  timestamp: new Date()
});

// =====================================================
// ORCHESTRATION SAGA — central orchestrator directs each step
// =====================================================

type SagaStep<TContext> = {
  name: string;
  execute: (ctx: TContext) => Promise<TContext>;
  compensate: (ctx: TContext) => Promise<TContext>;
};

class SagaOrchestrator<TContext> {
  constructor(private steps: SagaStep<TContext>[]) {}

  async execute(initialContext: TContext): Promise<{ success: boolean; context: TContext; failedStep?: string }> {
    let context = initialContext;
    const executedSteps: SagaStep<TContext>[] = [];

    for (const step of this.steps) {
      try {
        console.log(`[Orchestrator] Executing: ${step.name}`);
        context = await step.execute(context);
        executedSteps.push(step);
        console.log(`[Orchestrator] ✓ ${step.name}`);
      } catch (err) {
        console.log(`[Orchestrator] ✗ ${step.name}: ${(err as Error).message}`);
        console.log(`[Orchestrator] Starting compensation...`);

        // Compensate in reverse order
        for (const executed of [...executedSteps].reverse()) {
          try {
            console.log(`[Orchestrator] Compensating: ${executed.name}`);
            context = await executed.compensate(context);
            console.log(`[Orchestrator] ↩ ${executed.name} compensated`);
          } catch (compErr) {
            console.error(`[Orchestrator] Compensation failed for ${executed.name}:`, compErr);
            // In production: send to dead-letter queue, alert on-call
          }
        }

        return { success: false, context, failedStep: step.name };
      }
    }

    return { success: true, context };
  }
}

// Trip booking saga
interface TripContext {
  userId: string;
  destination: string;
  flightId?: string;
  hotelId?: string;
  carId?: string;
  totalCost: number;
}

const tripSaga = new SagaOrchestrator<TripContext>([
  {
    name: "BookFlight",
    execute: async (ctx) => {
      console.log(`  Booking flight to ${ctx.destination}`);
      return { ...ctx, flightId: "FL_123", totalCost: ctx.totalCost + 450 };
    },
    compensate: async (ctx) => {
      console.log(`  Cancelling flight ${ctx.flightId}`);
      return { ...ctx, flightId: undefined, totalCost: ctx.totalCost - 450 };
    },
  },
  {
    name: "BookHotel",
    execute: async (ctx) => {
      console.log(`  Booking hotel in ${ctx.destination}`);
      return { ...ctx, hotelId: "HT_456", totalCost: ctx.totalCost + 200 };
    },
    compensate: async (ctx) => {
      console.log(`  Cancelling hotel ${ctx.hotelId}`);
      return { ...ctx, hotelId: undefined, totalCost: ctx.totalCost - 200 };
    },
  },
  {
    name: "BookCar",
    execute: async (ctx) => {
      // Simulate failure
      throw new Error("No cars available in " + ctx.destination);
    },
    compensate: async (ctx) => {
      console.log(`  Releasing car reservation`);
      return { ...ctx, carId: undefined };
    },
  },
]);

console.log("\n--- Orchestration Saga: Compensation ---");
const result = await tripSaga.execute({ userId: "user_1", destination: "Paris", totalCost: 0 });
console.log(`Saga ${result.success ? "succeeded" : "failed at: " + result.failedStep}`);
console.log(`Context:`, result.context);
// Flight and hotel get compensated (cancelled) when car booking fails
```

---

### 7.4 CQRS — Command Query Responsibility Segregation

Consider a typical REST API. A `GET /orders/{id}` response joins 5 tables, includes calculated totals, formats dates, translates status codes into human-readable strings. The read model needs all of this. But when you `POST /orders`, you want the domain model with invariant enforcement, not the display-friendly view.

When you use the same model for reads and writes, you compromise both. The domain model gets polluted with display logic. The read model can't be a denormalized "view" optimized for fast queries because it has to support mutations.

CQRS separates them: Commands (create, update, delete) work with the domain model. Queries (read) work with separate, optimized read models. The read model can be a completely different data structure — even a different database — optimized purely for query performance.

**The Analogy:** A library has two separate desks: the Inquiry desk (read-only — "do you have books on distributed systems?") and the Registration desk (writes — "I want to borrow this book"). The Inquiry desk maintains a searchable, fast catalog optimized for discovery. The Registration desk maintains the borrowing ledger optimized for transactions. Both serve the same library, but they're optimized for completely different access patterns.

**When to use CQRS:**
- When read and write access patterns are fundamentally different (complex queries vs. simple mutations)
- When you need separate scaling for reads and writes (10x more reads than writes)
- When the read model needs denormalization for performance
- With Event Sourcing — the event log is the write model; projections rebuild read models

**When NOT to use CQRS:** For simple CRUD applications, CQRS adds significant complexity for no benefit. A single CRUD API with the same model for reads and writes is perfectly fine for most applications. CQRS shines in complex domains with high query complexity.

**CQRS ≠ separate databases:** You can implement CQRS with one database — just separate your read and write code paths. Separate databases (one for writes, one optimized for reads, kept in sync via events) is CQRS taken to its logical extreme. Start with code separation; scale to infrastructure separation only if needed.

**Key insight:** Most systems have asymmetric read/write loads (many more reads than writes). Separating the models lets you optimize each independently.

```typescript
// WRITE side — Commands and Handlers
interface Command { type: string; }

interface CreateOrderCommand extends Command {
  type: "CreateOrder";
  userId: string;
  items: Array<{ productId: string; quantity: number; price: number }>;
}

interface CancelOrderCommand extends Command {
  type: "CancelOrder";
  orderId: string;
  reason: string;
}

// Write model — normalized, enforces invariants
interface OrderWriteModel {
  id: string;
  userId: string;
  status: "pending" | "confirmed" | "cancelled";
  items: Array<{ productId: string; quantity: number; price: number }>;
  total: number;
  version: number; // optimistic concurrency
}

class CommandHandler {
  private orders = new Map<string, OrderWriteModel>();
  private eventBus: EventBus;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
  }

  async handle(command: Command): Promise<void> {
    switch (command.type) {
      case "CreateOrder": return this.createOrder(command as CreateOrderCommand);
      case "CancelOrder": return this.cancelOrder(command as CancelOrderCommand);
      default: throw new Error(`Unknown command: ${command.type}`);
    }
  }

  private async createOrder(cmd: CreateOrderCommand): Promise<void> {
    const total = cmd.items.reduce((s, i) => s + i.price * i.quantity, 0);
    const order: OrderWriteModel = {
      id: crypto.randomUUID(),
      userId: cmd.userId,
      status: "confirmed",
      items: cmd.items,
      total,
      version: 1,
    };
    this.orders.set(order.id, order);

    // Publish domain event → READ side will project it
    this.eventBus.publish("OrderCreated", { order });
    console.log(`Command: CreateOrder → order ${order.id} created`);
  }

  private async cancelOrder(cmd: CancelOrderCommand): Promise<void> {
    const order = this.orders.get(cmd.orderId);
    if (!order) throw new Error("Order not found");
    if (order.status === "cancelled") throw new Error("Already cancelled");

    order.status = "cancelled";
    order.version++;
    this.eventBus.publish("OrderCancelled", { orderId: cmd.orderId, reason: cmd.reason });
    console.log(`Command: CancelOrder → order ${cmd.orderId} cancelled`);
  }
}

// READ side — Query Models (projections, optimized for read)
// Could use a different database, denormalized for fast queries
interface OrderSummaryView {
  orderId: string;
  userId: string;
  status: string;
  total: number;
  itemCount: number;
}

interface OrderDetailView extends OrderSummaryView {
  items: Array<{ productId: string; quantity: number; price: number }>;
}

class OrderReadModel {
  private summaries = new Map<string, OrderSummaryView>();
  private details = new Map<string, OrderDetailView>();

  // Projector — updates read model from domain events
  project(eventType: string, payload: unknown): void {
    const p = payload as { order?: OrderWriteModel; orderId?: string; reason?: string };
    if (eventType === "OrderCreated" && p.order) {
      const { id: orderId, userId, status, total, items } = p.order;
      const summary: OrderSummaryView = { orderId, userId, status, total, itemCount: items.length };
      const detail: OrderDetailView = { ...summary, items };
      this.summaries.set(orderId, summary);
      this.details.set(orderId, detail);
      console.log(`Projection: OrderCreated → read model updated`);
    }
    if (eventType === "OrderCancelled" && p.orderId) {
      const summary = this.summaries.get(p.orderId);
      const detail = this.details.get(p.orderId);
      if (summary) { summary.status = "cancelled"; }
      if (detail) { detail.status = "cancelled"; }
      console.log(`Projection: OrderCancelled → read model updated`);
    }
  }

  // Fast, denormalized queries
  queryById(orderId: string): OrderDetailView | null {
    return this.details.get(orderId) ?? null;
  }

  queryByUser(userId: string): OrderSummaryView[] {
    return Array.from(this.summaries.values()).filter(o => o.userId === userId);
  }

  queryByStatus(status: string): OrderSummaryView[] {
    return Array.from(this.summaries.values()).filter(o => o.status === status);
  }
}

class EventBus {
  private subscribers = new Map<string, Array<(payload: unknown) => void>>();

  subscribe(event: string, handler: (payload: unknown) => void): void {
    const list = this.subscribers.get(event) ?? [];
    list.push(handler);
    this.subscribers.set(event, list);
  }

  publish(event: string, payload: unknown): void {
    for (const handler of this.subscribers.get(event) ?? []) {
      handler(payload);
    }
  }
}

// Wire it up
const bus = new EventBus();
const readModel = new OrderReadModel();
const commandHandler = new CommandHandler(bus);

// Read model subscribes to events produced by command side
bus.subscribe("OrderCreated", payload => readModel.project("OrderCreated", payload));
bus.subscribe("OrderCancelled", payload => readModel.project("OrderCancelled", payload));

// Write: commands
await commandHandler.handle({
  type: "CreateOrder",
  userId: "user_123",
  items: [{ productId: "prod_1", quantity: 2, price: 29.99 }],
} as CreateOrderCommand);

// Read: queries (eventually consistent — read model updated synchronously here, could be async in real systems)
const orders = readModel.queryByUser("user_123");
console.log("User's orders:", orders);
```

---

### 7.5 Event Sourcing

A typical database stores *current state*: "the balance is $500." History is gone. If an audit asks "what was the balance 3 months ago?", you can't answer — unless you separately maintained an audit log (which most systems don't). If a bug sets a balance to the wrong value, you can't reconstruct how it got there.

Event Sourcing flips this: instead of storing current state, you store the *sequence of events* that led to it. "AccountOpened: $0. Deposited: $1000. Withdrew: $200. Withdrew: $300." The current balance ($500) is calculated by replaying the events. You never update records — you only append new events.

This sounds like extra complexity. The benefits are profound:
1. **Full audit log** — every state the account was ever in, with timestamps
2. **Time travel** — replay events up to any point in time ("what was the balance on March 15?")
3. **Debugging** — reproduce any bug by replaying the exact event sequence
4. **Event-driven** — events naturally drive other systems (CQRS projections, notifications)
5. **Business value** — "what would have happened if we'd applied this discount?" — replay with modified logic

**The Analogy:** A bank account's statement. Banks don't store just your current balance. They store every transaction: deposit $1000, withdraw $200, fee $5, interest $3. The balance is the sum of this history. If you dispute a charge, the full history resolves it. If the bank's calculation was wrong, the history is the evidence. The history *is* the data; the balance is just a convenient summary derived from it.

**When to use Event Sourcing:**
- When full audit history is a requirement (financial systems, healthcare, legal)
- When you need temporal queries ("what was the state at time T?")
- When integrating with Event-Driven Architecture and CQRS
- When the business has regulatory requirements for immutable records

**When NOT to use Event Sourcing:** It adds substantial complexity: you need event store infrastructure, projection rebuilding, schema evolution for old events. For most CRUD applications, it's massive overkill. Start with simple database storage; adopt Event Sourcing only when audit history, temporal queries, or event-driven integration justify the complexity.

**Event schema evolution:** Old events are immutable — they happened. If your event structure needs to change (add a field, rename something), you need versioning: either upcasting old events to the new format on the way out, or maintaining multiple event version handlers. This is one of the hardest operational challenges of Event Sourcing.

```typescript
// Events — immutable facts that happened
type AccountEvent =
  | { type: "AccountOpened"; accountId: string; ownerId: string; initialBalance: number; timestamp: string }
  | { type: "MoneyDeposited"; accountId: string; amount: number; description: string; timestamp: string }
  | { type: "MoneyWithdrawn"; accountId: string; amount: number; description: string; timestamp: string }
  | { type: "AccountFrozen"; accountId: string; reason: string; timestamp: string };

// Aggregate — reconstructed by replaying events
class BankAccount {
  id!: string;
  ownerId!: string;
  balance = 0;
  frozen = false;
  version = 0;

  private pendingEvents: AccountEvent[] = [];

  // Apply an event — changes state, no side effects
  private apply(event: AccountEvent): void {
    this.version++;
    switch (event.type) {
      case "AccountOpened":
        this.id = event.accountId;
        this.ownerId = event.ownerId;
        this.balance = event.initialBalance;
        break;
      case "MoneyDeposited":
        this.balance += event.amount;
        break;
      case "MoneyWithdrawn":
        this.balance -= event.amount;
        break;
      case "AccountFrozen":
        this.frozen = true;
        break;
    }
  }

  // Record a new event (emits + applies)
  private record(event: AccountEvent): void {
    this.apply(event);
    this.pendingEvents.push(event);
  }

  // Business operations — produce events, never mutate state directly
  static open(ownerId: string, initialBalance: number): BankAccount {
    const account = new BankAccount();
    account.record({
      type: "AccountOpened",
      accountId: crypto.randomUUID(),
      ownerId,
      initialBalance,
      timestamp: new Date().toISOString(),
    });
    return account;
  }

  deposit(amount: number, description: string): void {
    if (this.frozen) throw new Error("Account is frozen");
    if (amount <= 0) throw new Error("Amount must be positive");
    this.record({ type: "MoneyDeposited", accountId: this.id, amount, description, timestamp: new Date().toISOString() });
  }

  withdraw(amount: number, description: string): void {
    if (this.frozen) throw new Error("Account is frozen");
    if (amount > this.balance) throw new Error("Insufficient funds");
    this.record({ type: "MoneyWithdrawn", accountId: this.id, amount, description, timestamp: new Date().toISOString() });
  }

  freeze(reason: string): void {
    this.record({ type: "AccountFrozen", accountId: this.id, reason, timestamp: new Date().toISOString() });
  }

  // Reconstruct from event history (replay)
  static rehydrate(events: AccountEvent[]): BankAccount {
    const account = new BankAccount();
    for (const event of events) {
      account.apply(event);
    }
    return account;
  }

  flushEvents(): AccountEvent[] {
    const events = [...this.pendingEvents];
    this.pendingEvents = [];
    return events;
  }
}

// Event Store — append-only log
class EventStore {
  private streams = new Map<string, AccountEvent[]>();

  append(streamId: string, events: AccountEvent[], expectedVersion?: number): void {
    const existing = this.streams.get(streamId) ?? [];
    if (expectedVersion !== undefined && existing.length !== expectedVersion) {
      throw new Error(`Concurrency conflict: expected version ${expectedVersion}, got ${existing.length}`);
    }
    this.streams.set(streamId, [...existing, ...events]);
  }

  load(streamId: string): AccountEvent[] {
    return [...(this.streams.get(streamId) ?? [])];
  }

  // Temporal query — state at a given point in time
  loadUpTo(streamId: string, timestamp: string): AccountEvent[] {
    const all = this.streams.get(streamId) ?? [];
    return all.filter(e => e.timestamp <= timestamp);
  }
}

// Demo
const store = new EventStore();

// Create account
const account = BankAccount.open("user_123", 1000);
account.deposit(500, "Salary");
account.withdraw(200, "Rent");
account.deposit(100, "Freelance");

// Persist events
const events = account.flushEvents();
store.append(account.id, events, 0);
console.log(`Stored ${events.length} events for account ${account.id}`);
console.log(`Current balance: $${account.balance}`);

// Rehydrate from store (reconstruction)
const loaded = BankAccount.rehydrate(store.load(account.id));
console.log(`Rehydrated balance: $${loaded.balance}`); // same as account.balance

// Temporal query — what was the balance after the first deposit?
const earlyEvents = store.loadUpTo(account.id, events[1].timestamp);
const earlyState = BankAccount.rehydrate(earlyEvents);
console.log(`Balance after first deposit: $${earlyState.balance}`);
```

---

### 7.6 Outbox Pattern

You have an Order Service. When an order is placed, you save the order to the database AND publish an `OrderPlaced` event to a message broker (Kafka, RabbitMQ). Other services react to this event (send email, reserve inventory).

Here's the problem: what if the database write succeeds but the broker publish fails? The order exists in the database, but no event was published. The inventory service never reserved the stock. The email was never sent. The order looks confirmed to the customer, but the downstream systems don't know it exists.

What if you publish to the broker first, then write to the database? Now if the database write fails, the event was published but the order doesn't exist. Even worse.

There's no way to make a database write and a message broker publish *atomic* — they're two different systems. The Outbox Pattern solves this by putting both operations in the *same* database transaction:

1. Write the order to the `orders` table
2. Write the event to an `outbox` table — in the same transaction

Both succeed or both fail together (same transaction!). A separate background process — the "relay" — reads from the outbox and publishes to the broker. If the relay crashes, it restarts and republishes from where it left off. Events might be delivered twice, but never lost.

**The Analogy:** A company's physical outbox tray. The accounting team writes orders in the main ledger AND puts a copy in the outbox tray — both happen in one pen stroke, so to speak. A mail clerk periodically comes by, takes everything from the outbox, and mails it. If the mail clerk gets sick, the envelopes wait in the tray. When they return, they mail everything that accumulated. The key: the writing and the mailing are decoupled, but the writing is atomic (both the ledger and the outbox entry are created together or not at all).

**When to use Outbox:**
- Any time you need to atomically write to a database AND publish an event
- When "at least once" delivery is acceptable (idempotent consumers handle duplicates)
- Microservices that need reliable event publishing without a distributed transaction

**Exactly-once vs at-least-once:** The Outbox gives you *at-least-once* delivery — the relay might publish an event multiple times (e.g., after a crash mid-publish). Consumers must be idempotent: processing the same event twice produces the same result as processing it once. Design your consumers to handle duplicates gracefully using deduplication keys.

**The Problem it solves:** "Write to DB and publish event to message broker atomically." Without the Outbox, a crash between the DB write and the broker publish leaves them inconsistent.

```typescript
interface OutboxMessage {
  id: string;
  aggregateId: string;
  eventType: string;
  payload: string;   // JSON
  createdAt: Date;
  publishedAt?: Date;
  retryCount: number;
}

// Repository that writes to both the domain table and the outbox in one transaction
class OrderRepository {
  private orders = new Map<string, object>();
  private outbox: OutboxMessage[] = [];  // in real DB: same transaction as orders table

  save(order: { id: string; [key: string]: unknown }, events: Array<{ type: string; payload: object }>): void {
    // Simulated: BEGIN TRANSACTION
    this.orders.set(order.id, order);

    for (const event of events) {
      this.outbox.push({
        id: crypto.randomUUID(),
        aggregateId: order.id,
        eventType: event.type,
        payload: JSON.stringify(event.payload),
        createdAt: new Date(),
        retryCount: 0,
      });
    }
    // Simulated: COMMIT TRANSACTION
    // Both the order and the outbox messages are written atomically
    console.log(`Saved order ${order.id} + ${events.length} outbox messages`);
  }

  getUnpublished(): OutboxMessage[] {
    return this.outbox.filter(m => !m.publishedAt);
  }

  markPublished(messageId: string): void {
    const msg = this.outbox.find(m => m.id === messageId);
    if (msg) msg.publishedAt = new Date();
  }

  incrementRetry(messageId: string): void {
    const msg = this.outbox.find(m => m.id === messageId);
    if (msg) msg.retryCount++;
  }
}

// Relay — polls outbox and publishes to broker
class OutboxRelay {
  private running = false;

  constructor(
    private repo: OrderRepository,
    private broker: { publish: (topic: string, message: string) => Promise<void> }
  ) {}

  start(intervalMs = 1000): void {
    this.running = true;
    this.poll(intervalMs);
  }

  stop(): void { this.running = false; }

  private async poll(intervalMs: number): Promise<void> {
    while (this.running) {
      await this.processOutbox();
      await new Promise(r => setTimeout(r, intervalMs));
    }
  }

  private async processOutbox(): Promise<void> {
    const messages = this.repo.getUnpublished();
    if (messages.length === 0) return;

    console.log(`Relay: processing ${messages.length} outbox messages`);

    for (const msg of messages) {
      if (msg.retryCount >= 5) {
        console.error(`Relay: message ${msg.id} exceeded retry limit — sending to DLQ`);
        continue;
      }

      try {
        await this.broker.publish(msg.eventType, msg.payload);
        this.repo.markPublished(msg.id);
        console.log(`Relay: published ${msg.eventType} (${msg.id})`);
      } catch (err) {
        this.repo.incrementRetry(msg.id);
        console.error(`Relay: failed to publish ${msg.id}, retry ${msg.retryCount}`);
      }
    }
  }
}

// Demo
const orderRepo = new OrderRepository();
const mockBroker = { publish: async (topic: string, msg: string) => { console.log(`Broker: ${topic} → ${msg.slice(0, 50)}`); } };
const relay = new OutboxRelay(orderRepo, mockBroker);

// Order placed — DB write + outbox write in one transaction
orderRepo.save(
  { id: "order_123", userId: "user_1", total: 99.99, status: "confirmed" },
  [
    { type: "OrderConfirmed", payload: { orderId: "order_123", total: 99.99 } },
    { type: "StockReserved", payload: { orderId: "order_123", items: ["prod_1"] } },
  ]
);

relay.start(500);
await new Promise(r => setTimeout(r, 1500));
relay.stop();
```

---

# PART VIII — FUNCTIONAL PATTERNS

---

## Chapter 8: Functional Patterns

Functional patterns come from functional programming — a style of programming where you build programs by composing *pure functions* (functions with no side effects that always return the same output for the same input). These patterns have become increasingly popular in TypeScript because they address real pain points: null pointer errors, exception-driven control flow, and functions with hidden side effects that are impossible to test.

You don't need to use a purely functional language to benefit from these patterns. They can be used selectively in TypeScript wherever they fit — and they often fit better than the OOP alternatives for certain problems.

### 8.1 Option / Maybe — Null as a Value

Tony Hoare invented null references in 1965. In 2009, he called it his "billion-dollar mistake." Why? Because `null` is invisible — a function signature `findUser(id: string): User` claims to return a `User`, but might silently return `null`. Every caller must remember to check, but nothing in the type system forces them to. When someone forgets, you get a `NullPointerException` at runtime, often far from where the null was introduced.

Option/Maybe makes the absence explicit. Instead of `User | null`, the type is `Option<User>`. The type system now *forces* the caller to handle the "nothing" case before they can access the value. You can't accidentally call `.name` on a `None` — the type prevents it.

**The Analogy:** Finding a key in a drawer. The drawer might contain the key (`Some(key)`) or it might not (`None`). Instead of handing you the key directly (which might not exist, causing you to drop it), the drawer gives you a container. You must say "if there's a key in here, use it; otherwise, use the spare." The container makes the uncertainty explicit.

**When to use Option/Maybe:**
- Functions that might not find what they're looking for (`find`, `get`, lookup functions)
- Optional configuration values that might not be set
- First/last elements of potentially empty collections
- Anywhere you currently return `null` or `undefined` and callers might forget to check

**Option vs null checks:** You might think: "I already check for null." The problem: null propagates silently. `const city = user?.address?.city` uses optional chaining — you're still dealing with potential nulls. With Option, `flatMap` chains force you to handle each level explicitly, making the "might be absent" semantics visible in the code structure itself.

**Option in TypeScript:** TypeScript's `T | undefined` with optional chaining (`?.`) is a less formal version of the same idea. Libraries like `fp-ts`, `neverthrow`, and `effect` provide proper Option/Maybe types. For teams not using FP libraries, understanding the pattern helps you write cleaner null-handling code even with plain TypeScript.

```typescript
class None<T> {
  readonly type = "None" as const;

  map<U>(_fn: (value: T) => U): Option<U> { return none<U>(); }
  flatMap<U>(_fn: (value: T) => Option<U>): Option<U> { return none<U>(); }
  getOrElse(defaultValue: T): T { return defaultValue; }
  getOrThrow(message: string): T { throw new Error(message); }
  filter(_pred: (value: T) => boolean): Option<T> { return this; }
  isSome(): this is Some<T> { return false; }
  isNone(): this is None<T> { return true; }
  toString(): string { return "None"; }
}

class Some<T> {
  readonly type = "Some" as const;

  constructor(private readonly value: T) {}

  map<U>(fn: (value: T) => U): Option<U> { return some(fn(this.value)); }
  flatMap<U>(fn: (value: T) => Option<U>): Option<U> { return fn(this.value); }
  getOrElse(_defaultValue: T): T { return this.value; }
  getOrThrow(_message: string): T { return this.value; }
  filter(pred: (value: T) => boolean): Option<T> { return pred(this.value) ? this : none(); }
  isSome(): this is Some<T> { return true; }
  isNone(): this is None<T> { return false; }
  toString(): string { return `Some(${this.value})`; }
}

type Option<T> = Some<T> | None<T>;

function some<T>(value: T): Some<T> { return new Some(value); }
function none<T>(): None<T> { return new None<T>(); }
function option<T>(value: T | null | undefined): Option<T> {
  return value != null ? some(value) : none();
}

// Usage — chains without null checks
interface Config { database?: { host?: string; port?: number } }

function getDbPort(config: Config): number {
  return option(config.database)
    .flatMap(db => option(db.port))
    .filter(port => port > 0 && port < 65536)
    .getOrElse(5432); // sensible default
}

console.log(getDbPort({ database: { host: "localhost", port: 5432 } })); // 5432
console.log(getDbPort({ database: { host: "localhost" } }));              // 5432 (default)
console.log(getDbPort({}));                                                // 5432 (default)
console.log(getDbPort({ database: { port: 99999 } }));                    // 5432 (filtered out)
```

---

### 8.2 Either / Result — Errors as Values

Exceptions have a dark secret: they're invisible in function signatures. `parseDate(input: string): Date` looks like it returns a Date. But it might throw `InvalidDateError`, or `ParseError`, or even `TypeError` — nothing in the signature tells you. You only find out at runtime, often in production, with a stack trace in your logs.

The caller has three bad choices: ignore exceptions (let them bubble up, eventually crash the app), wrap everything in try/catch (noisy, easy to forget), or hope the documentation lists all possible exceptions (documentation lies).

Either/Result makes errors part of the return type: `parseDate(input: string): Result<Date, ParseError>`. Now the caller *must* handle both cases. The compiler enforces it. Errors are first-class values, not control-flow exceptions.

**The Analogy:** A vending machine's display. It shows either "DISPENSING: Coke Zero, change: $0.50" (Right/Success) or "FAILED: insufficient funds, returning: $0.75" (Left/Error). The machine doesn't "throw" an error that crashes the vending machine program — it returns a value describing the outcome. The caller (the customer) reads the display and acts accordingly.

**When to use Either/Result:**
- Functions that can fail in *expected, recoverable* ways: parsing, validation, network calls, file operations
- API boundaries where you want to communicate structured errors to callers
- When you want to *compose* fallible operations without a growing nest of try/catch
- Validation pipelines that accumulate multiple errors rather than stopping at the first

**Either vs exceptions:** Use exceptions for *unexpected, programming errors* — things that shouldn't happen in correct code: `null` pointer access, out-of-bounds index, assertion failures. Use Either/Result for *expected failure cases* that business logic should handle: invalid user input, resource not found, insufficient balance.

**Left and Right — the naming:** By convention, `Right` holds the success value (think "right" = correct). `Left` holds the error. This convention comes from the mathematical tradition in type theory. Some libraries use `Ok`/`Err` (Rust's Result type) which is more self-documenting — `neverthrow` and `effect` use this convention in TypeScript.

```typescript
class Left<E, A> {
  readonly type = "Left" as const;
  constructor(readonly error: E) {}

  map<B>(_fn: (value: A) => B): Either<E, B> { return new Left(this.error); }
  flatMap<B>(_fn: (value: A) => Either<E, B>): Either<E, B> { return new Left(this.error); }
  mapError<F>(fn: (error: E) => F): Either<F, A> { return new Left(fn(this.error)); }
  getOrElse(defaultValue: A): A { return defaultValue; }
  isLeft(): this is Left<E, A> { return true; }
  isRight(): this is Right<E, A> { return false; }
  fold<B>(onLeft: (e: E) => B, _onRight: (v: A) => B): B { return onLeft(this.error); }
}

class Right<E, A> {
  readonly type = "Right" as const;
  constructor(readonly value: A) {}

  map<B>(fn: (value: A) => B): Either<E, B> { return new Right(fn(this.value)); }
  flatMap<B>(fn: (value: A) => Either<E, B>): Either<E, B> { return fn(this.value); }
  mapError<F>(_fn: (error: E) => F): Either<F, A> { return new Right(this.value); }
  getOrElse(_defaultValue: A): A { return this.value; }
  isLeft(): this is Left<E, A> { return false; }
  isRight(): this is Right<E, A> { return true; }
  fold<B>(_onLeft: (e: E) => B, onRight: (v: A) => B): B { return onRight(this.value); }
}

type Either<E, A> = Left<E, A> | Right<E, A>;
function left<E, A>(error: E): Either<E, A> { return new Left(error); }
function right<E, A>(value: A): Either<E, A> { return new Right(value); }

// Wrap a throwing function into an Either
function tryCatch<E, A>(fn: () => A, onError: (e: unknown) => E): Either<E, A> {
  try { return right(fn()); }
  catch (e) { return left(onError(e)); }
}

// Validation pipeline using Either
interface UserInput { email: string; age: string; }
interface ValidUser { email: string; age: number; }
type ValidationError = string;

function validateEmail(input: UserInput): Either<ValidationError, UserInput> {
  return input.email.includes("@") && input.email.includes(".")
    ? right(input)
    : left(`Invalid email: ${input.email}`);
}

function validateAge(input: UserInput): Either<ValidationError, ValidUser> {
  const age = parseInt(input.age, 10);
  if (isNaN(age)) return left(`Age is not a number: ${input.age}`);
  if (age < 18) return left(`User must be 18+, got ${age}`);
  if (age > 120) return left(`Unrealistic age: ${age}`);
  return right({ email: input.email, age });
}

function validateUser(input: UserInput): Either<ValidationError, ValidUser> {
  return right<ValidationError, UserInput>(input)
    .flatMap(validateEmail)
    .flatMap(validateAge);
}

// Usage
const inputs: UserInput[] = [
  { email: "alice@example.com", age: "25" },
  { email: "notanemail", age: "25" },
  { email: "bob@example.com", age: "15" },
  { email: "carol@example.com", age: "thirty" },
];

for (const input of inputs) {
  const result = validateUser(input);
  result.fold(
    err => console.log(`❌ ${err}`),
    user => console.log(`✅ Valid user: ${user.email}, age ${user.age}`)
  );
}
```

---

### 8.3 Pipeline / Function Composition

Data transformation code often looks like this:

```typescript
const result = formatDate(filterInactive(sortByDate(addFullName(users))));
```

Reading this inside-out is painful. You have to start from the innermost function (`addFullName`) and work outward. The execution order is right-to-left, but reading is left-to-right. The code lies about its own execution order.

Unix solved this in 1970 with the pipe operator: `cat users | addFullName | sortByDate | filterInactive | formatDate`. Each step receives input from the previous one, passes output to the next. Linear, readable, obvious.

`pipe()` in TypeScript does the same thing for functions. Instead of nesting, you chain: `pipe(users, addFullName, sortByDate, filterInactive, formatDate)`. The data flows left to right through each transformation.

**The Analogy:** A Unix pipe. `cat users.txt | grep "active" | sort | uniq`. Each command does one thing and passes its output to the next. `grep` doesn't know what came before `cat`. `sort` doesn't know what `grep` selected. Each function is independent, and their power comes from composition — chaining simple, focused operations into complex transformations.

**When to use pipelines:**
- Data transformation chains (fetch, transform, filter, format)
- ETL pipelines (Extract, Transform, Load)
- Request/response middleware (each step transforms the data passing through)
- When you want to express a sequence of transformations as a readable linear flow

**`pipe` vs `compose`:** `pipe(f, g, h)(x)` applies left to right: `h(g(f(x)))`. `compose(f, g, h)(x)` applies right to left: `f(g(h(x)))`. `pipe` is more readable for most code (execution order matches reading order). `compose` matches mathematical notation.

**Libraries:** Most functional TypeScript libraries provide `pipe`. Lodash has `flow`. Ramda has `pipe` and `compose`. `fp-ts` has both. For simple cases, writing your own `pipe` function is trivial — the implementation above is complete.

```typescript
// Type-safe pipeline using function composition
type Fn<A, B> = (a: A) => B;

function pipe<A>(value: A): { value: A; to: <B>(fn: Fn<A, B>) => ReturnType<typeof pipe<B>> };
function pipe<A>(value: A) {
  return {
    value,
    to<B>(fn: Fn<A, B>) { return pipe(fn(value)); },
  };
}

// Point-free composition
function compose<A, B, C>(g: Fn<B, C>, f: Fn<A, B>): Fn<A, C> {
  return (a: A) => g(f(a));
}

function composeAll<T>(...fns: Array<Fn<T, T>>): Fn<T, T> {
  return fns.reduce((g, f) => (x: T) => g(f(x)));
}

// Example: text processing pipeline
const trim = (s: string) => s.trim();
const toLowerCase = (s: string) => s.toLowerCase();
const removeSpecialChars = (s: string) => s.replace(/[^a-z0-9\s]/g, "");
const splitWords = (s: string) => s.split(/\s+/).filter(Boolean);
const removeDuplicates = (words: string[]) => [...new Set(words)];
const sortWords = (words: string[]) => [...words].sort();

// Compose a pipeline
const processText = compose(
  (s: string) => s.toLowerCase(),
  (s: string) => s.trim()
);

// More complex with pipe()
const result = pipe("  Hello World! Hello TypeScript!  ")
  .to(trim)
  .to(toLowerCase)
  .to(removeSpecialChars)
  .to(splitWords)
  .to(removeDuplicates)
  .to(sortWords)
  .value;

console.log(result); // ["hello", "typescript", "world"]

// Async pipeline
async function asyncPipe<T>(
  value: T,
  ...fns: Array<(v: T) => T | Promise<T>>
): Promise<T> {
  let current: T = value;
  for (const fn of fns) {
    current = await fn(current);
  }
  return current;
}

interface UserData { id: string; email?: string; name?: string; }

const enrichedUser = await asyncPipe<UserData>(
  { id: "user_123" },
  async user => ({ ...user, email: "fetched@example.com" }),  // fetch from DB
  async user => ({ ...user, name: "Alice" }),                  // fetch profile
  async user => ({ ...user, email: user.email?.toLowerCase() }) // normalize
);

console.log(enrichedUser);
```

---

### 8.4 Monad — Chaining Computations with Context

Monads have a reputation for being the hardest concept in functional programming. The reputation is somewhat earned — the mathematical definition involves category theory. But the *practical* concept is simpler: a Monad is a box that wraps a value and defines *how to chain operations* on it.

You've already seen Monads without knowing it: `Option` is a Monad. `Either` is a Monad. `Promise` is a Monad. What they share: they wrap a value and define `flatMap` (sometimes called `bind`, `chain`, or `then`). `flatMap` says: "take the value inside, run this function on it, and return the result wrapped in the same box."

The magic: if the box is a "failure box," `flatMap` skips the function and propagates the failure. You chain 5 operations together, and if any one fails, the failure automatically short-circuits the rest. No explicit error handling at each step.

**The Analogy:** A conveyor belt with a quality gate. Each station receives a product from the previous one and either upgrades it and passes it on, or rejects the whole product. If any station rejects, the remaining stations aren't run — the rejected product goes directly to the "failed" tray. The belt (Monad) handles the flow control. Stations just say what to do with a good product; the belt handles what to do with rejected ones.

**The IO Monad:** A special monad that defers side effects. Instead of *performing* a file read or network call, `IO.of(() => readFile("config.json"))` creates an *instruction* to read the file. You compose instructions without executing them. At the "edge" of your program, you call `.run()` to execute the composed effect. This makes functions with side effects *pure* — they don't actually do I/O, they just describe I/O.

**Practical value:** Monads appear in TypeScript through:
- `Promise` — async operations that chain with `.then()`
- `Array.flatMap()` — flatMap on arrays is monadic
- `fp-ts`, `effect`, `neverthrow` — provide proper Option, Either, IO monads
- Optional chaining `?.` — a built-in short-circuit pattern that resembles monadic operation

You don't need to understand category theory to use monads effectively. Just know: `flatMap` on a container that tracks "context" (failure, async, absence) chains operations while the container handles the context propagation automatically.

```typescript
// The Promise is a Monad — this demonstrates the pattern explicitly
// Three monad laws:
// 1. Left identity:  flatMap(unit(a), f) === f(a)
// 2. Right identity: flatMap(m, unit) === m
// 3. Associativity:  flatMap(flatMap(m, f), g) === flatMap(m, x => flatMap(f(x), g))

interface Monad<A> {
  flatMap<B>(fn: (value: A) => Monad<B>): Monad<B>;
  map<B>(fn: (value: A) => B): Monad<B>;
}

// IO Monad — wraps a side-effecting computation, defers execution
class IO<A> implements Monad<A> {
  constructor(private readonly effect: () => A) {}

  static of<A>(value: A): IO<A> {
    return new IO(() => value);
  }

  static from<A>(effect: () => A): IO<A> {
    return new IO(effect);
  }

  map<B>(fn: (value: A) => B): IO<B> {
    return new IO(() => fn(this.run()));
  }

  flatMap<B>(fn: (value: A) => IO<B>): IO<B> {
    return new IO(() => fn(this.run()).run());
  }

  // Execute the IO action — call this at the "end of the world"
  run(): A {
    return this.effect();
  }
}

// Pure functions that return IO — no side effects at definition time
const readEnvVar = (name: string): IO<string | undefined> =>
  IO.from(() => process.env[name]);

const writeToConsole = (message: string): IO<void> =>
  IO.from(() => console.log(message));

const getTimestamp = (): IO<number> =>
  IO.from(() => Date.now());

// Compose IO actions — still no side effects yet
const program: IO<void> = readEnvVar("NODE_ENV")
  .flatMap(env => IO.of(env ?? "development"))
  .flatMap(env =>
    getTimestamp().flatMap(ts =>
      writeToConsole(`[${ts}] Running in ${env} mode`)
    )
  );

// Side effects happen ONLY here
program.run(); // [1234567890] Running in development mode

// State Monad pattern — thread state through pure functions
type State<S, A> = (state: S) => [A, S];

function stateOf<S, A>(value: A): State<S, A> {
  return (s: S) => [value, s];
}

function getState<S>(): State<S, S> {
  return (s: S) => [s, s];
}

function setState<S>(newState: S): State<S, void> {
  return (_s: S) => [undefined, newState];
}

function bindState<S, A, B>(
  state: State<S, A>,
  fn: (a: A) => State<S, B>
): State<S, B> {
  return (s: S) => {
    const [a, s1] = state(s);
    return fn(a)(s1);
  };
}

// Example: stateful counter using State Monad
type Counter = { count: number; log: string[] };

const increment: State<Counter, void> = (s) => [undefined, { ...s, count: s.count + 1 }];
const addLog = (msg: string): State<Counter, void> => (s) => [undefined, { ...s, log: [...s.log, msg] }];
const readCount: State<Counter, number> = (s) => [s.count, s];

const program2: State<Counter, string> = bindState(
  increment,
  () => bindState(increment, () => bindState(addLog("incremented twice"), () =>
    bindState(readCount, count => stateOf(`Final count: ${count}`))
  ))
);

const [result2, finalState] = program2({ count: 0, log: [] });
console.log(result2);      // "Final count: 2"
console.log(finalState);   // { count: 2, log: ["incremented twice"] }
```

---

# PART IX — API DESIGN PATTERNS

---

## Chapter 9: API Design Patterns

Good API design is about more than "make it RESTful." APIs are contracts. Once clients depend on them, changing them causes pain — for clients who must update, for you who must maintain old versions. The patterns in this section address recurring problems that every API eventually faces: how to paginate large result sets safely, how to handle duplicate requests gracefully, how to prevent N+1 query explosions, and how to add cross-cutting concerns to RPC services.

### 9.1 REST Patterns

#### Cursor-Based Pagination

You're building a social feed. The `GET /posts?offset=0&limit=20` query works fine initially. But your feed is live — new posts appear constantly. When a user scrolls to page 2 (offset=20), two things might have happened since they loaded page 1: new posts were inserted at the top, pushing everything down by 2 positions. Page 2 now shows the last 2 items from page 1 again (duplicate content), and the 2 oldest items on page 1 are now on page 3 (skipped content).

This is the fundamental instability of offset pagination under concurrent writes. It's not a bug in your code — it's a structural problem with how offset works.

Cursor pagination solves it by using the last item's position as the marker. "Give me the next 20 posts after the one with ID 'abc123'." New insertions at the top don't affect this. The cursor points to a stable position in the data.

**The Problem:** Offset-based pagination (`LIMIT 20 OFFSET 100`) is unstable under concurrent writes. If a new row is inserted between page 1 and page 2 fetches, the same item appears on both pages (or an item is skipped). Cursor-based pagination uses an opaque cursor pointing to the last item seen.

```typescript
interface PageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
  totalCount: number;
}

interface Connection<T> {
  edges: Array<{ node: T; cursor: string }>;
  pageInfo: PageInfo;
}

interface Order {
  id: string;
  createdAt: string; // ISO string, used as sort key
  total: number;
  status: string;
}

function encodeCursor(value: string): string {
  return Buffer.from(value).toString("base64");
}

function decodeCursor(cursor: string): string {
  return Buffer.from(cursor, "base64").toString("utf-8");
}

class OrderPaginator {
  constructor(private orders: Order[]) {
    // Sorted by createdAt descending
    this.orders = [...orders].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  paginate(args: {
    first?: number;
    after?: string;
    last?: number;
    before?: string;
  }): Connection<Order> {
    const { first, after, last, before } = args;
    let items = [...this.orders];

    // Apply cursor filtering
    if (after) {
      const cursor = decodeCursor(after);
      const idx = items.findIndex(o => o.id === cursor);
      items = items.slice(idx + 1);
    }
    if (before) {
      const cursor = decodeCursor(before);
      const idx = items.findIndex(o => o.id === cursor);
      items = idx >= 0 ? items.slice(0, idx) : items;
    }

    // Apply limit
    const limit = first ?? last ?? 10;
    const hasMore = items.length > limit;
    const page = items.slice(0, limit);

    const edges = page.map(order => ({
      node: order,
      cursor: encodeCursor(order.id),
    }));

    return {
      edges,
      pageInfo: {
        hasNextPage: !!first && hasMore,
        hasPreviousPage: !!last && hasMore,
        startCursor: edges[0]?.cursor ?? null,
        endCursor: edges[edges.length - 1]?.cursor ?? null,
        totalCount: this.orders.length,
      },
    };
  }
}

// Usage
const orders: Order[] = Array.from({ length: 25 }, (_, i) => ({
  id: `order_${String(i + 1).padStart(3, "0")}`,
  createdAt: new Date(Date.now() - i * 3600_000).toISOString(),
  total: Math.random() * 500,
  status: "confirmed",
}));

const paginator = new OrderPaginator(orders);

// First page
const page1 = paginator.paginate({ first: 5 });
console.log("Page 1:", page1.edges.map(e => e.node.id));
console.log("Has next:", page1.pageInfo.hasNextPage);

// Second page using endCursor
const page2 = paginator.paginate({ first: 5, after: page1.pageInfo.endCursor! });
console.log("Page 2:", page2.edges.map(e => e.node.id));
```

---

#### Idempotency Keys

A user clicks "Pay $99." Your frontend sends the request. The network times out after 30 seconds. The user sees a spinner. Did the payment go through? The user clicks "Pay $99" again. Did it go through *twice*?

This is the classic distributed systems dilemma: you can't distinguish "the request failed" from "the request succeeded but the response was lost." Without protection, retrying a payment creates a duplicate charge. Without retrying, you might tell the user "payment failed" when it actually succeeded.

Idempotency keys solve this. The client generates a unique UUID for each *intent* (not each attempt): `idempotency-key: 550e8400-e29b-41d4-a716-446655440000`. The server stores the result of the first successful execution keyed by this ID. If the same key arrives again (a retry), the server returns the stored result without re-running the operation. The second call is safe — same key, same result, no duplicate charge.

**The Problem:** A payment API is called. The network fails. Did the payment go through? Without idempotency, retrying creates duplicate charges. With an idempotency key, the server stores the result keyed by the client's unique request ID. Retrying returns the stored result without re-executing.

```typescript
interface IdempotencyRecord<T> {
  key: string;
  result: T;
  createdAt: Date;
  statusCode: number;
}

class IdempotentHandler<TRequest, TResponse> {
  private store = new Map<string, IdempotencyRecord<TResponse>>();
  private readonly ttlMs: number;

  constructor(
    private handler: (request: TRequest) => Promise<TResponse>,
    options: { ttlMs?: number } = {}
  ) {
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000; // 24h default
  }

  async execute(idempotencyKey: string, request: TRequest): Promise<{ response: TResponse; cached: boolean }> {
    // Check for existing result
    const existing = this.store.get(idempotencyKey);
    if (existing) {
      const age = Date.now() - existing.createdAt.getTime();
      if (age < this.ttlMs) {
        console.log(`Idempotency: returning cached result for key ${idempotencyKey}`);
        return { response: existing.result, cached: true };
      }
      // Expired — remove and re-process
      this.store.delete(idempotencyKey);
    }

    // Process and store result
    console.log(`Idempotency: processing request with key ${idempotencyKey}`);
    const result = await this.handler(request);
    this.store.set(idempotencyKey, {
      key: idempotencyKey,
      result,
      createdAt: new Date(),
      statusCode: 200,
    });

    return { response: result, cached: false };
  }
}

// Payment handler with idempotency
interface PaymentRequest {
  userId: string;
  amount: number;
  currency: string;
}

interface PaymentResponse {
  transactionId: string;
  status: string;
  amount: number;
}

let chargeCount = 0;
const idempotentPayment = new IdempotentHandler<PaymentRequest, PaymentResponse>(
  async (req) => {
    chargeCount++;
    console.log(`Actually charging card (charge #${chargeCount})`);
    return {
      transactionId: `txn_${crypto.randomUUID()}`,
      status: "success",
      amount: req.amount,
    };
  }
);

const key = "order_123_payment_attempt_1";

// First call — actually charges
const r1 = await idempotentPayment.execute(key, { userId: "user_1", amount: 99.99, currency: "USD" });
console.log("First call:", r1.response.transactionId, "cached:", r1.cached);

// Retry (network failure simulation) — returns cached result, no double charge
const r2 = await idempotentPayment.execute(key, { userId: "user_1", amount: 99.99, currency: "USD" });
console.log("Retry:", r2.response.transactionId, "cached:", r2.cached);

console.log(`Total actual charges: ${chargeCount}`); // 1, not 2
console.log(`Same transaction ID: ${r1.response.transactionId === r2.response.transactionId}`); // true
```

---

### 9.2 GraphQL DataLoader — N+1 Problem

The N+1 problem is one of the most common performance bugs in web applications. Here's how it happens:

A GraphQL query requests `{ users { posts { title } } }`. For each of N users, the resolver fetches that user's posts. If you have 100 users, that's 100 separate database queries — 1 query for users + 100 queries for posts = **101 queries** to answer one GraphQL request. As N grows, so does the query count.

The naive solution — preload all data upfront — works only if you know what data will be needed. GraphQL's flexible queries mean you don't know until the resolver runs.

DataLoader solves this elegantly by batching. When 100 resolvers each call `userLoader.load(userId)` within the same event loop tick, DataLoader doesn't fire 100 queries. It collects all requested IDs until the tick ends, then fires *one* batched query: `SELECT * FROM posts WHERE user_id IN (1, 2, 3, ..., 100)`. Every resolver gets its answer from that single query. 101 queries → 2 queries.

**The Analogy:** Ordering food for a table of 10. A naive waiter asks person 1 what they want, walks to the kitchen, walks back, asks person 2, walks to the kitchen again... 10 trips. A smart waiter collects everyone's order first, makes one trip. DataLoader is the smart waiter — it collects all data requests made in one "tick" and batches them into one trip to the database.

**When to use DataLoader:**
- GraphQL APIs where nested resolvers would cause N+1 queries
- Any system where N independent callers each need data that could be batched into a single request
- Caching: DataLoader also caches within a request — if two resolvers ask for the same user, only one query is made

**How it works — the key insight:** JavaScript's event loop processes one tick at a time. DataLoader exploits this: all calls to `load()` during the current tick are collected. Before the next tick starts, DataLoader fires the batch function with all collected keys. Because Promise resolution uses microtasks (which run before the next tick), every caller gets their result resolved before any synchronous work in the next tick begins.

```typescript
type BatchLoadFn<K, V> = (keys: K[]) => Promise<Array<V | Error>>;

class DataLoader<K, V> {
  private batch: { key: K; resolve: (v: V) => void; reject: (e: Error) => void }[] = [];
  private scheduledFlush = false;

  constructor(private batchFn: BatchLoadFn<K, V>) {}

  load(key: K): Promise<V> {
    return new Promise((resolve, reject) => {
      this.batch.push({ key, resolve, reject });
      if (!this.scheduledFlush) {
        this.scheduledFlush = true;
        // Schedule flush on next microtask tick
        // This collects all load() calls in the current synchronous execution
        Promise.resolve().then(() => this.flush());
      }
    });
  }

  loadMany(keys: K[]): Promise<Array<V | Error>> {
    return Promise.all(keys.map(k => this.load(k).catch(e => e)));
  }

  private async flush(): Promise<void> {
    const currentBatch = this.batch;
    this.batch = [];
    this.scheduledFlush = false;

    if (currentBatch.length === 0) return;

    const keys = currentBatch.map(item => item.key);
    console.log(`DataLoader: batch loading ${keys.length} keys: [${keys.join(", ")}]`);

    try {
      const values = await this.batchFn(keys);
      for (let i = 0; i < currentBatch.length; i++) {
        const value = values[i];
        if (value instanceof Error) {
          currentBatch[i].reject(value);
        } else {
          currentBatch[i].resolve(value);
        }
      }
    } catch (err) {
      for (const item of currentBatch) {
        item.reject(err as Error);
      }
    }
  }
}

// Simulated database
interface User { id: string; name: string; email: string; }
interface Post { id: string; authorId: string; title: string; }

const usersDb: User[] = [
  { id: "1", name: "Alice", email: "alice@example.com" },
  { id: "2", name: "Bob", email: "bob@example.com" },
  { id: "3", name: "Carol", email: "carol@example.com" },
];

const postsDb: Post[] = [
  { id: "p1", authorId: "1", title: "Post by Alice 1" },
  { id: "p2", authorId: "1", title: "Post by Alice 2" },
  { id: "p3", authorId: "2", title: "Post by Bob" },
  { id: "p4", authorId: "3", title: "Post by Carol" },
];

// Create DataLoaders (one per request in GraphQL)
const userLoader = new DataLoader<string, User>(async (userIds) => {
  // ONE query for all needed users
  return userIds.map(id => usersDb.find(u => u.id === id) ?? new Error(`User ${id} not found`));
});

// GraphQL resolver simulation — N posts, each needs author
async function resolvePostsWithAuthors(): Promise<Array<{ post: Post; author: User }>> {
  // Without DataLoader: N+1 queries (one per post)
  // With DataLoader: 2 queries (1 for posts list, 1 batched for all authors)

  const results = await Promise.all(
    postsDb.map(async post => {
      const author = await userLoader.load(post.authorId); // collected, not fetched yet
      return { post, author };
    })
  );

  return results;
}

const results = await resolvePostsWithAuthors();
results.forEach(r => console.log(`"${r.post.title}" by ${r.author.name}`));
// DataLoader: batch loading 3 keys: [1, 2, 3]  ← ONE query for all 4 posts' authors
```

---

### 9.3 gRPC Interceptors (Middleware)

gRPC is a high-performance RPC framework that uses Protocol Buffers (binary format) over HTTP/2. It's used between microservices where performance matters more than REST's human-readable JSON.

When you have dozens of gRPC methods, you need cross-cutting concerns: every request needs authentication, every request should be logged, deadlines should be enforced to prevent unbounded waits, and transient failures should be retried. If you implement these in every method handler, you have hundreds of lines of duplicated infrastructure code.

gRPC Interceptors solve this — they're middleware for gRPC, the same idea as Express middleware but for RPC calls. Interceptors wrap the handler call, run before and/or after it, and can short-circuit (reject unauthenticated requests) or enrich (add tracing headers) transparently.

**The Analogy:** Airport security. Every passenger, regardless of their destination, goes through the same checkpoints: passport control (authentication), baggage scan (validation), boarding gate verification (authorization). You don't add passport control logic to every gate agent — you build one passport control station that all passengers pass through. gRPC interceptors are these mandatory, universal checkpoints for every RPC call.

**When to use gRPC Interceptors:**
- Authentication: verify JWT/API key before every RPC call
- Logging and distributed tracing: emit spans for every call automatically
- Deadline propagation: add/enforce timeouts on all outgoing calls
- Retry logic: retry failed calls with backoff before surfacing errors to callers
- Rate limiting, circuit breaking, metrics collection

**Composable interceptors:** Like Decorator, interceptors compose. You chain them: authentication runs first, then rate limiting, then logging, then the actual handler. Each interceptor calls `next()` to proceed to the next one. If authentication fails, it doesn't call `next()` — the chain short-circuits.

**gRPC in TypeScript:** Libraries like `@grpc/grpc-js` support interceptors. Frameworks like `nice-grpc` provide a cleaner TypeScript API with middleware that feels more like Express.

```typescript
interface GrpcRequest {
  method: string;
  service: string;
  metadata: Record<string, string>;
  body: unknown;
}

interface GrpcResponse {
  status: number;
  body: unknown;
}

type Handler = (request: GrpcRequest) => Promise<GrpcResponse>;
type Interceptor = (request: GrpcRequest, next: Handler) => Promise<GrpcResponse>;

// Build an interceptor chain
function chainInterceptors(interceptors: Interceptor[], finalHandler: Handler): Handler {
  return interceptors.reduceRight(
    (next, interceptor) => (req: GrpcRequest) => interceptor(req, next),
    finalHandler
  );
}

// Interceptor 1: Authentication
const authInterceptor: Interceptor = async (req, next) => {
  const token = req.metadata["authorization"];
  if (!token?.startsWith("Bearer ")) {
    return { status: 401, body: { message: "Unauthenticated" } };
  }
  // Decode token and attach user to metadata
  req.metadata["userId"] = "user_from_token";
  return next(req);
};

// Interceptor 2: Logging
const loggingInterceptor: Interceptor = async (req, next) => {
  const start = Date.now();
  console.log(`→ ${req.service}/${req.method}`);
  const response = await next(req);
  console.log(`← ${req.service}/${req.method} [${response.status}] ${Date.now() - start}ms`);
  return response;
};

// Interceptor 3: Retry on transient failure
const retryInterceptor: Interceptor = async (req, next) => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await next(req);
    if (response.status !== 503) return response;
    console.log(`Retry attempt ${attempt}/3`);
    await new Promise(r => setTimeout(r, 100 * attempt));
  }
  return { status: 503, body: { message: "Service unavailable" } };
};

// Interceptor 4: Deadline
const deadlineInterceptor = (deadlineMs: number): Interceptor => async (req, next) => {
  const timeout = new Promise<GrpcResponse>(
    (_, reject) => setTimeout(() => reject(new Error("Deadline exceeded")), deadlineMs)
  );
  return Promise.race([next(req), timeout]).catch(err => ({
    status: 504,
    body: { message: err.message },
  }));
};

// Actual handler
const userServiceHandler: Handler = async (req) => {
  if (req.method === "GetUser") {
    return { status: 200, body: { id: "123", name: "Alice", userId: req.metadata["userId"] } };
  }
  return { status: 404, body: { message: "Method not found" } };
};

// Compose the chain
const handler = chainInterceptors(
  [
    loggingInterceptor,
    authInterceptor,
    deadlineInterceptor(5000),
    retryInterceptor,
  ],
  userServiceHandler
);

// Execute
const response = await handler({
  method: "GetUser",
  service: "UserService",
  metadata: { authorization: "Bearer my_token" },
  body: { userId: "123" },
});

console.log("Response:", response);
```

---

# PART X — MISSING PIECES

---

## Chapter 10: The Overlooked Patterns

### 10.1 Null Object Pattern

Your application has optional logging. Not all environments want logs — unit tests, for instance, want silent execution. So you do:

```typescript
if (this.logger) {
  this.logger.log("Processing started");
}
// ... some code ...
if (this.logger) {
  this.logger.log("Step 1 done");
}
```

These null checks spread throughout the codebase. Dozens of `if (this.logger)` guards. If you add another optional collaborator (cache, metrics client), you multiply the guards. One forgotten check is a runtime `TypeError`.

Null Object eliminates the checks by providing a do-nothing implementation. `NullLogger` implements `Logger` but all its methods do nothing. You inject `NullLogger` in test environments. The calling code runs `this.logger.log(...)` unconditionally — in production it logs, in tests it silently does nothing. No null checks anywhere.

**The Analogy:** A silent assistant. Your accountant usually has a secretary who takes notes during meetings. When the secretary is unavailable, the accountant uses a "silent secretary" — a clipboard with blank paper. They go through all the same motions: announce the meeting, take notes, file the document. The notes just don't contain anything. The accountant never needs to check "do I have a secretary today?" — they just dictate to whatever they're given.

**When to use Null Object:**
- Optional collaborators that are sometimes absent (loggers, caches, metrics clients, event buses)
- When you want to eliminate scattered null checks for the same optional dependency
- Test doubles — inject a Null Object to ignore side effects during testing
- When the "absence" of behavior is a valid, legitimate state (not an error)

**Null Object vs Option/Maybe:** They solve related but different problems. Option/Maybe makes absence *explicit in the type* — callers must decide what to do when a value is absent. Null Object hides the absence completely — callers never need to know whether the real object or the null object is there. Use Option when absence is meaningful and callers must handle it. Use Null Object when absence means "just do nothing" and you don't want callers to know or care.

**Null Object vs Strategy pattern:** They're similar — both provide interchangeable implementations of an interface. The difference: Strategy objects are chosen for their *different behaviors*. Null Objects are chosen specifically because they do *nothing*, making absence safe and silent.

**The Problem:** Every time you call a method on an object that might be `null`, you write `if (obj != null)`. These guards spread through the codebase, and forgetting one causes a `NullPointerException` at runtime. The Null Object pattern provides a do-nothing implementation of an interface so callers never need to check for null.

**Relationship to Option/Maybe:** Option *wraps* the absence of a value as a typed container — you must unwrap it. Null Object *implements* the full interface — callers interact with it as if it were real. Choose Option when the absence is meaningful and callers need to know. Choose Null Object when the absence should be invisible and the do-nothing behavior is the right default.

```typescript
interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: Error): void;
  debug(message: string, data?: unknown): void;
}

// Real logger
class ConsoleLogger implements Logger {
  constructor(private prefix: string = "") {}

  info(message: string): void {
    console.log(`[INFO]  ${this.prefix}${message}`);
  }
  warn(message: string): void {
    console.warn(`[WARN]  ${this.prefix}${message}`);
  }
  error(message: string, error?: Error): void {
    console.error(`[ERROR] ${this.prefix}${message}`, error?.message ?? "");
  }
  debug(message: string, data?: unknown): void {
    console.log(`[DEBUG] ${this.prefix}${message}`, data ?? "");
  }
}

// Null Object — implements the full interface, does nothing
class NullLogger implements Logger {
  info(_message: string): void {}
  warn(_message: string): void {}
  error(_message: string, _error?: Error): void {}
  debug(_message: string, _data?: unknown): void {}
}

// Service that accepts a logger — but logger is optional
class DataImporter {
  private logger: Logger;

  constructor(
    private source: string,
    logger?: Logger
  ) {
    // No null check needed anywhere else — use NullLogger as the default
    this.logger = logger ?? new NullLogger();
  }

  async import(): Promise<number> {
    this.logger.info(`Starting import from ${this.source}`);

    const records = [1, 2, 3, 4, 5]; // simulated data
    let imported = 0;

    for (const record of records) {
      try {
        // ... process record
        imported++;
        this.logger.debug(`Imported record ${record}`, { record });
      } catch (err) {
        this.logger.error(`Failed on record ${record}`, err as Error);
      }
    }

    this.logger.info(`Import complete: ${imported} records`);
    return imported;
  }
}

// With real logger — for development/production
const withLogging = new DataImporter("https://api.example.com/data", new ConsoleLogger("import: "));
await withLogging.import();

// With null logger — for tests or silent mode; zero changes to DataImporter
const silent = new DataImporter("file.csv"); // NullLogger used automatically
await silent.import(); // no console output, same code path

// ---- More examples ----

// Null Object for event handlers
interface ClickHandler {
  onClick(event: { x: number; y: number }): void;
}

class NullClickHandler implements ClickHandler {
  onClick(_event: { x: number; y: number }): void {}
}

class Button {
  private handler: ClickHandler;

  constructor(public label: string, handler?: ClickHandler) {
    this.handler = handler ?? new NullClickHandler();
  }

  click(x: number, y: number): void {
    console.log(`Button "${this.label}" clicked`);
    this.handler.onClick({ x, y }); // always safe — no null check
  }
}

const saveBtn = new Button("Save", {
  onClick: ({ x, y }) => console.log(`  Saving... (clicked at ${x},${y})`)
});

const cancelBtn = new Button("Cancel"); // no handler — NullClickHandler silently absorbs click

saveBtn.click(100, 200);   // Button "Save" clicked \n Saving...
cancelBtn.click(150, 300); // Button "Cancel" clicked  (nothing else — no guard needed)

// Null Object for notification channels
interface NotificationChannel {
  send(userId: string, message: string): Promise<void>;
  isAvailable(): boolean;
}

class EmailChannel implements NotificationChannel {
  async send(userId: string, message: string): Promise<void> {
    console.log(`Email → ${userId}: ${message}`);
  }
  isAvailable(): boolean { return true; }
}

class NullNotificationChannel implements NotificationChannel {
  async send(_userId: string, _message: string): Promise<void> {} // absorbed silently
  isAvailable(): boolean { return false; }
}

// Service uses whatever channel is provided — no null checks inside
class NotificationService {
  constructor(
    private email: NotificationChannel = new NullNotificationChannel(),
    private sms: NotificationChannel = new NullNotificationChannel(),
    private push: NotificationChannel = new NullNotificationChannel()
  ) {}

  async notify(userId: string, message: string): Promise<void> {
    // These calls are always safe — Null Objects absorb them silently
    await this.email.send(userId, message);
    await this.sms.send(userId, message);
    await this.push.send(userId, message);
  }
}

// In tests: no channels configured — no output, no crashes
const testNotifier = new NotificationService();
await testNotifier.notify("user_1", "test notification"); // silent

// In production: only email configured
const prodNotifier = new NotificationService(new EmailChannel());
await prodNotifier.notify("user_1", "Your order shipped!"); // only email fires
```

---

### 10.2 Dependency Injection Container

You've been practicing DIP — injecting dependencies through constructors. Your services look like:

```typescript
class OrderService {
  constructor(
    private orderRepo: OrderRepository,
    private paymentService: PaymentService,
    private emailService: EmailService,
    private inventoryService: InventoryService
  ) {}
}
```

This is good — testable, decoupled. But now, somewhere in your application startup:

```typescript
const orderService = new OrderService(
  new PostgresOrderRepository(new DatabaseConnection(config.dbUrl)),
  new StripePaymentService(config.stripeKey),
  new SendGridEmailService(config.sendgridKey),
  new WarehouseInventoryService(new HttpClient(config.warehouseUrl))
);
```

As services accumulate, this wiring code grows into hundreds of lines. You add a new dependency to `OrderService`? You update the wiring in one place. But if `PaymentService` needs a new dependency, you update the wiring for that too. And if `PaymentService` is used in 3 places, you update all 3.

A DI Container automates this wiring. You *declare* how to build each type: "PostgresOrderRepository requires a DatabaseConnection," "StripePaymentService requires a config key." The container figures out the dependency graph and builds everything in the right order.

**The Analogy:** A factory floor's assembly system. Each station has a manifest: "Station A requires Part X and Part Y." The inventory system reads all manifests, fetches the right parts in the right order, and delivers them pre-assembled to each station. No station walks to the warehouse itself — it just declares what it needs, and the system delivers. When requirements change, you update the manifest, not every station.

**When to use a DI Container:**
- Applications with many interconnected services and deep dependency graphs
- When manual wiring becomes tedious and error-prone (20+ services)
- When you want to swap implementations globally (test config vs prod config in one place)
- Frameworks like NestJS use a DI container internally — understanding this explains how `@Injectable()` decorators work

**Container vs manual DI:** Manual DI (just constructing and passing dependencies) is often sufficient for small-to-medium applications. A container adds metadata, registration boilerplate, and framework complexity. Start with manual DI; adopt a container when the wiring code itself becomes a maintenance burden.

**Circular dependency detection:** One important container responsibility: detect when A requires B requires A. Without detection, this creates infinite recursion. A good container catches this at startup ("circular dependency: A → B → A") rather than crashing at runtime.

**Popular DI Containers for TypeScript/JavaScript:** `inversify`, `tsyringe`, `awilix`. NestJS has its own built-in container. Spring is the canonical example in Java.

**The Problem:** As your application grows, manually wiring dependencies becomes a pyramid of `new` calls:

```typescript
// Without DI container — deeply nested manual wiring
const logger = new ConsoleLogger();
const db = new PostgresPool(config.dbUrl);
const userRepo = new UserRepository(db);
const emailService = new EmailService(config.smtpHost, logger);
const orderRepo = new OrderRepository(db);
const paymentGw = new StripeGateway(config.stripeKey, logger);
const orderService = new OrderService(orderRepo, userRepo, paymentGw, emailService, logger);
const orderController = new OrderController(orderService, logger);
// ... 20 more lines
```

Every time a class gains a new dependency, you update the wiring in every place it's constructed. A DI container manages this automatically.

```typescript
type Constructor<T> = new (...args: unknown[]) => T;
type Factory<T> = () => T;
type Token<T> = Constructor<T> | string | symbol;

interface Binding<T> {
  factory: Factory<T>;
  singleton: boolean;
  instance?: T;
}

class Container {
  private bindings = new Map<unknown, Binding<unknown>>();
  private resolutionStack: unknown[] = []; // circular dependency detection

  // Register a class — container will instantiate it and inject its dependencies
  bind<T>(token: Token<T>, impl?: Constructor<T>, options?: { singleton?: boolean }): this {
    const ctor = impl ?? (token as Constructor<T>);
    const singleton = options?.singleton ?? false;

    this.bindings.set(token, {
      singleton,
      factory: () => this.instantiate(ctor),
    });
    return this;
  }

  // Register a pre-built instance (always singleton)
  instance<T>(token: Token<T>, value: T): this {
    this.bindings.set(token, {
      singleton: true,
      instance: value,
      factory: () => value,
    });
    return this;
  }

  // Register a factory function
  factory<T>(token: Token<T>, fn: Factory<T>, options?: { singleton?: boolean }): this {
    this.bindings.set(token, {
      singleton: options?.singleton ?? false,
      factory: fn,
    });
    return this;
  }

  // Resolve a token to its value
  resolve<T>(token: Token<T>): T {
    const binding = this.bindings.get(token) as Binding<T> | undefined;

    if (!binding) {
      // Auto-resolve: try to instantiate directly if it's a constructor
      if (typeof token === "function") {
        return this.instantiate(token as Constructor<T>);
      }
      throw new Error(`No binding found for token: ${String(token)}`);
    }

    // Singleton: return cached instance
    if (binding.singleton && binding.instance !== undefined) {
      return binding.instance as T;
    }

    // Circular dependency detection
    if (this.resolutionStack.includes(token)) {
      const cycle = [...this.resolutionStack, token].map(String).join(" → ");
      throw new Error(`Circular dependency detected: ${cycle}`);
    }

    this.resolutionStack.push(token);
    const value = binding.factory() as T;
    this.resolutionStack.pop();

    if (binding.singleton) {
      binding.instance = value;
    }

    return value;
  }

  // Instantiate a class, resolving its constructor parameters via metadata
  private instantiate<T>(ctor: Constructor<T>): T {
    // In a real container, you'd use reflect-metadata + decorators to read
    // parameter types. Here we use a simpler static `dependencies` approach.
    const deps: unknown[] = ((ctor as unknown as { dependencies?: unknown[] }).dependencies ?? [])
      .map(dep => this.resolve(dep as Token<unknown>));

    return new ctor(...deps);
  }
}

// Decoration helper — attach dependency list to the constructor
function injectable<T extends Constructor<unknown>>(dependencies: unknown[]) {
  return (target: T): T => {
    (target as unknown as { dependencies: unknown[] }).dependencies = dependencies;
    return target;
  };
}

// ---- Application wiring example ----

// Tokens for interfaces (since TS interfaces don't exist at runtime)
const TOKENS = {
  Logger: Symbol("Logger"),
  Config: Symbol("Config"),
  Database: Symbol("Database"),
  UserRepo: Symbol("UserRepo"),
  EmailService: Symbol("EmailService"),
} as const;

// Service implementations
interface AppConfig { dbUrl: string; smtpHost: string; debug: boolean; }
interface Database { query(sql: string): Promise<unknown[]>; }
interface UserRepo { findById(id: string): Promise<{ id: string; email: string } | null>; }
interface EmailSvc { send(to: string, subject: string): Promise<void>; }

class AppLogger {
  static dependencies = [TOKENS.Config];
  constructor(private config: AppConfig) {}
  log(msg: string): void {
    if (this.config.debug) console.log(`[LOG] ${msg}`);
  }
}

class PostgresDatabase {
  static dependencies = [TOKENS.Config, TOKENS.Logger];
  constructor(private config: AppConfig, private logger: AppLogger) {}
  async query(sql: string): Promise<unknown[]> {
    this.logger.log(`Query: ${sql}`);
    return []; // stub
  }
}

class UserRepository {
  static dependencies = [TOKENS.Database, TOKENS.Logger];
  constructor(private db: Database, private logger: AppLogger) {}
  async findById(id: string): Promise<{ id: string; email: string } | null> {
    this.logger.log(`Finding user ${id}`);
    await this.db.query(`SELECT * FROM users WHERE id = '${id}'`);
    return { id, email: `${id}@example.com` }; // stub
  }
}

class EmailService {
  static dependencies = [TOKENS.Config, TOKENS.Logger];
  constructor(private config: AppConfig, private logger: AppLogger) {}
  async send(to: string, subject: string): Promise<void> {
    this.logger.log(`Email → ${to}: ${subject} (via ${this.config.smtpHost})`);
  }
}

class UserNotificationService {
  static dependencies = [TOKENS.UserRepo, TOKENS.EmailService, TOKENS.Logger];
  constructor(
    private userRepo: UserRepo,
    private emailService: EmailSvc,
    private logger: AppLogger
  ) {}

  async notifyUser(userId: string, message: string): Promise<void> {
    const user = await this.userRepo.findById(userId);
    if (!user) throw new Error(`User ${userId} not found`);
    await this.emailService.send(user.email, message);
    this.logger.log(`Notified user ${userId}`);
  }
}

// Build the container — one place, all wiring
const container = new Container();

// Register config as a singleton instance
container.instance(TOKENS.Config, {
  dbUrl: "postgres://localhost/app",
  smtpHost: "smtp.example.com",
  debug: true,
} as AppConfig);

// Register services — container resolves their dependencies automatically
container.bind(TOKENS.Logger, AppLogger, { singleton: true });
container.bind(TOKENS.Database, PostgresDatabase, { singleton: true });
container.bind(TOKENS.UserRepo, UserRepository, { singleton: true });
container.bind(TOKENS.EmailService, EmailService, { singleton: true });

// Use the container — all dependencies resolved automatically
const notificationService = new Container()
  .instance(TOKENS.Config, { dbUrl: "postgres://localhost/app", smtpHost: "smtp.example.com", debug: true } as AppConfig)
  .bind(TOKENS.Logger, AppLogger, { singleton: true })
  .bind(TOKENS.Database, PostgresDatabase, { singleton: true })
  .bind(TOKENS.UserRepo, UserRepository, { singleton: true })
  .bind(TOKENS.EmailService, EmailService, { singleton: true })
  .factory(
    "NotificationService",
    function(this: Container) {
      return new UserNotificationService(
        this.resolve(TOKENS.UserRepo) as UserRepo,
        this.resolve(TOKENS.EmailService) as EmailSvc,
        this.resolve(TOKENS.Logger) as AppLogger
      );
    }.bind(container)
  );

const svc = container.factory(
  "NotificationService",
  () => new UserNotificationService(
    container.resolve(TOKENS.UserRepo) as UserRepo,
    container.resolve(TOKENS.EmailService) as EmailSvc,
    container.resolve(TOKENS.Logger) as AppLogger
  )
).resolve<UserNotificationService>("NotificationService");

await svc.notifyUser("alice_123", "Your subscription has been renewed");

// For tests — swap the email service with a null/mock implementation
class NullEmailService implements EmailSvc {
  public sent: Array<{ to: string; subject: string }> = [];
  async send(to: string, subject: string): Promise<void> {
    this.sent.push({ to, subject }); // capture instead of sending
  }
}

const testContainer = new Container();
const mockEmail = new NullEmailService();
const testConfig: AppConfig = { dbUrl: "sqlite::memory:", smtpHost: "none", debug: false };

testContainer
  .instance(TOKENS.Config, testConfig)
  .bind(TOKENS.Logger, AppLogger, { singleton: true })
  .bind(TOKENS.Database, PostgresDatabase, { singleton: true })
  .bind(TOKENS.UserRepo, UserRepository, { singleton: true })
  .instance(TOKENS.EmailService, mockEmail); // inject mock

const testSvc = new UserNotificationService(
  testContainer.resolve(TOKENS.UserRepo) as UserRepo,
  testContainer.resolve(TOKENS.EmailService) as EmailSvc,
  testContainer.resolve(TOKENS.Logger) as AppLogger
);

await testSvc.notifyUser("bob_456", "Test notification");
console.log("Captured emails:", mockEmail.sent);
// [{ to: "bob_456@example.com", subject: "Test notification" }]
// No actual emails sent — DI made swapping effortless
```

**What production DI containers add on top of this:**
- Decorators + `reflect-metadata` for automatic dependency inference (no manual `static dependencies`)
- Scoped lifetimes (singleton, transient, per-request)
- Circular dependency detection with helpful error messages
- Child containers for request/test isolation
- Async factories (`bindAsync`)

Popular TypeScript DI containers: **InversifyJS**, **tsyringe** (Microsoft), **TypeDI**, **NestJS IoC** (built-in).

---

## Epilogue: Pattern Anti-Patterns

Patterns can be misapplied. Knowing the failure mode is as important as knowing the pattern.

| Anti-Pattern | Symptom | Fix |
|---|---|---|
| **Singleton abuse** | Everything is a static/global; tests share state and bleed into each other | Use dependency injection; inject the single instance |
| **Anemic Domain Model** | Domain objects are data bags (`{ name, email }`); all logic in service classes | Move behavior into the domain objects |
| **God Object** | One class with 50 methods and 20 fields | Apply SRP; extract focused collaborators |
| **Premature CQRS** | A CRUD app with 5 endpoints has separate read/write databases | CQRS is for complex, high-scale, asymmetric-load domains only |
| **Event Sourcing everywhere** | Every table is now an event log; debugging requires replaying 10,000 events | Use Event Sourcing only where audit history, temporal queries, or event-driven projection are genuine requirements |
| **Service Locator** | `Container.get("UserRepository")` called inside business logic | Inject dependencies explicitly via constructor |
| **Decorator Overload** | 8 nested decorators; stack traces are incomprehensible | Consider a single middleware pipeline instead |
| **Inheritance for reuse** | `EmailSender extends StringUtils` because StringUtils has a `capitalize` method | Use composition; extract the utility as a standalone function |
| **Visitor Rigidity** | Added a new AST node type and had to update 12 visitors | If you add element types often, prefer a different extension mechanism |
| **Pattern Matching** | Forced a Factory Method pattern on code that needed one concrete type | Not everything needs a pattern; a `new Foo()` is often the right answer |
| **Leaky Aggregate** | External code holds a reference to a child entity and modifies it directly | Children are internal — expose only the root; return read-only views |
| **Value Object with setters** | A `Money` class has `setAmount()` — mutations spread unseen | Value Objects must be fully immutable; produce new instances on change |
| **Specification as query builder** | Specification classes contain SQL string building for 15 different databases | Separate the in-memory `isSatisfiedBy()` from a SQL translator visitor |
| **DI container as service locator** | `container.resolve(Token)` called inside business logic | Wire at the composition root only; inject through constructors |
| **Overloaded Saga** | A single saga manages 15 steps across 10 services | Split into smaller sagas; long sagas are hard to compensate correctly |

---

## Quick Reference: Pattern Summary

| Pattern | Category | One-line intent |
|---|---|---|
| Singleton | Creational | One instance per process |
| Factory Method | Creational | Subclass decides which class to instantiate |
| Abstract Factory | Creational | Creates families of related objects |
| Builder | Creational | Step-by-step construction with readable API |
| Prototype | Creational | Clone existing objects |
| Adapter | Structural | Translate one interface to another |
| Bridge | Structural | Separate abstraction from implementation |
| Composite | Structural | Treat leaf and container uniformly |
| Decorator | Structural | Add behavior at runtime without subclassing |
| Facade | Structural | Simplify a complex subsystem |
| Flyweight | Structural | Share intrinsic state across many objects |
| Proxy | Structural | Control access to another object |
| Chain of Responsibility | Behavioral | Pass request along a handler chain |
| Command | Behavioral | Encapsulate a request as an object |
| Iterator | Behavioral | Traverse collections uniformly |
| Mediator | Behavioral | Centralize object communication |
| Memento | Behavioral | Snapshot and restore state |
| Observer | Behavioral | Push notifications to subscribers |
| State | Behavioral | Behavior varies with internal state |
| Strategy | Behavioral | Swap algorithms at runtime |
| Template Method | Behavioral | Skeleton algorithm, variable steps |
| Visitor | Behavioral | Add operations to a type hierarchy without modifying it |
| Interpreter | Behavioral | Grammar rule as a class |
| Thread Pool | Concurrency | Bounded workers processing queued tasks |
| Producer-Consumer | Concurrency | Decouple producers and consumers via buffer |
| Mutex / Semaphore | Concurrency | Exclusive/bounded access to shared resources |
| Reactor | Concurrency | Non-blocking event dispatch loop |
| Value Object | Domain | Immutable, equality-by-value, no identity |
| Aggregate Root | Domain | Cluster of objects with one entry point and enforced invariants |
| Repository | Enterprise | Collection-like persistence abstraction |
| Unit of Work | Enterprise | Atomic batch of changes |
| Active Record | Enterprise | Object owns its persistence |
| Data Mapper | Enterprise | Separate mapper handles persistence |
| Service Layer | Enterprise | Application boundary, orchestrates domain |
| Specification | Enterprise | Composable business rules as first-class objects |
| Circuit Breaker | Resilience | Fail fast when downstream is unhealthy |
| Retry + Backoff | Resilience | Retry transient failures with delay |
| Bulkhead | Resilience | Partition resources to isolate failures |
| Saga (Choreography) | Resilience | Distributed transactions via event reactions |
| Saga (Orchestration) | Resilience | Distributed transactions via central coordinator |
| CQRS | Resilience | Separate read model from write model |
| Event Sourcing | Resilience | Append-only event log as source of truth |
| Outbox Pattern | Resilience | Atomic dual-write via transactional outbox |
| Strangler Fig | Resilience | Incremental legacy replacement via facade |
| Null Object | Structural | Do-nothing implementation eliminates null checks |
| DI Container | Infrastructure | Automatic dependency wiring and lifetime management |
| Option/Maybe | Functional | Null as a typed value |
| Either/Result | Functional | Error as a typed value |
| Pipeline | Functional | Function composition |
| IO Monad | Functional | Deferred side effects |
| Cursor Pagination | API | Stable pagination under concurrent writes |
| Idempotency Key | API | Safe retry of non-idempotent operations |
| DataLoader | API | Batch N+1 loads into single queries |
| Interceptor | API | Cross-cutting middleware chain |
