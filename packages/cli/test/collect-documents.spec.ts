import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, posix, win32 } from 'path';

import {
  collectDocuments,
  globPattern,
  inTreeOrder,
} from '../src/tasks/collect-documents';

describe('collect-documents', () => {
  it('a Windows pattern becomes one glob understands', () => {
    const pattern = 'src\\app\\**\\*.{graphql,gql}';
    expect(globPattern(pattern, win32)).toBe('src/app/**/*.{graphql,gql}');
    expect(globPattern('src/**/*.graphql', win32)).toBe('src/**/*.graphql');
    expect(globPattern('a\\*.graphql', posix)).toBe('a\\*.graphql');
  });

  it('files of a folder come before its folders', () => {
    expect(inTreeOrder(['a/b/1', 'a/2', 'c/3', 'z', 'a/b/0'])).toEqual([
      'z',
      'a/2',
      'a/b/1',
      'a/b/0',
      'c/3',
    ]);
  });

  describe('in a folder', () => {
    // a space: the path must not go through a shell
    const dir = mkdtempSync(join(tmpdir(), 'gapi docs-'));
    const files = {
      'src/me.graphql': 'query { me { ...user } }',
      'src/app/user.fragment.graphql': 'fragment user on User { id }',
      'src/app/me.graphql': 'query { me { id } }',
      'src/app/notes.txt': 'no',
    };

    beforeAll(() =>
      Object.entries(files).forEach(([name, text]) => {
        mkdirSync(dirname(join(dir, name)), { recursive: true });
        writeFileSync(join(dir, name), text);
      }),
    );
    afterAll(() => rmSync(dir, { recursive: true }));

    it('keys are paths with /, fragments are added', async () => {
      const found = (await collectDocuments(
        dir,
        './src/**/*.{graphql,gql}',
      ).toPromise()) as Record<string, { definitions: unknown[] }>;
      expect(Object.keys(found)).toEqual([
        'src/me.graphql',
        'src/app/me.graphql',
        'src/app/user.fragment.graphql',
      ]);
      expect(found['src/me.graphql'].definitions).toHaveLength(2);
    });

    it('nothing found = no documents', async () => {
      expect(await collectDocuments(dir, '**/*.gql').toPromise()).toEqual({});
    });
  });
});
