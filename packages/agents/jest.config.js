module.exports = {
  testEnvironment: 'node',
  testPathIgnorePatterns: ['/node_modules/'],
  coverageReporters: ['lcov', 'html'],
  rootDir: './',
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json', 'node'],
  globals: {
    __DEV__: true,
  },
  transform: {
    // transpile only: the type check is `npm run build` (tsc)
    '\\.(ts|tsx)$': ['ts-jest', { isolatedModules: true }],
  },
  // CI tests before building: use @gapi/core's source, not its dist
  moduleNameMapper: {
    '^@gapi/core$': '<rootDir>/../core/src/index.ts',
  },
  testRegex: '/test/.*\\.spec.(ts|tsx|js)$',
  verbose: true,
  collectCoverage: true,
};
