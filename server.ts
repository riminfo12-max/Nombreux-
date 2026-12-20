import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const COMPANY_NAME = (process.env.WHATSAPP_COMPANY_NAME || 'cargo').trim() || 'cargo';
const SESSION_SECRET =
  process.env.CAPTAIN_SESSION_SECRET && process.env.CAPTAIN_SESSION_SECRET.length >= 16
    ? Buffer.from(process.env.CAPTAIN_SESSION_SECRET, 'utf8')
    : crypto.randomBytes(32);

interface OtpChallenge {
  salt: string;
  hashHex: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
}

interface RateWindow {
  timestamps: number[];
}

interface CaptainSessionPayload {
  phone: string;
  courierId: string;
  companyName: string;
  iat: number;
  exp: number;
}

const otpChallenges = new Map<string, OtpChallenge>();
const phoneRateLimits = new Map<string, RateWindow>();
const revokedTokens = new Set<string>();

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 30 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const MAX_VERIFY_ATTEMPTS = 5;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

// Voice Orders disk storage (keeps Firestore strictly free of audio blobs)
const VOICE_AUDIO_DIR = path.join('/tmp', 'cargo-voice-orders');
const MAX_VOICE_BYTES = 2 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
};

interface NouakchottArea {
  id: string;
  name: string;
  aliases: string[];
  lat: number;
  lng: number;
}

const NOUAKCHOTT_AREAS: NouakchottArea[] = [
  {
    id: 'tevragh_zeina',
    name: 'تفرغ زينة',
    aliases: ['تفرغ زينة', 'تفرغ زينه', 'تفرغ', 'tevragh', 'zeina', 'tvz'],
    lat: 18.1004,
    lng: -15.9906,
  },
  {
    id: 'ksar',
    name: 'لكصر',
    aliases: ['لكصر', 'القصر', 'قصر', 'ksar', 'al ksar'],
    lat: 18.0846,
    lng: -15.9675,
  },
  {
    id: 'city_center',
    name: 'وسط المدينة — سوق العاصمة',
    aliases: ['وسط المدينة', 'سوق العاصمة', 'السوق', 'المركزي', 'marche', 'capitale', 'centre ville'],
    lat: 18.0735,
    lng: -15.9582,
  },
  {
    id: 'teyarett',
    name: 'تيارت',
    aliases: ['تيارت', 'teyarett', 'تياريت'],
    lat: 18.1112,
    lng: -15.9324,
  },
  {
    id: 'dar_naim',
    name: 'دار النعيم',
    aliases: ['دار النعيم', 'النعيم', 'dar naim', 'naim'],
    lat: 18.1049,
    lng: -15.9016,
  },
  {
    id: 'toujounine',
    name: 'توجونين',
    aliases: ['توجونين', 'توجنين', 'toujounine', 'toujnin'],
    lat: 18.0789,
    lng: -15.8992,
  },
  {
    id: 'arafat',
    name: 'عرفات',
    aliases: ['عرفات', 'arafat', 'كارفور مدريد', 'مدريد', 'madrid', 'كارفور'],
    lat: 18.0467,
    lng: -15.9481,
  },
  {
    id: 'riyad',
    name: 'الرياض',
    aliases: ['الرياض', 'رياض', 'riyad', 'pk', 'pk8', 'pk9', 'pk10', 'pk11', 'pk12'],
    lat: 18.0069,
    lng: -15.9531,
  },
  {
    id: 'el_mina',
    name: 'الميناء',
    aliases: ['الميناء', 'ميناء', 'el mina', 'mina', 'بورت'],
    lat: 18.0558,
    lng: -15.9863,
  },
  {
    id: 'sebkha',
    name: 'السبخة',
    aliases: ['السبخة', 'سبخة', 'sebkha', 'سنكيم', '5eme', 'السوق الخامس'],
    lat: 18.0672,
    lng: -15.9951,
  },
  {
    id: 'old_airport',
    name: 'المطار القديم',
    aliases: ['المطار القديم', 'المطار', 'aeroport', 'ancien aeroport'],
    lat: 18.0972,
    lng: -15.9484,
  },
  {
    id: 'socogim',
    name: 'سوكوجيم',
    aliases: ['سوكوجيم', 'socogim', 'بلاس'],
    lat: 18.0815,
    lng: -15.9794,
  },
  {
    id: 'nouakchott_uni',
    name: 'الجامعة — مركب الجامعات',
    aliases: ['الجامعة', 'جامعة نواكشوط', 'universite', 'fac'],
    lat: 18.1489,
    lng: -15.9845,
  },
  {
    id: 'plage',
    name: 'الشاطئ — ميناء الصيد',
    aliases: ['الشاطئ', 'البحر', 'plage', 'peche', 'مرسى الصيد'],
    lat: 18.0849,
    lng: -16.0268,
  },
  {
    id: 'national_hospital',
    name: 'المستشفى الوطني',
    aliases: ['المستشفى الوطني', 'الوطني', 'الطب', 'hopital', 'chn'],
    lat: 18.0837,
    lng: -15.9844,
  },
];

