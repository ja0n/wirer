const webpack = require('webpack');
const path = require('path');

module.exports = {
  mode: 'development',
  entry: './src/standaloneEntry',
  devtool: 'source-map',
  output: {
    path: __dirname + '/dist',
    filename: 'wirer.js',
    library: {
      name: 'Wirer',
      type: 'umd',
      export: 'default',
      umdNamedDefine: true
    },
  },
  devServer: {
    static: [path.join(__dirname, 'examples'), path.join(__dirname, 'dist')],
    compress: true,
    hot: true,
    // injectClient: false,
    port: 9000
  },
  module: {
    rules: [
      {
        test: require.resolve('leader-line/'),
        loader: 'skeleton-loader',
        options: { procedure: content => `${content} export default LeaderLine` }
      },
      { test: /\.tsx?$/, exclude: /(node_modules)/, loader: "ts-loader" },
      { test: /\.js?$/, exclude: /(node_modules)/, loader: 'babel-loader' },
      { test: /\.js?$/, exclude: /(node_modules)/, loader: 'source-map-loader', enforce: 'pre' },
      { test: /\.css$/, use: ['style-loader', 'css-loader'] },
    ]
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
  },
};
