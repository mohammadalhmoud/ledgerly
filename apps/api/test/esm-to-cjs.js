const ts = require('typescript');
const { pathToFileURL } = require('url');

module.exports = {
  process(sourceText, sourcePath) {
    const patched = sourceText
      .replaceAll('import.meta.url', JSON.stringify(pathToFileURL(sourcePath).href))
      .replaceAll('const require =', 'const _esmRequire =');
    const result = ts.transpileModule(patched, {
      fileName: sourcePath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2023,
        allowJs: true,
        esModuleInterop: true,
      },
    });
    return { code: result.outputText, map: result.sourceMapText };
  },
};
