import bcrypt from 'bcryptjs';
import { AppError } from '../../../utils/AppError.js';
import { User } from '../models/user.model.js';

// OWASP's minimum. Each step doubles the work, and Render's free CPU is slow.
const HASH_ROUNDS = 10;
const DUPLICATE_KEY = 11000;

const TAKEN_MESSAGES = {
  username: 'This username is taken',
  email: 'An account with this email already exists',
};

// Compared against when the email is unknown, so both failures take equally long.
const decoyHash = bcrypt.hash('nobody has this password', HASH_ROUNDS);

/** What other people may see. */
export function toPublicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    username: user.username,
    about: user.about,
    avatarUrl: user.avatar?.url ?? null,
  };
}

/** What people see about themselves. */
export function toOwnUser(user) {
  return { ...toPublicUser(user), email: user.email };
}

/** The unique index decides, not a lookup beforehand, so two requests at once cannot both win. */
function asTakenError(err) {
  if (err.code !== DUPLICATE_KEY) return err;
  const field = Object.keys(err.keyPattern)[0];
  const message = TAKEN_MESSAGES[field];
  return new AppError(409, 'ALREADY_TAKEN', message, [{ field, message }]);
}

export async function createUser({ name, username, email, password }) {
  const passwordHash = await bcrypt.hash(password, HASH_ROUNDS);
  try {
    return await User.create({ name, username, email, passwordHash });
  } catch (err) {
    throw asTakenError(err);
  }
}

/** Returns the user, or null when the email or the password is wrong. */
export async function findByCredentials(email, password) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? (await decoyHash));
  return user && matches ? user : null;
}

export const findUserById = (id) => User.findById(id);

export const findUsersByIds = (ids) => User.find({ _id: { $in: ids } }).lean();

/** Only moves forward, because saves may finish in a different order. */
export const saveLastSeen = (id, at) =>
  User.updateOne({ _id: id }, { $max: { lastSeenAt: at } }, { timestamps: false });

const SEARCH_LIMIT = 10;

/** Usernames match from the start. An email has to be complete, so addresses cannot be guessed. */
export function searchUsers(query, { exceptId }) {
  const isEmail = query.includes('@');
  // The query was checked to hold only a-z, 0-9 and _, so it is safe inside a pattern.
  const match = isEmail ? { email: query } : { username: new RegExp(`^${query}`) };
  return User.find({ ...match, _id: { $ne: exceptId } })
    .sort({ username: 1 })
    .limit(SEARCH_LIMIT);
}

export async function isUsernameAvailable(username) {
  return !(await User.exists({ username }));
}

export async function updateProfile(userId, changes) {
  try {
    return await User.findByIdAndUpdate(userId, { $set: changes }, { returnDocument: 'after' });
  } catch (err) {
    throw asTakenError(err);
  }
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    const message = 'This is not your current password';
    throw new AppError(400, 'WRONG_PASSWORD', message, [{ field: 'currentPassword', message }]);
  }
  user.passwordHash = await bcrypt.hash(newPassword, HASH_ROUNDS);
  await user.save();
}

/** Returns the updated user and the publicId of the photo it had before, if any. */
export async function setAvatar(userId, avatar) {
  const before = await User.findByIdAndUpdate(userId, { $set: { avatar } });
  return { user: await User.findById(userId), replaced: before?.avatar?.publicId ?? null };
}
