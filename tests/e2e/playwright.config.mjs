import {defineConfig} from '@playwright/test';

const engine=process.env.SOUNDBOX_BROWSER??'chromium';
export default defineConfig({
  testMatch:'*.spec.mjs',
  outputDir:'test-results',
  use:{
    baseURL:'http://127.0.0.1:8832',
    browserName:engine,
    launchOptions:process.env.SOUNDBOX_EXECUTABLE?{executablePath:process.env.SOUNDBOX_EXECUTABLE}:{},
    viewport:{width:1440,height:860}
  },
  webServer:{
    command:'python3 -m http.server 8832 --bind 127.0.0.1',
    cwd:new URL('../../',import.meta.url).pathname,
    url:'http://127.0.0.1:8832/',
    reuseExistingServer:false
  }
});
