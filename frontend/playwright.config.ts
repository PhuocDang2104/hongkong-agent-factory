import {defineConfig} from '@playwright/test'
const mesa = process.env.ATOMS_MESA === '1'
const baseURL = process.env.ATOMS_FACTORY_PUBLIC_URL ?? 'http://localhost:8080'
export default defineConfig({
 testDir:'../tests/e2e',workers:1,retries:0,timeout:90000,
 // Returning visitors. mirror-setup.spec and factory-tour.spec cover the first visit.
 use:{baseURL,storageState:{cookies:[],origins:[{origin:baseURL,localStorage:[{name:'atoms.mirror.setup',value:'done'},{name:'atoms.factory.tour',value:'done'}]}]},viewport:{width:1440,height:832},locale:'en-HK',
 launchOptions:{headless: !mesa, args: mesa
  ? ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl', '--disable-dev-shm-usage']
  : ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']}},
 outputDir:'/tmp/test-results',reporter:'line'
})
