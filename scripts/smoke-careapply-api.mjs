const baseUrl = process.env.CAREAPPLY_BASE_URL || "http://localhost:8788";

async function json(path, init) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = await response.json();
  if (!response.ok || data.ok === false) {
    throw new Error(
      `${init?.method || "GET"} ${path} failed: ${JSON.stringify(data)}`
    );
  }
  return data;
}

const profiles = {
  qaAlpha: {
    age: 67,
    region: "서울특별시",
    householdType: "single",
    incomeLevel: "very-low",
    hasDisability: false,
    hasIllness: true,
    hasCaregiving: false,
    issues: ["housing", "medical"],
  },
  qaBeta: {
    age: 28,
    region: "경기도",
    householdType: "single",
    incomeLevel: "low",
    hasDisability: false,
    hasIllness: false,
    hasCaregiving: true,
    issues: ["unemployment", "housing"],
  },
};

const health = await json("/api/health");
if (!health.dbConfigured) throw new Error("D1 binding is not configured");

for (const [userId, profile] of Object.entries(profiles)) {
  const login = await json("/api/login", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
  if (login.userId !== userId)
    throw new Error(`Login returned wrong user for ${userId}`);

  const saved = await json(`/api/agent/${userId}/profile`, {
    method: "POST",
    body: JSON.stringify({ profile }),
  });
  if (saved.agent.userId !== userId)
    throw new Error(`Saved agent mismatch for ${userId}`);
  if (!saved.result.services?.length)
    throw new Error(`No services returned for ${userId}`);

  const chat = await json(`/api/agent/${userId}/chat`, {
    method: "POST",
    body: JSON.stringify({
      message: "내 전화번호 010-1234-5678인데 무엇부터 준비하면 되나요?",
    }),
  });
  if (!chat.reply || !chat.summary)
    throw new Error(`Chat response missing for ${userId}`);
  for (const leaked of ["010-1234-5678", "무엇부터 준비하면 되나요"]) {
    if (chat.summary.includes(leaked)) {
      throw new Error(
        `Raw chat text leaked into saved summary for ${userId}: ${leaked}`
      );
    }
  }
}

const alpha = await json("/api/agent/qaAlpha");
const beta = await json("/api/agent/qaBeta");
if (alpha.agent.userId !== "qaAlpha" || beta.agent.userId !== "qaBeta") {
  throw new Error("User isolation failed");
}
const alphaTop = alpha.agent.recommendation.services[0]?.name;
const betaTop = beta.agent.recommendation.services[0]?.name;
if (!alphaTop || !betaTop || alphaTop === betaTop) {
  throw new Error(
    `Expected distinct top recommendations, got ${alphaTop} / ${betaTop}`
  );
}

console.log(
  JSON.stringify(
    {
      ok: true,
      baseUrl,
      geminiConfigured: health.geminiConfigured,
      users: {
        qaAlpha: alpha.agent.recommendation.services
          .slice(0, 3)
          .map(service => service.name),
        qaBeta: beta.agent.recommendation.services
          .slice(0, 3)
          .map(service => service.name),
      },
    },
    null,
    2
  )
);