function ensureVoiceAudioDir() {
  if (!fs.existsSync(VOICE_AUDIO_DIR)) {
    fs.mkdirSync(VOICE_AUDIO_DIR, { recursive: true });
  }
}

function normalizeSearchText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

function matchNouakchottArea(rawLabel: string): NouakchottArea | null {
  const normalized = normalizeSearchText(rawLabel);
  if (!normalized || normalized.length < 2) return null;

  for (const area of NOUAKCHOTT_AREAS) {
    if (normalizeSearchText(area.name) === normalized) return area;
    for (const alias of area.aliases) {
      const normAlias = normalizeSearchText(alias);
      if (normalized.includes(normAlias) || normAlias.includes(normalized)) {
        return area;
      }
    }
  }
  return null;
}

function sanitizeBaseAudioMime(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TO_EXT[base]) {
    return base === 'audio/mp3' ? 'audio/mpeg' : base === 'audio/m4a' || base === 'audio/x-m4a' ? 'audio/mp4' : base === 'audio/x-wav' ? 'audio/wav' : base;
  }
  return 'audio/webm';
}

function findStoredAudioFile(audioId: string): { filePath: string; mimeType: string } | null {
  if (!/^vo_[a-zA-Z0-9_-]{4,64}$/.test(audioId)) return null;
  ensureVoiceAudioDir();
  const extToMime: Record<string, string> = {
    webm: 'audio/webm',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
  };
  for (const [ext, mime] of Object.entries(extToMime)) {
    const candidate = path.resolve(VOICE_AUDIO_DIR, `${audioId}.${ext}`);
    if (!candidate.startsWith(path.resolve(VOICE_AUDIO_DIR) + path.sep)) continue;
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, mimeType: mime };
    }
  }
  return null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractVoiceErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/API_KEY|api key|401|403/i.test(msg)) {
    return 'تعذر الاتصال بخدمة تحليل الصوت بسبب إعدادات المفتاح على الخادم.';
  }
  if (/429|quota|rate limit/i.test(msg)) {
    return 'الخدمة الصوتية مزدحمة مؤقتاً؛ تم حفظ تسجيلك لإرساله للإدارة للتسعير الفوري.';
  }
  return 'تعذر تحليل التسجيل الصوتي تلقائياً الآن؛ تم حفظه لإرساله للإدارة للتسعير اليدوي.';
}

function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  let normalized = cleaned;
  if (normalized.startsWith('00')) {
    normalized = `+${normalized.slice(2)}`;
  } else if (!normalized.startsWith('+')) {
    // Local 8-digit Mauritanian number (e.g. 22123456 -> +22222123456)
    if (/^[0-9]{8}$/.test(normalized)) {
      normalized = `+222${normalized}`;
    } else if (/^222[0-9]{8}$/.test(normalized)) {
      normalized = `+${normalized}`;
    } else if (/^[1-9][0-9]{7,14}$/.test(normalized)) {
      normalized = `+${normalized}`;
    }
  }

  if (!/^\+[1-9][0-9]{7,14}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

function maskPhone(phone: string): string {
  if (phone.length <= 6) return phone;
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}

function hashOtp(otp: string, salt: string): string {
  return crypto.scryptSync(otp, salt, 32).toString('hex');
}

function signSessionToken(payload: CaptainSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string): CaptainSessionPayload | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as CaptainSessionPayload;
    if (
      !parsed ||
      typeof parsed.phone !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function sendWhatsAppOtp(
  phoneE164: string,
  otp: string
): Promise<{ deliveredLive: boolean; messageText: string }> {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const templateName = (process.env.WHATSAPP_OTP_TEMPLATE || '').trim();

  const messageText = `شركة ${COMPANY_NAME}: رمز التحقق الخاص بك لتسجيل الدخول إلى حساب الكابتن هو ${otp}. صالح لمدة 5 دقائق.`;

  if (!accessToken || !phoneNumberId) {
    return { deliveredLive: false, messageText };
  }

  const recipientDigits = phoneE164.replace(/^\+/, '');
  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;

  const body = templateName
    ? {
        messaging_product: 'whatsapp',
        to: recipientDigits,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'ar' },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: otp }],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: recipientDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: messageText,
        },
      };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `WhatsApp Cloud API delivery failed (${response.status}): ${errText.slice(0, 180)}`
    );
  }

  return { deliveredLive: true, messageText };
}

