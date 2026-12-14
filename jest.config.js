const shared = {
  preset: "ts-jest",
  testEnvironment: "jsdom",
  transform: {
    '^.+\\.(ts|tsx)?$': 'ts-jest',
    '^.+\\.(js|jsx)$': 'babel-jest',
  },
};
const styles = { "\\.(css|scss)$": "jest-css-modules" };

module.exports = {
  coverageReporters: [
    "html"
  ],
  projects: [
    { ...shared, displayName: 'React 17', moduleNameMapper: styles },
    {
      ...shared,
      displayName: 'React 19',
      moduleNameMapper: { ...styles, '^(react|react-dom)$': '$1-19', '^(react|react-dom)/(.*)$': '$1-19/$2' },
      testMatch: ['**/tests/*.test.tsx'],
      // it comes with its own React, which is 17
      testPathIgnorePatterns: ['/node_modules/', 'standaloneEntry'],
    },
  ],
};
