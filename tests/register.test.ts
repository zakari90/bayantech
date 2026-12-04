import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  mockCenterFindFirst,
  mockStudentFindFirst,
  mockStudentCreate,
  mockTeacherFindFirst,
  mockTeacherCreate,
  mockNotify,
} = vi.hoisted(() => ({
  mockCenterFindFirst: vi.fn(),
  mockStudentFindFirst: vi.fn(),
  mockStudentCreate: vi.fn(),
  mockTeacherFindFirst: vi.fn(),
  mockTeacherCreate: vi.fn(),
  mockNotify: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/db", () => ({
  default: {
    center: { findFirst: mockCenterFindFirst },
    student: { findFirst: mockStudentFindFirst, create: mockStudentCreate },
    teacher: { findFirst: mockTeacherFindFirst, create: mockTeacherCreate },
  },
}));

vi.mock("@/lib/whatsapp", () => ({
  notifyAdminNewRegistration: mockNotify,
}));

import { POST } from "@/app/api/public/register/route";

function makeRequest(body: unknown) {
  return new NextRequest("https://bayyane.com/api/public/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/public/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when privacy consent is missing", async () => {
    const res = await POST(
      makeRequest({ type: "student", name: "Ali", phone: "0612345678" }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for whitespace-only name", async () => {
    const res = await POST(
      makeRequest({
        type: "student",
        name: "   ",
        phone: "0612345678",
        consentAccepted: true,
      }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 403 when public registration is disabled", async () => {
    mockCenterFindFirst.mockResolvedValue({
      id: "c1",
      name: "Center",
      adminId: "a1",
      publicRegistrationEnabled: false,
    });

    const res = await POST(
      makeRequest({
        type: "student",
        name: "Ali",
        phone: "0612345678",
        consentAccepted: true,
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 409 when student already exists", async () => {
    mockCenterFindFirst.mockResolvedValue({
      id: "c1",
      name: "Center",
      adminId: "a1",
      publicRegistrationEnabled: true,
    });
    mockStudentFindFirst.mockResolvedValue({ id: "s1" });

    const res = await POST(
      makeRequest({
        type: "student",
        name: "Ali",
        phone: "0612345678",
        email: "Ali@Test.com",
        consentAccepted: true,
      }),
    );
    expect(res.status).toBe(409);
  });

  it("sanitizes input and creates student with 201", async () => {
    mockCenterFindFirst.mockResolvedValue({
      id: "c1",
      name: "Bayyane Center",
      adminId: "a1",
      publicRegistrationEnabled: true,
    });
    mockStudentFindFirst.mockResolvedValue(null);
    mockStudentCreate.mockResolvedValue({
      id: "s1",
      name: "Sara Ben",
      phone: "0612345678",
      grade: "1BAC",
      parentName: "Ahmed",
      parentPhone: "0699999999",
    });

    const res = await POST(
      makeRequest({
        type: "student",
        name: "  <b>Sara</b>   Ben ",
        phone: " 0612345678 ",
        email: " Sara@Example.COM ",
        grade: "<i>1BAC</i>",
        parentName: "Ahmed<script>",
        parentPhone: "0699999999!",
        consentAccepted: true,
      }),
    );

    expect(res.status).toBe(201);
    expect(mockStudentCreate).toHaveBeenCalledWith({
      data: {
        name: "Sara Ben",
        phone: "0612345678",
        email: "sara@example.com",
        grade: "1BAC",
        parentName: "Ahmed",
        parentPhone: "0699999999",
        managerId: "a1",
      },
    });
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});
