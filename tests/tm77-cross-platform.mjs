import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const fixture = JSON.parse(input);
const backend = new URL(fixture.origin);
assert.equal(backend.hostname, '127.0.0.1');
assert.equal(backend.protocol, 'http:');
assert.equal(backend.origin, fixture.origin);

const portProbe = createServer();
await new Promise((resolve, reject) => portProbe.once('error', reject).listen(0, '127.0.0.1', resolve));
const { port } = portProbe.address();
await new Promise((resolve, reject) => portProbe.close(error => error ? reject(error) : resolve()));
const origin = 'http://127.0.0.1:' + port;
const webServer = spawn(process.execPath, [
  'node_modules/next/dist/bin/next', 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port),
], {
  env: {
    ...process.env,
    NEXT_PUBLIC_API_URL: '/api/v1',
    TRIPMATE_API_BASE_URL: fixture.origin,
    TRIPMATE_WEB_ORIGIN: origin,
    TRIPMATE_ADMIN_SESSION_SECRET: randomBytes(32).toString('base64url'),
    NEXT_TELEMETRY_DISABLED: '1',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});
let webLog = '';
for (const stream of [webServer.stdout, webServer.stderr]) {
  stream.on('data', chunk => { webLog = (webLog + chunk).slice(-6000); });
}

async function waitForWeb() {
  for (let attempt = 0; attempt < 120 && webServer.exitCode === null; attempt++) {
    try {
      if ((await fetch(origin + '/robots.txt', { signal: AbortSignal.timeout(2500) })).ok) return;
    } catch { /* Next starts asynchronously. */ }
    await delay(500);
  }
  assert.fail('Local Next server did not start');
}

