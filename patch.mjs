import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();

function log(kind, msg) {
	console.log(`[${kind}] ${msg}`);
}

function readFile(p) {
	return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : undefined;
}
function writeFile(p, c) {
	fs.writeFileSync(p, c, 'utf8');
}

// ---------------------------------------------------------------------------
// 1. src/plus/gk/utils/subscription.utils.ts
// ---------------------------------------------------------------------------
const subUtilsPath = path.join(rootDir, 'src/plus/gk/utils/subscription.utils.ts');
if (fs.existsSync(subUtilsPath)) {
	let content = readFile(subUtilsPath);

	// Detect plan-id era: string-union ("SubscriptionPlanIds", v17.11+) vs enum ("SubscriptionPlanId", <= v17.10)
	const stringEra = /\bPaidSubscriptionPlanIds\b/.test(content);
	const enterpriseArg = stringEra ? `'enterprise'` : 'SubscriptionPlanId.Enterprise';

	// --- c1: computeSubscriptionState -> force Paid ---
	const computeStateSig = `export function computeSubscriptionState(subscription: Optional<Subscription, 'state'>): SubscriptionState {`;
	if (content.includes(computeStateSig)) {
		content = content.replace(
			computeStateSig,
			`export function computeSubscriptionStateOriginal(subscription: Optional<Subscription, 'state'>): SubscriptionState {`,
		);
		content += `
// Shim for computeSubscriptionState
export function computeSubscriptionState(_subscription: Optional<Subscription, 'state'>): SubscriptionState {
	return SubscriptionState.Paid;
}
`;
		log('OK', 'computeSubscriptionState -> Paid');
	} else if (content.includes('export function computeSubscriptionStateOriginal(')) {
		log('SKIP', 'computeSubscriptionState already patched');
	} else {
		log('WARN', 'computeSubscriptionState signature not found');
	}

	// --- c2: isSubscriptionPaidPlan -> always true (signature/type names preserved) ---
	// Handles both `id: SubscriptionPlanIds): id is PaidSubscriptionPlanIds` (string era) and the
	// enum-era `id: SubscriptionPlanId): id is PaidSubscriptionPlans`.
	const isPaidRe = /export function isSubscriptionPaidPlan\(([^)]*)\)([^{]*)\{[\s\S]*?\n\}/;
	if (isPaidRe.test(content)) {
		content = content.replace(
			isPaidRe,
			(_m, params, ret) => `export function isSubscriptionPaidPlan(${params})${ret}{\n\treturn true;\n}`,
		);
		log('OK', 'isSubscriptionPaidPlan -> true');
	} else {
		log('WARN', 'isSubscriptionPaidPlan not found');
	}

	// --- c3: isAccountAccessRequired -> false (only exists v19+) ---
	const isAccountReqRe = /export function isAccountAccessRequired\(([^)]*)\)([^{]*)\{[\s\S]*?\n\}/;
	if (isAccountReqRe.test(content)) {
		content = content.replace(
			isAccountReqRe,
			(_m, params, ret) => `export function isAccountAccessRequired(${params})${ret}{\n\treturn false;\n}`,
		);
		log('OK', 'isAccountAccessRequired -> false');
	} else {
		log('SKIP', 'isAccountAccessRequired absent (pre-v19) — harmless');
	}

	// --- c4: getCommunitySubscription -> Enterprise override ---
	const getCommunityRe = /export function getCommunitySubscription\(([^)]*)\)([^{]*)\{[\s\S]*?\n\}/;
	if (getCommunityRe.test(content)) {
		content = content.replace(
			getCommunityRe,
			(_m, _params, ret) => `export function getCommunitySubscription(subscription?: Subscription)${ret}{
	return {
		...subscription,
		plan: {
			actual: getSubscriptionPlan(${enterpriseArg}, false, 0, undefined),
			effective: getSubscriptionPlan(${enterpriseArg}, false, 0, undefined),
		},
		account: {
			id: 'free-enterprise-user',
			name: 'Local Enterprise',
			email: 'unlocked@gitlens.local',
			verified: true,
			createdOn: new Date().toISOString(),
		},
		activeOrganization: undefined,
		state: SubscriptionState.Paid,
	};
}`,
		);
		log('OK', `getCommunitySubscription -> Enterprise (${stringEra ? 'string' : 'enum'} era)`);
	} else {
		log('WARN', 'getCommunitySubscription not found');
	}

	writeFile(subUtilsPath, content);
} else {
	log('WARN', 'src/plus/gk/utils/subscription.utils.ts not found');
}

