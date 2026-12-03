### @gapi/agents

Lambforge embedded agents for gapi servers.

- **Who is asking?** When a Lambforge agent calls your GraphQL/MCP server it
  sends either a *signed identity* (an ES256 agent assertion in
  `Authorization`) or, for `forward` agents, your visitor's own token. This
  module verifies the assertion and gives your resolvers
  `{ subject, claims, agent, conversationId, anonymous }`.
- **A chat for your signed-in users.** With a secret agent key it adds
  `Query.agentSession`: your server mints a session for whoever is signed in,
  and the browser chat uses it.

#### Installation

```bash
npm install @gapi/agents
```

#### Verify the agent (your MCP server)

```typescript
import { Controller, Guard, Module, Query, Type } from '@gapi/core';
import { AgentAssertionGuard, AgentsModule } from '@gapi/agents';

@Module({
  imports: [
    AgentsModule.forRoot({
      projectId: process.env.LAMBFORGE_PROJECT_ID,
      audience: 'https://api.example.com/graphql', // optional: your URL as Lambforge calls it
      context: true, // put `agent` on the GraphQL context (see below)
    }),
  ],
  controllers: [InvoicesController],
})
export class AppModule {}

@Controller()
export class InvoicesController {
  @Guard(AgentAssertionGuard) // refused unless a valid agent assertion came in
  @Type(InvoiceListType)
  @Query()
  myInvoices(root, args, { agent }) {
    // agent.subject = your user's id, agent.claims = what your server signed in
    return this.invoices.forUser(agent.subject, agent.claims.companyId);
  }
}
```

`SignedInAgentGuard` does the same and also refuses anonymous visitors.

**Already have an `ON_REQUEST_HANDLER`?** Leave `context` off and call the
service there. `identify()` gives `null` for your own users' tokens, so your
existing sign-in keeps working:

```typescript
{
  provide: ON_REQUEST_HANDLER,
  deps: [AgentsService],
  useFactory: (agents: AgentsService) => (next, request) =>
    firstValueFrom(
      agents.identify(request.headers.authorization).pipe(
        switchMap((agent) =>
          agent
            ? of({ agent, user: { id: agent.subject } })
            : buildMyContext(request.headers), // your Firebase / JWT check
        ),
      ),
    ).then(next),
}
```

Without any handler, the guards verify the context's `authorization`
(`context.authorization`, `context.headers.authorization` or
`context.request.headers.authorization`) and store the result on
`context.agent`.

What is checked: the signature (Lambforge's JWKS, cached 10 min, re-fetched
for a new key), issuer, type, expiry (30 s skew), your project id, and the
audience when you give one. Errors start with `agent-assertion:`. Tokens are
never logged.

**`forward` agents** send your visitor's own token. That is your normal
sign-in, so verify it as always. `identify()` returns `null` for it.

#### A chat session for your signed-in users

```typescript
AgentsModule.forRoot({
  projectId: process.env.LAMBFORGE_PROJECT_ID,
  apiKey: process.env.LAMBFORGE_KEY, // lfk_..., scope agents:session - server only
  subject: (ctx) => ctx.user?.id, // null = refused
  claims: (ctx) => ({ companyId: ctx.user.companyId }), // optional
  agents: ['Accountant'], // optional: the most a session may use
  ttlSeconds: 3600, // optional, 300..3600
});
```

Your schema gets:

```graphql
type Query {
  agentSession(agents: [String]): AgentSession
}
type AgentSession {
  token: String!
  expiresAt: String
  agents: [AgentSessionAgent]
}
```

`subject` and `claims` may return a value, a Promise or an Observable. The
browser fetches the session lazily when the chat opens:

```typescript
new AgentClient({
  projectId,
  getToken: () => myGraphql('{ agentSession { token expiresAt } }').then((r) => r.agentSession),
});
```

`AgentsService.lambforge` is the full `@lambforge/agents` server SDK
(`agents.list/create/update/embed`, `sessions.create`) for anything else.

#### API

| Export | What |
|---|---|
| `AgentsModule.forRoot(options)` | `projectId` (required), `audience`, `url`, `jwksUrl`, `context`, `apiKey` + `subject`, `claims`, `agents`, `ttlSeconds` |
| `AgentsService` | `identify(authorization)`, `verify(authorization)`, `context(authorization)`, `fromContext(ctx)`, `isAgentAssertion(authorization)`, `createSession(ctx, agents?)`, `lambforge` |
| `AgentAssertionGuard`, `SignedInAgentGuard` | resolver guards (`@Guard(...)`) |
| `AgentIdentity`, `AgentContext`, `AgentsOptions` | types |

Guards return a Promise on purpose. `@rxdi/graphql` only recognises an
Observable guard result from its own rxjs copy.
