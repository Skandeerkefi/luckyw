import mongoose from "mongoose";
import axios from "axios";
import { Tournament } from "./Tournament.js";
import { TournamentPlayer } from "./TournamentPlayer.js";
import { Match } from "./Match.js";
import { TournamentHistory } from "./TournamentHistory.js";
import { User } from "./User.js";

const TEAM_SIZE_3V3 = 3;
const MIN_3V3_TEAM_COUNT = 2;
const MAX_3V3_TEAM_COUNT = 12;

const buildTeamKeys = (teamCount) => Array.from({ length: teamCount }, (_, i) => `team-${i + 1}`);
const buildDefaultTeamNames = (teamCount) => Array.from({ length: teamCount }, (_, i) => `Team ${i + 1}`);
const parseTeamIndex = (teamKey) => { if (typeof teamKey !== "string") return -1; const m = /^team-(\d+)$/.exec(teamKey); return m ? Number(m[1]) - 1 : -1; };
const getTeamCount = (t) => Number(t.teamCount) || (t.teamSize > 1 ? Math.floor(t.maxPlayers / t.teamSize) : 0);
const getTournamentTeamKey = (position, teamSize, teamCount) => { const idx = Math.floor((position - 1) / (Number(teamSize) || TEAM_SIZE_3V3)); return idx >= 0 && idx < teamCount ? `team-${idx + 1}` : null; };
const mapTeamName = (t, teamKey) => { const idx = parseTeamIndex(teamKey); return idx < 0 ? teamKey : (t.teamNames?.[idx] || `Team ${idx + 1}`); };

const createError = (message, statusCode = 400) => { const e = new Error(message); e.statusCode = statusCode; return e; };

const isNonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;

const resolveCreateFormat = (p) => {
  if (typeof p.format === "string" && p.format.trim().length > 0) return p.format;
  const tc = Number(p.teamCount);
  if (Number.isInteger(tc) && tc > 0) return "3v3";
  const mp = Number(p.maxPlayers);
  if (Number.isInteger(mp) && mp % TEAM_SIZE_3V3 === 0 && mp >= 6) return "3v3";
  return "1v1";
};

const resolveTeamCount = (p) => {
  const provided = Number(p.teamCount);
  if (Number.isInteger(provided) && provided >= MIN_3V3_TEAM_COUNT && provided <= MAX_3V3_TEAM_COUNT) return provided;
  const inferred = Math.floor(Number(p.maxPlayers) / TEAM_SIZE_3V3);
  if (Number.isInteger(inferred) && inferred >= MIN_3V3_TEAM_COUNT && inferred <= MAX_3V3_TEAM_COUNT) return inferred;
  return null;
};

const validateCreatePayload = (p) => {
  if (!isNonEmptyString(p.name)) return "Tournament name is required.";
  if (!isNonEmptyString(p.slotGameName)) return "slotGameName is required.";
  if (typeof p.prizeAmount !== "number" || p.prizeAmount < 0) return "prizeAmount must be a non-negative number.";
  const mp = Number(p.maxPlayers);
  if (!Number.isInteger(mp) || mp <= 0) return "maxPlayers must be a positive integer.";
  const fmt = resolveCreateFormat(p);
  if (!["1v1", "3v3"].includes(fmt)) return "format must be 1v1 or 3v3.";
  if (fmt === "1v1" && ![8, 16].includes(mp)) return "maxPlayers must be 8 or 16 for 1v1 tournaments.";
  if (fmt === "3v3") { const tc = resolveTeamCount(p); if (!tc) return `teamCount must be between ${MIN_3V3_TEAM_COUNT} and ${MAX_3V3_TEAM_COUNT}.`; if (mp !== tc * TEAM_SIZE_3V3) return `maxPlayers must equal teamCount * ${TEAM_SIZE_3V3}.`; }
  if (!p.startDate || isNaN(new Date(p.startDate).getTime())) return "startDate must be a valid date.";
  return null;
};

const validateJoinPayload = (p) => {
  if (!Number.isInteger(p.position) || p.position < 1) return "position must be a positive integer.";
  if (!isNonEmptyString(p.slotName)) return "slotName is required.";
  if (!isNonEmptyString(p.slotDisplayName)) return "slotDisplayName is required.";
  if (!isNonEmptyString(p.provider)) return "provider is required.";
  if (!isNonEmptyString(p.slotImage)) return "slotImage is required.";
  return null;
};

