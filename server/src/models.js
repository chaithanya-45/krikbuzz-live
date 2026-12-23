import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true },
    role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  },
  { timestamps: true },
);

const matchSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    title: String,
    venue: String,
    format: String,
    status: { type: String, default: 'live' },
    result: String,
    banner: String,
    summary: mongoose.Schema.Types.Mixed,
    lastSeq: { type: Number, default: 0 },
    score: mongoose.Schema.Types.Mixed,
    live: mongoose.Schema.Types.Mixed,
    lockOwner: String,
    lockUntil: { type: Date, default: () => new Date(0) },
    leader: String,
    leaderUntil: { type: Date, default: () => new Date(0) },
  },
  { timestamps: true },
);

const ballSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  seq: { type: Number, required: true },
  cycle: Number,
  innings: Number,
  over: Number,
  ballInOver: Number,
  legal: Boolean,
  runsOffBat: Number,
  extras: Number,
  extraType: String,
  total: Number,
  wicket: Boolean,
  wicketType: String,
  batsman: String,
  nonStriker: String,
  bowler: String,
  dismissed: String,
  fielder: String,
  bowlerCredited: Boolean,
  commentary: { type: String, default: null },
  score: mongoose.Schema.Types.Mixed,
  overComplete: Boolean,
  overRuns: Number,
  overBucket: String,
  inningsComplete: Boolean,
  startedOver: Boolean,
  label: String,
  prediction: mongoose.Schema.Types.Mixed,
  stateAfter: mongoose.Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now },
});
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1 });

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    cycle: Number,
    userId: String,
    name: String,
    innings: Number,
    over: Number,
    bucket: String,
    points: { type: Number, default: null },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, default: null },
  },
  { timestamps: true },
);
predictionSchema.index({ matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 }, { unique: true });

const chatSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  userId: String,
  name: String,
  text: String,
  createdAt: { type: Date, default: Date.now },
});

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);
export const Prediction = mongoose.models.Prediction || mongoose.model('Prediction', predictionSchema);
export const Chat = mongoose.models.Chat || mongoose.model('Chat', chatSchema);

export async function initModels() {
  await Promise.all([User.init(), Match.init(), Ball.init(), Prediction.init(), Chat.init()]);
}
