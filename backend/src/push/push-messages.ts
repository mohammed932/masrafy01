/**
 * v37.12.0 — what a push says, in both languages. The server writes the text because a push is
 * shown by the phone's OS, not by the app: a killed app never gets to translate it. Each device
 * is written to in the language it registered with.
 */

export type PushLocale = 'ar' | 'en';

export interface PushText {
  title: string;
  body: string;
}

export type PushContent = Record<PushLocale, PushText>;

/** What the app does when the push is tapped — carried as `data.type`. */
export enum PushType {
  APPLICATION_STATUS = 'application_status',
  SUPPORT_RESOLVED = 'support_resolved',
  BUSINESS_LEAD_STATUS = 'business_lead_status',
  ACCOUNT_REACTIVATED = 'account_reactivated',
  TEST = 'test',
}

export function pushLocaleOf(locale: string): PushLocale {
  return locale.toLowerCase().startsWith('en') ? 'en' : 'ar';
}

export const TEST_PUSH: PushContent = {
  ar: { title: 'إشعار تجريبي من مصرفي', body: 'الإشعارات تعمل على هذا الجهاز.' },
  en: {
    title: 'Test notification from Masrafy',
    body: 'Notifications are working on this device.',
  },
};

/**
 * The application's lead status as the team moves it (`application.leadStatus`). `pending` is
 * where every application starts — moving one BACK to it tells the customer nothing, so it has
 * no push.
 */
export const APPLICATION_STATUS_PUSH: Readonly<Record<string, PushContent>> = {
  in_progress: {
    ar: {
      title: 'طلبك قيد المراجعة',
      body: 'بدأ فريق مصرفي العمل على طلب التمويل الخاص بك.',
    },
    en: {
      title: 'Your application is being reviewed',
      body: 'The Masrafy team has started working on your loan request.',
    },
  },
  done: {
    ar: {
      title: 'اكتمل طلبك',
      body: 'انتهت معالجة طلب التمويل الخاص بك. افتح التطبيق لمعرفة التفاصيل.',
    },
    en: {
      title: 'Your application is complete',
      body: 'Your loan request has been processed. Open the app for the details.',
    },
  },
  cancelled: {
    ar: {
      title: 'تم إلغاء طلبك',
      body: 'تم إلغاء طلب التمويل الخاص بك. تواصل معنا إن كان لديك أي سؤال.',
    },
    en: {
      title: 'Your application was cancelled',
      body: 'Your loan request was cancelled. Contact us if you have any questions.',
    },
  },
};

/** Support → a request marked resolved by staff. */
export const SUPPORT_RESOLVED_PUSH: PushContent = {
  ar: {
    title: 'تم حل طلب الدعم الخاص بك',
    body: 'أغلق فريق مصرفي طلب الدعم الخاص بك. تواصل معنا إن احتجت أي مساعدة أخرى.',
  },
  en: {
    title: 'Your support request was resolved',
    body: 'The Masrafy team has closed your support request. Contact us if you need anything else.',
  },
};

/**
 * Business leads → the team moved the company's request (`business_lead.status`). `new` is
 * where every lead starts — moving one back to it has no push.
 */
export const BUSINESS_LEAD_STATUS_PUSH: Readonly<Record<string, PushContent>> = {
  contacted: {
    ar: {
      title: 'فريقنا يتابع طلب تمويل شركتك',
      body: 'يعمل فريق مصرفي على طلب تمويل شركتك وسيتواصل معك.',
    },
    en: {
      title: 'Our team is on your business loan request',
      body: 'The Masrafy team is working on your business loan request and will be in touch.',
    },
  },
  closed: {
    ar: {
      title: 'تم إغلاق طلب تمويل شركتك',
      body: 'أغلق فريق مصرفي طلب تمويل شركتك. تواصل معنا إن كان لديك أي سؤال.',
    },
    en: {
      title: 'Your business loan request was closed',
      body: 'The Masrafy team has closed your business loan request. Contact us if you have any questions.',
    },
  },
};

/** Customers → a blocked account reactivated by a super admin. (Deactivating is silent.) */
export const ACCOUNT_REACTIVATED_PUSH: PushContent = {
  ar: { title: 'تم تفعيل حسابك مجدداً', body: 'يمكنك تسجيل الدخول إلى مصرفي مرة أخرى.' },
  en: { title: 'Your Masrafy account is active again', body: 'You can sign in to Masrafy again.' },
};