const validateMatchResultPayload = (p) => {
  if (typeof p.multiplier1 !== "number" || p.multiplier1 < 0) return "multiplier1 must be a non-negative number.";
  if (typeof p.multiplier2 !== "number" || p.multiplier2 < 0) return "multiplier2 must be a non-negative number.";
  if (p.multiplier1 === p.multiplier2) return "Ties are not allowed.";
  return null;
};

const ensureTournamentExists = async (id, session) => {
  const t = await Tournament.findById(id).session(session || null);
  if (!t) throw createError("Tournament not found.", 404);
  return t;
};

const generateBracketForTournament = async ({ tournament, session }) => {
  const mp = tournament.maxPlayers;
  if (mp <= 0 || (mp & (mp - 1)) !== 0) throw new Error("maxPlayers must be a power of two.");
  const players = await TournamentPlayer.find({ tournament: tournament._id }).sort({ position: 1 }).session(session);
  if (players.length !== mp) throw new Error("Tournament must be full before bracket generation.");
  const roundsCount = Math.log2(mp);
  const matchesByRound = [];
  for (let r = 1; r <= roundsCount; r++) {
    const count = mp / Math.pow(2, r);
    const round = [];
    for (let m = 1; m <= count; m++) { const [match] = await Match.create([{ tournament: tournament._id, roundNumber: r, matchNumber: m }], { session }); round.push(match); }
    matchesByRound.push(round);
  }
  for (let ri = 0; ri < matchesByRound.length - 1; ri++) {
    for (let i = 0; i < matchesByRound[ri].length; i++) { matchesByRound[ri][i].nextMatchId = matchesByRound[ri + 1][Math.floor(i / 2)]._id; await matchesByRound[ri][i].save({ session }); }
  }
  for (let i = 0; i < players.length; i += 2) { const m = matchesByRound[0][i / 2]; m.player1 = players[i]._id; m.player2 = players[i + 1]._id; await m.save({ session }); }
  return { roundsCount, matchesCreated: matchesByRound.flat().length };
};

const moveTournamentToHistory = async ({ tournament, session }) => {
  if (tournament.historyMoved) return;
  const [players, matches, championUser] = await Promise.all([
    TournamentPlayer.find({ tournament: tournament._id }).populate("userId", "kickUsername").session(session),
    Match.find({ tournament: tournament._id }).sort({ roundNumber: 1, matchNumber: 1 }).populate("player1 player2 winner").session(session),
    tournament.champion ? User.findById(tournament.champion).session(session) : null,
  ]);
  await TournamentHistory.updateOne({ tournamentId: tournament._id }, {
    $setOnInsert: {
      tournamentId: tournament._id, name: tournament.name, format: tournament.format, slotGameName: tournament.slotGameName,
      prizeAmount: tournament.prizeAmount, maxPlayers: tournament.maxPlayers, teamSize: tournament.teamSize, teamCount: tournament.teamCount,
      teamNames: tournament.teamNames, winningTeamName: tournament.winningTeamName, winningReason: tournament.winningReason,
      stealTriggered: tournament.stealTriggered, teamResults: tournament.teamResults || [], startDate: tournament.startDate,
      createdBy: tournament.createdBy, championUserId: tournament.champion || null, championKickUsername: championUser?.kickUsername || null,
      players: players.map((p) => ({ id: p._id, userId: p.userId?._id || p.userId, kickUsername: p.userId?.kickUsername || null, position: p.position, teamKey: p.teamKey, slotName: p.slotName, slotDisplayName: p.slotDisplayName, provider: p.provider, slotImage: p.slotImage, multiplier: p.multiplier, isEliminated: p.isEliminated, eliminatedInRound: p.eliminatedInRound })),
      matches: matches.map((m) => ({ id: m._id, roundNumber: m.roundNumber, matchNumber: m.matchNumber, player1: m.player1, player2: m.player2, multiplier1: m.multiplier1, multiplier2: m.multiplier2, winner: m.winner, nextMatchId: m.nextMatchId, status: m.status })),
      finishedAt: new Date(),
    },
  }, { upsert: true, session });
  tournament.historyMoved = true;
  await tournament.save({ session });
};

// Slot search
const normalize = (v) => String(v || "").trim().toLowerCase();
const normalizeLoose = (v) => normalize(v).replace(/[\s_-]+/g, "");
const getImageFileName = (v) => { try { return normalize(new URL(String(v || "").trim()).pathname.split("/").pop() || ""); } catch { return normalize(String(v || "").split("?")[0].split("/").pop() || ""); } };

