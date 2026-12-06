import Cookies from "js-cookie";
import { encrypt } from "@/freelib/authentication";
import { hashLocalPassword } from "@/freelib/utils/localPassword";
import {
  Center,
  getDb,
  isDatabaseCreated,
  Receipt,
  ReceiptType,
  Role,
  Schedule,
  Student,
  StudentSubject,
  Subject,
  Teacher,
  TeacherSubject,
  User,
} from "@/freelib/dexie/dbSchema";
import {
  AttendanceRecord,
  AttendanceSession,
  getScheduleDb,
  isScheduleDatabaseCreated,
  RegisterMember,
  TimeTableEntry,
} from "@/freelib/dexie/scheduleDb";

export type DemoLocale = "ar" | "en" | "fr";

export const DEMO_ADMIN_USER = {
  id: "demo_admin_1",
  name: "Demo Admin",
  email: "demo@center.local",
  password: "1234",
  role: Role.ADMIN,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

interface LocalizedCenterDemoStrings {
  adminName: string;
  centerName: string;
  centerAddress: string;
  homeSubtitle: string;
  classrooms: [string, string, string, string];
  teachers: Array<{ name: string; address: string }>;
  students: Array<{ name: string; parentName: string; grade: string }>;
  subjects: Array<{ name: string; grade: string }>;
  monthlyLabel: string;
  payoutPrefix: string;
  scheduleNames: [string, string, string, string, string, string, string];
  lateRemark: string;
}

const DEMO_STRINGS: Record<DemoLocale, LocalizedCenterDemoStrings> = {
  ar: {
    adminName: "مدير تجريبي",
    centerName: "مركز بيان للتكوين",
    centerAddress: "شارع محمد الخامس، الرباط",
    homeSubtitle: "الدعم التربوي واللغات",
    classrooms: ["قاعة 1", "قاعة 2", "مختبر 1", "فصل أ"],
    teachers: [
      { name: "كريم العمراني", address: "أكدال، الرباط" },
      { name: "سلمى بنعلي", address: "حسان، الرباط" },
      { name: "يوسف التازي", address: "حي الرياض، الرباط" },
      { name: "نادية الشرايبي", address: "السويسي، الرباط" },
    ],
    students: [
      {
        name: "أمينة الإدريسي",
        parentName: "حسن الإدريسي",
        grade: "الثانية بكالوريا علوم فيزيائية",
      },
      {
        name: "عمر برادة",
        parentName: "رشيد برادة",
        grade: "الثانية بكالوريا علوم رياضية أ",
      },
      {
        name: "هبة المنصوري",
        parentName: "خديجة المنصوري",
        grade: "الأولى بكالوريا علوم تجريبية",
      },
      {
        name: "آدم بناني",
        parentName: "سمير بناني",
        grade: "الجذع المشترك العلمي",
      },
      {
        name: "لينا الفاسي",
        parentName: "نور الدين الفاسي",
        grade: "الثالثة إعدادي",
      },
      {
        name: "مهدي العلوي",
        parentName: "فاطمة العلوي",
        grade: "الثانية بكالوريا علوم فيزيائية",
      },
      {
        name: "سارة القباج",
        parentName: "إدريس القباج",
        grade: "الأولى بكالوريا علوم تجريبية",
      },
      {
        name: "حمزة الزياني",
        parentName: "محمد الزياني",
        grade: "الثالثة إعدادي",
      },
    ],
    subjects: [
      { name: "الرياضيات", grade: "الثانية بكالوريا علوم فيزيائية" },
      { name: "الفيزياء والكيمياء", grade: "الثانية بكالوريا علوم فيزيائية" },
      { name: "اللغة الفرنسية", grade: "الأولى بكالوريا علوم تجريبية" },
      { name: "اللغة الإنجليزية", grade: "الجذع المشترك العلمي" },
      { name: "المعلوميات", grade: "الثالثة إعدادي" },
    ],
    monthlyLabel: "واجب شهري",
    payoutPrefix: "مستحقات الأستاذ",
    scheduleNames: [
      "مجموعة الرياضيات أ",
      "مجموعة الفيزياء ب",
      "ورشة الفرنسية",
      "نادي الإنجليزية",
      "مختبر المعلوميات",
      "تمارين الرياضيات",
      "حصة التحضير للامتحان",
    ],
    lateRemark: "تأخر بـ 10 دقائق",
  },
  fr: {
    adminName: "Admin Démo",
    centerName: "Centre de Formation Bayyane",
    centerAddress: "Ave Mohammed V, Rabat",
    homeSubtitle: "Soutien scolaire & Langues",
    classrooms: ["Salle 1", "Salle 2", "Labo 1", "Classe A"],
    teachers: [
      { name: "Karim El Amrani", address: "Agdal, Rabat" },
      { name: "Salma Benali", address: "Hassan, Rabat" },
      { name: "Youssef Tazi", address: "Hay Riad, Rabat" },
      { name: "Nadia Chraibi", address: "Souissi, Rabat" },
    ],
    students: [
      {
        name: "Amina Idrissi",
        parentName: "Hassan Idrissi",
        grade: "2ème Bac Sc. Physiques",
      },
      {
        name: "Omar Berrada",
        parentName: "Rachid Berrada",
        grade: "2ème Bac Sc. Maths A",
      },
      {
        name: "Hiba Mansouri",
        parentName: "Khadija Mansouri",
        grade: "1ère Bac Sc. Exp",
      },
      {
        name: "Adam Bennani",
        parentName: "Samir Bennani",
        grade: "Tronc Commun Sc.",
      },
      {
        name: "Lina El Fassi",
        parentName: "Noureddine El Fassi",
        grade: "3ème Collège",
      },
      {
        name: "Mehdi Alaoui",
        parentName: "Fatima Alaoui",
        grade: "2ème Bac Sc. Physiques",
      },
      {
        name: "Sara Kabbaj",
        parentName: "Driss Kabbaj",
        grade: "1ère Bac Sc. Exp",
      },
      {
        name: "Hamza Ziani",
        parentName: "Mohamed Ziani",
        grade: "3ème Collège",
      },
    ],
    subjects: [
      { name: "Mathématiques", grade: "2ème Bac Sc. Physiques" },
      { name: "Physique & Chimie", grade: "2ème Bac Sc. Physiques" },
      { name: "Français", grade: "1ère Bac Sc. Exp" },
      { name: "Anglais", grade: "Tronc Commun Sc." },
      { name: "Informatique", grade: "3ème Collège" },
    ],
    monthlyLabel: "Mensualité",
    payoutPrefix: "Paiement enseignant",
    scheduleNames: [
      "Groupe Maths A",
      "Groupe Physique B",
      "Atelier Français",
      "Club d'Anglais",
      "Labo Informatique",
      "Résolution Maths",
      "Préparation Examen",
    ],
    lateRemark: "Arrivé avec 10 min de retard",
  },
  en: {
    adminName: "Demo Admin",
    centerName: "Bayyane Learning Center",
    centerAddress: "Ave Mohammed V, Rabat",
    homeSubtitle: "Academic Support & Languages",
    classrooms: ["Room 1", "Room 2", "Lab 1", "Class A"],
    teachers: [
      { name: "Karim El Amrani", address: "Agdal, Rabat" },
      { name: "Salma Benali", address: "Hassan, Rabat" },
      { name: "Youssef Tazi", address: "Hay Riad, Rabat" },
      { name: "Nadia Chraibi", address: "Souissi, Rabat" },
    ],
    students: [
      {
        name: "Amina Idrissi",
        parentName: "Hassan Idrissi",
        grade: "12th Grade Physics",
      },
      {
        name: "Omar Berrada",
        parentName: "Rachid Berrada",
        grade: "12th Grade Math",
      },
      {
        name: "Hiba Mansouri",
        parentName: "Khadija Mansouri",
        grade: "11th Grade Science",
      },
      {
        name: "Adam Bennani",
        parentName: "Samir Bennani",
        grade: "10th Grade Science",
      },
      {
        name: "Lina El Fassi",
        parentName: "Noureddine El Fassi",
        grade: "9th Grade",
      },
      {
        name: "Mehdi Alaoui",
        parentName: "Fatima Alaoui",
        grade: "12th Grade Physics",
      },
      {
        name: "Sara Kabbaj",
        parentName: "Driss Kabbaj",
        grade: "11th Grade Science",
      },
      {
        name: "Hamza Ziani",
        parentName: "Mohamed Ziani",
        grade: "9th Grade",
      },
    ],
    subjects: [
      { name: "Mathematics", grade: "12th Grade Physics" },
      { name: "Physics & Chemistry", grade: "12th Grade Physics" },
      { name: "French", grade: "11th Grade Science" },
      { name: "English", grade: "10th Grade Science" },
      { name: "Computer Science", grade: "9th Grade" },
    ],
    monthlyLabel: "Monthly",
    payoutPrefix: "Teacher payout",
    scheduleNames: [
      "Math Bac Group A",
      "Physics Group B",
      "French Workshop",
      "English Club",
      "Computer Science Lab",
      "Math Problem Solving",
      "Exam Prep Session",
    ],
    lateRemark: "Arrived 10 min late",
  },
};

export function resolveDemoLocale(locale?: string): DemoLocale {
  if (locale === "ar" || locale === "fr" || locale === "en") {
    return locale;
  }
  return "en";
}

/**
 * Checks whether the Free Center IndexedDB database already contains any records
 * without creating the database if it does not exist yet.
 */
export async function hasCenterData(): Promise<boolean> {
  const exists = await isDatabaseCreated();
  if (!exists) return false;

  const db = getDb();
  const counts = await Promise.all([
    db.users.count(),
    db.centers.count(),
    db.teachers.count(),
    db.students.count(),
    db.subjects.count(),
    db.receipts.count(),
    db.schedules.count(),
  ]);

  return counts.some((c) => c > 0);
}

async function hasNonDemoRecords(
  tables: Array<{ toArray: () => Promise<Array<{ id?: string; deletedAt?: number }>> }>,
): Promise<boolean> {
  const rowsPerTable = await Promise.all(tables.map((tbl) => tbl.toArray()));
  return rowsPerTable.some((rows) =>
    rows.some(
      (row) =>
        !row?.deletedAt &&
        typeof row?.id === "string" &&
        !row.id.startsWith("demo_"),
    ),
  );
}

/**
 * Returns true if `freecenterdb` contains any active non-demo data records
 * (centers, teachers, students, subjects, receipts, schedules).
 */
export async function hasRealCenterData(): Promise<boolean> {
  const exists = await isDatabaseCreated();
  if (!exists) return false;

  const db = getDb();
  return hasNonDemoRecords([
    db.centers,
    db.teachers,
    db.students,
    db.subjects,
    db.receipts,
    db.schedules,
  ]);
}

/**
 * Returns true if `freeSchedule` contains any active non-demo data records
 * (timetables, sessions, records, registerMembers).
 */
export async function hasRealScheduleData(): Promise<boolean> {
  const exists = await isScheduleDatabaseCreated();
  if (!exists) return false;

  const db = getScheduleDb();
  return hasNonDemoRecords([
    db.timetables,
    db.sessions,
    db.records,
    db.registerMembers,
  ]);
}

/**
 * Checks whether the Schedule IndexedDB database already contains any records
 * without creating the database if it does not exist yet.
 */
export async function hasScheduleData(): Promise<boolean> {
  const exists = await isScheduleDatabaseCreated();
  if (!exists) return false;

  const db = getScheduleDb();
  const counts = await Promise.all([
    db.timetables.count(),
    db.sessions.count(),
    db.records.count(),
    db.registerMembers.count(),
  ]);

  return counts.some((c) => c > 0);
}

/**
 * Signs the demo admin into the local client session (cookie + localStorage)
 * so protected /admin routes recognize the user immediately.
 */
export async function signInDemoCenterAdmin(name?: string): Promise<{
  id: string;
  name: string;
  email: string;
  role: string;
}> {
  const sessionUser = {
    id: DEMO_ADMIN_USER.id,
    name: name || DEMO_ADMIN_USER.name,
    email: DEMO_ADMIN_USER.email,
    role: DEMO_ADMIN_USER.role as string,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem("last-auth-user", JSON.stringify(sessionUser));
    } catch {
      // Ignore storage failures in restricted modes
    }

    const token = await encrypt({ user: sessionUser });
    Cookies.set("session", token, {
      expires: 7,
      path: "/",
      sameSite: "lax",
      secure: window.location.protocol === "https:",
    });
  }

  return sessionUser;
}

