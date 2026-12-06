import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError, ForbiddenError } from "@/lib/auth/errors";
import {
  jsonRequest,
  makeDbMock,
  stubSelect,
  stubTransaction,
  stubUpdate,
  type DbMock,
} from "@/lib/testing/route-test";
const requireAuth = vi.hoisted(() => vi.fn());
const getDb = vi.hoisted(() => vi.fn());
const getTeachingScope = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/guard", () => ({ requireAuth }));
vi.mock("@/lib/db", () => ({ getDb }));
vi.mock("@/lib/auth/teaching-scope", async (original) => ({
  ...(await original<typeof import("@/lib/auth/teaching-scope")>()),
  getTeachingScope,
}));
vi.mock("@/lib/storage/supabase-storage", () => ({ createQuizImageSignedUrl: vi.fn() }));
import { GET, PATCH } from "./route";
import { questions, passages } from "@/lib/db/schema";

const params = { params: Promise.resolve({ id: "1" }) };
const quiz = {
  id: 1,
  createdBy: 5,
  status: "draft",
  quizType: "topic",
  courseId: 9,
  topicId: 2,
  jambSubjectId: null,
  attemptsStarted: false,
  builderRevision: 3,
};
const input = { revision: 3, courseId: 10, topicId: 12, jambSubjectId: null };
const req = (body: unknown = input) =>
  jsonRequest("http://localhost/api/teacher/quizzes/1/scope", "PATCH", body);
