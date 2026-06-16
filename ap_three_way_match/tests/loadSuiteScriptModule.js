const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadSuiteScriptModule(relativePath) {
  const fullPath = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(fullPath, 'utf8');
  let exportedModule;

  const sandbox = {
    console,
    define(dependencies, factory) {
      if (typeof dependencies === 'function') {
        exportedModule = dependencies();
        return;
      }
      exportedModule = factory();
    }
  };

  vm.runInNewContext(source, sandbox, { filename: fullPath });
  return exportedModule;
}

module.exports = loadSuiteScriptModule;
