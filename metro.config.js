const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

const compressorWebStub = path.join(__dirname, 'lib/stubs/react-native-compressor.web.ts');
const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-compressor') {
    return { type: 'sourceFile', filePath: compressorWebStub };
  }
  // pako pide './lib/inflate' sin extensión y Metro no encuentra el .js.
  if (
    moduleName.startsWith('./') &&
    !path.extname(moduleName) &&
    context.originModulePath.includes(`${path.sep}pako${path.sep}`)
  ) {
    const candidate = path.join(path.dirname(context.originModulePath), `${moduleName}.js`);
    if (require('fs').existsSync(candidate)) {
      return { type: 'sourceFile', filePath: candidate };
    }
  }
  if (typeof defaultResolveRequest === 'function') {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

config.watchFolders = [__dirname];
config.resolver.blockList = [
  /_temp_assets\/.*/,
  /tufitmentor360\/.*/,
];

module.exports = config;
