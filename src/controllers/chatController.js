import { WorkoutSession } from '../models/WorkoutSession.js';

const MAX_MESSAGE_LENGTH = 1000;
const MAX_HISTORY_ITEMS = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 20;

// Lightweight in-memory rate limiter (per IP + optional deviceId)
const rateLimitStore = new Map();

function isRateLimited(key) {
  const now = Date.now();
  const entry = rateLimitStore.get(key);

  if (!entry || now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(key, { count: 1, windowStart: now });
    return false;
  }

  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }

  entry.count += 1;
  return false;
}

// Periodically clean stale rate-limit keys so memory doesn't grow
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore.entries()) {
    if (now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
      rateLimitStore.delete(key);
    }
  }
}, RATE_LIMIT_WINDOW_MS).unref?.();

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];

  return history
    .filter(
      (item) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        item.content.trim().length > 0
    )
    .slice(-MAX_HISTORY_ITEMS)
    .map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content.trim().slice(0, MAX_MESSAGE_LENGTH) }],
    }));
}

function buildWorkoutContextSummary(sessions) {
  if (!sessions.length) return '';

  const lines = sessions.map((s, idx) => {
    const date = s.createdAt ? new Date(s.createdAt).toISOString().slice(0, 10) : 'unknown date';
    const fatigueText = s.fatigueDetected
      ? `fatigue detected${s.fatigueAtRep ? ` at rep ${s.fatigueAtRep}` : ''}`
      : 'no fatigue detected';
    const alertCount = Array.isArray(s.alerts) ? s.alerts.length : 0;
    const alertTypes =
      alertCount > 0
        ? [...new Set(s.alerts.map((a) => a.type).filter(Boolean))].join(', ')
        : 'none';

    return `${idx + 1}. [${date}] ${s.exercise}: ${s.totalReps} reps in ${s.durationSec}s, baseline velocity ${s.baselineVelocity}, risk score ${s.riskScore}/100, ${fatigueText}, alerts (${alertCount}): ${alertTypes}.`;
  });

  return `\n\nRecent workout sessions for this user's device (most recent first):\n${lines.join('\n')}\nUse these numbers when the user asks about their performance, fatigue trend, or posture alerts.`;
}

function buildSystemInstruction(workoutContext) {
  return `You are Kinetic AI Coach, a helpful, concise personal fitness and form coach inside KineticTwin Pro.
KineticTwin Pro tracks exercises including squat, pushup, deadlift, and bicepCurl using computer vision, measuring movement velocity, fatigue drop, and posture alerts (such as back tilt and knee valgus).

Guidelines:
- Match the user's language naturally: if they write in Hinglish or Hindi, reply in natural Hinglish; otherwise reply in English.
- Keep replies short, practical, and easy to read. Use bullet points when helpful.
- Give general fitness, technique, recovery, and form guidance only—never provide medical diagnoses, prescribe treatments, or handle injury rehabilitation. If someone mentions severe pain or injury, advise them to consult a qualified healthcare professional.${workoutContext}`;
}

// POST /api/chat
export const chatWithCoach = async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      return res.status(503).json({
        success: false,
        error: 'AI Coach is temporarily unavailable. Please try again later.',
      });
    }

    const { message, history, deviceId } = req.body || {};

    if (typeof message !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Message is required and must be a string.',
      });
    }

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return res.status(400).json({
        success: false,
        error: 'Message cannot be empty.',
      });
    }

    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        success: false,
        error: `Message must not exceed ${MAX_MESSAGE_LENGTH} characters.`,
      });
    }

    const cleanDeviceId =
      typeof deviceId === 'string' && deviceId.trim().length > 0 ? deviceId.trim() : null;

    // Rate limit key: IP + deviceId (if provided)
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const rateKey = cleanDeviceId ? `${clientIp}:${cleanDeviceId}` : clientIp;
    if (isRateLimited(rateKey)) {
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please wait a minute and try again.',
      });
    }

    // Optional personalized workout context (strictly isolated by deviceId)
    let workoutContext = '';
    if (cleanDeviceId) {
      const recentSessions = await WorkoutSession.find({ deviceId: cleanDeviceId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          'exercise totalReps durationSec baselineVelocity fatigueDetected fatigueAtRep riskScore alerts createdAt'
        )
        .lean();

      workoutContext = buildWorkoutContextSummary(recentSessions);
    }

    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const contents = [
      ...sanitizeHistory(history),
      {
        role: 'user',
        parts: [{ text: trimmedMessage }],
      },
    ];

    const geminiResponse = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(workoutContext) }],
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      }),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text().catch(() => 'No error body');
      console.error(`[chatController] Gemini API error (${geminiResponse.status}):`, errorText);
      return res.status(502).json({
        success: false,
        error: 'AI Coach could not generate a response right now. Please try again.',
      });
    }

    const data = await geminiResponse.json();
    const reply = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('')
      .trim();

    if (!reply) {
      console.error('[chatController] Empty Gemini response payload:', JSON.stringify(data));
      return res.status(502).json({
        success: false,
        error: 'AI Coach returned an empty response. Please try again.',
      });
    }

    return res.status(200).json({
      success: true,
      reply,
    });
  } catch (err) {
    console.error('[chatController] Unexpected error:', err);
    return res.status(500).json({
      success: false,
      error: 'Something went wrong while contacting the AI Coach.',
    });
  }
};
