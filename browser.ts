import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { Browser } from 'puppeteer';

puppeteer.use(StealthPlugin());

export async function fetchPuppeteer(url: string) {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const res = await page.goto(url, { waitUntil: 'domcontentloaded' });

  if (!res) return undefined;

  const body = await res.text();
  let json = undefined;
  try {
    json = JSON.parse(await res.text());
  } catch (_) {}

  const response = {
    ok: res.ok(),
    status: res.status(),
    text: body,
    json: json,
  };

  await browser.close();
  return response;
}
