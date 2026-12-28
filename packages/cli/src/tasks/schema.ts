import { LZWService } from '@rxdi/compressor';
import { Container, Service } from '@rxdi/core';
import { execFile } from 'child_process';
import { exists, writeFile } from 'fs';
import { DocumentNode, print } from 'graphql';
import fetch from 'node-fetch';
import { basename, join } from 'path';
import { from } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';
import { promisify } from 'util';

import { mkdirp } from '../core/helpers/mkdirp';
import { ArgsService } from '../core/services/args.service';
import { ConfigService } from '../core/services/config.service';
import { collectDocuments } from './collect-documents';

/** The generator of the interfaces: `bash/` beside `dist/` (and `src/`). */
const GQL2TS = join(__dirname, '..', '..', 'bash', 'gql2ts', 'index.js');

@Service()
export class SchemaTask {
  private folder: string;
  private endpoint: string;
  private headers: string;
  /** NonNull output fields stay required in the generated interfaces. */
  private strictNullability = false;
  private pattern: string;
  private argsService: ArgsService = Container.get(ArgsService);
  private configService: ConfigService = Container.get(ConfigService);

  async run(
    introspectionEndpoint?: string,
    introspectionOutputFolder?: string,
    pattern?: string,
  ) {
    const originalConsole = console.log.bind(console);
    console.log = function () {
      return originalConsole.apply(console, [
        '\x1b[36m%s\x1b[0m',
        `${basename(process.cwd())} =>`,

        ...arguments,
      ]);
    };
    this.folder =
      introspectionOutputFolder ||
      this.configService.config.config.schema.introspectionOutputFolder;
    this.endpoint =
      introspectionEndpoint ||
      this.configService.config.config.schema.introspectionEndpoint;
    this.pattern = pattern || this.configService.config.config.schema.pattern;
    this.headers = this.configService.config.config.schema.headers;
    this.strictNullability =
      !!this.configService.config.config.schema.strictNullability ||
      this.argsService.args.includes('--strict-nullability');

    if (process.argv[3] === 'introspect') {
      await this.createDir();
      await this.generateSchema();
    }

    if (
      process.argv[3] === 'collect' ||
      this.argsService.args.includes('--collect-documents')
    ) {
      await this.createDir();
      await this.collectQueries();
      await this.collectFragments();
    }
    console.log(
      `[Final] To change export folder for this command you need to check this link https://github.com/Stradivario/gapi-cli/wiki/schema`,
    );
  }
  private async createDir() {
    if (!(await promisify(exists)(this.folder))) {
      await promisify(mkdirp as never)(this.folder);
    }
  }

