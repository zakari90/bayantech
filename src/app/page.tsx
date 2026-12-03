import { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";

export const metadata: Metadata = {
  title: "بيان للتقنية | تطوير حلول رقمية ذكية ومبتكرة",
  description:
    "شركة تقنية متخصصة في ابتكار وتطوير برمجيات ذكية، آمنة ومتاحة للجميع. نبتكر حلولاً رقمية عملية تعمل بسلاسة في مختلف ظروف الاتصال.",
  keywords: [
    "بيان",
    "شركة تقنية",
    "حلول رقمية ذكية",
    "تطوير برمجيات",
    "تطبيقات سحابية",
    "أنظمة ذكية",
  ],
  alternates: {
    canonical: "https://bayyane.com/ar",
  },
  openGraph: {
    title: "بيان للتقنية | تطوير حلول رقمية ذكية ومبتكرة",
    description:
      "شركة تقنية متخصصة في ابتكار وتطوير برمجيات ذكية، آمنة ومتاحة للجميع. نبتكر حلولاً رقمية عملية تعمل بسلاسة في مختلف ظروف الاتصال.",
    url: "https://bayyane.com",
    siteName: "Bayyane - بيان",
    locale: "ar_AR",
    type: "website",
  },
};

export default async function RootPage() {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get("NEXT_LOCALE")?.value;
  const targetLocale = hasLocale(routing.locales, savedLocale)
    ? savedLocale
    : routing.defaultLocale;
  redirect(`/${targetLocale}`);
}
