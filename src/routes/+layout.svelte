<script lang="ts">
	import { provideProjectBrand } from '../lib/branding';
	import { onMount, type Component, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { apiBaseUrl } from '../lib/api/client';
	import { menuLocale } from '../lib/menu-locale';
	import {
		maintenanceState,
		probeMaintenance,
		requiresMaintenanceScreen
	} from '../lib/api/maintenance';
	import { generatedTranslation } from '../lib/i18n/generated-translations';
	import MaintenanceScreen from '#lib/maintenance/MaintenanceScreen.svelte';
	import { uiLanguage } from '../lib/api/locales';
	import { page } from '$app/state';
	import AppShell from '../lib/components/AppShell.svelte';
	import { isPublicAppRoute, isExternalAuthCallback } from '../lib/app/public-routes';
	import favicon from '#lib/assets/favicon.svg';
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const brandName = provideProjectBrand();
	// Optional native GDPR entry, synchronized by Tooling, not a hard dependency.
	const PrivacyLayout = import.meta.glob<Component<{ scope: 'app' | 'front'; language?: string; showFooter?: boolean; children: Snippet }>>(
		'../lib/modules/gdpr/LayoutRuntime.svelte',
		{ eager: true, import: 'default' }
	)['../lib/modules/gdpr/LayoutRuntime.svelte'];
	const MenuOutlet = import.meta.glob<Component<{ locale: string; placement: string }>>(
		'../lib/modules/menus/MenuOutlet.svelte',
		{ eager: true, import: 'default' }
	)['../lib/modules/menus/MenuOutlet.svelte'];
	const PrivacyRuntime = import.meta.glob<Component<{ scope: 'app' | 'front'; language?: string }>>(
		'../lib/modules/gdpr/Runtime.svelte',
		{ eager: true, import: 'default' }
	)['../lib/modules/gdpr/Runtime.svelte'];
	const externalCallback = $derived(isExternalAuthCallback(page.route.id ?? page.url.pathname));
	const publicRoute = $derived(isPublicAppRoute(page.route.id ?? page.url.pathname));
	const publicMenuPage = $derived(
		['/', '/privacy', '/pages/[locale]/[slug]'].includes(page.route.id ?? page.url.pathname)
	);
	const editorialLocale = $derived(
		menuLocale(
			$uiLanguage ?? (typeof navigator === 'undefined' ? 'en' : navigator.language),
			String(page.route.id) === '/pages/[locale]/[slug]'
				? ((page.params as Record<string, string>).locale ?? '')
				: undefined
		)
	);
	const pageTitle = $derived(!['/maintenance', '/login', '/dashboard', '/forgot-password', '/reset-password', '/verify-email'].includes(page.route.id ?? ''));

	let ready = $state(false);
	const maintenanceRoute = $derived((page.route.id ?? page.url.pathname).replace(/\/$/, '') === '/maintenance');
	const blocked = $derived(requiresMaintenanceScreen($maintenanceState));
	const waiting = $derived(generatedTranslation($uiLanguage ?? (typeof navigator === 'undefined' ? 'en' : navigator.language), 'app.system.maintenance.waiting') ?? '');

	onMount(() => {
		const controller = new AbortController();
		let pending = false;
		const check = async () => {
			if (pending || controller.signal.aborted) return;
			pending = true;
			try {
				await probeMaintenance(apiBaseUrl(), controller.signal);
			} finally {
				pending = false;
				if (!controller.signal.aborted) ready = true;
			}
		};
		void check();
		const interval = window.setInterval(() => {
			if (maintenanceRoute || blocked) void check();
		}, 5000);
		window.addEventListener('focus', check);
		return () => {
			controller.abort();
			window.clearInterval(interval);
			window.removeEventListener('focus', check);
		};
	});

	$effect(() => {
		if (!ready) return;
		if (blocked && !maintenanceRoute) {
			void goto(resolve('/maintenance'), { replaceState: true });
		} else if (maintenanceRoute && $maintenanceState === 'open') {
			// Recheck the session; never replay an OAuth callback or secret URL.
			void goto(resolve('/dashboard'), { replaceState: true });
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	{#if externalCallback}<meta name="referrer" content="no-referrer" />{/if}
	{#if pageTitle}<title>{$brandName} App</title>{/if}
</svelte:head>

{#snippet content()}
{#if publicRoute}
	{#if MenuOutlet && publicMenuPage}
		<MenuOutlet locale={editorialLocale} placement="shell.main" />
	{/if}
	{@render children()}
	{#if MenuOutlet && publicMenuPage}
		<MenuOutlet locale={editorialLocale} placement="shell.footer" />
	{/if}
{:else}
	<AppShell>{@render children()}</AppShell>
{/if}
{/snippet}

{#if maintenanceRoute}
	{@render children()}
{:else if blocked}
	<MaintenanceScreen />
{:else if !ready}
	<main class="auth-shell"><p role="status">{waiting}</p></main>
{:else if externalCallback}
	{@render content()}
{:else if PrivacyLayout}
	<PrivacyLayout scope="app" language={$uiLanguage ?? (typeof navigator === 'undefined' ? 'en' : navigator.language)} showFooter={publicRoute}>
		{@render content()}
	</PrivacyLayout>
{:else}
	{@render content()}
	{#if PrivacyRuntime}
		<PrivacyRuntime scope="app" language={$uiLanguage ?? (typeof navigator === 'undefined' ? 'en' : navigator.language)} />
	{/if}
{/if}
