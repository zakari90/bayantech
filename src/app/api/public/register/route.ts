import db from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeEmail, sanitizePhone, sanitizeText } from "@/lib/sanitize";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { notifyAdminNewRegistration } from "@/lib/whatsapp";

// Validation schema for public registration
const PublicRegistrationSchema = z.object({
  type: z.enum(["student", "teacher"]),
  centerId: z.string().trim().max(64).optional(),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  phone: z.string().trim().min(8, "Phone must be at least 8 characters").max(30),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  grade: z.string().trim().max(60).optional(),
  parentName: z.string().trim().max(120).optional(),
  parentPhone: z.string().trim().max(30).optional(),
  selectedSubjects: z.array(z.string().trim().max(64)).optional(),
  consentAccepted: z.literal(true, {
    message: "Privacy consent is required",
  }),
});

// POST /api/public/register - Public registration for students/teachers
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`register:${ip}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }

    const body = await req.json();

    // Validate input
    const result = PublicRegistrationSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: result.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { centerId, type } = result.data;
    const name = sanitizeText(result.data.name, { maxLength: 120 });
    const phone = sanitizePhone(result.data.phone);
    const email = result.data.email ? sanitizeEmail(result.data.email) : "";
    const grade = result.data.grade
      ? sanitizeText(result.data.grade, { maxLength: 60 })
      : undefined;
    const parentName = result.data.parentName
      ? sanitizeText(result.data.parentName, { maxLength: 120 })
      : undefined;
    const parentPhone = result.data.parentPhone
      ? sanitizePhone(result.data.parentPhone)
      : undefined;

    // Get the center to find a manager to assign
    const center = await db.center.findFirst({
      where: centerId ? { id: centerId } : undefined,
      include: { admin: true },
    });

    if (!center) {
      return NextResponse.json({ error: "Center not found" }, { status: 404 });
    }

    // Check if public registration is enabled
    if (!center.publicRegistrationEnabled) {
      return NextResponse.json(
        { error: "Public registration is currently disabled" },
        { status: 403 },
      );
    }

    // Use admin as the manager for new registrations
    const managerId = center.adminId;

    if (type === "student") {
      // Check for existing student with same phone or email
      const existingStudent = await db.student.findFirst({
        where: {
          OR: [{ phone }, ...(email ? [{ email }] : [])],
        },
      });

      if (existingStudent) {
        return NextResponse.json(
          { error: "A student with this phone or email already exists" },
          { status: 409 },
        );
      }

      // Create new student
      const student = await db.student.create({
        data: {
          name,
          phone,
          email: email || null,
          grade: grade || null,
          parentName: parentName || null,
          parentPhone: parentPhone || null,
          managerId,
        },
      });

      // Notify admin via WhatsApp — fire-and-forget, must stay BEFORE the return
      notifyAdminNewRegistration({
        type: "student",
        name: student.name,
        phone: student.phone ?? "",
        grade: student.grade,
        parentName: student.parentName,
        parentPhone: student.parentPhone,
        centerName: center.name,
        // adminPhone intentionally omitted — falls back to ADMIN_WHATSAPP_NUMBER env var
      }).catch((err) => console.error("[WHATSAPP_DISPATCH_ERROR]", err));

      return NextResponse.json(
        {
          success: true,
          message: "Student registration successful",
          id: student.id,
        },
        { status: 201 },
      );
    } else {
      // Teacher registration
      const existingTeacher = await db.teacher.findFirst({
        where: {
          OR: [{ phone }, ...(email ? [{ email }] : [])],
        },
      });

      if (existingTeacher) {
        return NextResponse.json(
          { error: "A teacher with this phone or email already exists" },
          { status: 409 },
        );
      }

      // Create new teacher
      const teacher = await db.teacher.create({
        data: {
          name,
          phone,
          email: email || null,
          managerId,
        },
      });

      // Notify admin via WhatsApp — fire-and-forget, must stay BEFORE the return
      notifyAdminNewRegistration({
        type: "teacher",
        name: teacher.name,
        phone: teacher.phone ?? "",
        centerName: center.name,
        // adminPhone intentionally omitted — falls back to ADMIN_WHATSAPP_NUMBER env var
      }).catch((err) => console.error("[WHATSAPP_DISPATCH_ERROR]", err));

      return NextResponse.json(
        {
          success: true,
          message: "Teacher registration successful",
          id: teacher.id,
        },
        { status: 201 },
      );
    }
  } catch (error) {
    console.error("[PUBLIC_REGISTER_POST]", error);
    return NextResponse.json(
      { error: "Registration failed. Please try again." },
      { status: 500 },
    );
  }
}
