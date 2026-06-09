const path = require('path')

function resolveProjectPath(relativePath) {
  return path.resolve(__dirname, '..', '..', relativePath)
}

function loadWithMocks(targetRelativePath, mocks) {
  const targetPath = resolveProjectPath(targetRelativePath)
  const targetResolved = require.resolve(targetPath)
  const originalTarget = require.cache[targetResolved]
  const originalMocks = new Map()

  for (const [relativeMockPath, exports] of Object.entries(mocks)) {
    const mockPath = resolveProjectPath(relativeMockPath)
    const resolved = require.resolve(mockPath)
    originalMocks.set(resolved, require.cache[resolved])
    require.cache[resolved] = {
      id: resolved,
      filename: resolved,
      loaded: true,
      exports,
    }
  }

  delete require.cache[targetResolved]

  const loaded = require(targetResolved)

  function restore() {
    delete require.cache[targetResolved]
    if (originalTarget) {
      require.cache[targetResolved] = originalTarget
    }

    for (const [resolved, original] of originalMocks.entries()) {
      delete require.cache[resolved]
      if (original) {
        require.cache[resolved] = original
      }
    }
  }

  return { module: loaded, restore }
}

module.exports = { loadWithMocks }
