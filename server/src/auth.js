import './env.js';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// A missing or public default secret would let anyone forge an admin token, so use a random one instead.
const set = process.env.JWT_SECRET;
const jwtSecret = set && set !== 'change-me-in-production' ? set : randomBytes(32).toString('hex');

function secret() {
  return jwtSecret;
}

export function publicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, name: user.name, email: user.email },
    secret(),
    { expiresIn: '7d' },
  );
}

export function verifyToken(token) {
  return jwt.verify(token, secret());
}

export function readToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function checkPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

let dummyHashPromise;
function dummyHash() {
  if (!dummyHashPromise) dummyHashPromise = bcrypt.hash('not-a-real-password', 10);
  return dummyHashPromise;
}

export async function verifyLogin(user, password) {
  const hash = user?.passwordHash || (await dummyHash());
  const ok = await bcrypt.compare(password, hash);
  return Boolean(user) && ok;
}

export function requireUser(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Sign in required' });
  try {
    req.user = verifyToken(token);
    return next();
  } catch {
    return res.status(401).json({ error: 'Sign in required' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sign in required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  return next();
}

export function optionalUser(req, _res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    req.user = verifyToken(token);
  } catch {
    req.user = null;
  }
  return next();
}
