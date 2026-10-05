module.exports = {
  preset: "ts-jest",
  setupFilesAfterEnv: ["<rootDir>tests/setupTests.js"],
  testEnvironment: "jsdom",
  coverageReporters: [
    "html"
  ],
  moduleNameMapper: {
    "\\.(css|scss)$": "jest-css-modules",
    "^leader-line$": "<rootDir>/tests/leaderLineMock.js"
  },
  transform: {
    '^.+\\.(ts|tsx)?$': 'ts-jest',
    '^.+\\.(js|jsx)$': 'babel-jest',
  }
};