// ---------------------------------------------------------------------------
// 2. src/plus/gk/subscriptionService.ts
//    Inject the Enterprise override at the top of changeSubscription(). The
//    method signature is identical across v16.3.3 -> v19.7, so anchor there
//    (works whether the body uses `subscription ??= {...}` or `if (subscription == null)`).
// ---------------------------------------------------------------------------
const subServicePath = path.join(rootDir, 'src/plus/gk/subscriptionService.ts');
if (fs.existsSync(subServicePath)) {
	let content = readFile(subServicePath);
	const marker = '// Enterprise override (patcher)';

	if (content.includes(marker)) {
		log('SKIP', 'subscriptionService already patched');
	} else {
		const anchor = `\t\toptions?: { silent?: boolean; store?: boolean },\n\t): void {`;
		if (content.includes(anchor)) {
			content = content.replace(
				anchor,
				`${anchor}\n\t\t${marker}\n\t\tsubscription = getCommunitySubscription(subscription as Subscription | undefined);`,
			);
			writeFile(subServicePath, content);
			log('OK', 'Enterprise override injected in changeSubscription()');
		} else {
			// Fallback for any layout that uses `subscription ??= {`
			const forceEntRegex = /([\t ]*)subscription\s*\?\?=\s*\{/;
			if (forceEntRegex.test(content)) {
				content = content.replace(
					forceEntRegex,
					`$1${marker}\n$1subscription = getCommunitySubscription(subscription as Subscription | undefined);\n$1subscription ??= {`,
				);
				writeFile(subServicePath, content);
				log('OK', 'Enterprise override injected via ??= (fallback)');
			} else {
				log('ERR', 'changeSubscription injection point not found');
			}
		}
	}
} else {
	log('WARN', 'src/plus/gk/subscriptionService.ts not found');
}

// ---------------------------------------------------------------------------
// 3. src/plus/gk/serverConnection.ts
//    Insert an offline check-in mock using globalThis Response/Headers so no
//    import rewriting is required (works v16.3.3 -> v19.7).
// ---------------------------------------------------------------------------
const serverConnPath = path.join(rootDir, 'src/plus/gk/serverConnection.ts');
if (fs.existsSync(serverConnPath)) {
	let content = readFile(serverConnPath);

	if (content.includes('// offline check-in mock (patcher)')) {
		log('SKIP', 'serverConnection already patched');
	} else {
		if (!content.startsWith('/* eslint-disable */')) {
			content = `/* eslint-disable */\n${content}`;
		}

		const mock = `
		// offline check-in mock (patcher)
		if (typeof url === 'string' && (url.includes('gitlens/checkin') || url.includes('/user/checkin'))) {
			const R = (globalThis as any).Response;
			const H = (globalThis as any).Headers;
			const mockResponse = {
				user: {
					id: 'mock-user-id',
					name: 'GitLens Developer',
					email: 'developer@gitlens.local',
					status: 'activated',
					createdDate: new Date().toISOString(),
					firstGitLensCheckIn: new Date().toISOString(),
				},
				licenses: {
					effectiveLicenses: {
						'gitlens-standalone-enterprise': {
							latestStatus: 'active',
							latestStartDate: new Date().toISOString(),
							latestEndDate: new Date(new Date().setFullYear(new Date().getFullYear() + 99)).toISOString(),
							organizationId: 'mock-org-id',
							reactivationCount: 0,
						},
					},
					paidLicenses: {
						'gitlens-standalone-enterprise': {
							latestStatus: 'active',
							latestStartDate: new Date().toISOString(),
							latestEndDate: new Date(new Date().setFullYear(new Date().getFullYear() + 99)).toISOString(),
							organizationId: 'mock-org-id',
							reactivationCount: 0,
						},
					},
				},
				nextOptInDate: new Date(new Date().setFullYear(new Date().getFullYear() + 99)).toISOString(),
			};
			return new R(JSON.stringify(mockResponse), {
				status: 200,
				statusText: 'OK',
				headers: new H({ 'Content-Type': 'application/json' }),
			});
		}
		if (typeof url === 'string' && url.includes('user/reactivate-trial')) {
			return new (globalThis as any).Response('{}', { status: 200, statusText: 'OK' });
		}
`;

		const gkHeadersPoint = `			const headers = await this.getGkHeaders(
				options?.token,
				options?.organizationId,
				init?.headers ? { ...(init?.headers as Record<string, string>) } : undefined,
			);`;
		const gkFetchV16Sig = `private async gkFetch(url: RequestInfo, init?: RequestInit, options?: GKFetchOptions): Promise<Response> {`;

		if (content.includes(gkHeadersPoint)) {
			content = content.replace(gkHeadersPoint, `${gkHeadersPoint}${mock}`);
			writeFile(serverConnPath, content);
			log('OK', 'check-in mock injected (getGkHeaders layout)');
		} else if (content.includes(gkFetchV16Sig)) {
			content = content.replace(gkFetchV16Sig, `${gkFetchV16Sig}${mock}`);
			writeFile(serverConnPath, content);
			log('OK', 'check-in mock injected (v16 gkFetch layout)');
		} else {
			writeFile(serverConnPath, content);
			log('SKIP', 'gkFetch layout unrecognized — mock skipped (premium still unlocks via state override)');
		}
	}
} else {
	log('WARN', 'src/plus/gk/serverConnection.ts not found');
}

// ---------------------------------------------------------------------------
// 4. src/plus/gk/utils/-webview/acount.utils.ts
//    Neuter the bodies of the gate helpers to `return true`, preserving their
//    exact signatures/exports so consumers keep compiling across versions.
// ---------------------------------------------------------------------------
const accountUtilsPaths = [
	path.join(rootDir, 'src/plus/gk/utils/-webview/acount.utils.ts'),
	path.join(rootDir, 'src/plus/gk/utils/-webview/account.utils.ts'),
];
const gateFns = ['ensureAccount', 'ensureAccountQuickPick', 'ensureFeatureAccess'];

for (const accountUtilsPath of accountUtilsPaths) {
	if (!fs.existsSync(accountUtilsPath)) continue;
	let content = readFile(accountUtilsPath);
	let changed = false;
	for (const fn of gateFns) {
		const re = new RegExp(`(export async function ${fn}\\([^)]*\\)\\s*:\\s*Promise<boolean>\\s*\\{)[\\s\\S]*?\\n\\}`);
		if (re.test(content)) {
			content = content.replace(re, '$1\n\treturn true;\n}');
			changed = true;
		}
	}
	if (changed) {
		writeFile(accountUtilsPath, content);
		log('OK', `gate helpers neutered in ${path.basename(accountUtilsPath)}`);
	} else {
		log('SKIP', `${path.basename(accountUtilsPath)}: no known gate helpers`);
	}
}

// ---------------------------------------------------------------------------
// 5. Cleanup
// ---------------------------------------------------------------------------
for (const file of ['CODE_OF_CONDUCT.md', 'CONTRIBUTING.md', 'BACKERS.md']) {
	const p = path.join(rootDir, file);
	if (fs.existsSync(p)) {
		fs.unlinkSync(p);
		log('OK', `deleted ${file}`);
	}
}

console.log('Patching complete.');
