import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/errors";
import {
  jsonRequest,
  makeDbMock,
  stubSelect,
  type DbMock,
} from "@/lib/testing/route-test";
const requireAuth = vi.hoisted(() => vi.fn());
const getDb = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/guard", () => ({ requireAuth }));
vi.mock("@/lib/db", () => ({ getDb }));
import { GET } from "./route";
let db: DbMock;
const params = { params: Promise.resolve({ id: "1" }) };
const url = "http://localhost/x?attemptId=77";
const attempt = {
  id: 77,
  quizId: 1,
  userId: 5,
  submittedAt: new Date(),
  score: "80.00",
  releasedAt: null,
};
const quiz = {
  id: 1,
  title: "Quiz",
  passMark: 60,
  showResultAfter: "after_attempt",
  showAnswersAfter: "never",
};
beforeEach(() => {
  vi.clearAllMocks();
  db = makeDbMock();
  getDb.mockReturnValue(db);
  requireAuth.mockResolvedValue({ userId: 5, roleName: "student" });
});
describe("attempt review obeys Admin release", () => {
  it("requires auth", async () => {
    requireAuth.mockRejectedValueOnce(new UnauthorizedError());
    expect((await GET(jsonRequest(url), params)).status).toBe(401);
  });
  it("rejects disallowed roles", async () => {
    requireAuth.mockRejectedValueOnce(new ForbiddenError());
    expect((await GET(jsonRequest(url), params)).status).toBe(403);
  });
  it.each(["topic", "course"])(
    "never returns held scores or pass/fail for %s quizzes",
    async (quizType) => {
      stubSelect(db, [[attempt], [{ ...quiz, quizType }]]);
      const response = await GET(jsonRequest(url), params);
      expect(response.status).toBe(200);
      const data = (await response.json()).data;
      expect(data.status).toBe("held");
      expect(data).not.toHaveProperty("score");
      expect(data).not.toHaveProperty("passed");
      expect(data.questions).toEqual([]);
    },
  );
  it("shows an awaiting-grading state for unmarked essays", async () => {
    stubSelect(db, [[{ ...attempt, score: null }], [quiz]]);
    const response = await GET(jsonRequest(url), params);
    expect((await response.json()).data.status).toBe("awaiting_grading");
  });
  it("returns released score and pass/fail", async () => {
    stubSelect(db, [[{ ...attempt, releasedAt: new Date() }], [quiz]]);
    expect((await (await GET(jsonRequest(url), params)).json()).data).toMatchObject({
      status: "released",
      score: 80,
      passed: true,
    });
  });
  it("hides released results when the teacher disables results", async () => {
    stubSelect(db, [
      [{ ...attempt, releasedAt: new Date() }],
      [{ ...quiz, showResultAfter: "never" }],
    ]);
    expect((await (await GET(jsonRequest(url), params)).json()).data).not.toHaveProperty(
      "score",
    );
  });
  it("does not expose answer keys or hints before Admin release even with after-attempt review", async () => {
    stubSelect(db, [[attempt], [{ ...quiz, showAnswersAfter: "after_attempt" }]]);
    const data = (await (await GET(jsonRequest(url), params)).json()).data;
    expect(data.questions).toEqual([]);
    expect(data).not.toHaveProperty("score");
    expect(db.select).toHaveBeenCalledTimes(2);
  });
  it("returns own responses and corrections for a released attempt without hints", async () => {
    stubSelect(db, [
      [{ ...attempt, releasedAt: new Date() }],
      [{ ...quiz, showAnswersAfter: "after_release" }],
      [{ id: 10, questionType: "options", bodyRichText: "Choose" }],
      [
        { id: 3, questionId: 10, optionText: "Correct", isCorrect: true },
        { id: 4, questionId: 10, optionText: "My choice", isCorrect: false },
      ],
      [],
      [
        {
          questionId: 10,
          selectedOptionId: 4,
          selectedOptionIds: null,
          isCorrect: false,
        },
      ],
    ]);
    const data = (await (await GET(jsonRequest(url), params)).json()).data;
    expect(data.questions[0]).toMatchObject({
      correctOptions: ["Correct"],
      ownAnswers: [{ value: "My choice", richText: true }],
      outcome: "incorrect",
    });
    expect(data.questions[0]).not.toHaveProperty("reasonRichText");
  });
  it("does not return another student's attempt", async () => {
    stubSelect(db, [[{ ...attempt, userId: 9 }]]);
    expect((await GET(jsonRequest(url), params)).status).toBe(404);
  });
  it("validates review ids", async () => {
    expect(
      (await GET(jsonRequest("http://localhost/x?attemptId=bad"), params)).status,
    ).toBe(400);
  });
});

it("reveals only the automatic attempt's frozen questions after release", async () => {
  stubSelect(db, [
    [{ ...attempt, releasedAt: new Date(), selectedQuestionIds: [11, 10] }],
    [{ ...quiz, automaticWeekly: true, showAnswersAfter: "after_release" }],
    [
      { id: 10, questionType: "options", bodyRichText: "First" },
      { id: 11, questionType: "options", bodyRichText: "Second" },
      { id: 12, questionType: "options", bodyRichText: "Not selected" },
    ],
    [
      { questionId: 10, optionText: "Answer one", isCorrect: true },
      { questionId: 11, optionText: "Answer two", isCorrect: true },
      { questionId: 12, optionText: "Hidden pool answer", isCorrect: true },
    ],
    [],
    [],
  ]);
  const response = await GET(jsonRequest(url), params);
  expect(response.status).toBe(200);
  const data = (await response.json()).data;
  expect(data.questions.map((q: { id: number }) => q.id)).toEqual([11, 10]);
  expect(JSON.stringify(data)).not.toContain("Hidden pool answer");
  expect(data.score).toBe(80);
});
