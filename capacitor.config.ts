import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = (process.env.CAPACITOR_SERVER_URL || 'https://svelte-apps.me').replace(/\/+$/, '');

let cleartext = false;
try {
	cleartext = new URL(serverUrl).protocol === 'http:';
} catch {
	// Invalid URL: keep cleartext off (Capacitor will surface the bad URL on sync/run).
	cleartext = false;
}

const config: CapacitorConfig = {
	appId: 'com.svelte.miniapps',
	appName: 'Svelte MiniApps',
	webDir: 'build',
	server: {
		// Production: load from the live SvelteKit server
		// Override with CAPACITOR_SERVER_URL env var for local dev
		url: serverUrl,
		androidScheme: 'https',
		// Only allow cleartext (http://) when the env URL is actually http://
		cleartext,
		// Keep OAuth/external auth flows inside the WebView instead of trapping them in the system browser
		allowNavigation: [
			'svelte-apps.me',
			'github.com',
			'accounts.google.com',
			'appleid.apple.com'
		]
	},
	android: {
		allowMixedContent: false
	}
};

export default config;