export const searchSlots = async (query) => {
  const trimmed = String(query || "").trim();
  if (trimmed.length < 2) throw createError("Query must be at least 2 characters.", 400);
  const response = await axios.get(`https://bonushunt.gg/api/slots?q=${encodeURIComponent(trimmed)}&site=Stake`, { timeout: 8000 });
  const rawSlots = Array.isArray(response.data) ? response.data : Array.isArray(response.data?.results) ? response.data.results : [];
  return rawSlots.map((s) => ({ name: s.name || "", slotName: s.slotName || "", provider: s.provider || "", image: s.image || "" })).filter((s) => s.name || s.slotName);
};

const validateSlotSelection = async ({ slotName, slotDisplayName, provider, slotImage }) => {
  const queries = [slotDisplayName, slotName].map((q) => String(q || "").trim()).filter((q, i, a) => q.length >= 2 && a.indexOf(q) === i);
  const slotsByKey = new Map();
  for (const q of queries) { try { const found = await searchSlots(q); for (const s of found) { slotsByKey.set(`${normalize(s.slotName)}|${normalize(s.provider)}|${getImageFileName(s.image)}`, s); } } catch {} }
  const slots = Array.from(slotsByKey.values());
  if (!slots.length) return false;
  return slots.some((s) => {
    const snE = normalizeLoose(s.slotName) === normalizeLoose(slotName);
    const dnE = normalizeLoose(s.name) === normalizeLoose(slotDisplayName);
    const pE = normalize(s.provider) === normalize(provider);
    const iM = Boolean(getImageFileName(slotImage) && getImageFileName(s.image) && getImageFileName(slotImage) === getImageFileName(s.image));
    return (snE && (pE || dnE || iM)) || (dnE && (pE || iM));
  });
};

export const createTournament = async ({ payload, adminUserId }) => {
  const err = validateCreatePayload(payload);
  if (err) throw createError(err, 400);
  const fmt = resolveCreateFormat(payload);
  const tc = fmt === "3v3" ? resolveTeamCount(payload) : 1;
  if (fmt === "3v3" && !tc) throw createError("Invalid teamCount for 3v3.", 400);
  const mp = fmt === "3v3" ? tc * TEAM_SIZE_3V3 : Number(payload.maxPlayers);
  return Tournament.create({ name: payload.name.trim(), format: fmt, slotGameName: payload.slotGameName.trim(), prizeAmount: payload.prizeAmount, maxPlayers: mp, teamSize: fmt === "3v3" ? TEAM_SIZE_3V3 : 1, teamCount: fmt === "3v3" ? tc : 1, teamNames: fmt === "3v3" ? buildDefaultTeamNames(tc) : [], status: "upcoming", startDate: new Date(payload.startDate), createdBy: adminUserId });
};

