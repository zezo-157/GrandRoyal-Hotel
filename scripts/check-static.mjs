import { readFile, readdir, access } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const src = path.join(root, 'src');
const pagesRoot = path.join(src, 'app', 'pages');
const failures = [];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else files.push(fullPath);
  }
  return files;
}

const pageFiles = await walk(pagesRoot);
const templates = pageFiles.filter((file) => file.endsWith('.html'));
const sharedTemplates = [path.join(src, 'app', 'shared', 'chatbot-widget', 'chatbot-widget.component.html')];
const components = pageFiles.filter((file) => file.endsWith('.ts'));
if (templates.length !== 28) failures.push(`Expected 28 page templates; found ${templates.length}.`);
if (components.length !== 28) failures.push(`Expected 28 page components; found ${components.length}.`);

const indexHtml = await readFile(path.join(src, 'index.html'), 'utf8');
if (!/^\s*<!doctype html>/i.test(indexHtml)) failures.push('src/index.html has a missing or malformed doctype.');

const angularConfig = JSON.parse(await readFile(path.join(root, 'angular.json'), 'utf8'));
const productionConfig = angularConfig.projects?.['grand-royal-hotel']?.architect?.build?.configurations?.production;
if (!productionConfig?.fileReplacements?.some(item => item.replace === 'src/environments/environment.ts' && item.with === 'src/environments/environment.prod.ts')) {
  failures.push('Production build must replace the development API environment.');
}
try { await access(path.join(src, 'environments', 'environment.prod.ts')); }
catch { failures.push('Missing src/environments/environment.prod.ts.'); }

const routesSource = await readFile(path.join(src, 'app', 'app.routes.ts'), 'utf8');
const routes = new Set([...routesSource.matchAll(/path:\s*'([^']*)'/g)].map((match) => match[1]));
const lazyImports = [...routesSource.matchAll(/import\('([^']+)'\)/g)].map((match) => match[1]);
if (lazyImports.length !== 28) failures.push(`Expected 28 lazy page imports; found ${lazyImports.length}.`);
for (const modulePath of lazyImports) {
  const componentFile = path.resolve(path.dirname(path.join(src, 'app', 'app.routes.ts')), `${modulePath}.ts`);
  try { await access(componentFile); }
  catch { failures.push(`Route component file is missing: ${modulePath}.ts`); }
}
for (const template of [...templates, ...sharedTemplates]) {
  const html = await readFile(template, 'utf8');
  for (const match of html.matchAll(/routerLink=["']([^"']+)["']/g)) {
    const raw = match[1].split('?')[0].split('#')[0];
    const route = raw.replace(/^\//, '');
    if (!routes.has(route)) failures.push(`${path.relative(root, template)} points to undefined route: ${match[1]}`);
  }
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) failures.push(`${path.relative(root, template)} contains duplicate id "${id}".`);
    seen.add(id);
  }
  const trackedTags = new Set(['div', 'section', 'main', 'article', 'table', 'thead', 'tbody', 'form', 'ul', 'ol', 'nav', 'header', 'footer', 'aside', 'button', 'select', 'textarea', 'script', 'style', 'svg', 'figure', 'details']);
  const stack = [];
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const match of markup.matchAll(/<\/?([a-z][a-z0-9:-]*)\b[^>]*>/gi)) {
    const token = match[0];
    const tag = match[1].toLowerCase();
    if (!trackedTags.has(tag) || /\/>$/.test(token)) continue;
    if (token.startsWith('</')) {
      const expected = stack.pop();
      if (expected !== tag) failures.push(`${path.relative(root, template)} has mismatched HTML nesting: expected </${expected ?? 'none'}> before </${tag}>.`);
    } else stack.push(tag);
  }
  if (stack.length) failures.push(`${path.relative(root, template)} has unclosed HTML tags: ${stack.join(', ')}.`);
}