interface AuthedRequest extends Request {
  captainSession?: CaptainSessionPayload;
}

function requireCaptainAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'غير مصرح: يرجى تسجيل الدخول بحساب الكابتن.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ ok: false, error: 'انتهت صلاحية جلسة الكابتن أو الرمز غير صالح.' });
    return;
  }
  req.captainSession = payload;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // 1. Request WhatsApp OTP in company name "cargo"
  app.post('/api/captain/otp/request', async (req: Request, res: Response) => {
    const rawPhone = req.body?.phone;
    if (typeof rawPhone !== 'string') {
      res.status(400).json({ ok: false, error: 'رقم الهاتف مطلوب.' });
      return;
    }

    const phone = normalizePhone(rawPhone);
    if (!phone) {
      res.status(400).json({
        ok: false,
        error: 'صيغة رقم الواتساب غير صالحة. أدخل الرقم الموريتاني (8 أرقام) أو مع رمز الدولة.',
      });
      return;
    }

    const now = Date.now();
    const existingChallenge = otpChallenges.get(phone);
    if (existingChallenge && now - existingChallenge.createdAt < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - existingChallenge.createdAt)) / 1000);
      res.status(429).json({
        ok: false,
        error: `يرجى الانتظار ${waitSec} ثانية قبل طلب رمز تحقق جديد.`,
      });
      return;
    }

    const rate = phoneRateLimits.get(phone) || { timestamps: [] };
    rate.timestamps = rate.timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (rate.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
      res.status(429).json({
        ok: false,
        error: 'تم تجاوز الحد المسموح لطلبات رمز التحقق. حاول لاحقاً.',
      });
      return;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashOtp(otp, salt);

    try {
      const result = await sendWhatsAppOtp(phone, otp);
      rate.timestamps.push(now);
      phoneRateLimits.set(phone, rate);
      otpChallenges.set(phone, {
        salt,
        hashHex,
        expiresAt: now + OTP_TTL_MS,
        createdAt: now,
        attempts: 0,
      });

      res.json({
        ok: true,
        companyName: COMPANY_NAME,
        normalizedPhone: phone,
        maskedPhone: maskPhone(phone),
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        mode: result.deliveredLive ? 'whatsapp_live' : 'whatsapp_preview',
        ...(result.deliveredLive
          ? {}
          : {
              previewCode: otp,
              previewMessage: result.messageText,
            }),
      });
    } catch (err) {
      console.error('WhatsApp OTP send failed:', err);
      res.status(502).json({
        ok: false,
        error: 'تعذر إرسال رمز التحقق عبر واتساب حالياً. يرجى التحقق من إعدادات الإرسال.',
      });
    }
  });

  // 2. Verify WhatsApp OTP and issue signed Captain Bearer session token
  app.post('/api/captain/otp/verify', (req: Request, res: Response) => {
    const rawPhone = req.body?.phone;
    const rawCode = req.body?.code;
    const rawCourierId = req.body?.courierId;

    if (typeof rawPhone !== 'string' || typeof rawCode !== 'string') {
      res.status(400).json({ ok: false, error: 'رقم الهاتف ورمز التحقق مطلوبان.' });
      return;
    }

    const phone = normalizePhone(rawPhone);
    const code = rawCode.trim();
    if (!phone || !/^[0-9]{6}$/.test(code)) {
      res.status(400).json({
        ok: false,
        error: 'أدخل رمز تحقق صحيح مكون من 6 أرقام.',
      });
      return;
    }

    const challenge = otpChallenges.get(phone);
    if (!challenge) {
      res.status(400).json({
        ok: false,
        error: 'لا يوجد طلب تحقق نشط لهذا الرقم. اطلب رمزاً جديداً.',
      });
      return;
    }

    if (Date.now() > challenge.expiresAt) {
      otpChallenges.delete(phone);
      res.status(400).json({
        ok: false,
        error: 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.',
      });
      return;
    }

    if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpChallenges.delete(phone);
      res.status(429).json({
        ok: false,
        error: 'تم استنفاد محاولات الإدخال. يرجى طلب رمز تحقق جديد.',
      });
      return;
    }

    const candidateHex = hashOtp(code, challenge.salt);
    const expectedBuf = Buffer.from(challenge.hashHex, 'hex');
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    const matched =
      expectedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf);

    if (!matched) {
      challenge.attempts += 1;
      res.status(401).json({
        ok: false,
        error: `رمز التحقق غير صحيح (المحاولة ${challenge.attempts} من ${MAX_VERIFY_ATTEMPTS}).`,
      });
      return;
    }

    otpChallenges.delete(phone);

    const safeCourierId =
      typeof rawCourierId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(rawCourierId)
        ? rawCourierId
        : '';

    const now = Date.now();
    const sessionPayload: CaptainSessionPayload = {
      phone,
      courierId: safeCourierId,
      companyName: COMPANY_NAME,
      iat: now,
      exp: now + SESSION_TTL_MS,
    };
    const token = signSessionToken(sessionPayload);

    res.json({
      ok: true,
      token,
      phone,
      courierId: safeCourierId,
      companyName: COMPANY_NAME,
      expiresAt: sessionPayload.exp,
    });
  });

  // 3. Verify active Captain session
  app.get('/api/captain/me', requireCaptainAuth, (req: AuthedRequest, res: Response) => {
    res.json({
      ok: true,
      session: req.captainSession,
    });
  });

  // 4. Logout & revoke current Captain session token
  app.post('/api/captain/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token) revokedTokens.add(token);
    }
    res.json({ ok: true });
  });

  // 5. Analyze Customer Voice Order (Server-side Gemini + disk audio storage)
  app.post(
    '/api/voice-orders/analyze',
    express.json({ limit: '4mb' }),
    async (req: Request, res: Response) => {
      try {
        const rawAudio = req.body?.audioBase64;
        const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
        const rawDuration = Number(req.body?.durationSec ?? 0);
        const fallbackPickup = req.body?.fallbackPickup as
          | { name?: unknown; lat?: unknown; lng?: unknown }
          | undefined;
        const fallbackDropoff = req.body?.fallbackDropoff as
          | { name?: unknown; lat?: unknown; lng?: unknown }
          | undefined;

        if (typeof rawAudio !== 'string' || !rawAudio.trim()) {
          res.status(400).json({ ok: false, error: 'التسجيل الصوتي فارغ أو غير صالح.' });
          return;
        }

        const base64Clean = rawAudio.includes(',')
          ? rawAudio.split(',').pop()?.trim() ?? ''
          : rawAudio.trim();

        if (!base64Clean || !/^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
          res.status(400).json({ ok: false, error: 'تنسيق الملف الصوتي غير مدعوم.' });
          return;
        }

        const audioBuffer = Buffer.from(base64Clean, 'base64');
        if (audioBuffer.length < 128) {
          res.status(400).json({ ok: false, error: 'التسجيل الصوتي قصير جداً، حاول التسجيل مرة أخرى.' });
          return;
        }
        if (audioBuffer.length > MAX_VOICE_BYTES) {
          res.status(413).json({
            ok: false,
            error: 'حجم الرسالة الصوتية كبير جداً (الحد الأقصى 2 ميجابايت).',
          });
          return;
        }

        const safeMime = sanitizeBaseAudioMime(rawMime);
        const ext = ALLOWED_AUDIO_MIME_TO_EXT[safeMime] || 'webm';
        const durationSec = Number.isFinite(rawDuration)
          ? Math.max(1, Math.min(60, Math.round(rawDuration)))
          : 5;

        const audioId = `vo_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
        ensureVoiceAudioDir();
        const filePath = path.resolve(VOICE_AUDIO_DIR, `${audioId}.${ext}`);
        if (!filePath.startsWith(path.resolve(VOICE_AUDIO_DIR) + path.sep)) {
          res.status(400).json({ ok: false, error: 'مسار غير صالح لحفظ التسجيل.' });
          return;
        }
        fs.writeFileSync(filePath, audioBuffer);
        const audioUrl = `/api/voice-orders/audio/${audioId}`;

        const safeFallbackPickup = {
          name:
            typeof fallbackPickup?.name === 'string' && fallbackPickup.name.trim()
              ? fallbackPickup.name.trim().slice(0, 120)
              : 'نواكشوط — وسط المدينة',
          lat:
            typeof fallbackPickup?.lat === 'number' && Number.isFinite(fallbackPickup.lat)
              ? fallbackPickup.lat
              : 18.0735,
          lng:
            typeof fallbackPickup?.lng === 'number' && Number.isFinite(fallbackPickup.lng)
              ? fallbackPickup.lng
              : -15.9582,
        };
        const safeFallbackDropoff = {
          name:
            typeof fallbackDropoff?.name === 'string' && fallbackDropoff.name.trim()
              ? fallbackDropoff.name.trim().slice(0, 120)
              : 'نواكشوط — لكصر',
          lat:
            typeof fallbackDropoff?.lat === 'number' && Number.isFinite(fallbackDropoff.lat)
              ? fallbackDropoff.lat
              : 18.0846,
          lng:
            typeof fallbackDropoff?.lng === 'number' && Number.isFinite(fallbackDropoff.lng)
              ? fallbackDropoff.lng
              : -15.9675,
        };

        const ai = getGeminiClient();
        if (!ai) {
          res.json({
            ok: true,
            audioId,
            audioUrl,
            mimeType: safeMime,
            durationSec,
            analysisOk: false,
            analysisError:
              'مفتاح تحليل الصوت (GEMINI_API_KEY) غير مفعّل على الخادم حالياً. تم حفظ رسالتك الصوتية ويمكنك إرسالها للإدارة لتحديد السعر مباشرة.',
            transcript: '',
            pickup: { ...safeFallbackPickup, matchedFromVoice: false },
            dropoff: { ...safeFallbackDropoff, matchedFromVoice: false },
            serviceType: 'express',
            vehicleType: 'motorcycle',
            packageNotes: '',
          });
          return;
        }

        const areasCatalogText = NOUAKCHOTT_AREAS.map((a) => `- ${a.name}`).join('\n');
        const prompt = `أنت مساعد ذكي لمنصة توصيل داخل مدينة نواكشوط (موريتانيا).
استمع للرسالة الصوتية من الزبون (قد تكون بالعربية الفصحى أو الحسانية الموريتانية أو الفرنسية أو مزيجاً بينها).
استخرج البيانات التالية بدقة بصيغة JSON فقط:
1. transcript: تفريغ نصي دقيق لما قاله الزبون.
2. pickupArea: اسم حي/نقطة الاستلام (إن ذُكرت)، وفضّل الاسم الأقرب من القائمة التالية إن انطبق.
3. dropoffArea: اسم حي/نقطة التسليم (إن ذُكرت)، وفضّل الاسم الأقرب من القائمة التالية إن انطبق.
4. serviceType: اختر واحدة من: express (طرد عادي/سريع)، documents (مستندات/أوراق/عقود)، errands (مشتريات/متجر/مطعم/بقالة)، cold (مبرد/حلويات/أدوية).
5. vehicleType: اختر واحدة من: motorcycle (افتراضي للطرود الصغيرة والوثائق والمطاعم)، sedan (صناديق متوسطة/أغراض حساسة)، van (شحنة كبيرة أو مبردة).
6. packageNotes: وصف مختصر للشحنة أو التعليمات الإضافية إن ذُكرت.
إذا لم يُذكر حي معين اترك pickupArea أو dropoffArea نصاً فارغاً "".

قائمة أحياء نواكشوط المعروفة:
${areasCatalogText}`;

        try {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            input: [
              {
                type: 'audio',
                mime_type: safeMime,
                data: audioBuffer.toString('base64'),
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  transcript: { type: 'string' },
                  pickupArea: { type: 'string' },
                  dropoffArea: { type: 'string' },
                  serviceType: {
                    type: 'string',
                    enum: ['express', 'documents', 'errands', 'cold'],
                  },
                  vehicleType: {
                    type: 'string',
                    enum: ['motorcycle', 'sedan', 'van'],
                  },
                  packageNotes: { type: 'string' },
                },
                required: [
                  'transcript',
                  'pickupArea',
                  'dropoffArea',
                  'serviceType',
                  'vehicleType',
                  'packageNotes',
                ],
              },
            },
            store: false,
          });

          const rawText = interaction.output_text || '';
          const parsed = JSON.parse(rawText) as {
            transcript?: unknown;
            pickupArea?: unknown;
            dropoffArea?: unknown;
            serviceType?: unknown;
            vehicleType?: unknown;
            packageNotes?: unknown;
          };

          const transcript =
            typeof parsed.transcript === 'string'
              ? parsed.transcript.trim().slice(0, 1000)
              : '';
          const rawPickupArea =
            typeof parsed.pickupArea === 'string' ? parsed.pickupArea.trim() : '';
          const rawDropoffArea =
            typeof parsed.dropoffArea === 'string' ? parsed.dropoffArea.trim() : '';

          const matchedPickup = matchNouakchottArea(rawPickupArea);
          const matchedDropoff = matchNouakchottArea(rawDropoffArea);

          const validServiceTypes = ['express', 'documents', 'errands', 'cold'];
          const serviceType =
            typeof parsed.serviceType === 'string' &&
            validServiceTypes.includes(parsed.serviceType)
              ? parsed.serviceType
              : 'express';

          const validVehicles = ['motorcycle', 'sedan', 'van'];
          const vehicleType =
            typeof parsed.vehicleType === 'string' &&
            validVehicles.includes(parsed.vehicleType)
              ? parsed.vehicleType
              : 'motorcycle';

          const packageNotes =
            typeof parsed.packageNotes === 'string'
              ? parsed.packageNotes.trim().slice(0, 300)
              : '';

          res.json({
            ok: true,
            audioId,
            audioUrl,
            mimeType: safeMime,
            durationSec,
            analysisOk: true,
            transcript,
            pickup: matchedPickup
              ? {
                  name: `نواكشوط — ${matchedPickup.name}`,
                  lat: matchedPickup.lat,
                  lng: matchedPickup.lng,
                  matchedFromVoice: true,
                }
              : {
                  ...safeFallbackPickup,
                  name: rawPickupArea
                    ? `${safeFallbackPickup.name} (${rawPickupArea.slice(0, 50)})`
                    : safeFallbackPickup.name,
                  matchedFromVoice: false,
                },
            dropoff: matchedDropoff
              ? {
                  name: `نواكشوط — ${matchedDropoff.name}`,
                  lat: matchedDropoff.lat,
                  lng: matchedDropoff.lng,
                  matchedFromVoice: true,
                }
              : {
                  ...safeFallbackDropoff,
                  name: rawDropoffArea
                    ? `${safeFallbackDropoff.name} (${rawDropoffArea.slice(0, 50)})`
                    : safeFallbackDropoff.name,
                  matchedFromVoice: false,
                },
            serviceType,
            vehicleType,
            packageNotes,
          });
        } catch (aiErr) {
          console.error('Gemini voice analysis error:', aiErr);
          res.json({
            ok: true,
            audioId,
            audioUrl,
            mimeType: safeMime,
            durationSec,
            analysisOk: false,
            analysisError: extractVoiceErrorMessage(aiErr),
            transcript: '',
            pickup: { ...safeFallbackPickup, matchedFromVoice: false },
            dropoff: { ...safeFallbackDropoff, matchedFromVoice: false },
            serviceType: 'express',
            vehicleType: 'motorcycle',
            packageNotes: '',
          });
        }
      } catch (err) {
        console.error('Voice order upload failed:', err);
        res.status(500).json({
          ok: false,
          error: 'تعذر حفظ الرسالة الصوتية حالياً. يرجى المحاولة مرة أخرى.',
        });
      }
    }
  );

  // 6. Stream Stored Customer Voice Note (with HTTP Range support for audio controls)
  app.get('/api/voice-orders/audio/:audioId', (req: Request, res: Response) => {
    const audioId = String(req.params.audioId || '').trim();
    const found = findStoredAudioFile(audioId);
    if (!found) {
      res.status(404).json({ ok: false, error: 'التسجيل الصوتي غير موجود أو انتهت صلاحيته.' });
      return;
    }

    const stat = fs.statSync(found.filePath);
    const total = stat.size;
    res.setHeader('Content-Type', found.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : total - 1;
        if (start >= 0 && end >= start && end < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(found.filePath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(found.filePath).pipe(res);
  });

  // Ensure web manifest always declares UTF-8 charset so Arabic name/short_name validate properly
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/manifest.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    next();
  });

  // Mount Vite middleware in development or serve production build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*splat', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
