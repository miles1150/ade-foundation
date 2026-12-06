const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { desktopCommandName } = require('./product-config.cjs')

const root = resolve(__dirname, '..')
const linuxHooks = ['after-install.sh', 'after-remove.sh']
const generatedLinuxHookDir = 'out/product-launchers'

function prepareProductLinuxHooks(product) {
  if (product.applicationName === 'orca' && product.productName === 'Orca') {
    return
  }
  const name = desktopCommandName(product, 'linux')
  const installDirs = [...new Set([product.productName, name])].map((entry) => `"/opt/${entry}"`)
  const output = join(root, generatedLinuxHookDir)
  mkdirSync(output, { recursive: true })
  for (const hook of linuxHooks) {
    const template = readFileSync(join(root, 'resources/linux/packaging', hook), 'utf8')
    const script = template
      .replace(
        /\/opt\/Orca\/resources\/bin\/orca-ide \/opt\/orca-ide\/resources\/bin\/orca-ide \/opt\/orca\/resources\/bin\/orca-ide/,
        installDirs.map((dir) => `${dir}/resources/bin/${name}`).join(' ')
      )
      .replace('/opt/Orca /opt/orca-ide /opt/orca', installDirs.join(' '))
      .replace(
        '/opt/Orca/*|/opt/orca-ide/*|/opt/orca/*',
        installDirs.map((dir) => `${dir}/*`).join('|')
      )
      .replaceAll('/bin/orca-ide', `/bin/${name}`)
    writeFileSync(join(output, hook), script, { mode: 0o755 })
  }
}

function productLinuxHook(product, hook) {
  const directory =
    product.applicationName === 'orca' && product.productName === 'Orca'
      ? 'resources/linux/packaging'
      : generatedLinuxHookDir
  return `${directory}/${hook}`
}

function configurePackagedLauncher(resourcesDir, platform, product) {
  const name = desktopCommandName(product, platform)
  const path = join(resourcesDir, 'bin', platform === 'win32' ? `${name}.cmd` : name)
  const template = readFileSync(path, 'utf8')
  let content =
    platform === 'darwin'
      ? template.replace('MacOS/Orca"', `MacOS/${product.productName}"`)
      : platform === 'linux'
        ? product.applicationName === 'orca' && product.productName === 'Orca'
          ? template
          : template.replace('for candidate in orca-ide orca Orca;', `for candidate in ${name};`)
        : template.replaceAll('orca.exe', `${name}.exe`)
  if (platform !== 'win32') {
    const sessionNames = new Set([
      product.applicationName,
      `${product.applicationName}-dev`,
      desktopCommandName(product, 'linux')
    ])
    const sameProduct = [...sessionNames]
      .map((sessionName) => `\${SESSION_CLI##*/} == "${sessionName}"`)
      .join(' || ')
    content = content.replace(
      'if [[ $SESSION_CLI == /* ]]',
      `if [[ $SESSION_CLI == /* && ( ${sameProduct} ) ]]`
    )
  }
  if (content !== template) {
    writeFileSync(path, content)
  }
}

module.exports = { prepareProductLinuxHooks, productLinuxHook, configurePackagedLauncher }