let db: DbMock;
beforeEach(() => {
  vi.resetAllMocks();
  db = makeDbMock();
  getDb.mockReturnValue(db);
  stubTransaction(db, db);
  stubUpdate(db, { id: 1 });
  requireAuth.mockResolvedValue({ userId: 5, roleName: "teacher", roleId: 2 });
  getTeachingScope.mockResolvedValue({
    unrestricted: false,
    courseIds: [9, 10],
    jambSubjectIds: [4, 5],
  });
});
function validRows(attached = [{ builderQuizId: 1 }]) {
  stubSelect(db, [
    [{ id: 1 }],
    [quiz],
    [],
    [{ id: 10 }],
    [{ id: 12 }],
    attached,
    [{ code: "MME 471", title: "Metal Forming" }],
    [{ title: "Rolling" }],
  ]);
}
describe("draft quiz scope", () => {
  it.each(["GET", "PATCH"])("rejects unsigned %s", async (method) => {
    requireAuth.mockRejectedValue(new UnauthorizedError());
    expect(
      (await (method === "GET" ? GET(req(), params) : PATCH(req(), params))).status,
    ).toBe(401);
  });
  it.each(["GET", "PATCH"])("rejects disallowed role for %s", async (method) => {
    requireAuth.mockRejectedValue(new ForbiddenError());
    expect(
      (await (method === "GET" ? GET(req(), params) : PATCH(req(), params))).status,
    ).toBe(403);
  });
  it("reads real course and topic labels", async () => {
    stubSelect(db, [
      [quiz],
      [{ code: "MME 471", title: "Metal Forming" }],
      [{ title: "Rolling" }],
    ]);
    const response = await GET(req(), params);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({
      revision: 3,
      courseLabel: "MME 471 · Metal Forming",
      topicLabel: "Rolling",
    });
  });
  it("does not expose another teacher's quiz", async () => {
    stubSelect(db, [[{ ...quiz, createdBy: 99 }]]);
    expect((await GET(req(), params)).status).toBe(403);
  });
  it("updates track on quiz-owned questions and passages without replacing content", async () => {
    validRows();
    const set = vi.fn(() => ({
      where: () =>
        Object.assign(Promise.resolve([{ id: 1 }]), {
          returning: async () => [{ id: 1 }],
        }),
    }));
    db.update.mockReturnValue({ set });
    const response = await PATCH(req(), params);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({
      revision: 4,
      courseId: 10,
      topicId: 12,
    });
    expect(db.transaction).toHaveBeenCalledOnce();
    expect(db.update).toHaveBeenCalledWith(questions);
    expect(db.update).toHaveBeenCalledWith(passages);
    expect(set).toHaveBeenCalledWith({ courseId: 10, topicId: 12, jambSubjectId: null });
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.delete).not.toHaveBeenCalled();
  });
  it.each([
    { ...quiz, status: "published" },
    { ...quiz, attemptsStarted: true },
    { ...quiz, builderRevision: 4 },
  ])("blocks locked or stale quiz %#", async (record) => {
    stubSelect(db, [[{ id: 1 }], [record], []]);
    expect((await PATCH(req(), params)).status).toBe(409);
    expect(db.update).not.toHaveBeenCalled();
  });
  it("blocks legacy attempts even before persistent attempt lock was populated", async () => {
    stubSelect(db, [[{ id: 1 }], [quiz], [{ id: 15 }]]);
    expect((await PATCH(req(), params)).status).toBe(409);
    expect(db.update).not.toHaveBeenCalled();
  });
  it("rejects moving to an unassigned course", async () => {
    stubSelect(db, [[{ id: 1 }], [quiz], []]);
    const response = await PATCH(req({ ...input, courseId: 999 }), params);
    expect(response.status).toBe(403);
    expect(db.update).not.toHaveBeenCalled();
  });
  it("validates topic belongs to selected course", async () => {
    stubSelect(db, [[{ id: 1 }], [quiz], [], [{ id: 10 }], []]);
    const response = await PATCH(req(), params);
    expect(response.status).toBe(422);
    expect((await response.json()).error.details).toContainEqual(
      expect.objectContaining({ field: "topicId" }),
    );
    expect(db.update).not.toHaveBeenCalled();
  });
  it.each([
    { ...input, topicId: null },
    { ...input, revision: -1 },
    { ...input, courseId: null, jambSubjectId: 4 },
    { ...input, courseId: null, jambSubjectId: null },
  ])("rejects malformed or type-changing scope %#", async (body) => {
    stubSelect(db, [[{ id: 1 }], [quiz], []]);
    const response = await PATCH(req(body), params);
    expect(response.status).toBe(422);
    expect(db.update).not.toHaveBeenCalled();
  });
  it("blocks changing shared bank records used by other quizzes", async () => {
    validRows([{ builderQuizId: 99 }]);
    const response = await PATCH(req(), params);
    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toMatch(/shared bank questions/);
    expect(db.update).not.toHaveBeenCalled();
  });
  it("returns revision conflicts rather than overwriting a concurrent save", async () => {
    validRows();
    stubUpdate(db, null);
    expect((await PATCH(req(), params)).status).toBe(409);
  });
  it("allows an admin to move a course quiz owned by another teacher", async () => {
    requireAuth.mockResolvedValue({ userId: 1, roleName: "admin", roleId: 1 });
    getTeachingScope.mockResolvedValue({
      unrestricted: true,
      courseIds: [],
      jambSubjectIds: [],
    });
    stubSelect(db, [
      [{ id: 1 }],
      [{ ...quiz, quizType: "course", topicId: null }],
      [],
      [{ id: 100 }],
      [],
      [{ code: "PHY 101", title: "Physics" }],
    ]);
    const response = await PATCH(req({ ...input, courseId: 100, topicId: null }), params);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({
      quizType: "course",
      courseId: 100,
      topicId: null,
    });
  });
  it("supports JAMB course quizzes without adding a topic", async () => {
    stubSelect(db, [
      [{ id: 1 }],
      [{ ...quiz, quizType: "course", courseId: null, topicId: null, jambSubjectId: 4 }],
      [],
      [{ id: 5 }],
      [],
      [{ name: "Physics" }],
    ]);
    const response = await PATCH(
      req({ revision: 3, courseId: null, topicId: null, jambSubjectId: 5 }),
      params,
    );
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({
      courseLabel: "Physics",
      jambSubjectId: 5,
    });
  });
  it("maps database uniqueness errors to conflict", async () => {
    validRows();
    db.update.mockImplementation(() => {
      throw { code: "23505" };
    });
    expect((await PATCH(req(), params)).status).toBe(409);
  });
  it("rejects invalid route ids", async () => {
    expect((await PATCH(req(), { params: Promise.resolve({ id: "bad" }) })).status).toBe(
      400,
    );
  });
});