async function mobile(phase, ids) {
  const exe = process.platform === 'win32' ? 'cmd.exe' : 'flutter';
  const args = [
    'test', '--no-pub', '--reporter', 'expanded', 'test/features/stays/stay_cross_platform_test.dart',
  ];
  const child = spawn(exe, process.platform === 'win32' ? ['/d', '/c', 'flutter', ...args] : args, {
    cwd: fixture.mobileRoot,
    env: {
      ...process.env,
      TM77_MOBILE_FIXTURE: JSON.stringify({
        origin: fixture.origin,
        token: fixture.token,
        poiId: fixture.poiId,
        itineraryId: fixture.itineraryId,
        arrival: fixture.arrival,
        departure: fixture.departure,
        phase,
        ...ids,
      }),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let log = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { log += chunk; });
  const exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  assert.equal(exitCode, 0, log);
  return log;
}

async function signin(context, email) {
  const response = await context.request.post('/api/v1/auth/web/login', {
    headers: { Origin: origin },
    data: { email, password: fixture.password, keepMeSignedIn: false },
  });
  assert.equal(response.status(), 200, 'Web sign-in');
}

const pathFor = (id) => '/stays/requests?requestId=' + id;
const matchesPost = (suffix) => (response) =>
  new URL(response.url()).pathname.endsWith(suffix) && response.request().method() === 'POST';

async function fillStayForm(page) {
  await page.getByRole('heading', { name: fixture.name }).waitFor({ timeout: 35000 });
  await page.locator('#stay-arrival').fill(fixture.arrival);
  await page.locator('#stay-departure').fill(fixture.departure);
  await page.locator('#stay-guests').fill('2');
  await page.locator('#stay-contact-name').fill('TM77 Web');
  await page.locator('#stay-contact').fill('web@example.test');
  await page.locator('#stay-note').fill('TM77-FROM-WEB');
}

let browser;
try {
  await waitForWeb();
  browser = await chromium.launch({ headless: true });
  const traveler = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 950 } });
  const provider = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 950 } });
  traveler.setDefaultNavigationTimeout(90_000);
  provider.setDefaultNavigationTimeout(90_000);
  await Promise.all([signin(traveler, fixture.travelerEmail), signin(provider, fixture.providerEmail)]);

  const web = await traveler.newPage();
  await web.goto('/services?itineraryId=' + fixture.itineraryId, { waitUntil: 'domcontentloaded' });
  const categories = web.getByRole('navigation', { name: 'Danh mục dịch vụ du lịch' });
  await categories.getByRole('link', { name: 'Nhà hàng' }).click();
  await web.getByRole('heading', { name: 'Đặt chỗ trước tại nhà hàng địa phương' }).waitFor();
  await categories.getByRole('link', { name: 'Lưu trú' }).click();
  await web.waitForURL((url) => url.pathname === '/stays', { waitUntil: 'commit' });
  assert.equal(new URL(web.url()).searchParams.get('itineraryId'), String(fixture.itineraryId));
  console.log('Web shared service tabs keep the itinerary context from rentals through restaurants into stays.');
  await web.goto('/stays/' + fixture.poiId + '?itineraryId=' + fixture.itineraryId, { waitUntil: 'domcontentloaded' });
  await fillStayForm(web);
  const committed = Promise.withResolvers();
  const inquiryUrl = '**/api/v1/traveler/stay-inquiries';
  await web.route(inquiryUrl, async route => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    try {
      const result = await route.fetch();
      assert.equal(result.status(), 200, 'first POST reached the API and committed');
      const inquiry = await result.json();
      const key = route.request().headers()['idempotency-key'];
      assert.ok(key, 'first request carries the retry key');
      await route.abort('failed');
      committed.resolve({ id: inquiry.id, key });
    } catch (error) {
      committed.reject(error);
    }
  }, { times: 1 });
  await web.getByRole('button', { name: 'Gửi yêu cầu lưu trú', exact: true }).click();
  const first = await committed.promise;
  await web.reload({ waitUntil: 'domcontentloaded' });
  await fillStayForm(web);
  const sent = web.waitForResponse(matchesPost('/traveler/stay-inquiries'), { timeout: 20000 });
  await web.getByRole('button', { name: 'Gửi yêu cầu lưu trú', exact: true }).click();
  const receipt = await sent;
  assert.equal(receipt.status(), 200, 'Web retry after reload succeeds');
  assert.equal((await receipt.request().allHeaders())['idempotency-key'], first.key);
  const webId = (await receipt.json()).id;
  assert.equal(webId, first.id, 'retry after reload reuses the committed inquiry ID');
  console.log('Committed Web POST with lost response → reload and retry uses the original key and inquiry ID.');
  await web.getByText('Yêu cầu #' + webId, { exact: false }).first().waitFor();
  const log = await mobile('submit', { webId });
  const mobileId = Number(log.match(/TM77_MOBILE_ID=(\d+)/)?.[1]);
  assert.ok(mobileId > 0 && mobileId !== webId, 'same account has two requests from distinct clients');

  await web.goto(pathFor(mobileId), { waitUntil: 'domcontentloaded' });
  await web.getByText('mobile@example.test', { exact: true }).waitFor({ timeout: 20000 });
  console.log('Web form → Flutter reads same ID; Flutter sends → Web request detail shows same ID and contact.');

  const operator = await provider.newPage();
  await operator.goto('/provider/stays', { waitUntil: 'domcontentloaded' });
  await operator.getByText('mobile@example.test', { exact: true }).waitFor({ timeout: 35000 });
  await operator.getByRole('button', { name: 'Thông báo', exact: true }).click({ timeout: 35000 });
  await operator.getByRole('button', { name: 'Yêu cầu lưu trú mới · Chưa đọc', exact: true })
    .first().click({ timeout: 20000 });
  await operator.getByRole('heading', { name: 'Chi tiết yêu cầu lưu trú #' + mobileId, exact: true }).waitFor();
  assert.equal(new URL(operator.url()).searchParams.get('requestId'), String(mobileId));
  await operator.locator('textarea').fill('TM77 Declined');
  const declined = operator.waitForResponse(matchesPost('/inquiries/' + mobileId + '/reply'));
  await operator.getByRole('button', { name: 'Từ chối yêu cầu', exact: true }).click();
  assert.equal((await declined).status(), 200);

  await operator.goto('/provider/stays?requestId=' + webId, { waitUntil: 'domcontentloaded' });
  await operator.locator('textarea').fill('TM77 Replied');
  const replied = operator.waitForResponse(matchesPost('/inquiries/' + webId + '/reply'));
  await operator.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
  assert.equal((await replied).status(), 200);

  await operator.goto('/provider/stays', { waitUntil: 'domcontentloaded' });
  await operator.getByText('TM77 Replied', { exact: true }).waitFor();
  const filtered = operator.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/provider/stays/inquiries' && url.searchParams.get('status') === 'Declined';
  }, { timeout: 20000 });
  await operator.getByRole('button', { name: 'Đã từ chối', exact: true }).click();
  const filteredResponse = await filtered;
  assert.equal(filteredResponse.status(), 200);
  assert.deepEqual((await filteredResponse.json()).map((request) => request.id), [mobileId]);
  await operator.getByText('TM77 Declined', { exact: true }).waitFor();
  assert.equal(await operator.getByText('TM77 Replied', { exact: true }).count(), 0);

  await web.goto(pathFor(mobileId), { waitUntil: 'domcontentloaded' });
  await web.getByText('TM77 Declined', { exact: true }).waitFor();
  await web.getByRole('button', { name: 'Thông báo', exact: true }).click();
  await web.getByRole('button', { name: 'Phản hồi yêu cầu lưu trú · Chưa đọc', exact: true })
    .first().click({ timeout: 20000 });
  await web.waitForURL((url) => url.pathname + url.search === pathFor(webId));
  await web.getByText('TM77 Replied', { exact: true }).waitFor();
  await mobile('responses', { webId, mobileId });
  console.log('Provider Web bell → exact request, both reply/decline → Traveler Web and Flutter; Traveler Web bell → exact request.');
} catch (error) {
  console.error(error);
  console.error(webLog);
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (webServer.exitCode === null) {
    if (process.platform === 'win32') {
      const cleanup = spawn('taskkill.exe', ['/PID', String(webServer.pid), '/T', '/F'],
        { windowsHide: true, stdio: 'ignore' });
      await new Promise(resolve => { cleanup.once('exit', resolve); cleanup.once('error', resolve); });
    } else {
      webServer.kill('SIGTERM');
    }
  }
}
