'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '..')

function loadConsts () {
  const source = fs.readFileSync(path.join(ROOT, 'renderer/plugins/consts.js'), 'utf8')
  const transformed = source.replace(/\bexport\s+default\s+/, 'module.exports = ')
  const mod = { exports: {} }
  const fn = new Function('module', 'exports', transformed)
  fn(mod, mod.exports)
  return mod.exports
}

function readRenderer (relPath) {
  return fs.readFileSync(path.join(ROOT, 'renderer', relPath), 'utf8')
}

test('consts.API 全面對齊 LAH-API PHP 8.5 單軌前綴且無重複前綴', () => {
  const consts = loadConsts()
  const groups = ['XLSX', 'JSON', 'FILE']

  for (const group of groups) {
    const entries = Object.entries(consts.API[group])
    assert.ok(entries.length > 0, `API.${group} 不得為空`)
    for (const [key, value] of entries) {
      assert.equal(typeof value, 'string', `API.${group}.${key} 必須為字串`)
      assert.ok(value.startsWith('/LAH-API/v1/'), `API.${group}.${key} 必須以 /LAH-API/v1/ 開頭，實際為 ${value}`)
      assert.ok(!value.startsWith('/api/'), `API.${group}.${key} 不得再使用舊版 /api/ 前綴`)
      assert.ok(!value.includes('/LAH-API/v1/LAH-API/v1'), `API.${group}.${key} 不得重複 /LAH-API/v1 前綴`)
      assert.ok(!value.includes('//'), `API.${group}.${key} 不得出現雙斜線`)
    }
  }

  assert.equal(consts.API.JSON.USER, '/LAH-API/v1/user_json_api.php')
  assert.equal(consts.API.JSON.IP, '/LAH-API/v1/ip_json_api.php')
  assert.equal(consts.API.FILE.BASE64, '/LAH-API/v1/base64_image_convert.php')
})

test('apiQueryUrl 與各使用者 API 組合 URL 符合單軌契約且無重複前綴', () => {
  const consts = loadConsts()
  const mixinSrc = readRenderer('plugins/global-vue-mixin.js')
  const homeAuthSrc = readRenderer('mixins/home-auth.js')
  const settingsSrc = readRenderer('pages/settings.vue')
  const userCardSrc = readRenderer('components/user-card.vue')

  const apiQueryMatch = mixinSrc.match(/apiQueryUrl\s*\(\)\s*\{\s*return\s+`([^`]+)`\s*\}/)
  assert.ok(apiQueryMatch, '應可找到 global-vue-mixin.js 中的 apiQueryUrl')

  const uploadUrlMatch = mixinSrc.match(/uploadUrl\s*\(\)\s*\{\s*return\s+`([^`]+)`\s*\}/)
  assert.ok(uploadUrlMatch, '應可找到 global-vue-mixin.js 中的 uploadUrl')

  const evalTemplate = (tpl, ctx) => vm.runInNewContext('(function () { return `' + tpl + '` }).call(ctx)', { ctx })
  const baseCtx = { apiHost: '127.0.0.1', apiPort: '80', $consts: consts }
  const apiQueryUrl = evalTemplate(apiQueryMatch[1], baseCtx)

  assert.equal(apiQueryUrl, 'http://127.0.0.1:80')
  assert.ok(!apiQueryUrl.includes('/LAH-API'), 'apiQueryUrl 必須維持純 origin，避免影響 /get_user_img.php 或重複前綴')

  const fullCtx = { ...baseCtx, apiQueryUrl }
  const uploadUrl = evalTemplate(uploadUrlMatch[1], fullCtx)
  assert.equal(uploadUrl, 'http://127.0.0.1:80/LAH-API/v1/base64_image_convert.php')

  const userQueryCalls = [
    ['home-auth.js', homeAuthSrc],
    ['settings.vue', settingsSrc],
    ['user-card.vue', userCardSrc]
  ]
  for (const [name, src] of userQueryCalls) {
    assert.ok(
      src.includes('${this.apiQueryUrl}${this.$consts.API.JSON.USER}'),
      `${name} 應透過 apiQueryUrl 與 $consts.API.JSON.USER 組合使用者 API URL`
    )
    const resolved = evalTemplate('${this.apiQueryUrl}${this.$consts.API.JSON.USER}', fullCtx)
    assert.equal(resolved, 'http://127.0.0.1:80/LAH-API/v1/user_json_api.php')
  }

  assert.ok(
    homeAuthSrc.includes('${this.apiQueryUrl}${this.$consts.API.JSON.IP}'),
    'home-auth.js 應透過 apiQueryUrl 與 $consts.API.JSON.IP 組合 IP API URL'
  )
  assert.equal(
    evalTemplate('${this.apiQueryUrl}${this.$consts.API.JSON.IP}', fullCtx),
    'http://127.0.0.1:80/LAH-API/v1/ip_json_api.php'
  )
})

test('大頭貼 /get_user_img.php、附件服務與外部 URL 不受影響', () => {
  const mixinSrc = readRenderer('plugins/global-vue-mixin.js')
  const appInjectSrc = readRenderer('plugins/app-inject.js')
  const avatarFiles = [
    'components/message.vue',
    'components/user-avatar.vue',
    'components/user-card.vue'
  ]

  for (const rel of avatarFiles) {
    const src = readRenderer(rel)
    assert.ok(
      src.includes('${this.apiQueryUrl}/get_user_img.php?id='),
      `${rel} 應保留正常的 /get_user_img.php 組合`
    )
    assert.ok(
      !src.includes('/LAH-API/v1/get_user_img.php') || src.includes('${this.apiQueryUrl}/get_user_img.php'),
      `${rel} 不應破壞既有 /get_user_img.php 路徑`
    )
  }

  assert.ok(mixinSrc.includes('${this.wsHttpUrl}/api/upload'), '附件上傳路徑應維持 wsHttpUrl/api/upload')
  assert.ok(mixinSrc.includes('${this.wsHttpUrl}/api/download/'), '附件下載路徑應維持 wsHttpUrl/api/download/')
  assert.ok(mixinSrc.includes('${this.wsHttpUrl}/api/attachments/'), '附件刪除路徑應維持 wsHttpUrl/api/attachments/')
  assert.ok(!appInjectSrc.includes('replace('), 'app-inject.js 不應進行全域 URL 字串取代以免誤改外部 URL 或附件服務')
})
