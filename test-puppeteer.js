// Diagnostic: test Puppeteer browser launch directly
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

async function testLaunch() {
  // 1. Check what Puppeteer thinks the executable is
  console.log('\n=== Puppeteer Browser Launch Diagnostics ===\n');

  const browserPath = puppeteer.executablePath();
  console.log('1. Puppeteer default executablePath:', browserPath);
  console.log('   Exists?', fs.existsSync(browserPath));

  // 2. Check known cache location
  const home = process.env.USERPROFILE || '';
  const cachePath = path.join(home, '.cache', 'puppeteer');
  console.log('\n2. Puppeteer cache dir:', cachePath);
  console.log('   Exists?', fs.existsSync(cachePath));

  if (fs.existsSync(cachePath)) {
    // List contents
    const listRecursive = (dir, depth = 0) => {
      if (depth > 4) return;
      const items = fs.readdirSync(dir);
      for (const item of items) {
        const full = path.join(dir, item);
        const stat = fs.statSync(full);
        const prefix = '   ' + '  '.repeat(depth);
        if (stat.isDirectory()) {
          console.log(`${prefix}📁 ${item}/`);
          listRecursive(full, depth + 1);
        } else if (item.endsWith('.exe') || item === 'chrome') {
          console.log(`${prefix}⭐ ${item} (${full})`);
        }
      }
    };
    listRecursive(cachePath);
  }

  // 3. Try launching with default path
  console.log('\n3. Attempting launch with DEFAULT path...');
  try {
    const browser = await puppeteer.launch({
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    console.log('   ✅ SUCCESS with default path!');
    await browser.close();
    return;
  } catch (e) {
    console.log('   ❌ FAILED:', e.message.substring(0, 200));
  }

  // 4. Try with explicit path
  if (fs.existsSync(browserPath)) {
    console.log('\n4. Attempting launch with EXPLICIT path:', browserPath);
    try {
      const browser = await puppeteer.launch({
        headless: false,
        executablePath: browserPath,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      console.log('   ✅ SUCCESS with explicit path!');
      await browser.close();
      return;
    } catch (e) {
      console.log('   ❌ FAILED:', e.message.substring(0, 200));
    }
  }

  // 5. Try with system Chrome
  const systemChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  console.log('\n5. Checking system Chrome:', systemChrome);
  console.log('   Exists?', fs.existsSync(systemChrome));
  if (fs.existsSync(systemChrome)) {
    try {
      const browser = await puppeteer.launch({
        headless: false,
        executablePath: systemChrome,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      console.log('   ✅ SUCCESS with system Chrome!');
      await browser.close();
      return;
    } catch (e) {
      console.log('   ❌ FAILED:', e.message.substring(0, 200));
    }
  }

  // 6. Try with system Chrome x86
  const systemChrome86 = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
  console.log('\n6. Checking system Chrome (x86):', systemChrome86);
  console.log('   Exists?', fs.existsSync(systemChrome86));
  if (fs.existsSync(systemChrome86)) {
    try {
      const browser = await puppeteer.launch({
        headless: false,
        executablePath: systemChrome86,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      console.log('   ✅ SUCCESS with system Chrome (x86)!');
      await browser.close();
      return;
    } catch (e) {
      console.log('   ❌ FAILED:', e.message.substring(0, 200));
    }
  }

  console.log('\n❌ All launch attempts failed. You may need to install Google Chrome.');
}

testLaunch().catch(e => console.error('Fatal:', e.message));