export const listTournaments = async () => {
  const tournaments = await Tournament.find({ status: { $ne: "finished" } }).sort({ startDate: 1, createdAt: -1 }).lean();
  const ids = tournaments.map((t) => t._id);
  const counts = await TournamentPlayer.aggregate([{ $match: { tournament: { $in: ids } } }, { $group: { _id: "$tournament", count: { $sum: 1 } } }]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  return tournaments.map((t) => ({ ...t, joinedPlayers: countMap.get(String(t._id)) || 0 }));
};

export const getTournamentById = async (tournamentId) => {
  const tournament = await Tournament.findById(tournamentId).populate("createdBy", "kickUsername").populate("champion", "kickUsername").lean();
  if (!tournament) throw createError("Tournament not found.", 404);
  const [players, matches] = await Promise.all([
    TournamentPlayer.find({ tournament: tournamentId }).populate("userId", "kickUsername").sort({ position: 1 }).lean(),
    Match.find({ tournament: tournamentId }).populate({ path: "player1 player2 winner", populate: { path: "userId", select: "kickUsername" } }).sort({ roundNumber: 1, matchNumber: 1 }).lean(),
  ]);
  return { tournament, players, matches };
};

export const joinTournament = async ({ tournamentId, userId, userRole, payload }) => {
  if (userRole === "admin") throw createError("Admins cannot join tournaments.", 403);
  const err = validateJoinPayload(payload);
  if (err) throw createError(err, 400);
  const slotIsValid = await validateSlotSelection(payload);
  if (!slotIsValid) throw createError("Invalid slot selection.", 400);
  const session = await mongoose.startSession();
  try {
    let responseData = null;
    await session.withTransaction(async () => {
      const tournament = await ensureTournamentExists(tournamentId, session);
      if (tournament.status !== "upcoming") throw createError("You can only join upcoming tournaments.", 400);
      if (payload.position > tournament.maxPlayers) throw createError(`Position must be between 1 and ${tournament.maxPlayers}.`, 400);
      const [ej, ep, es] = await Promise.all([
        TournamentPlayer.findOne({ tournament: tournament._id, userId }).session(session),
        TournamentPlayer.findOne({ tournament: tournament._id, position: payload.position }).session(session),
        TournamentPlayer.findOne({ tournament: tournament._id, slotName: payload.slotName, provider: payload.provider }).session(session),
      ]);
      if (ej) throw createError("You already joined this tournament.", 409);
      if (ep) throw createError("This bracket position is already taken.", 409);
      if (es) throw createError("This slot is already chosen by another player.", 409);
      await TournamentPlayer.create([{ tournament: tournament._id, userId, position: payload.position, teamKey: tournament.format === "3v3" ? getTournamentTeamKey(payload.position, tournament.teamSize, getTeamCount(tournament)) : null, slotName: payload.slotName, slotDisplayName: payload.slotDisplayName, provider: payload.provider, slotImage: payload.slotImage }], { session });
      const joinedCount = await TournamentPlayer.countDocuments({ tournament: tournament._id }).session(session);
      if (tournament.format === "1v1" && joinedCount === tournament.maxPlayers && !tournament.bracketGenerated) {
        const bracket = await generateBracketForTournament({ tournament, session }); tournament.bracketGenerated = true; tournament.roundsCount = bracket.roundsCount; await tournament.save({ session });
      }
      responseData = { tournamentId: tournament._id, joinedCount, maxPlayers: tournament.maxPlayers, format: tournament.format, bracketGenerated: tournament.bracketGenerated || joinedCount === tournament.maxPlayers };
    });
    return responseData;
  } finally { session.endSession(); }
};

export const startTournament = async (tournamentId) => {
  const session = await mongoose.startSession();
  try {
    let result = null;
    await session.withTransaction(async () => {
      const t = await ensureTournamentExists(tournamentId, session);
      if (t.status !== "upcoming") throw createError("Only upcoming tournaments can be started.", 400);
      const jc = await TournamentPlayer.countDocuments({ tournament: t._id }).session(session);
      if (jc !== t.maxPlayers) throw createError("Tournament must be full before it can start.", 400);
      if (t.format === "1v1" && !t.bracketGenerated) { const b = await generateBracketForTournament({ tournament: t, session }); t.bracketGenerated = true; t.roundsCount = b.roundsCount; }
      t.status = "live"; await t.save({ session }); result = t;
    });
    return result;
  } finally { session.endSession(); }
};

export const submitTeamResults = async ({ tournamentId, payload }) => {
  const results = Array.isArray(payload?.results) ? payload.results : null;
  if (!results || results.length === 0) throw createError("results must be a non-empty array.", 400);
  const session = await mongoose.startSession();
  try {
    let responseData = null;
    await session.withTransaction(async () => {
      const t = await ensureTournamentExists(tournamentId, session);
      if (t.format !== "3v3") throw createError("Team results are only available for 3v3 tournaments.", 400);
      if (t.status !== "live") throw createError("3v3 tournament must be live before submitting results.", 400);
      const players = await TournamentPlayer.find({ tournament: t._id }).sort({ position: 1 }).session(session);
      if (players.length !== t.maxPlayers) throw createError("Tournament must have all team members joined.", 400);
      const playerMap = new Map(players.map((p) => [String(p._id), p]));
      for (const r of results) { const mult = Number(r?.multiplier); const player = playerMap.get(String(r?.playerId || "")); if (!player) throw createError("One or more submitted players do not belong to this tournament.", 400); if (isNaN(mult) || mult < 0) throw createError("All multipliers must be non-negative numbers.", 400); player.multiplier = mult; await player.save({ session }); }
      const refreshed = await TournamentPlayer.find({ tournament: t._id }).sort({ position: 1 }).session(session);
      if (refreshed.some((p) => p.multiplier == null)) throw createError(`All ${t.maxPlayers} team members need a multiplier.`, 400);
      const teamKeys = buildTeamKeys(getTeamCount(t));
      const teamResults = teamKeys.map((tk) => { const tp = refreshed.filter((p) => p.teamKey === tk); const sorted = [...tp].sort((a, b) => Number(b.multiplier || 0) - Number(a.multiplier || 0)); return { teamKey: tk, teamName: mapTeamName(t, tk), totalMultiplier: tp.reduce((s, p) => s + Number(p.multiplier || 0), 0), highestMultiplier: Number(sorted[0]?.multiplier || 0), highestMultiplierPlayerId: sorted[0]?._id || null }; });
      const sortedByTotal = [...teamResults].sort((a, b) => b.totalMultiplier - a.totalMultiplier);
      const highest = sortedByTotal[0]; const lowest = sortedByTotal[sortedByTotal.length - 1];
      const overallHighest = Math.max(...teamResults.map((tr) => tr.highestMultiplier));
      const stealTriggered = lowest.highestMultiplier === overallHighest && lowest.teamKey !== highest.teamKey;
      const winner = stealTriggered ? lowest : highest;
      t.teamResults = teamResults; t.stealTriggered = stealTriggered; t.winningTeamName = winner.teamName;
      t.winningReason = stealTriggered ? `${winner.teamName} stole the prize by landing the highest multiplier.` : `${winner.teamName} won with the highest collective multiplier.`;
      t.status = "finished"; await t.save({ session }); await moveTournamentToHistory({ tournament: t, session });
      responseData = { tournamentId: t._id, winningTeamName: t.winningTeamName, winningReason: t.winningReason, stealTriggered: t.stealTriggered, teamResults };
    });
    return responseData;
  } finally { session.endSession(); }
};

export const deleteTournament = async (tournamentId) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const t = await ensureTournamentExists(tournamentId, session);
      if (t.status === "finished") throw createError("Finished tournaments cannot be deleted.", 400);
      await Promise.all([TournamentPlayer.deleteMany({ tournament: t._id }).session(session), Match.deleteMany({ tournament: t._id }).session(session), Tournament.deleteOne({ _id: t._id }).session(session)]);
    });
  } finally { session.endSession(); }
};

