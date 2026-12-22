import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { existsSync } from 'fs';
import { defer, EMPTY, from, lastValueFrom, of, throwError } from 'rxjs';
import {
  catchError,
  defaultIfEmpty,
  filter,
  map,
  switchMap,
  take,
  tap,
} from 'rxjs/operators';
import { Readable } from 'stream';
import { z } from 'zod';

import { GraphqlClienAPI } from '~/services/gql-client';
import { sessionFile } from '~/types';

import { startLoginGate } from './login-gate';

/**
 * The login token lives 15 minutes. The proxy runs for days, so every
 * forwarded request reads it through getConfig(), which renews it in time - a
 * token fixed at startup made every call 401 once it ended
 * (the upstream answers 200 with the 401 inside the tool result, so the
 * status check below never saw it). Concurrent requests share one refresh.
 */
let pendingToken: Promise<string> | null = null;
/** The API this proxy was started for: `gcli login` to another one meanwhile
    must not send that sign-in here. */
let startedFor: string | null = null;
export const currentToken = (force = false): Promise<string> => {
  if (!pendingToken || force) {
    pendingToken = lastValueFrom(
      GraphqlClienAPI.getConfig(force).pipe(
        take(1),
        map((config) => {
          startedFor ??= config.url;
          if (config.url !== startedFor) {
            throw new Error(
              `gcli is signed in to ${config.url} now. Start mcp:start again`,
            );
          }
          return config.token;
        }),
      ),
    ).finally(() => {
      pendingToken = null;
    });
  }
  return pendingToken;
};

const withToken = (init: RequestInit | undefined, token: string) => {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', token);
  return { ...init, headers };
};

export const performFetch = (input: RequestInfo | URL, init?: RequestInit) => {
  return from(currentToken()).pipe(
    switchMap((token) => fetch(input, withToken(init, token))),
    switchMap((res) => {
      if (res.status === 401 || res.status === 403) {
        process.stderr.write(
          `[DEBUG] Request failed with ${res.status}. Refreshing token...\n`,
        );
        return from(currentToken(true)).pipe(
          switchMap((token) => {
            process.stderr.write(
              '[DEBUG] Token refreshed. Retrying request...\n',
            );
            return fetch(input, withToken(init, token));
          }),
        );
      }
      return of(res);
    }),
    map((res) => {
      if (typeof res?.body?.pipeThrough !== 'function') {
        // Convert Node stream → Web stream if needed
        try {
          const webStream = Readable.toWeb(res.body as never);
          Object.defineProperty(res, 'body', { value: webStream });
        } catch (conversionErr) {
          process.stderr.write(
            `[WARN] Stream conversion failed: ${conversionErr}\n`,
          );
        }
      }

      return res;
    }),
    catchError((e) => {
      process.stderr.write(`[ERROR] Fetch error: ${e.message}\n`);
      return throwError(() => e);
    }),
  );
};

/**
 * gcli mcp:start --url http://localhost:8000/mcp
 */
export default async function startProxy(cmd: { url: string }) {
  if (!existsSync(sessionFile)) {
    // Not logged in: offer the browser login as the only tool.
    return startLoginGate(
      cmd.url ? cmd.url.replace(/\/mcp\/?$/, '') : 'https://api.lambforge.com',
    );
  }
  return lastValueFrom(
    GraphqlClienAPI.getConfig().pipe(
      take(1),
      tap((config) => (startedFor = config.url)),
      map((config) => ({
        ...config,
        mcpUrl: new URL(
          cmd.url ||
            [config.url.replace(/\/graphql$/, ''), '/mcp'].join('') ||
            'http://127.0.0.1:8000/mcp',
        ),
      })),
      tap((config) => {
        config.mcpUrl.searchParams.set('transportType', 'streamable-http');
        process.stderr.write(`Starting MCP proxy → ${config.mcpUrl}\n`);
        process.stderr.write('Retrieving config for auth...\n');
      }),
      switchMap((config) =>
        config?.token
          ? of(config)
          : throwError(
              () => new Error('User is not authenticated (no token in config)'),
            ),
      ),
      map((config) => ({
        ...config,
        transport: new StreamableHTTPClientTransport(config.mcpUrl, {
          requestInit: {
            headers: {
              Authorization: config.token,
            },
          },
          fetch: (input, init) => lastValueFrom(performFetch(input, init)),
        }),
        client: new Client({
          name: 'gapi-proxy-client',
          version: '1.0.0',
        }),
      })),
      tap(() => {
        process.stderr.write('Connecting to upstream...\n');
      }),
      switchMap((config) =>
        from(config.client.connect(config.transport)).pipe(map(() => config)),
      ),
      tap(() => {
        process.stderr.write('Connected to upstream MCP server\n');
      }),
      // Get capabilities AFTER connection is established
      map((config) => ({
        ...config,
        capabilities: config.client.getServerCapabilities(),
      })),
      tap((config) => {
        process.stderr.write(
          `Upstream capabilities: ${JSON.stringify(config.capabilities)}\n`,
        );
      }),
      map((config) => {
        /**
         * 2. Create MCP Server (Claude talks to this)
         */
        const server = new Server(
          {
            name: 'gapi-proxy',
            version: '1.0.0',
          },
          {
            capabilities: config.capabilities || {},
          },
        );

        /**
         * 3. Generic request forwarding
         * We use fallback handlers to forward all unknown requests/notifications.
         */
        server.fallbackRequestHandler = async (request) =>
          lastValueFrom(
            defer(() => config.client.request(request, z.any())).pipe(
              catchError((e: Error) => {
                process.stderr.write(`Upstream error: ${e.message}\n`);
                return throwError(() => e);
              }),
            ),
          );

        server.fallbackNotificationHandler = async (notification) => {
          await lastValueFrom(
            of(notification).pipe(
              filter((n) => n.method !== 'notifications/initialized'),
              switchMap((n) =>
                defer(() => config.client.notification(n)).pipe(
                  catchError((e) => {
                    process.stderr.write(`Notification error: ${e}\n`);
                    return EMPTY; // swallow like try/catch
                  }),
                ),
              ),
              defaultIfEmpty(null),
            ),
          );
        };

        return server;
      }),
      switchMap((server) => from(server.connect(new StdioServerTransport()))),
      tap(() => {
        process.stderr.write('MCP stdio server ready\n');
      }),
      // Keep the process running indefinitely to handle stdio communication
      switchMap(() => new Promise(() => {})),
    ),
  );
}
