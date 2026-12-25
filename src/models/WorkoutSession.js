import mongoose from 'mongoose';

const repSchema = new mongoose.Schema(
  {
    repNumber: { type: Number, required: true },
    minKneeAngle: { type: Number },
    maxBackTilt: { type: Number },
    eccentricSec: { type: Number, required: true },
    concentricSec: { type: Number, required: true },
    velocity: { type: Number, required: true },
    status: {
      type: String,
      enum: ['safe', 'warning', 'danger'],
      default: 'safe',
    },
    alert: { type: String, default: null },
  },
  { _id: false }
);

const alertSchema = new mongoose.Schema(
  {
    repNumber: { type: Number, required: true },
    type: {
      type: String,
      enum: ['back_tilt', 'knee_valgus', 'fatigue_drop'],
      required: true,
    },
    message: { type: String, required: true },
  },
  { _id: false }
);

const workoutSessionSchema = new mongoose.Schema(
  {
    exercise: {
      type: String,
      enum: ['squat', 'pushup', 'deadlift','bicepCurl'],
      required: true,
    },
    durationSec: { type: Number, required: true },
    totalReps: { type: Number, required: true },
    baselineVelocity: { type: Number, required: true },
    avgVelocity: { type: Number },
    velocityDropPct: { type: Number, default: 0 },
    fatigueDetected: { type: Boolean, default: false },
    fatigueAtRep: { type: Number, default: null },
    riskScore: { type: Number, min: 0, max: 100, default: 0 },
    riskLevel: {
      type: String,
      enum: ['low', 'moderate', 'high'],
      default: 'low',
    },
    summary: { type: String, default: '' },
    alerts: [alertSchema],
    reps: [repSchema],
    deviceId: {
  type: String,
  trim: true,
  index: true,
  default: null,
}
  },
  { timestamps: true }
);

export const WorkoutSession = mongoose.model('WorkoutSession', workoutSessionSchema);