export const listTournamentHistory = async () => {
  return TournamentHistory.find({}).sort({ finishedAt: -1 }).populate("championUserId", "kickUsername").lean();
};

export const submitMatchResult = async ({ matchId, payload }) => {
  const err = validateMatchResultPayload(payload);
  if (err) throw createError(err, 400);
  const session = await mongoose.startSession();
  try {
    let responseData = null;
    await session.withTransaction(async () => {
      const match = await Match.findById(matchId).session(session);
      if (!match) throw createError("Match not found.", 404);
      if (match.status === "completed") throw createError("Result already submitted.", 409);
      if (!match.player1 || !match.player2) throw createError("Both players must exist.", 400);
      const winnerId = payload.multiplier1 > payload.multiplier2 ? match.player1 : match.player2;
      const loserId = String(winnerId) === String(match.player1) ? match.player2 : match.player1;
      match.multiplier1 = payload.multiplier1; match.multiplier2 = payload.multiplier2; match.winner = winnerId; match.status = "completed"; await match.save({ session });
      await TournamentPlayer.updateOne({ _id: loserId }, { $set: { isEliminated: true, eliminatedInRound: match.roundNumber } }, { session });
      if (match.nextMatchId) { const next = await Match.findById(match.nextMatchId).session(session); if (!next) throw createError("Next match not found.", 500); if (!next.player1) next.player1 = winnerId; else if (!next.player2) next.player2 = winnerId; else throw createError("Next match already has two players.", 409); await next.save({ session }); }
      const t = await Tournament.findById(match.tournament).session(session);
      if (!t) throw createError("Tournament not found.", 404);
      if (!match.nextMatchId) { const wp = await TournamentPlayer.findById(winnerId).select("userId").session(session); if (!wp) throw createError("Winner player not found.", 500); t.champion = wp.userId; t.status = "finished"; await t.save({ session }); await moveTournamentToHistory({ tournament: t, session }); }
      responseData = { matchId: match._id, winnerPlayerId: winnerId, nextMatchId: match.nextMatchId || null, tournamentStatus: t.status, champion: t.champion || null };
    });
    return responseData;
  } finally { session.endSession(); }
};
