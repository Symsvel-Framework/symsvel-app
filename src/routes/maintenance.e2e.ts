import { expect, test } from '@playwright/test';

for (const mode of ['technical', 'functional']) {
	test('App blocks ' + mode + ' maintenance and resumes without replaying credentials', async ({ page }) => {
		let active = true;
		let refreshCalls = 0;
		await page.route('**/api/health', route => route.fulfill({
			status: active && mode === 'technical' ? 503 : 200,
			json: active ? { maintenance: true, maintenance_mode: mode } : { maintenance: false, data: { status: 'ok' } },
			headers: { 'X-SymSvel-Maintenance': active ? 'true' : 'false', ...(active ? { 'X-SymSvel-Maintenance-Mode': mode } : {}) }
		}));
		await page.route('**/apiopen/project', route => route.fulfill({ status: 503 }));
		await page.route('**/apiopen/auth/browser/refresh*', route => {
			refreshCalls++;
			return route.fulfill({ status: 401 });
		});
		await page.goto('/dashboard');
		await expect(page).toHaveURL(/\/maintenance\/?$/);
		await expect(page.getByRole('heading', { name: 'Maintenance in progress' })).toBeVisible();
		expect(refreshCalls).toBe(0);
		active = false;
		await expect(page).toHaveURL(/\/login$/, { timeout: 15000 });
		await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
	});
}

test.describe('French local maintenance page', () => {
	test.use({ locale: 'fr-FR' });
	test('renders without a working API or remote branding', async ({ page }) => {
		await page.route('**/api/health', route => route.abort());
		await page.route('**/apiopen/project', route => route.abort());
		await page.goto('/maintenance');
		await expect(page.getByRole('heading', { name: 'Maintenance en cours' })).toBeVisible();
		await expect(page).toHaveURL(/\/maintenance\/?$/);
	});
});