  private async collectFragments() {
    console.log('[CollectFragments]: fragments collection started');
    return from(
      fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variables: {},
          query: `
          {
            __schema {
              types {
                kind
                name
                possibleTypes {
                  name
                }
              }
            }
          }
        `,
        }),
      }),
    )
      .pipe(
        switchMap(
          (res) =>
            res.json() as Promise<{
              data: {
                __schema: {
                  types: {
                    kind: string;
                    name: string;
                    possibleTypes: { name: string };
                  }[];
                };
              };
            }>,
        ),
        map((res) => res.data),
        switchMap(({ __schema }) => {
          // here we're filtering out any type information unrelated to unions or interfaces
          const filteredData = __schema.types.filter(
            (type) => type.possibleTypes !== null,
          );
          __schema.types = filteredData;
          return promisify(writeFile)(
            `${this.folder}/fragmentTypes.ts`,
            `/* tslint:disable */
/* eslint-disable prettier/prettier */ 
export const introspectionQueryResultData = ${JSON.stringify(
              { __schema },
              null,
              2,
            )}
          `,
          );
        }),
        tap(() =>
          console.log('[CollectFragments]: fragments collection finished'),
        ),
      )
      .toPromise();
  }
  public async collectQueries() {
    console.log('[CollectQueries]: queries collection started');
    const collected = JSON.stringify(
      await collectDocuments(
        process.cwd(),
        this.pattern || '**/*.{graphql,gql}',
      ).toPromise(),
    );
    if (this.argsService.args.includes('--collect-types')) {
      console.log(`[CollectQueries]: generating types`);
      await this.generateTypes(collected);
    }
    const parsedDocuments = this.argsService.args.includes(
      '--documents-as-text',
    )
      ? documentsAsText(collected)
      : `/* tslint:disable */\n/* eslint-disable prettier/prettier */ \nexport const DOCUMENTS = ${collected};`;
    console.log(
      `[CollectQueries]: writing file to disc ${this.folder}/documents.ts`,
    );
    await promisify(writeFile)(
      `${this.folder}/documents.ts`,
      parsedDocuments,
      'utf8',
    );
    if (this.argsService.args.includes('--with-compressed')) {
      await promisify(writeFile)(
        `${this.folder}/documents.compressed.ts`,
        'export const DocumentsCompressed = `' +
          LZWService.compress(JSON.parse(collected)) +
          '`',
        'utf8',
      );
    }

    console.log('[CollectQueries]: queries collection finished');
  }

  /**
   * Runs a script of this package or of a dependency with the same node, with
   * no shell between: quotes, `set` / `export` and paths with spaces differ
   * from system to system.
   */
  private runScript(script: string, args: string[]) {
    return new Promise<void>((done, fail) => {
      execFile(
        process.execPath,
        [script, ...args],
        {
          env: { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: '0' },
          maxBuffer: Infinity,
        },
        (error, stdout, stderr) => {
          process.stdout.write(stdout);
          // never `error` itself: its message carries the headers (a token)
          if (error) fail(stderr || new Error(`${basename(script)} failed`));
          else done();
        },
      );
    });
  }

  public async generateSchema() {
    console.log(`[GenerateSchema]: Trying to hit ${this.endpoint} ...`);
    // resolved by node: npm nests it under the CLI or hoists it
    await this.runScript(require.resolve('apollo-codegen/lib/cli.js'), [
      'introspect-schema',
      this.endpoint,
      ...(this.headers ? ['--header', this.headers] : []),
      '--output',
      `${this.folder}/schema.json`,
    ]);
    console.log(`[GenerateSchema]: Endpoint ${this.endpoint} hit!`);
    await this.runScript(GQL2TS, [
      `${this.folder}/schema.json`,
      '-o',
      `${this.folder}/index.ts`,
      ...(this.strictNullability ? ['--strict-nullability'] : []),
    ]);
    console.log(
      `[GenerateSchema]: Typescript interfaces generated inside folder: ${this.folder}/index.d.ts`,
    );
  }

  public async generateTypes(collected) {
    const savedDocuments = Object.keys(JSON.parse(collected))
      .map((key) => {
        const n = key.lastIndexOf('/');
        const result = key.substring(n + 1);
        if (result === 'ListMovies.graphql') {
          return;
        }
        if (result === 'Place.graphql') {
          return;
        }
        if (result === 'Movie.graphql') {
          return;
        }
        return result;
      })
      .filter((i) => !!i);
    const types = `/* eslint-disable prettier/prettier */

function strEnum<T extends string>(o: Array<T>): { [K in T]: K } {
  return o.reduce((res, key) => {
    res[key] = key;
    return res;
  }, Object.create(null));
}
export const DocumentTypes = strEnum(${JSON.stringify(savedDocuments)
      .replace(/"/g, `'`)
      .replace(/,/g, ',\n')});
export type DocumentTypes = keyof typeof DocumentTypes;`;
    return await promisify(writeFile)(
      `${this.folder}/documentTypes.ts`,
      types,
      'utf8',
    );
  }
}

/**
 * `--documents-as-text`: write each document's TEXT instead of its parsed
 * syntax tree. The collector's trees carry a `loc` on every node - in one
 * app 389 documents were 2.27 MB as trees and 0.22 MB as text, half of its
 * first bundle. `@rxdi/graphql-client` (0.7.257+) parses a text document on
 * first use. `print` keeps every definition, so fragments the collector
 * appended to an operation stay with it.
 */
export function documentsAsText(collectedJson: string): string {
  const trees = JSON.parse(collectedJson) as Record<string, DocumentNode>;
  const texts: Record<string, string> = {};
  for (const [path, tree] of Object.entries(trees)) {
    texts[path] = print(tree);
  }
  return `/* tslint:disable */
/* eslint-disable prettier/prettier */
// Generated by \`gapi schema ... --documents-as-text\`: the documents' text,
// parsed on first use by @rxdi/graphql-client importQuery.
export const DOCUMENTS: Record<string, string> = ${JSON.stringify(
    texts,
    null,
    1,
  )};
`;
}
