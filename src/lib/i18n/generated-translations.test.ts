import { describe, expect, it } from 'vitest';
import { generatedTranslation, legacyAppSystemKey, lookupGeneratedDictionary } from './generated-translations';

describe('generated translations', () => {
	it('uses English for unknown or absent locales and keeps French regional locales', () => {
		expect(generatedTranslation('es-ES', 'app.system.dashboard.title')).toBe('My space');
		expect(generatedTranslation(null, 'app.system.dashboard.title')).toBe('My space');
		expect(generatedTranslation('fr_CA', 'app.system.dashboard.title')).toBe('Mon espace');
	});
	it('resolves nested keys and rejects unsupported values', () => {
		const dictionary = { auth: { signIn: 'Connexion', count: 5 } };
		expect(lookupGeneratedDictionary(dictionary, 'auth.signIn')).toBe('Connexion');
		expect(lookupGeneratedDictionary(dictionary, 'auth.count')).toBeNull();
		expect(lookupGeneratedDictionary(dictionary, 'auth.unknown')).toBeNull();
		expect(lookupGeneratedDictionary(dictionary, '../unsafe')).toBeNull();
	});
	it('does not require generated files to exist for an initial build', () => {
		expect(generatedTranslation('fr', 'nonexistent.testing')).toBeNull();
		expect(generatedTranslation('fr', 'app.system.missing')).toBeNull();
		expect(generatedTranslation('fr', 'app.system.dashboard.title')).toBe('Mon espace');
		expect(generatedTranslation('en', 'app.system.dashboard.loggedIn')).toBe('App session verified.');
		expect(legacyAppSystemKey('system.dashboard.title')).toBe('auth.dashboard');
		expect(legacyAppSystemKey('system.dashboard.loggedIn')).toBe('auth.loggedIn');
		expect(legacyAppSystemKey('system.other')).toBeNull();
	});
});
