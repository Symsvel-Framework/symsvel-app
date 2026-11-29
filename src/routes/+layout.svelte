<script lang="ts">
	import { provideProjectBrand } from '../lib/branding';
	import type { Component, Snippet } from 'svelte';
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
	const PrivacyRuntime = import.meta.glob<Component<{ scope: 'app' | 'front'; language?: string }>>(
		'../lib/modules/gdpr/Runtime.svelte',
		{ eager: true, import: 'default' }
	)['../lib/modules/gdpr/Runtime.svelte'];
	const externalCallback = $derived(isExternalAuthCallback(page.route.id ?? page.url.pathname));
	const publicRoute = $derived(isPublicAppRoute(page.route.id ?? page.url.pathname));
	const pageTitle = $derived(!['/login', '/dashboard', '/forgot-password', '/reset-password', '/verify-email'].includes(page.route.id ?? ''));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	{#if externalCallback}<meta name="referrer" content="no-referrer" />{/if}
	{#if pageTitle}<title>{$brandName} App</title>{/if}
</svelte:head>

{#snippet content()}
{#if publicRoute}
	{@render children()}
{:else}
	<AppShell>{@render children()}</AppShell>
{/if}
{/snippet}

{#if externalCallback}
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
