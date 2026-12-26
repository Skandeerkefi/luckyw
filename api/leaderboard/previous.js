import axios from "axios";

const LEADERBOARD_DISCLOSURE =
  "Leaderboard wager amounts may differ from your statistics on Roobet, depending on the games you are playing:\n" +
  "- Games with RTP of 97% or lower → 100% of wager is counted\n" +
  "- Games with RTP between 97.01% and 98.99% → 50% of wager is counted\n" +
  "- Games with RTP of 99% and over → 10% of wager is counted";

function toStartInstant(dateStr) {
  return dateStr.length > 10 ? dateStr : `${dateStr}T00:00:00.000Z`;
}

function toEndInstant(dateStr) {
  return dateStr.length > 10 ? dateStr : `${dateStr}T23:59:59.999Z`;
}

async function fetchLeaderboardData(params) {
  const response = await axios.get(
    `${process.env.API_BASE_URL || "https://roobetconnect.com"}/affiliate/v2/stats`,
    {
      params,
      headers: {
        Authorization: `Bearer ${process.env.ROOBET_API_KEY}`,
      },
      timeout: 10000,
    }
  );

  return response.data
    .map((player) => ({
      uid: player.uid,
      username: player.username,
      wagered: Number(player.wagered || 0),
      weightedWagered: Number(player.weightedWagered || 0),
      favoriteGameId: player.favoriteGameId,
      favoriteGameTitle: player.favoriteGameTitle,
    }))
    .sort((a, b) => b.wagered - a.wagered)
    .map((player, index) => ({
      ...player,
      rankLevel: index + 1,
    }));
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  const { startDate, endDate } = req.query;

  const params = {
    userId: process.env.USER_ID,
    categories: "slots,provably fair",
    gameIdentifiers: "-housegames:dice",
  };

  if (startDate) params.startDate = toStartInstant(startDate);
  if (endDate) params.endDate = toEndInstant(endDate);

  try {
    const processedData = await fetchLeaderboardData(params);
    res.json({ disclosure: LEADERBOARD_DISCLOSURE, data: processedData });
  } catch (error) {
    console.error("Error fetching previous leaderboard data:", error.message);
    res.status(500).json({ error: "Failed to fetch previous leaderboard data" });
  }
}
