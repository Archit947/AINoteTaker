import puppeteer from 'puppeteer';

async function main() {
  console.log('Puppeteer executablePath:', puppeteer.executablePath());

  const fs = require('fs');
  const exists = fs.existsSync(puppeteer.executablePath());
  console.log('File exists?', exists);

  try {
    console.log('Attempting launch...');
    const browser = await puppeteer.launch({
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    console.log('✅ Browser launched successfully!');
    await browser.close();
    console.log('✅ Browser closed.');
  } catch (err: any) {
    console.error('❌ Launch FAILED:', err.message);
  }

  process.exit(0);
}

main();