/**
 * Seeds `freecenterdb` with a complete, consistent demo dataset localized to `locale`:
 * 1 admin, 1 center, 4 teachers, 8 students, 5 subjects, enrollments, receipts, and schedules.
 * Replaces any existing Free Center data inside a single transaction.
 */
export async function seedCenterDemoData(locale?: string): Promise<{
  admin: { id: string; name: string; email: string; role: string };
}> {
  const resolvedLocale = resolveDemoLocale(locale);
  const copy = DEMO_STRINGS[resolvedLocale];

  const now = Date.now();
  const db = getDb();
  await db.open();

  const adminId = DEMO_ADMIN_USER.id;
  const centerId = "demo_center_1";
  const hashedDemoPassword = await hashLocalPassword(DEMO_ADMIN_USER.password);

  const admin: User = {
    id: adminId,
    name: copy.adminName,
    email: DEMO_ADMIN_USER.email,
    password: hashedDemoPassword,
    role: Role.ADMIN,
    notifyNewUser: true,
    notifyPayments: true,
    notifyDeleteRequests: true,
    createdAt: now - 30 * DAY_MS,
    updatedAt: now,
  };

  const center: Center = {
    id: centerId,
    name: copy.centerName,
    address: copy.centerAddress,
    phone: "0661234567",
    classrooms: [...copy.classrooms],
    workingDays: [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
    ],
    paymentStartDay: 1,
    paymentEndDay: 10,
    academicYear: "2026-2027",
    homeTitle: copy.centerName,
    homeSubtitle: copy.homeSubtitle,
    adminId,
    createdAt: now - 30 * DAY_MS,
    updatedAt: now,
  };

  const teacherSchedules = [
    {
      monday: ["09:00-11:00", "14:00-16:00"],
      wednesday: ["09:00-11:00"],
      saturday: ["10:00-12:00"],
    },
    {
      tuesday: ["10:00-12:00", "15:00-17:00"],
      thursday: ["10:00-12:00"],
    },
    {
      monday: ["16:00-18:00"],
      friday: ["14:00-16:00"],
      saturday: ["14:00-16:00"],
    },
    {
      wednesday: ["14:00-16:00"],
      friday: ["09:00-11:00"],
    },
  ];

  const teachers: Teacher[] = copy.teachers.map((item, idx) => ({
    id: `demo_teacher_${idx + 1}`,
    name: item.name,
    email: `teacher${idx + 1}@demo.local`,
    phone: `066${idx + 1}112233`,
    address: item.address,
    weeklySchedule: teacherSchedules[idx],
    createdAt: now - (25 - idx) * DAY_MS,
    updatedAt: now,
  }));

  const students: Student[] = copy.students.map((item, idx) => ({
    id: `demo_student_${idx + 1}`,
    name: item.name,
    email: `student${idx + 1}@demo.local`,
    phone: `067100110${idx + 1}`,
    parentName: item.parentName,
    parentPhone: `066100110${idx + 1}`,
    grade: item.grade,
    createdAt: now - (20 - idx) * DAY_MS,
    updatedAt: now,
  }));

  const subjectPrices = [250, 250, 180, 180, 300];
  const subjects: Subject[] = copy.subjects.map((item, idx) => ({
    id: `demo_subject_${idx + 1}`,
    name: item.name,
    grade: item.grade,
    price: subjectPrices[idx],
    duration: 2,
    centerId,
    createdAt: now - (25 - idx) * DAY_MS,
    updatedAt: now,
  }));

  const teacherSubjects: TeacherSubject[] = [
    {
      id: "demo_ts_1",
      teacherId: "demo_teacher_1",
      subjectId: "demo_subject_1",
      percentage: 60,
      assignedAt: now - 25 * DAY_MS,
      createdAt: now - 25 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ts_2",
      teacherId: "demo_teacher_2",
      subjectId: "demo_subject_2",
      percentage: 60,
      assignedAt: now - 24 * DAY_MS,
      createdAt: now - 24 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ts_3",
      teacherId: "demo_teacher_3",
      subjectId: "demo_subject_3",
      percentage: 50,
      assignedAt: now - 22 * DAY_MS,
      createdAt: now - 22 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ts_4",
      teacherId: "demo_teacher_4",
      subjectId: "demo_subject_4",
      percentage: 50,
      assignedAt: now - 20 * DAY_MS,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ts_5",
      teacherId: "demo_teacher_1",
      subjectId: "demo_subject_5",
      percentage: 60,
      assignedAt: now - 20 * DAY_MS,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
  ];

  const studentSubjects: StudentSubject[] = [
    {
      id: "demo_ss_1",
      studentId: "demo_student_1",
      subjectId: "demo_subject_1",
      teacherId: "demo_teacher_1",
      enrolledAt: now - 20 * DAY_MS,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_2",
      studentId: "demo_student_1",
      subjectId: "demo_subject_2",
      teacherId: "demo_teacher_2",
      enrolledAt: now - 20 * DAY_MS,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_3",
      studentId: "demo_student_2",
      subjectId: "demo_subject_1",
      teacherId: "demo_teacher_1",
      enrolledAt: now - 19 * DAY_MS,
      createdAt: now - 19 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_4",
      studentId: "demo_student_3",
      subjectId: "demo_subject_3",
      teacherId: "demo_teacher_3",
      enrolledAt: now - 18 * DAY_MS,
      createdAt: now - 18 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_5",
      studentId: "demo_student_4",
      subjectId: "demo_subject_4",
      teacherId: "demo_teacher_4",
      enrolledAt: now - 16 * DAY_MS,
      createdAt: now - 16 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_6",
      studentId: "demo_student_5",
      subjectId: "demo_subject_5",
      teacherId: "demo_teacher_1",
      enrolledAt: now - 14 * DAY_MS,
      createdAt: now - 14 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_7",
      studentId: "demo_student_6",
      subjectId: "demo_subject_1",
      teacherId: "demo_teacher_1",
      enrolledAt: now - 12 * DAY_MS,
      createdAt: now - 12 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_8",
      studentId: "demo_student_7",
      subjectId: "demo_subject_3",
      teacherId: "demo_teacher_3",
      enrolledAt: now - 10 * DAY_MS,
      createdAt: now - 10 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_ss_9",
      studentId: "demo_student_8",
      subjectId: "demo_subject_5",
      teacherId: "demo_teacher_1",
      enrolledAt: now - 8 * DAY_MS,
      createdAt: now - 8 * DAY_MS,
      updatedAt: now,
    },
  ];

  const receipts: Receipt[] = [
    {
      id: "demo_rcpt_1",
      receiptNumber: "DEMO-2026-001",
      amount: 500,
      type: ReceiptType.STUDENT_PAYMENT,
      description: `${copy.subjects[0].name} + ${copy.subjects[1].name} (${copy.monthlyLabel})`,
      paymentMethod: "CASH",
      date: now - 18 * DAY_MS,
      studentId: "demo_student_1",
      adminId,
      createdAt: now - 18 * DAY_MS,
      updatedAt: now - 18 * DAY_MS,
    },
    {
      id: "demo_rcpt_2",
      receiptNumber: "DEMO-2026-002",
      amount: 250,
      type: ReceiptType.STUDENT_PAYMENT,
      description: `${copy.subjects[0].name} (${copy.monthlyLabel})`,
      paymentMethod: "CASH",
      date: now - 12 * DAY_MS,
      studentId: "demo_student_2",
      adminId,
      createdAt: now - 12 * DAY_MS,
      updatedAt: now - 12 * DAY_MS,
    },
    {
      id: "demo_rcpt_3",
      receiptNumber: "DEMO-2026-003",
      amount: 180,
      type: ReceiptType.STUDENT_PAYMENT,
      description: `${copy.subjects[2].name} (${copy.monthlyLabel})`,
      paymentMethod: "BANK_TRANSFER",
      date: now - 6 * DAY_MS,
      studentId: "demo_student_3",
      adminId,
      createdAt: now - 6 * DAY_MS,
      updatedAt: now - 6 * DAY_MS,
    },
    {
      id: "demo_rcpt_4",
      receiptNumber: "DEMO-2026-004",
      amount: 180,
      type: ReceiptType.STUDENT_PAYMENT,
      description: `${copy.subjects[3].name} (${copy.monthlyLabel})`,
      paymentMethod: "CASH",
      date: now - 4 * DAY_MS,
      studentId: "demo_student_4",
      adminId,
      createdAt: now - 4 * DAY_MS,
      updatedAt: now - 4 * DAY_MS,
    },
    {
      id: "demo_rcpt_5",
      receiptNumber: "DEMO-2026-005",
      amount: 300,
      type: ReceiptType.STUDENT_PAYMENT,
      description: `${copy.subjects[4].name} (${copy.monthlyLabel})`,
      paymentMethod: "CASH",
      date: now - 2 * DAY_MS,
      studentId: "demo_student_5",
      adminId,
      createdAt: now - 2 * DAY_MS,
      updatedAt: now - 2 * DAY_MS,
    },
    {
      id: "demo_rcpt_6",
      receiptNumber: "DEMO-2026-006",
      amount: 250,
      type: ReceiptType.STUDENT_PAYMENT,
      description: `${copy.subjects[0].name} (${copy.monthlyLabel})`,
      paymentMethod: "CASH",
      date: now - 1 * DAY_MS,
      studentId: "demo_student_6",
      adminId,
      createdAt: now - 1 * DAY_MS,
      updatedAt: now - 1 * DAY_MS,
    },
    {
      id: "demo_rcpt_7",
      receiptNumber: "DEMO-2026-007",
      amount: 450,
      type: ReceiptType.TEACHER_PAYMENT,
      description: `${copy.payoutPrefix} - ${copy.subjects[0].name}`,
      paymentMethod: "CASH",
      date: now - 5 * DAY_MS,
      teacherId: "demo_teacher_1",
      adminId,
      createdAt: now - 5 * DAY_MS,
      updatedAt: now - 5 * DAY_MS,
    },
    {
      id: "demo_rcpt_8",
      receiptNumber: "DEMO-2026-008",
      amount: 300,
      type: ReceiptType.TEACHER_PAYMENT,
      description: `${copy.payoutPrefix} - ${copy.subjects[1].name}`,
      paymentMethod: "BANK_TRANSFER",
      date: now - 2 * DAY_MS,
      teacherId: "demo_teacher_2",
      adminId,
      createdAt: now - 2 * DAY_MS,
      updatedAt: now - 2 * DAY_MS,
    },
  ];

  const schedules: Schedule[] = [
    {
      id: "demo_sched_1",
      day: "monday",
      startTime: "09:00",
      endTime: "11:00",
      roomId: copy.classrooms[0],
      teacherId: "demo_teacher_1",
      subjectId: "demo_subject_1",
      centerId,
      adminId,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_sched_2",
      day: "tuesday",
      startTime: "10:00",
      endTime: "12:00",
      roomId: copy.classrooms[1],
      teacherId: "demo_teacher_2",
      subjectId: "demo_subject_2",
      centerId,
      adminId,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_sched_3",
      day: "wednesday",
      startTime: "14:00",
      endTime: "16:00",
      roomId: copy.classrooms[3],
      teacherId: "demo_teacher_4",
      subjectId: "demo_subject_4",
      centerId,
      adminId,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_sched_4",
      day: "friday",
      startTime: "14:00",
      endTime: "16:00",
      roomId: copy.classrooms[0],
      teacherId: "demo_teacher_3",
      subjectId: "demo_subject_3",
      centerId,
      adminId,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
    {
      id: "demo_sched_5",
      day: "saturday",
      startTime: "10:00",
      endTime: "12:00",
      roomId: copy.classrooms[2],
      teacherId: "demo_teacher_1",
      subjectId: "demo_subject_5",
      centerId,
      adminId,
      createdAt: now - 20 * DAY_MS,
      updatedAt: now,
    },
  ];

  await db.transaction(
    "rw",
    [
      db.users,
      db.centers,
      db.teachers,
      db.students,
      db.subjects,
      db.teacherSubjects,
      db.studentSubjects,
      db.receipts,
      db.schedules,
    ],
    async () => {
      await Promise.all([
        db.users.clear(),
        db.centers.clear(),
        db.teachers.clear(),
        db.students.clear(),
        db.subjects.clear(),
        db.teacherSubjects.clear(),
        db.studentSubjects.clear(),
        db.receipts.clear(),
        db.schedules.clear(),
      ]);

      await db.users.bulkPut([admin]);
      await db.centers.bulkPut([center]);
      await db.teachers.bulkPut(teachers);
      await db.students.bulkPut(students);
      await db.subjects.bulkPut(subjects);
      await db.teacherSubjects.bulkPut(teacherSubjects);
      await db.studentSubjects.bulkPut(studentSubjects);
      await db.receipts.bulkPut(receipts);
      await db.schedules.bulkPut(schedules);
    },
  );

  const sessionUser = await signInDemoCenterAdmin(copy.adminName);
  return { admin: sessionUser };
}

/**
 * Seeds `freeSchedule` with a complete weekly timetable, permanent register rosters,
 * and recent attendance sessions + records localized to `locale`.
 * Replaces any existing Schedule & Attendance data inside a single transaction.
 */
export async function seedScheduleDemoData(locale?: string): Promise<void> {
  const resolvedLocale = resolveDemoLocale(locale);
  const copy = DEMO_STRINGS[resolvedLocale];

  const now = Date.now();
  const db = getScheduleDb();
  await db.open();

  const slotTemplates: Array<{
    id: string;
    day: string;
    startTime: string;
    endTime: string;
  }> = [
    { id: "demo_tt_mon", day: "monday", startTime: "09:00", endTime: "10:00" },
    { id: "demo_tt_tue", day: "tuesday", startTime: "10:00", endTime: "11:00" },
    { id: "demo_tt_wed", day: "wednesday", startTime: "14:00", endTime: "15:00" },
    { id: "demo_tt_thu", day: "thursday", startTime: "15:00", endTime: "16:00" },
    { id: "demo_tt_fri", day: "friday", startTime: "16:00", endTime: "17:00" },
    { id: "demo_tt_sat", day: "saturday", startTime: "10:00", endTime: "11:00" },
    { id: "demo_tt_sun", day: "sunday", startTime: "11:00", endTime: "12:00" },
  ];

  const timetables: TimeTableEntry[] = slotTemplates.map((slot, idx) => ({
    ...slot,
    name: copy.scheduleNames[idx],
    createdAt: now - 14 * DAY_MS,
    updatedAt: now,
  }));

  const demoRosterNames = copy.students.slice(0, 6).map((s, idx) => ({
    externalId: `STD-0${idx + 1}`,
    name: s.name,
  }));

  const registerMembers: RegisterMember[] = timetables.flatMap((entry) =>
    demoRosterNames.map((member) => ({
      id: `${entry.id}-${member.externalId}`,
      scheduleId: entry.id,
      externalId: member.externalId,
      name: member.name,
      updatedAt: now,
    })),
  );

  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);
  const todayMidnight = todayDate.getTime();
  const yesterdayMidnight = todayMidnight - DAY_MS;
  const twoDaysAgoMidnight = todayMidnight - 2 * DAY_MS;

  const currentMonthName = todayDate.toLocaleString(resolvedLocale, {
    month: "long",
  });
  const currentYearStr = String(todayDate.getFullYear());

  const dayNames = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const todayEntry =
    timetables.find((t) => t.day === dayNames[todayDate.getDay()]) ||
    timetables[0];

  const sessions: AttendanceSession[] = [
    {
      id: "demo_sess_1",
      institution: copy.centerName,
      month: currentMonthName,
      year: currentYearStr,
      date: twoDaysAgoMidnight,
      shift: "morning",
      name: todayEntry.name,
      scheduleId: todayEntry.id,
      createdAt: twoDaysAgoMidnight,
      updatedAt: twoDaysAgoMidnight,
    },
    {
      id: "demo_sess_2",
      institution: copy.centerName,
      month: currentMonthName,
      year: currentYearStr,
      date: yesterdayMidnight,
      shift: "morning",
      name: todayEntry.name,
      scheduleId: todayEntry.id,
      createdAt: yesterdayMidnight,
      updatedAt: yesterdayMidnight,
    },
    {
      id: "demo_sess_3",
      institution: copy.centerName,
      month: currentMonthName,
      year: currentYearStr,
      date: todayMidnight,
      shift: new Date().getHours() < 12 ? "morning" : "evening",
      name: todayEntry.name,
      scheduleId: todayEntry.id,
      createdAt: todayMidnight,
      updatedAt: now,
    },
  ];

  const statusesBySession = [
    ["P", "P", "A", "P", "P", "L"],
    ["P", "L", "P", "P", "A", "P"],
    ["P", "P", "P", "LV", "P", "P"],
  ];

  const records: AttendanceRecord[] = sessions.flatMap((session, sIdx) =>
    demoRosterNames.map((member, mIdx) => {
      const status = statusesBySession[sIdx][mIdx] || "P";
      return {
        id: `${session.id}_${member.externalId}`,
        sessionId: session.id,
        externalId: member.externalId,
        name: member.name,
        morning: session.shift === "morning" ? status : "",
        evening: session.shift === "evening" ? status : "",
        status,
        remarks: status === "L" ? copy.lateRemark : "",
        updatedAt: session.updatedAt,
      };
    }),
  );

  await db.transaction(
    "rw",
    [db.timetables, db.sessions, db.records, db.registerMembers],
    async () => {
      await Promise.all([
        db.timetables.clear(),
        db.sessions.clear(),
        db.records.clear(),
        db.registerMembers.clear(),
      ]);

      await db.timetables.bulkPut(timetables);
      await db.registerMembers.bulkPut(registerMembers);
      await db.sessions.bulkPut(sessions);
      await db.records.bulkPut(records);
    },
  );
}
