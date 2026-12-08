<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import type { Path } from '$app/types';
  import { currentApp, logoutApp } from '../api/session';
  import { getProjectBrand } from '../branding';
  import type { Component, Snippet } from 'svelte';
  let { children }: { children: Snippet } = $props();
  import { uiLanguage } from '../api/locales';
  import { authLabels } from '../i18n/auth';
  import { generatedTranslation } from '../i18n/generated-translations';
  import { menuLocale } from '../menu-locale';

  // Optional Users-owned presentation, following the native exact-glob
  // assembly convention. No business API or document handling in the host.
  const AccountAvatar = import.meta.glob<Component<{ language: string; userId: number }>>(
    '../modules/users/AccountAvatar.svelte', { eager: true, import: 'default' }
  )['../modules/users/AccountAvatar.svelte'];

  const MenuOutlet = import.meta.glob<Component<{locale:string;placement:string;actorId:number}>>(
    '../modules/menus/AuthenticatedMenuOutlet.svelte',{eager:true,import:'default'}
  )['../modules/menus/AuthenticatedMenuOutlet.svelte'];

  const brandName = getProjectBrand();
  let ready = $state(false);
  let userId = $state<number | null>(null);
  const language = $derived($uiLanguage ?? (typeof navigator === 'undefined' ? 'en' : navigator.language));
  const t = $derived(authLabels(language));
  const editorialLocale = $derived(menuLocale(language));
  // Host-only dashboard copy belongs to App.system, not to Auth.
  const host = $derived({
    dashboard: generatedTranslation(language, 'app.system.dashboard.title') ?? t.dashboard,
    profile: generatedTranslation(language, 'app.users.profile.title') ?? (language.toLowerCase().startsWith('fr') ? 'Mon profil' : 'My profile')
  });

  onMount(() => {
    let mounted = true;
    void currentApp().then((identity) => {
      if (!mounted) return;
      if (!identity) {
        void goto(resolve('/login'), { replaceState: true });
        return;
      }
      userId = identity.id;
      ready = true;
    });
    return () => { mounted = false; };
  });

  async function logout(): Promise<void> {
    ready = false;
    await logoutApp();
    await goto(resolve('/login'), { replaceState: true });
  }
</script>

{#if ready && userId !== null}
  <div class="bo-shell" data-app-shell>
    <aside class="bo-sidebar">
      <div class="bo-brand">{$brandName} App</div>
      <nav><a href={resolve('/dashboard')}>{host.dashboard}</a></nav>
      {#if MenuOutlet}
        <MenuOutlet locale={editorialLocale} placement="shell.sidebar" actorId={userId}/>
      {/if}
    </aside>
    <div class="bo-main">
      <header class="bo-topbar">
        <span>{host.dashboard} #{userId}</span>
        {#if MenuOutlet}
          <MenuOutlet locale={editorialLocale} placement="shell.main" actorId={userId}/>
        {/if}
        <div class="app-account-actions">
          <a href={resolve('/profile' as Path)}>
            {#if AccountAvatar && userId !== null}
              {#key userId}
                <AccountAvatar language={language} {userId} />
              {/key}
            {/if}
            {host.profile}
          </a>
          <button type="button" onclick={logout}>{t.signOut}</button>
        </div>
      </header>
      <main class="bo-content">{@render children()}</main>
      {#if MenuOutlet}
        <MenuOutlet locale={editorialLocale} placement="shell.footer" actorId={userId}/>
      {/if}
    </div>
  </div>
{:else}
  <main class="auth-shell"><p role="status">{t.verifyingSession}</p></main>
{/if}

<style>
  .app-account-actions { display: flex; align-items: center; gap: 16px; }
  .app-account-actions a { display: inline-flex; align-items: center; gap: 8px; color: inherit; text-decoration: underline; text-underline-offset: 3px; }
</style>