const openApiSource = await readFile(path.join(root, 'docs', 'backend-handoff', 'openapi.yaml'), 'utf8');
const openApiPathCount = [...openApiSource.matchAll(/^  \/[^\n]+:\s*$/gm)].length;
if (openApiPathCount !== 49) failures.push(`Expected 49 OpenAPI paths; found ${openApiPathCount}.`);
const schemaSection = openApiSource.split('  schemas:\n')[1] ?? '';
const schemaCount = [...schemaSection.matchAll(/^    [A-Za-z][A-Za-z0-9]*:\s*$/gm)].length;
if (schemaCount !== 71) failures.push(`Expected 71 OpenAPI schemas; found ${schemaCount}.`);

const sqlSource = await readFile(path.join(root, 'docs', 'backend-handoff', 'database-schema.postgresql.sql'), 'utf8');
const sqlTables = [...sqlSource.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z_][\w]*)/gi)];
if (sqlTables.length !== 17) failures.push(`Expected 17 ERD tables in PostgreSQL starter schema; found ${sqlTables.length}.`);
const workflowSource = await readFile(path.join(root, 'docs', 'backend-handoff', 'sequence-workflow-mapping.md'), 'utf8');
const workflows = [...workflowSource.matchAll(/^##\s+\d+\./gm)];
if (workflows.length !== 11) failures.push(`Expected 11 sequence workflow mappings; found ${workflows.length}.`);

const pageBaseSource = await readFile(path.join(src, 'app', 'shared', 'page-base.ts'), 'utf8');
for (const formClass of ['booking-add-form', 'cleaning-task-form', 'add-room-form', 'staff-add-form', 'maintenance-report-form', 'room-type-price-form', 'admin-report-form', 'policy-form', 'modify-booking-form', 'cancel-booking-form']) {
  if (!pageBaseSource.includes(`classList.contains('${formClass}')`)) failures.push(`Missing explicit submit handling for ${formClass}.`);
}
if (!pageBaseSource.includes("querySelector<HTMLInputElement>('#guest-name')")) failures.push('Guest booking form handler is missing.');
if (!pageBaseSource.includes("form.classList.contains('booking-form') && !form.querySelector('#guest-name')") || !pageBaseSource.includes('populateBookingSearchFromQuery')) failures.push('Homepage availability search handoff is missing.');
if (!pageBaseSource.includes('requestPasswordReset') || !pageBaseSource.includes('sendContactMessage')) failures.push('Forgot-password/contact form API handlers are missing.');
if (!pageBaseSource.includes("closest<HTMLAnchorElement>('.logout-link')")) failures.push('Logout action handler is missing.');
const guardSource = await readFile(path.join(src, 'app', 'core', 'services', 'auth.guard.ts'), 'utf8');
if (!guardSource.includes('CanActivateFn') || !guardSource.includes('roleGuard') || !guardSource.includes('api.refresh()')) failures.push('Authentication/role guards must restore sessions using the refresh-cookie endpoint.');
if (!/path: 'hotel-services'[^\n]*canActivate: \[roleGuard\], data: \{ roles: \['Guest'\] \}/.test(routesSource)) failures.push('Guest service-request page must require an authenticated guest.');
if (!/path: 'booking'[^\n]*canActivate: \[roleGuard\], data: \{ roles: \['Guest'\] \}/.test(routesSource)) failures.push('Booking submission must require an authenticated guest.');
if (!pageBaseSource.includes('hotelApi.getAdminRooms') || !pageBaseSource.includes('hotelApi.createRoom') || !pageBaseSource.includes('hotelApi.updateRoomTypePrice') || !pageBaseSource.includes('hotelApi.getStaff') || !pageBaseSource.includes('hotelApi.createStaff')) failures.push('Admin room/staff API workflows are missing.');
if (!pageBaseSource.includes('getAdminReport') || !pageBaseSource.includes('loadAdminDashboardStats')) failures.push('Admin report/dashboard stats API integration is missing.');
if (!pageBaseSource.includes('loadGuestDashboard') || !pageBaseSource.includes('getMyBookings') || !pageBaseSource.includes('populateGuestIdentity') || !pageBaseSource.includes('populateAdminIdentity') || !pageBaseSource.includes('populateReceptionIdentity')) failures.push('Guest dashboard profile/reservation API integration is missing.');
if (!pageBaseSource.includes('booking.payments') || !pageBaseSource.includes('latestPayment')) failures.push('Booking details payment summary is not populated from API data.');
if (!pageBaseSource.includes('loadAdminInvoices') || !pageBaseSource.includes('getAdminInvoices') || !pageBaseSource.includes('loadInvoiceByReference')) failures.push('Admin invoice listing/lookup workflow is missing.');
if (!pageBaseSource.includes('paymentRequired') || !pageBaseSource.includes('paymentCheckoutUrl')) failures.push('Booking/payment response handling is missing.');
if (!pageBaseSource.includes('loadPublicRoomTypes') || !pageBaseSource.includes('getRoomTypes')) failures.push('Public room type pricing/capacity API integration is missing.');
if (!pageBaseSource.includes('policy-reset-btn') || !pageBaseSource.includes("delete form.dataset['policyId']")) failures.push('Policy edit reset must clear edit mode.');
if (!pageBaseSource.includes('createCleaningTask') || !pageBaseSource.includes("querySelector<HTMLSelectElement>('#cleaning-room-id')") || !pageBaseSource.includes("querySelector<HTMLSelectElement>('#cleaning-staff-id')")) failures.push('Admin cleaning-task assignment API workflow is missing.');
if (!pageBaseSource.includes('getInvoice') || !pageBaseSource.includes('invoice-create-btn')) failures.push('Invoice lookup API integration is missing.');
if (!pageBaseSource.includes('getAdminPolicies') || !pageBaseSource.includes('updatePolicy')) failures.push('Admin policy API integration is missing.');
if (!pageBaseSource.includes('receptionistCheckIn') || !pageBaseSource.includes('previewCheckOut') || !pageBaseSource.includes('confirmCheckOut')) failures.push('Reception check-in/check-out API workflows are missing.');
if (!pageBaseSource.includes('updateServiceRequest') || !pageBaseSource.includes('updateMaintenanceIssue')) failures.push('Service-request/maintenance update API workflows are missing.');
if (!pageBaseSource.includes('completeCleaningTask') || !pageBaseSource.includes('reportMaintenanceIssue')) failures.push('Housekeeping/maintenance report API workflows are missing.');
if (!pageBaseSource.includes('loadAssignedServiceRequests') || !pageBaseSource.includes('getMyAssignedServiceRequests') || !pageBaseSource.includes('loadMyMaintenanceIssues') || !pageBaseSource.includes('getMyMaintenanceIssues')) failures.push('Staff assigned service-request/maintenance views are missing.');
for (const apiMethod of ['searchAvailability', 'createBooking', 'validateDiscount', 'createPayment', 'verifyPayment', 'getMyBookings', 'getBookingByReference', 'getRefund']) {
  if (!pageBaseSource.includes(`hotelApi.${apiMethod}`)) failures.push(`Booking workflow API method is missing: ${apiMethod}.`);
}
if (!pageBaseSource.includes("classList.contains('booking-add-form')") || !pageBaseSource.includes('createBooking')) failures.push('Admin booking creation API integration is missing.');
if (!pageBaseSource.includes('createServiceRequest') || !pageBaseSource.includes('submitFeedback')) {
  failures.push('Guest service-request/feedback API handlers are missing.');
}

for (const required of [
  'docs/backend-handoff/openapi.yaml',
  'docs/backend-handoff/database-schema.postgresql.sql',
  'docs/backend-handoff/sequence-workflow-mapping.md',
  'REQUIREMENTS_TRACEABILITY_AR.md',
  'src/app/core/models/hotel-api.contract.ts',
  'src/app/core/services/hotel-api.service.ts',
  'src/app/core/services/auth-session.service.ts',
  'src/app/core/services/auth.interceptor.ts',
  'src/app/core/services/auth.guard.ts',
  'src/app/shared/chatbot-widget/chatbot-widget.component.ts',
  'src/app/shared/chatbot-widget/chatbot-widget.component.html',
  'src/app/shared/chatbot-widget/chatbot-widget.component.css'
]) {
  try { await access(path.join(root, required)); }
  catch { failures.push(`Missing required handoff file: ${required}`); }
}

if (failures.length) {
  console.error(`Static checks failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('Static checks passed: 28 page templates + shared widget template, 28 page components, 28 lazy routes, unique template IDs, form-handler coverage, 17 ERD tables, 11 workflow mappings, and backend handoff files.');
}
