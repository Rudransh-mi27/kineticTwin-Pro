import { WorkoutSession } from '../models/WorkoutSession.js';

// POST /api/sessions
export const createSession = async (req, res, next) => {
  try {
    const {
      deviceId = null,
      exercise,
      durationSec,
      totalReps,
      baselineVelocity,
      fatigueDetected = false,
      fatigueAtRep = null,
      riskScore = 0,
      reps = [],
      alerts = [],
    } = req.body;

    // Auto-calculate avgVelocity and velocityDropPct if reps are provided
    const avgVelocity =
      reps.length > 0
        ? Number((reps.reduce((sum, r) => sum + r.velocity, 0) / reps.length).toFixed(2))
        : baselineVelocity;

    const minVelocity =
      reps.length > 0 ? Math.min(...reps.map((r) => r.velocity)) : baselineVelocity;

    const velocityDropPct =
      baselineVelocity > 0
        ? Math.max(0, Math.round(((baselineVelocity - minVelocity) / baselineVelocity) * 100))
        : 0;

    // Derive riskLevel from riskScore
    const riskLevel = riskScore >= 65 ? 'high' : riskScore >= 35 ? 'moderate' : 'low';

    // Build a clean summary string if not sent by frontend
    const summary =
      req.body.summary ||
      (fatigueDetected
        ? `Speed dropped ${velocityDropPct}%${fatigueAtRep ? ` by rep ${fatigueAtRep}` : ''}. Risk level: ${riskLevel}.`
        : `Completed ${totalReps} ${exercise} reps with steady velocity. Risk level: ${riskLevel}.`);

    const session = await WorkoutSession.create({
      deviceId: deviceId ? String(deviceId).trim() : null,
      exercise,
      durationSec,
      totalReps,
      baselineVelocity,
      avgVelocity,
      velocityDropPct,
      fatigueDetected,
      fatigueAtRep,
      riskScore,
      riskLevel,
      summary,
      alerts,
      reps,
    });

    return res.status(201).json({
      success: true,
      data: {
        id: session._id,
        createdAt: session.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/sessions
export const getSessions = async (req, res, next) => {
  try {
    const deviceId =
      typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';

    // Never return all users' sessions if deviceId is missing
    if (!deviceId) {
      return res.json({
        success: true,
        count: 0,
        data: [],
      });
    }

    const sessions = await WorkoutSession.find({ deviceId })
      .sort({ createdAt: -1 })
      .select('exercise totalReps riskScore fatigueDetected createdAt')
      .lean();

    const data = sessions.map((s) => ({
      id: s._id,
      exercise: s.exercise,
      totalReps: s.totalReps,
      riskScore: s.riskScore,
      fatigueDetected: s.fatigueDetected,
      createdAt: s.createdAt,
    }));

    return res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/sessions/:id/report
export const getSessionReport = async (req, res, next) => {
  try {
    const session = await WorkoutSession.findById(req.params.id).lean();

    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found',
      });
    }

    // Verify deviceId if provided in query string
    const queryDeviceId =
      typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';
    if (queryDeviceId && session.deviceId && session.deviceId !== queryDeviceId) {
      return res.status(404).json({
        success: false,
        error: 'Session not found',
      });
    }

    return res.json({
      success: true,
      data: {
        id: session._id,
        exercise: session.exercise,
        durationSec: session.durationSec,
        totalReps: session.totalReps,
        baselineVelocity: session.baselineVelocity,
        avgVelocity: session.avgVelocity,
        velocityDropPct: session.velocityDropPct,
        fatigueDetected: session.fatigueDetected,
        fatigueAtRep: session.fatigueAtRep,
        riskScore: session.riskScore,
        riskLevel: session.riskLevel,
        summary: session.summary,
        alerts: session.alerts,
        reps: session.reps,
        createdAt: session.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};
