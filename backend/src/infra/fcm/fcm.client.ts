import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JWT } from 'google-auth-library';

/** One push to one install. `data` values must be strings (FCM's rule). */
export interface FcmMessage {
  token: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

/**
 * What became of one send:
 * - `sent` — Firebase accepted it.
 * - `dead_token` — Firebase says the token will never work again (app uninstalled, token
 *   rotated or deleted, or minted by another Firebase project): the caller deletes the row.
 * - `failed` — anything else (network, quota, a bad payload): the token is kept.
 */
export type FcmSendOutcome = 'sent' | 'dead_token' | 'failed';

/** Android notification channel the app creates on start (`PushNotificationService`). */
export const FCM_ANDROID_CHANNEL_ID = 'masrafy_default';

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const SEND_TIMEOUT_MS = 10_000;

interface ServiceAccountKey {
  project_id: string;
  client_email: string;
  private_key: string;
}

interface FcmErrorBody {
  error?: {
    status?: string;
    message?: string;
    details?: Array<{ '@type'?: string; errorCode?: string }>;
  };
}

/**
 * Firebase Cloud Messaging over the HTTP v1 API (v37.12.0).
 *
 * Signs in as the project's service account with `google-auth-library` (already used for
 * Google sign-in, so no Firebase Admin SDK), caches the OAuth access token until it nears
 * expiry, and sends one message per call — FCM v1 has no multicast; a customer has a handful
 * of devices at most.
 *
 * Unconfigured (no key in the env) it is OFF, not broken: `isEnabled` is false and `send`
 * returns `failed` without a request, so a developer without the key runs everything else.
 * A key that does not parse fails the BOOT — a typo'd path in production must not silently
 * turn every push off.
 *
 * Never logs a token, a title or a body (Principle VI) — status codes and FCM error codes only.
 */
@Injectable()
export class FcmClient {
  private readonly logger = new Logger(FcmClient.name);
  private readonly key: ServiceAccountKey | null;
  private readonly jwt: JWT | null;

  constructor(config: ConfigService) {
    this.key = loadKey(
      config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH') ?? '',
      config.get<string>('FIREBASE_SERVICE_ACCOUNT_BASE64') ?? '',
    );
    this.jwt = this.key
      ? new JWT({ email: this.key.client_email, key: this.key.private_key, scopes: [FCM_SCOPE] })
      : null;
    if (this.key) {
      this.logger.log({ msg: 'fcm_enabled', projectId: this.key.project_id });
    } else {
      this.logger.warn({ msg: 'fcm_disabled', reason: 'no FIREBASE_SERVICE_ACCOUNT_* set' });
    }
  }

  get isEnabled(): boolean {
    return this.key !== null;
  }

  async send(message: FcmMessage): Promise<FcmSendOutcome> {
    if (!this.key || !this.jwt) return 'failed';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    try {
      const { token: accessToken } = await this.jwt.getAccessToken();
      if (!accessToken) {
        this.logger.error({ msg: 'fcm_no_access_token' });
        return 'failed';
      }
      const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${this.key.project_id}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message: toV1(message) }),
          signal: controller.signal,
        },
      );
      if (res.ok) return 'sent';

      const body = (await res.json().catch(() => ({}))) as FcmErrorBody;
      const errorCode = fcmErrorCode(body);
      if (isDeadToken(res.status, errorCode, body.error?.message)) return 'dead_token';
      this.logger.warn({ msg: 'fcm_send_failed', status: res.status, errorCode });
      return 'failed';
    } catch (err) {
      this.logger.warn({
        msg: 'fcm_send_error',
        err: err instanceof Error ? err.name + ': ' + err.message : String(err),
      });
      return 'failed';
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The v1 message: a visible notification + the routing data, loud on both platforms. */
function toV1(m: FcmMessage): Record<string, unknown> {
  return {
    token: m.token,
    notification: { title: m.title, body: m.body },
    data: m.data,
    android: {
      priority: 'HIGH',
      notification: { channel_id: FCM_ANDROID_CHANNEL_ID, sound: 'default' },
    },
    apns: {
      headers: { 'apns-priority': '10' },
      payload: { aps: { sound: 'default' } },
    },
  };
}

function fcmErrorCode(body: FcmErrorBody): string | null {
  for (const d of body.error?.details ?? []) {
    if (d['@type']?.endsWith('google.firebase.fcm.v1.FcmError') && d.errorCode) {
      return d.errorCode;
    }
  }
  return body.error?.status ?? null;
}

/**
 * A token Firebase will never deliver to again. `INVALID_ARGUMENT` is dead ONLY when the
 * message blames the token: the same code also means a malformed payload, and reading that as
 * "dead" would wipe every device the customer has over a bug of ours.
 */
function isDeadToken(status: number, errorCode: string | null, message?: string): boolean {
  if (errorCode === 'UNREGISTERED' || errorCode === 'SENDER_ID_MISMATCH') return true;
  if (status === 404) return true;
  return errorCode === 'INVALID_ARGUMENT' && /registration token/iu.test(message ?? '');
}

function loadKey(path: string, base64: string): ServiceAccountKey | null {
  let raw: string | null = null;
  if (path.trim()) {
    raw = readFileSync(resolve(process.cwd(), path.trim()), 'utf8');
  } else if (base64.trim()) {
    raw = Buffer.from(base64.trim(), 'base64').toString('utf8');
  }
  if (raw === null) return null;

  const parsed = JSON.parse(raw) as Partial<ServiceAccountKey>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(
      'Environment validation failed:\n  - FIREBASE_SERVICE_ACCOUNT_*: not a service-account key (project_id / client_email / private_key missing)',
    );
  }
  return {
    project_id: parsed.project_id,
    client_email: parsed.client_email,
    private_key: parsed.private_key,
  };
}
