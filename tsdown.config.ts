import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: 'src/index.ts',
  platform: 'browser',
  fixedExtension: true,
  target: 'es2022',
  dts: true,
  minify: true,
  copy: [{ from: 'src/style.css', to: 'dist' }]
})
